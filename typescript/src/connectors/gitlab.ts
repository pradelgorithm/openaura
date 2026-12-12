import {
  ClosedIssue,
  Commit,
  type GitLabConfig,
  isEmpty,
  MergedPR,
  OpenBlocker,
  PipelineRun,
  Release,
  SignalSet,
  type SignalSet as Signals,
} from "../models.js";
import { fetchSafely, httpRequest } from "./base.js";

export const projectUrl = (project: string) =>
  `https://gitlab.com/api/v4/projects/${encodeURIComponent(project)}`;
// biome-ignore lint/suspicious/noExplicitAny: REST fields are checked by the signal schema
type Row = Record<string, any>;

export class GitLabConnector {
  constructor(
    private readonly config: GitLabConfig,
    private readonly token: string,
  ) {}
  private get(path: string, params: Record<string, string | number> = {}) {
    return httpRequest("GET", `${projectUrl(this.config.project)}/${path}`, {
      params,
      headers: { "PRIVATE-TOKEN": this.token },
    });
  }
  fetchSafely(since: Date) {
    return fetchSafely("gitlab", () => this.fetch(since));
  }
  async fetch(since: Date): Promise<Signals> {
    const result = SignalSet.parse({ source: "gitlab" });
    const start = since.toISOString();
    const queries: [string, Record<string, string>][] = [
      ["merge_requests", { state: "merged", updated_after: start, scope: "all" }],
      ["issues", { state: "closed", updated_after: start, scope: "all" }],
      ["issues", { state: "opened", labels: "blocker", scope: "all" }],
      ["repository/commits", { since: start }],
      ["releases", {}],
      ["pipelines", { updated_after: start }],
    ];
    let failed = 0;
    for (const [path, params] of queries) {
      let details = 0;
      const section = params.state ?? path;
      try {
        for (let page = 1; page <= 10; page++) {
          const response = await this.get(path, { ...params, page, per_page: 100 });
          const rows = await response.json();
          if (!Array.isArray(rows)) throw new Error("expected an array");
          for (const row of rows) {
            if (
              section === "pipelines" &&
              ["success", "failed", "canceled"].includes(row.status) &&
              ++details > 20
            ) {
              result.warnings.push("pipelines: detail limit reached");
              return SignalSet.parse(result);
            }
            await this.add(result, section, row, since.getTime());
          }
          if (
            !response.headers.get("x-next-page") &&
            !response.headers.get("link")?.includes('rel="next"')
          )
            break;
          if (page === 10) result.warnings.push(`${section}: page limit reached`);
        }
      } catch {
        failed++;
        result.warnings.push(`${section}: unavailable`);
      }
    }
    if (failed === queries.length && isEmpty(result))
      result.error_message = "GitLab project unavailable";
    return SignalSet.parse(result);
  }
  private async add(result: Signals, section: string, row: Row, start: number) {
    const source = "gitlab" as const;
    const url = row.web_url;
    if (section === "merged" && Date.parse(row.merged_at) >= start)
      result.merged_prs.push(
        MergedPR.parse({
          source,
          title: row.title,
          author: row.author?.username ?? "unknown",
          created_at: row.created_at ?? null,
          merged_at: row.merged_at,
          url,
          labels: row.labels ?? [],
        }),
      );
    if (section === "closed" && Date.parse(row.closed_at) >= start)
      result.closed_issues.push(
        ClosedIssue.parse({
          source,
          title: row.title,
          closed_at: row.closed_at,
          url,
          labels: row.labels ?? [],
          assignee: row.assignees?.[0]?.username ?? null,
        }),
      );
    if (section === "opened")
      result.open_blockers.push(
        OpenBlocker.parse({
          source,
          title: row.title,
          created_at: row.created_at,
          age_days: Math.floor((Date.now() - Date.parse(row.created_at)) / 86400000),
          url,
          label_or_tag: "blocker",
        }),
      );
    if (section === "repository/commits" && Date.parse(row.committed_date) >= start)
      result.commits.push(
        Commit.parse({
          source,
          sha: row.id.slice(0, 7),
          message: row.title.slice(0, 280),
          author: row.author_name,
          timestamp: row.committed_date,
          url,
        }),
      );
    if (section === "releases" && !row.upcoming_release && Date.parse(row.released_at) >= start)
      result.releases.push(
        Release.parse({
          source,
          tag: row.tag_name,
          name: row.name || row.tag_name,
          published_at: row.released_at,
          url: row._links.self,
        }),
      );
    if (section === "pipelines" && ["success", "failed", "canceled"].includes(row.status)) {
      if (!Number.isSafeInteger(row.id)) throw new Error("Invalid pipeline ID");
      const detail = (await (await this.get(`pipelines/${row.id}`)).json()) as Row;
      if (Date.parse(detail.finished_at) >= start)
        result.pipeline_runs.push(
          PipelineRun.parse({
            source,
            pipeline_name: row.name || row.ref,
            result: row.status === "success" ? "succeeded" : row.status,
            finish_time: detail.finished_at,
            url,
          }),
        );
    }
  }
}
