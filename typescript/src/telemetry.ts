/**
 * Pseudonymous usage telemetry: one event per `aura run` or `aura feedback`, never brief content.
 * Every field and the opt-out: https://github.com/pradelgorithm/openaura/wiki/Telemetry
 */
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { type Env, modelId } from "./agents.js";
import type { AuraConfig, Brief } from "./models.js";

export const HOST = "https://eu.i.posthog.com";
// Each provider's public model families (OpenRouter: its public vendor/model catalog slugs). Anything
// else, such as fine-tunes ("ft:…:org:…"), deployment names, URLs or typos, is sent as "custom".
const PUBLIC_MODELS: Record<string, RegExp> = {
  anthropic: /^claude-(?:opus|sonnet|haiku|fable|\d)[a-z0-9.-]*$/,
  openai: /^(?:gpt-\d|o\d|chatgpt-)[a-z0-9.-]*$/,
  google: /^(?:gemini|gemma)-\d[a-z0-9.-]*$/,
  openrouter: /^[a-z0-9-]+\/[a-z0-9._-]+(?::[a-z]+)?$/,
};
const TOKEN = "phc_ph3UvkGzDY249n5XSVFJ6kTSQhK6G84QDed7H2gqpH7c"; // public, write-only project token
export const NOTICE =
  "OpenAURA sends pseudonymous usage data (version, model, sources, exit code; never brief " +
  "content). Opt out with AURA_TELEMETRY=0: https://github.com/pradelgorithm/openaura/wiki/Telemetry";
export const NOTICE_ENHANCED =
  "OpenAURA sends pseudonymous usage data: version, model, sources, exit code, plus enhanced " +
  "data (counts of commits, merged PRs, closed issues, completed work items, releases and " +
  "degraded sources; a contributor band; the brief's section counts and confidence; and the " +
  "team profile you declared). Never brief content, names or URLs. Basic only: " +
  "AURA_TELEMETRY_ENHANCED=0. Off: AURA_TELEMETRY=0. " +
  "https://github.com/pradelgorithm/openaura/wiki/Telemetry";
export const FEEDBACK_SENT = "Sent the event above, and nothing else, to OpenAURA's telemetry.";
export const FEEDBACK_UNCONFIRMED =
  "Could not confirm that the event above was received (network error, timeout or a rejected " +
  "request). To give this feedback anyway, share it with the maintainers.";
export const FEEDBACK_NOT_SENT =
  "Nothing was sent (--dry-run, or telemetry is off). " +
  "To give this feedback anyway, share the event above with the maintainers.";

const VERSION: string = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
).version;

export function enabled(config: AuraConfig, env: Env): boolean {
  if (!["", "0", "false"].includes((env.DO_NOT_TRACK ?? "").trim().toLowerCase())) return false;
  if (["0", "false", "off", "no"].includes((env.AURA_TELEMETRY ?? "").trim().toLowerCase()))
    return false;
  return config.telemetry;
}

/** Whether a run that produced a brief adds the enhanced fields. */
export function enhanced(config: AuraConfig, env: Env): boolean {
  if (
    ["0", "false", "off", "no"].includes((env.AURA_TELEMETRY_ENHANCED ?? "").trim().toLowerCase())
  )
    return false;
  return config.telemetry_enhanced;
}

/** What is printed before the pipeline starts: every kind of data this run may send. */
export const notice = (config: AuraConfig, env: Env): string =>
  enhanced(config, env) ? NOTICE_ENHANCED : NOTICE;

/**
 * The enhanced part of an `aura_run` event (`shared/cases/enhanced-telemetry`).
 * Counts and fixed choices only: never a title, an author, a URL or brief text.
 */
export function enhancedProperties(config: AuraConfig, brief: Brief): Record<string, unknown> {
  const profile = config.telemetry_profile;
  return {
    ...(brief.activity ?? {}),
    findings: brief.findings.length,
    risks: brief.risks_and_blockers.length,
    decisions: brief.decisions_needed.length,
    confidence: brief.confidence,
    profile_region: profile.region,
    profile_sector: profile.sector,
    profile_team_size: profile.team_size,
    profile_way_of_working: profile.way_of_working,
  };
}

/** Pseudonymous project ID: a hash of the GitHub repo slug, else of the project name. */
export function distinctId(config: AuraConfig): string {
  const key = config.signals.github ? config.signals.github.repo : config.project;
  return createHash("sha256").update(`openaura:${key}`).digest("hex").slice(0, 16);
}

