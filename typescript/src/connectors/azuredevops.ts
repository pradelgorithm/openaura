/** Azure DevOps REST connector — work items, PRs, pipelines, sprint snapshot. */
import type { AzureDevOpsConfig, SignalSet as SignalSetType } from "../models.js";
import { SignalSet } from "../models.js";
import {
  ConnectorError,
  fetchSafely,
  href,
  httpRequest,
  isHttpError,
  requireHttps,
} from "./base.js";

const API_VERSION = "7.1";
const completedStates = new Set(["Done", "Closed", "Resolved"]);
const completedWiql = [...completedStates].map((state) => `'${state}'`).join(", ");
const PIPELINE_RESULTS = new Set([
  "succeeded",
  "failed",
  "canceled",
  "partiallySucceeded",
  "unknown",
]);
// biome-ignore lint/suspicious/noExplicitAny: raw API JSON, validated by SignalSet.parse at the end
type Json = Record<string, any>;

export class AzureDevOpsConnector {
  readonly source = "azuredevops" as const;
  private readonly baseUrl: string;

  constructor(
    private readonly config: AzureDevOpsConfig,
    private readonly org: string,
    private readonly project: string,
    private readonly token: string,
  ) {
    this.baseUrl = requireHttps(`https://dev.azure.com/${org}/${project}`);
  }

  static fromConfig(
    config: AzureDevOpsConfig,
    env: Record<string, string | undefined>,
  ): AzureDevOpsConnector {
    const values = [config.org_env, config.project_env, config.token_env].map(
      (name) => [name, env[name]] as const,
    );
    const missing = values.filter(([, value]) => !value).map(([name]) => name);
    if (missing.length) {
      throw new ConnectorError(
        `missing env vars for Azure DevOps connector: ${missing.join(", ")}`,
      );
    }
    const [org, project, token] = values.map(([, value]) => value as string);
    return new AzureDevOpsConnector(config, org as string, project as string, token as string);
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Basic ${Buffer.from(`:${this.token}`).toString("base64")}`,
      Accept: "application/json",
      "User-Agent": "openaura",
    };
  }

  private async get(path: string, params: Record<string, string | number> = {}): Promise<Json> {
    const response = await httpRequest("GET", `${this.baseUrl}${path}`, {
      headers: this.headers(),
      params: { "api-version": API_VERSION, ...params },
    });
    return (await response.json()) as Json;
  }

  private async post(path: string, body: unknown): Promise<Json> {
    const response = await httpRequest("POST", `${this.baseUrl}${path}`, {
      headers: this.headers(),
      params: { "api-version": API_VERSION },
      body,
    });
    return (await response.json()) as Json;
  }

  private workItemUrl(id: number): string {
    return href(`https://dev.azure.com/${this.org}/${this.project}/_workitems/edit/${id}`);
  }

