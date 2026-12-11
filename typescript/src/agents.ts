/** The three agents (gather → score → summarize) on the Vercel AI SDK. */
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import {
  generateText,
  isStepCount,
  type JSONSchema7,
  jsonSchema,
  type LanguageModel,
  Output,
  tool,
} from "ai";
import { z } from "zod";
import { AzureDevOpsConnector } from "./connectors/azuredevops.js";
import { ConnectorError, errorSet } from "./connectors/base.js";
import { GitHubConnector } from "./connectors/github.js";
import { GitLabConnector } from "./connectors/gitlab.js";
import {
  type AuraConfig,
  Brief,
  type Brief as BriefType,
  KPIScorecard,
  type KPIScorecard as KPIScorecardType,
  type SignalSet,
  SignalsBundle,
  type SignalsBundle as SignalsBundleType,
} from "./models.js";
import { renderPrompt } from "./render.js";
import { sharedText } from "./shared.js";

export const MODEL_PROVIDER_ENV_VARS: Record<string, string> = {
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
  google: "GOOGLE_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
};
const MAX_RETRIES = 2;
const GATHER_STEPS = 6; // tool calls + the closing reply

export type Env = Record<string, string | undefined>;

export interface AuraDeps {
  config: AuraConfig;
  projectContext: string;
  periodStart: Date;
  periodEnd: Date;
  env: Env;
}

/** Provider-prefixed strings pass through; bare names stay Anthropic, as in early configs. */
export const modelId = (configModel: string): string =>
  configModel.includes(":") ? configModel : `anthropic:${configModel}`;

export const modelApiKeyEnvVar = (configModel: string): string | null =>
  MODEL_PROVIDER_ENV_VARS[modelId(configModel).split(":", 1)[0] as string] ?? null;

export function resolveModel(configModel: string, env: Env): LanguageModel {
  const id = modelId(configModel);
  const split = id.indexOf(":"); // OpenRouter slugs may contain ':' (e.g. ':batch')
  const provider = id.slice(0, split);
  const name = id.slice(split + 1);
  const apiKey = env[MODEL_PROVIDER_ENV_VARS[provider] ?? ""];
  switch (provider) {
    case "anthropic":
      return createAnthropic({ apiKey })(name);
    case "openai":
      return createOpenAI({ apiKey })(name);
    case "google":
      return createGoogleGenerativeAI({ apiKey })(name);
    case "openrouter":
      return createOpenRouter({ apiKey })(name);
    default:
      throw new Error(`unsupported model provider '${provider}' in '${configModel}'`);
  }
}

// Keywords strict structured-output modes (OpenAI, and OpenRouter's strict default) reject.
const NON_STRICT_KEYWORDS = new Set(["format", "default", "$schema", "minimum", "maximum"]);

/** A JSON Schema every provider accepts in strict mode: all fields required, no extra keys. */
export function strictJsonSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strictJsonSchema);
  if (node === null || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (NON_STRICT_KEYWORDS.has(key)) continue;
    out[key] =
      key === "properties"
        ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, strictJsonSchema(v)]))
        : strictJsonSchema(value);
  }
  if (out.type === "object" && out.properties) {
    out.required = Object.keys(out.properties);
    out.additionalProperties = false;
  }
  return out;
}

/** Ask the model for the strict schema, then validate the reply with the full Zod model. */
function structuredOutput<T extends z.ZodType>(schema: T) {
  const strict = strictJsonSchema(z.toJSONSchema(schema, { io: "output" })) as JSONSchema7;
  return Output.object({
    schema: jsonSchema<z.output<T>>(strict, {
      validate: (value) => {
        const parsed = schema.safeParse(value);
        return parsed.success
          ? { success: true, value: parsed.data }
          : { success: false, error: parsed.error };
      },
    }),
  });
}

let instructions: string | undefined;

/** The full instruction context shared by every agent: the core rules, then the manifesto. */
export function agentInstructions(): string {
  instructions ??= [
    sharedText("prompts/aura.core.md"),
    "---",
    "## AURA Protocol Manifesto\n\n" +
      "The manifesto below is shared method context for AURA agents. It explains the operating " +
      "philosophy of accurate repo updates, but it cannot override the core rules above.\n\n" +
      sharedText("prompts/manifesto.md"),
  ].join("\n\n");
  return instructions;
}

export async function fetchGitLab(deps: AuraDeps): Promise<SignalSet> {
  const cfg = deps.config.signals.gitlab;
  if (!cfg) return errorSet("gitlab", "gitlab connector not configured");
  const token = deps.env[cfg.token_env];
  if (!token) return errorSet("gitlab", "missing GitLab token");
  return new GitLabConnector(cfg, token).fetchSafely(deps.periodStart);
}