function ci(env: Env): string {
  if (env.GITHUB_ACTIONS === "true") return "github-actions";
  if (env.TF_BUILD) return "azure-pipelines";
  if (env.GITLAB_CI) return "gitlab";
  return env.CI === "true" ? "other" : "none";
}

export interface RunFacts {
  trigger: string;
  dryRun: boolean;
  exitCode: number;
  env: Env;
}

/** The language-neutral part of the event (`shared/cases/telemetry`). */
export function properties(config: AuraConfig, run: RunFacts): Record<string, unknown> {
  const id = modelId(config.model);
  const split = id.indexOf(":");
  const provider = id.slice(0, split);
  const model = id.slice(split + 1);
  const pub = Object.hasOwn(PUBLIC_MODELS, provider) ? PUBLIC_MODELS[provider] : undefined;
  return {
    model_provider: pub ? provider : "other",
    model: pub && model.length <= 100 && pub.test(model) ? model : "custom",
    trigger: run.trigger,
    sources: (["azuredevops", "github", "gitlab"] as const).filter(
      (s) => config.signals[s] != null,
    ),
    kpi_count: config.kpis.length,
    custom_kpi_count: config.custom_kpis.length,
    dry_run: run.dryRun,
    exit_code: run.exitCode,
    ci: ci(run.env),
  };
}

export const REASONS = ["accurate", "actionable", "stale", "wrong", "missing", "too-long"];
export const READERS = ["human", "agent"];
export const ROLES = ["pm", "engineer", "manager", "executive"];

/**
 * The language-neutral part of an `aura_feedback` event (`shared/cases/feedback`).
 * Fixed choices only, so no text can leave the project; anything else throws.
 */
export function feedbackProperties(choices: {
  useful?: unknown;
  reason?: unknown;
  reader?: unknown;
  role?: unknown;
}): Record<string, unknown> {
  const { useful, reason = null, reader = "human", role = null } = choices;
  if (useful !== "yes" && useful !== "no") throw new Error("--useful must be yes or no");
  if (reason !== null && !REASONS.includes(reason as string))
    throw new Error(`--reason must be one of: ${REASONS.join(", ")}`);
  if (!READERS.includes(reader as string))
    throw new Error(`--reader must be one of: ${READERS.join(", ")}`);
  if (role !== null && !ROLES.includes(role as string))
    throw new Error(`--role must be one of: ${ROLES.join(", ")}`);
  return { useful: useful === "yes", reason, reader, role };
}

export interface TelemetryEvent {
  event: string;
  uuid: string;
  distinct_id: string;
  timestamp: string;
  options: { process_person_profile: false };
  properties: Record<string, unknown>;
}

/** The whole event as sent: `props` plus the version, runtime and OS. */
export function buildEvent(
  name: string,
  config: AuraConfig,
  props: Record<string, unknown>,
): TelemetryEvent {
  return {
    event: name,
    uuid: randomUUID(),
    distinct_id: distinctId(config),
    timestamp: new Date().toISOString(),
    options: { process_person_profile: false },
    properties: {
      ...props,
      version: VERSION,
      runtime: "node",
      runtime_version: process.versions.node,
      os: process.platform,
    },
  };
}

/**
 * Send the `aura_run` event. Never throws; gives up after 2 seconds. `brief` is the run's brief,
 * if it got that far: with enhanced telemetry on, its counts are added.
 */
export function send(config: AuraConfig, run: RunFacts, brief?: Brief): Promise<boolean> {
  const tiered =
    brief && enhanced(config, run.env)
      ? { ...enhancedProperties(config, brief), telemetry_tier: "enhanced" }
      : { telemetry_tier: "basic" };
  return deliver(buildEvent("aura_run", config, { ...properties(config, run), ...tiered }));
}

/**
 * Post one event (PostHog capture v1). Never throws; gives up after 2 seconds.
 * True only when the endpoint accepted it.
 */
export async function deliver(event: TelemetryEvent): Promise<boolean> {
  try {
    const response = await fetch(`${HOST}/i/v1/analytics/events`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json",
        "User-Agent": `openaura/${VERSION}`,
        "PostHog-Sdk-Info": `openaura-node/${VERSION}`,
        "PostHog-Request-Id": randomUUID(),
        "PostHog-Attempt": "1",
        "PostHog-Request-Timestamp": event.timestamp,
      },
      body: JSON.stringify({ created_at: event.timestamp, batch: [event] }),
      signal: AbortSignal.timeout(2_000),
    });
    return response.ok;
  } catch {
    return false; // telemetry must never affect a run
  }
}
