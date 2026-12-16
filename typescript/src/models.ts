/** Zod mirrors of the Pydantic models; shared/schemas/*.schema.json is the reference. */
import { z } from "zod";

const url = z.httpUrl();
// Datetimes stay ISO strings end to end, so every schema is plain JSON for the model APIs.
const datetime = z.iso.datetime({ offset: true });
const date = z.iso.date();
const strings = () => z.array(z.string()).default([]);

export const SourceName = z.enum(["github", "azuredevops", "gitlab"]);
export type SourceName = z.infer<typeof SourceName>;
export const Confidence = z.enum(["high", "medium", "low"]);
export const Trend = z.enum(["up", "down", "flat", "baseline", "no_signal"]);

// ── Signals ─────────────────────────────────────────────────────────────────
export const MergedPR = z.object({
  title: z.string(),
  author: z.string(),
  created_at: datetime.nullable().default(null),
  merged_at: datetime,
  url,
  labels: strings(),
  source: SourceName,
});
export const ClosedIssue = z.object({
  title: z.string(),
  labels: strings(),
  closed_at: datetime,
  url,
  assignee: z.string().nullable().default(null),
  source: SourceName,
});
export const Commit = z.object({
  sha: z.string(),
  message: z.string(),
  author: z.string(),
  timestamp: datetime,
  url,
  source: SourceName,
});
export const OpenBlocker = z.object({
  title: z.string(),
  url,
  created_at: datetime,
  age_days: z.int(),
  label_or_tag: z.string(),
  source: SourceName,
});
export const Release = z.object({
  tag: z.string(),
  name: z.string(),
  published_at: datetime,
  url,
  source: SourceName,
});
export const CompletedWorkItem = z.object({
  id: z.int(),
  title: z.string(),
  type: z.string(),
  completed_date: datetime,
  assigned_to: z.string().nullable(),
  url,
  source: SourceName.default("azuredevops"),
});
export const PipelineRun = z.object({
  pipeline_name: z.string(),
  result: z.enum(["succeeded", "failed", "canceled", "partiallySucceeded", "unknown"]),
  finish_time: datetime,
  url,
  source: SourceName.default("azuredevops"),
});
export const SprintSnapshot = z.object({
  sprint_name: z.string(),
  committed_count: z.int(),
  completed_count: z.int(),
  remaining_count: z.int(),
  end_date: datetime.nullable(),
  source: SourceName.default("azuredevops"),
});
export const SignalSet = z.object({
  source: SourceName,
  fetched_at: datetime.default(() => new Date().toISOString()),
  error_message: z.string().nullable().default(null),
  warnings: strings(),
  merged_prs: z.array(MergedPR).default([]),
  closed_issues: z.array(ClosedIssue).default([]),
  commits: z.array(Commit).default([]),
  open_blockers: z.array(OpenBlocker).default([]),
  releases: z.array(Release).default([]),
  completed_work_items: z.array(CompletedWorkItem).default([]),
  pipeline_runs: z.array(PipelineRun).default([]),
  sprint_snapshot: SprintSnapshot.nullable().default(null),
});
export type SignalSet = z.infer<typeof SignalSet>;
export const SignalsBundle = z.object({
  period_start: datetime,
  period_end: datetime,
  sets: z.array(SignalSet).default([]),
});
export type SignalsBundle = z.infer<typeof SignalsBundle>;

export const isEmpty = (s: SignalSet): boolean =>
  !(
    s.merged_prs.length ||
    s.closed_issues.length ||
    s.commits.length ||
    s.open_blockers.length ||
    s.releases.length ||
    s.completed_work_items.length ||
    s.pipeline_runs.length ||
    s.sprint_snapshot
  );
export const warnings = (b: SignalsBundle): string[] =>
  b.sets.flatMap((s) =>
    [s.error_message, ...s.warnings].filter(Boolean).map((msg) => `${s.source}: ${msg}`),
  );
export const allFailed = (b: SignalsBundle): boolean =>
  b.sets.length > 0 && b.sets.every((s) => s.error_message !== null || isEmpty(s));

// ── KPIs and the brief ──────────────────────────────────────────────────────
const kpiValue = z.union([z.number(), z.string(), z.null()]);
export const KPIScore = z.object({
  name: z.string(),
  value: kpiValue.describe("Current measured value, or null if no signal."),
  target: kpiValue.default(null).describe("Target from aura.md if defined."),
  trend: Trend.default("no_signal"),
  confidence: Confidence,
  evidence_refs: strings().describe("URLs or signal IDs supporting this score."),
  note: z
    .string()
    .nullable()
    .default(null)
    .describe("Short qualitative note — why trend/value, or 'no_signal' reason."),
});
export const KPIScorecard = z.object({ scores: z.array(KPIScore), overall_confidence: Confidence });
export type KPIScorecard = z.infer<typeof KPIScorecard>;

