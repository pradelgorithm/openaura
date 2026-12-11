/**
 * Pseudonymous usage telemetry: one event per `aura run`, never brief content.
 * Every field and the opt-out: https://github.com/pradelgorithm/openaura/wiki/Telemetry
 */
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { type Env, modelId } from "./agents.js";
import type { AuraConfig } from "./models.js";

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

const VERSION: string = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
).version;

export function enabled(config: AuraConfig, env: Env): boolean {
  if (!["", "0", "false"].includes((env.DO_NOT_TRACK ?? "").trim().toLowerCase())) return false;
  if (["0", "false", "off", "no"].includes((env.AURA_TELEMETRY ?? "").trim().toLowerCase()))
    return false;
  return config.telemetry;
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

/** Send the event (PostHog capture v1). Never throws; gives up after 2 seconds. */
export async function send(config: AuraConfig, run: RunFacts): Promise<void> {
  const now = new Date().toISOString();
  const event = {
    event: "aura_run",
    uuid: randomUUID(),
    distinct_id: distinctId(config),
    timestamp: now,
    options: { process_person_profile: false },
    properties: {
      ...properties(config, run),
      version: VERSION,
      runtime: "node",
      runtime_version: process.versions.node,
      os: process.platform,
    },
  };
  try {
    await fetch(`${HOST}/i/v1/analytics/events`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json",
        "User-Agent": `openaura/${VERSION}`,
        "PostHog-Sdk-Info": `openaura-node/${VERSION}`,
        "PostHog-Request-Id": randomUUID(),
        "PostHog-Attempt": "1",
        "PostHog-Request-Timestamp": now,
      },
      body: JSON.stringify({ created_at: now, batch: [event] }),
      signal: AbortSignal.timeout(2_000),
    });
  } catch {
    // telemetry must never affect a run
  }
}