  async fetch(since: Date): Promise<SignalSetType> {
    const set: Json = {
      source: this.source,
      warnings: [],
      merged_prs: [],
      open_blockers: [],
      completed_work_items: [],
      pipeline_runs: [],
    };
    const sinceMs = since.getTime();
    const project = this.project.replaceAll("'", "''");

    // ── Completed work items via WIQL ────────────────────────────────────────
    const days = Math.max(1, Math.floor((Date.now() - sinceMs) / 86_400_000) || 1);
    const wiql = {
      query:
        "SELECT [System.Id], [System.Title], [System.WorkItemType], [System.AssignedTo], [Microsoft.VSTS.Common.StateChangeDate] " +
        `FROM WorkItems WHERE [System.TeamProject] = '${project}' ` +
        `AND [System.State] IN (${completedWiql}) ` +
        `AND [Microsoft.VSTS.Common.StateChangeDate] >= @Today-${days} ORDER BY [Microsoft.VSTS.Common.StateChangeDate] DESC`,
    };
    try {
      const { workItems: completed = [], asOf } = await this.post("/_apis/wit/wiql", wiql);
      if (completed.length > 200) set.warnings.push("closed: item limit reached");
      const ids = completed.slice(0, 200).map((w: Json) => w.id);
      if (ids.length) {
        const fields = [
          "System.State",
          "System.Id",
          "System.Title",
          "System.WorkItemType",
          "System.AssignedTo",
          "Microsoft.VSTS.Common.StateChangeDate",
        ];
        const batch = await this.post("/_apis/wit/workitemsbatch", { ids, fields, asOf });
        for (const wi of batch.value ?? []) {
          const f = wi.fields ?? {};
          if (!completedStates.has(f["System.State"])) {
            const warning = "closed: unconfirmed completion state";
            if (!set.warnings.includes(warning)) set.warnings.push(warning);
            continue;
          }
          const changed = f["Microsoft.VSTS.Common.StateChangeDate"];
          if (!changed) {
            const warning = "closed: missing state change date";
            if (!set.warnings.includes(warning)) set.warnings.push(warning);
            continue;
          }
          if (Date.parse(changed) < sinceMs) continue;
          const assigned = f["System.AssignedTo"];
          set.completed_work_items.push({
            id: Number(f["System.Id"]),
            title: f["System.Title"] ?? "",
            type: f["System.WorkItemType"] ?? "WorkItem",
            completed_date: changed,
            assigned_to:
              (typeof assigned === "object" && assigned !== null
                ? assigned.displayName
                : assigned) ?? null,
            url: this.workItemUrl(Number(f["System.Id"])),
          });
        }
      }
    } catch (err) {
      if (!isHttpError(err)) throw err;
      set.error_message = `wiql: ${(err as Error).message}`;
      return SignalSet.parse(set);
    }

    // ── Blocked items (optional: a failure here does not degrade the set) ────
    const blockedWiql = {
      query:
        "SELECT [System.Id], [System.Title], [System.CreatedDate] " +
        `FROM WorkItems WHERE [System.TeamProject] = '${project}' ` +
        `AND [System.Tags] CONTAINS 'Blocked' AND [System.State] NOT IN (${completedWiql})`,
    };
    await optional(
      () => set.warnings.push("opened: unavailable"),
      async () => {
        const { workItems: blocked = [], asOf } = await this.post("/_apis/wit/wiql", blockedWiql);
        if (blocked.length > 100) set.warnings.push("opened: item limit reached");
        const ids = blocked.slice(0, 100).map((w: Json) => w.id);
        if (!ids.length) return;
        const batch = await this.post("/_apis/wit/workitemsbatch", {
          ids,
          asOf,
          fields: ["System.Id", "System.Title", "System.CreatedDate", "System.State"],
        });
        for (const wi of batch.value ?? []) {
          const f = wi.fields ?? {};
          const state = f["System.State"];
          if (typeof state !== "string" || !state.trim()) {
            const warning = "opened: missing work item state";
            if (!set.warnings.includes(warning)) set.warnings.push(warning);
            continue;
          }
          if (completedStates.has(state)) continue;
          const created = f["System.CreatedDate"];
          if (!created) continue;
          set.open_blockers.push({
            title: f["System.Title"] ?? "",
            url: this.workItemUrl(Number(f["System.Id"])),
            created_at: created,
            age_days: Math.floor((Date.now() - Date.parse(created)) / 86_400_000),
            label_or_tag: "Blocked",
            source: this.source,
          });
        }
      },
    );

    // ── Completed PRs across configured repos ────────────────────────────────
    for (const repo of this.config.repos) {
      await optional(
        () => set.warnings.push("merged: unavailable"),
        async () => {
          const prs = await this.get(`/_apis/git/repositories/${repo}/pullrequests`, {
            "searchCriteria.status": "completed",
            "searchCriteria.queryTimeRangeType": "closed",
            "searchCriteria.minTime": since.toISOString(),
            $top: 101,
          });
          const requests = prs.value ?? [];
          if (requests.length > 100) set.warnings.push("merged: item limit reached");
          for (const pr of requests.slice(0, 100)) {
            if (!pr.closedDate || Date.parse(pr.closedDate) < sinceMs) continue;
            set.merged_prs.push({
              title: pr.title ?? "",
              author: pr.createdBy?.displayName ?? "unknown",
              merged_at: pr.closedDate,
              created_at: pr.creationDate ?? null,
              url: href(
                `https://dev.azure.com/${this.org}/${this.project}/_git/${repo}/pullrequest/${pr.pullRequestId}`,
              ),
              labels: (pr.labels ?? []).map((l: Json) => l.name ?? ""),
              source: this.source,
            });
          }
        },
      );
    }

    // ── Current iteration (sprint snapshot) ──────────────────────────────────
    const team = this.config.team ? `/${this.config.team}` : "";
    await optional(null, async () => {
      const current = (
        await this.get(`${team}/_apis/work/teamsettings/iterations`, { $timeframe: "current" })
      ).value?.[0];
      if (!current) return;
      const items = await this.get(
        `${team}/_apis/work/teamsettings/iterations/${current.id}/workitems`,
      );
      const committed = (items.workItemRelations ?? []).length;
      const completed = set.completed_work_items.filter(
        (wi: Json) => Date.parse(wi.completed_date) >= sinceMs,
      ).length;
      set.sprint_snapshot = {
        sprint_name: current.name ?? "current",
        committed_count: committed,
        completed_count: completed,
        remaining_count: Math.max(0, committed - completed),
        end_date: current.attributes?.finishDate ?? null,
      };
    });

    // ── Pipeline runs ────────────────────────────────────────────────────────
    await optional(null, async () => {
      for (const pipeline of (await this.get("/_apis/pipelines", { $top: 50 })).value ?? []) {
        const runs = await this.get(`/_apis/pipelines/${pipeline.id}/runs`, { $top: 20 });
        for (const run of runs.value ?? []) {
          if (!run.finishedDate || Date.parse(run.finishedDate) < sinceMs) continue;
          const result = run.result || "unknown";
          set.pipeline_runs.push({
            pipeline_name: pipeline.name ?? `pipeline-${pipeline.id}`,
            result: PIPELINE_RESULTS.has(result) ? result : "unknown",
            finish_time: run.finishedDate,
            url: href(
              run._links?.web?.href ||
                `https://dev.azure.com/${this.org}/${this.project}/_build/results?buildId=${run.id}`,
            ),
          });
        }
      }
    });

    return SignalSet.parse(set);
  }

  fetchSafely(since: Date): Promise<SignalSetType> {
    return fetchSafely(this.source, () => this.fetch(since));
  }
}

/** Run an optional section: HTTP failures are skipped, anything else still fails the connector. */
async function optional(
  onFailure: (() => void) | null,
  section: () => Promise<void>,
): Promise<void> {
  try {
    await section();
  } catch (err) {
    if (!isHttpError(err)) throw err;
    onFailure?.();
  }
}