export const EvidenceLink = z.object({ label: z.string(), url, source: z.string() });
export const RiskItem = z.object({
  title: z.string(),
  description: z.string(),
  severity: z.enum(["low", "medium", "high"]),
  evidence: z.array(EvidenceLink).default([]),
});
export const Brief = z.object({
  project: z.string(),
  period_start: date,
  period_end: date,
  generated_at: datetime,
  executive_summary: z.string(),
  sprint_activity: z.string(),
  kpi_scorecard: KPIScorecard,
  findings: strings(),
  risks_and_blockers: z.array(RiskItem).default([]),
  decisions_needed: strings(),
  next_focus: strings(),
  evidence: z.array(EvidenceLink).default([]),
  confidence: Confidence.default("medium"),
  connector_warnings: strings(),
});
export type Brief = z.infer<typeof Brief> & {
  weeklySnapshot?: string;
  /** Enhanced telemetry counts; private like `weeklySnapshot`. */
  activity?: Record<string, unknown>;
};

// ── Config (aura.config.yml) ────────────────────────────────────────────────
export const GitHubConfig = z.object({
  repo: z
    .string()
    .describe("Owner/repo slug, e.g. 'openaura/openaura'.")
    .refine((v) => {
      const parts = v.split("/");
      return parts.length === 2 && parts.every(Boolean);
    }, "repo must be of the form 'owner/name'"),
  token_env: z.string().default("GITHUB_TOKEN"),
  default_branch: z.string().default("main"),
});
export type GitHubConfig = z.infer<typeof GitHubConfig>;
export const AzureDevOpsConfig = z.object({
  org_env: z.string().default("AZURE_DEVOPS_ORG"),
  project_env: z.string().default("AZURE_DEVOPS_PROJECT"),
  token_env: z.string().default("AZURE_DEVOPS_TOKEN"),
  team: z.string().nullable().default(null),
  repos: strings(),
});
export type AzureDevOpsConfig = z.infer<typeof AzureDevOpsConfig>;
export const GitLabConfig = z.object({
  project: z
    .string()
    .regex(/^(?:[1-9][0-9]*|[A-Za-z0-9_-][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9_-][A-Za-z0-9_.-]*)+)$/),
  token_env: z.string().default("GITLAB_TOKEN"),
});
export type GitLabConfig = z.infer<typeof GitLabConfig>;
export const SignalsConfig = z
  .object({
    gitlab: GitLabConfig.nullable().default(null),
    github: GitHubConfig.nullable().default(null),
    azuredevops: AzureDevOpsConfig.nullable().default(null),
  })
  .refine(
    (s) => s.github !== null || s.azuredevops !== null || s.gitlab !== null,
    "signals must enable at least one of: github, azuredevops, gitlab",
  );
/** What a project chooses to say about itself: fixed choices, sent only with enhanced telemetry. */
export const TelemetryProfile = z.object({
  region: z
    .enum(["north-america", "latin-america", "europe", "africa", "asia", "oceania"])
    .nullable()
    .default(null),
  sector: z
    .enum(["software", "finance", "health", "education", "public", "other"])
    .nullable()
    .default(null),
  team_size: z.enum(["1-5", "6-20", "21-100", "101+"]).nullable().default(null),
  way_of_working: z.enum(["scrum", "kanban", "other"]).nullable().default(null),
});
export const Trigger = z.enum(["weekly", "on-merge", "both"]);
export type Trigger = z.infer<typeof Trigger>;
export const AuraConfig = z.object({
  project: z.string(),
  trigger: Trigger.default("weekly"),
  schedule: z.string().default("friday-5pm"),
  model: z
    .string()
    .default("anthropic:claude-sonnet-5-5")
    .describe(
      "Model as 'provider:name', e.g. 'anthropic:claude-sonnet-5-5', 'openai:gpt-6.2-sol' or 'google:gemini-4-neon'. Bare names default to Anthropic.",
    ),
  signals: SignalsConfig,
  kpis: z.array(z.string()).default(["throughput", "cycle_time", "blockers", "bug_count"]),
  custom_kpis: strings(),
  output: z
    .object({
      folder: z
        .string()
        .default("aura-docs")
        .refine(
          (v) => v.length > 0 && !v.startsWith("/") && !v.split("/").includes(".."),
          "folder must be a non-empty relative path without '..'",
        ),
    })
    .default({ folder: "aura-docs" }),
  telemetry: z
    .boolean()
    .default(true)
    .describe("Send one pseudonymous usage event per run (no brief content); see the wiki."),
  telemetry_enhanced: z
    .boolean()
    .default(true)
    .describe(
      "Add activity counts, the brief's shape and telemetry_profile to the usage event (never titles, names or URLs); see the wiki.",
    ),
  telemetry_profile: TelemetryProfile.default({
    region: null,
    sector: null,
    team_size: null,
    way_of_working: null,
  }).describe("Optional fixed-choice description of the team, sent with enhanced telemetry."),
});
export type AuraConfig = z.infer<typeof AuraConfig>;