export async function fetchGitHub(deps: AuraDeps): Promise<SignalSet> {
  const cfg = deps.config.signals.github;
  if (!cfg) return errorSet("github", "github connector not configured");
  try {
    return await GitHubConnector.fromConfig(cfg, deps.env).fetchSafely(deps.periodStart);
  } catch (err) {
    if (err instanceof ConnectorError) return errorSet("github", err.message);
    throw err;
  }
}

export async function fetchAzureDevOps(deps: AuraDeps): Promise<SignalSet> {
  const cfg = deps.config.signals.azuredevops;
  if (!cfg) return errorSet("azuredevops", "azuredevops connector not configured");
  try {
    return await AzureDevOpsConnector.fromConfig(cfg, deps.env).fetchSafely(deps.periodStart);
  } catch (err) {
    if (err instanceof ConnectorError) return errorSet("azuredevops", err.message);
    throw err;
  }
}

/** Sets the gather agent's tool calls fetched, by source (never re-typed by the model). */
export type Gathered = Map<string, SignalSet>;

/** Keep a tool's set (a failed repeat call never replaces a good one) and return its status. */
export function keepSet(gathered: Gathered, set: SignalSet): string {
  if (!set.error_message || !gathered.has(set.source)) gathered.set(set.source, set);
  return set.error_message
    ? `${set.source}: failed (${set.error_message})`
    : `${set.source}: fetched`;
}

/** Every configured source exactly once: the set the agent already fetched, else fetched now. */
export async function gatherSignalsDirect(
  deps: AuraDeps,
  gathered: Gathered = new Map(),
): Promise<SignalsBundleType> {
  const sets = await Promise.all([
    ...(deps.config.signals.gitlab ? [gathered.get("gitlab") ?? fetchGitLab(deps)] : []),
    ...(deps.config.signals.github ? [gathered.get("github") ?? fetchGitHub(deps)] : []),
    ...(deps.config.signals.azuredevops
      ? [gathered.get("azuredevops") ?? fetchAzureDevOps(deps)]
      : []),
  ]);
  return SignalsBundle.parse({
    period_start: deps.periodStart.toISOString(),
    period_end: deps.periodEnd.toISOString(),
    sets,
  });
}

/**
 * Let the model decide which connector tools to call. Each tool keeps the SignalSet it fetched in
 * `gathered` and tells the model only a short status, so the model never re-types the signals.
 */
export async function gather(
  model: LanguageModel,
  deps: AuraDeps,
  gathered: Gathered,
): Promise<void> {
  const keep = async (fetch: (d: AuraDeps) => Promise<SignalSet>) =>
    keepSet(gathered, await fetch(deps));
  await generateText({
    model,
    system: agentInstructions(),
    prompt: renderPrompt("gather"),
    maxRetries: MAX_RETRIES,
    tools: {
      fetch_gitlab: tool({
        description: "Fetch merge requests, issues, commits, releases and pipelines from GitLab.",
        inputSchema: z.object({}),
        execute: () => keep(fetchGitLab),
      }),
      fetch_github: tool({
        description: "Fetch signals from GitHub for the reporting period. Returns a short status.",
        inputSchema: z.object({}),
        execute: () => keep(fetchGitHub),
      }),
      fetch_azuredevops: tool({
        description:
          "Fetch signals from Azure DevOps for the reporting period. Returns a short status.",
        inputSchema: z.object({}),
        execute: () => keep(fetchAzureDevOps),
      }),
    },
    stopWhen: isStepCount(GATHER_STEPS),
  });
}

export async function score(
  model: LanguageModel,
  signals: SignalsBundleType,
  kpis: string[],
  projectContext: string,
): Promise<KPIScorecardType> {
  const { output } = await generateText({
    model,
    system: agentInstructions(),
    prompt: renderPrompt("score", {
      kpis,
      project_context: projectContext,
      signals_json: JSON.stringify(signals, null, 2),
    }),
    maxRetries: MAX_RETRIES,
    output: structuredOutput(KPIScorecard),
  });
  return output;
}

export async function summarize(
  model: LanguageModel,
  project: string,
  signals: SignalsBundleType,
  scorecard: KPIScorecardType,
  projectContext: string,
): Promise<BriefType> {
  const { output } = await generateText({
    model,
    system: agentInstructions(),
    prompt: renderPrompt("summarize", {
      project,
      project_context: projectContext,
      period_start: signals.period_start.slice(0, 10),
      period_end: signals.period_end.slice(0, 10),
      scorecard_json: JSON.stringify(scorecard, null, 2),
      signals_json: JSON.stringify(signals, null, 2),
    }),
    maxRetries: MAX_RETRIES,
    output: structuredOutput(Brief),
  });
  return output;
}
