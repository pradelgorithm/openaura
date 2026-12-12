/** GitHub REST connector — reads PRs, issues, commits, blockers, releases. */
import type { GitHubConfig, SignalSet as SignalSetType } from "../models.js";
import { SignalSet } from "../models.js";
import { ConnectorError, fetchSafely, href, httpRequest, iso, requireHttps } from "./base.js";

const GITHUB_BASE_URL = "https://api.github.com";
// biome-ignore lint/suspicious/noExplicitAny: raw API JSON, validated by SignalSet.parse at the end
type Json = Record<string, any>;

export class GitHubConnector {
  readonly source = "github" as const;
  private readonly baseUrl = requireHttps(GITHUB_BASE_URL);

  constructor(
    private readonly config: GitHubConfig,
    private readonly token: string,
  ) {}

  static fromConfig(
    config: GitHubConfig,
    env: Record<string, string | undefined>,
  ): GitHubConnector {
    const token = env[config.token_env];
    if (!token)
      throw new ConnectorError(`missing env var '${config.token_env}' for GitHub connector`);
    return new GitHubConnector(config, token);
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2026-03-10",
      "User-Agent": "openaura",
    };
  }

  private async paginate(
    path: string,
    params: Record<string, string | number> = {},
    maxPages = 10,
    measurement?: { section: string; warnings: string[]; updatedSince?: number },
  ) {
    let url: string | null = `${this.baseUrl}${path}`;
    let query: Record<string, string | number> | undefined = { per_page: 100, ...params };
    const results: Json[] = [];
    for (let pages = 0; url && pages < maxPages; pages++) {
      const response = await httpRequest("GET", url, { headers: this.headers(), params: query });
      const page: unknown = await response.json();
      if (!Array.isArray(page)) break;
      results.push(...page);
      // Closed pulls are sorted by update time. Older pages cannot add a merge.
      if (
        measurement?.updatedSince !== undefined &&
        Date.parse(page.at(-1)?.updated_at) < measurement.updatedSince
      )
        return results;
      url = nextLink(response.headers.get("link"));
      if (url && !url.startsWith(`${this.baseUrl}/`)) url = null; // never send the token to a host the Link header picked
      query = undefined; // subsequent URLs already contain cursor params
    }
    if (url && measurement) measurement.warnings.push(`${measurement.section}: page limit reached`);
    return results;
  }

  async fetch(since: Date): Promise<SignalSetType> {
    const repo = this.config.repo;
    const set: Json = {
      source: this.source,
      warnings: [],
      merged_prs: [],
      closed_issues: [],
      commits: [],
      open_blockers: [],
      releases: [],
    };
    const sinceMs = since.getTime();

    for (const pr of await this.paginate(
      `/repos/${repo}/pulls`,
      {
        state: "closed",
        sort: "updated",
        direction: "desc",
      },
      10,
      { section: "merged", warnings: set.warnings, updatedSince: sinceMs },
    )) {
      if (!pr.merged_at || Date.parse(pr.merged_at) < sinceMs) continue;
      set.merged_prs.push({
        title: pr.title,
        author: pr.user?.login ?? "unknown",
        merged_at: pr.merged_at,
        created_at: pr.created_at ?? null,
        url: href(pr.html_url),
        labels: (pr.labels ?? []).map((l: Json) => l.name),
        source: this.source,
      });
    }

    for (const issue of await this.paginate(
      `/repos/${repo}/issues`,
      {
        state: "closed",
        since: iso(since),
      },
      10,
      { section: "closed", warnings: set.warnings },
    )) {
      if ("pull_request" in issue || !issue.closed_at) continue;
      if (Date.parse(issue.closed_at) < sinceMs) continue; // `since` filters on update time, not close time
      set.closed_issues.push({
        title: issue.title,
        labels: (issue.labels ?? []).map((l: Json) => l.name),
        closed_at: issue.closed_at,
        url: href(issue.html_url),
        assignee: issue.assignees?.[0]?.login ?? null,
        source: this.source,
      });
    }

    for (const commit of await this.paginate(`/repos/${repo}/commits`, {
      sha: this.config.default_branch,
      since: iso(since),
    })) {
      const info = commit.commit ?? {};
      const timestamp = info.author?.date;
      if (!timestamp) continue;
      set.commits.push({
        sha: commit.sha.slice(0, 7),
        message: (info.message ?? "").split("\n")[0].slice(0, 280),
        author: info.author?.name || commit.author?.login || "unknown",
        timestamp,
        url: href(commit.html_url),
        source: this.source,
      });
    }

    for (const label of ["blocker", "bug"]) {
      for (const issue of await this.paginate(
        `/repos/${repo}/issues`,
        {
          state: "open",
          labels: label,
        },
        10,
        { section: label === "blocker" ? "opened" : "bugs", warnings: set.warnings },
      )) {
        if ("pull_request" in issue || !issue.created_at) continue;
        // An issue labelled both blocker and bug is one blocker, listed under the first label.
        if (set.open_blockers.some((b: { url: string }) => b.url === href(issue.html_url)))
          continue;
        set.open_blockers.push({
          title: issue.title,
          url: href(issue.html_url),
          created_at: issue.created_at,
          age_days: Math.floor((Date.now() - Date.parse(issue.created_at)) / 86_400_000),
          label_or_tag: label,
          source: this.source,
        });
      }
    }

    for (const release of await this.paginate(`/repos/${repo}/releases`, { per_page: 30 }, 1)) {
      if (!release.published_at || Date.parse(release.published_at) < sinceMs) continue;
      set.releases.push({
        tag: release.tag_name,
        name: release.name || release.tag_name,
        published_at: release.published_at,
        url: href(release.html_url),
        source: this.source,
      });
    }

    return SignalSet.parse(set);
  }

  fetchSafely(since: Date): Promise<SignalSetType> {
    return fetchSafely(this.source, () => this.fetch(since));
  }
}

function nextLink(header: string | null): string | null {
  for (const part of (header ?? "").split(",")) {
    const [target, rel] = part
      .trim()
      .split(";")
      .map((s) => s.trim());
    if (rel === 'rel="next"' && target?.startsWith("<") && target.endsWith(">")) {
      return target.slice(1, -1);
    }
  }
  return null;
}
