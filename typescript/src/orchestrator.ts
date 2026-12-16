/** Orchestrator — wires gatherer → scorer → summarizer into a Brief. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { LanguageModel } from "ai";
import {
  type AuraDeps,
  type Env,
  type Gathered,
  gather,
  gatherSignalsDirect,
  resolveModel,
  score,
  summarize,
} from "./agents.js";
import { annotate, previousWeek, scopeId } from "./history.js";
import { activityCounts, measure } from "./metrics.js";
import {
  type AuraConfig,
  allFailed,
  Brief,
  type SignalsBundle,
  type Trigger,
  warnings,
} from "./models.js";

export const DEFAULT_LOOKBACK_DAYS = 7;
export const ON_MERGE_FALLBACK_HOURS = 24;
const DAY_MS = 86_400_000;

export class AuraRunError extends Error {
  constructor(
    readonly kind: "config" | "all_connectors_failed" | "agent",
    message: string,
  ) {
    super(message);
  }
}

/** Return [periodStart, periodEnd] for the given trigger. */
export function computeWindow(
  trigger: Trigger,
  cwd: string,
  folder = "aura-docs",
  now = new Date(),
): [Date, Date] {
  if (trigger === "on-merge") {
    const anchor = lastBriefAnchor(join(cwd, folder));
    return [anchor ?? new Date(now.getTime() - ON_MERGE_FALLBACK_HOURS * 3_600_000), now];
  }
  return [new Date(now.getTime() - DEFAULT_LOOKBACK_DAYS * DAY_MS), now];
}

/** Start of the newest brief's date, read from its `YYYY-MM-DD-<slug>-brief.md` name. */
function lastBriefAnchor(briefs: string): Date | null {
  if (!existsSync(briefs)) return null;
  const dates = readdirSync(briefs)
    .filter((name) => name.endsWith("-brief.md"))
    .map((name) => name.slice(0, 10))
    .filter(
      (d) =>
        /^\d{4}-\d{2}-\d{2}$/.test(d) &&
        Number.isFinite(Date.parse(d)) &&
        new Date(`${d}T00:00:00Z`).toISOString().startsWith(d),
    )
    .sort();
  const newest = dates.at(-1);
  return newest ? new Date(`${newest}T00:00:00Z`) : null;
}

export interface RunOptions {
  env?: Env;
  useAgentGatherer?: boolean;
  /** A concrete model (tests); otherwise `config.model` is resolved. */
  model?: LanguageModel;
}

/** End-to-end pipeline. Throws AuraRunError on unrecoverable failures. */
export async function runAura(
  config: AuraConfig,
  trigger: Trigger,
  cwd: string,
  { env = process.env, useAgentGatherer = true, model }: RunOptions = {},
): Promise<Brief> {
  const [periodStart, periodEnd] = computeWindow(trigger, cwd, config.output.folder);
  const contextPath = join(cwd, "aura.md");
  const projectContext = existsSync(contextPath) ? readFileSync(contextPath, "utf8") : "";
  const deps: AuraDeps = { config, projectContext, periodStart, periodEnd, env };
  const llm = model ?? resolveModel(config.model, env);

  const signals = await runGatherer(llm, deps, useAgentGatherer);
  if (allFailed(signals)) {
    throw new AuraRunError(
      "all_connectors_failed",
      "every configured connector returned empty or errored — no signals to summarize",
    );
  }

  const inferred = await score(
    llm,
    signals,
    [...config.kpis, ...config.custom_kpis],
    projectContext,
  ).catch((err: Error) => {
    throw new AuraRunError("agent", `scorer failed: ${err.message}`);
  });
  const scope = scopeId(config, env);
  const prior = trigger === "on-merge" ? null : previousWeek(cwd, config, periodEnd, scope);
  const scorecard = measure(config, signals, inferred, prior?.values ?? {});
  const brief = await summarize(llm, config.project, signals, scorecard, projectContext).catch(
    (err: Error) => {
      throw new AuraRunError("agent", `summarizer failed: ${err.message}`);
    },
  );

  const result = Brief.parse({
    ...brief,
    connector_warnings: warnings(signals),
    confidence: scorecard.overall_confidence,
    period_start: periodStart.toISOString().slice(0, 10),
    period_end: periodEnd.toISOString().slice(0, 10),
    generated_at: new Date().toISOString(),
    project: config.project,
    kpi_scorecard: scorecard,
  });
  // Keep private telemetry metadata out of dry-run JSON, like the weekly snapshot.
  Object.defineProperty(result, "activity", { value: activityCounts(signals) });
  if (trigger !== "on-merge") annotate(result, signals, scope, prior);
  return result;
}

async function runGatherer(
  model: LanguageModel,
  deps: AuraDeps,
  useAgent: boolean,
): Promise<SignalsBundle> {
  const gathered: Gathered = new Map();
  if (useAgent) {
    try {
      await gather(model, deps, gathered);
    } catch (err) {
      console.warn(
        `agent gatherer failed, fetching the remaining sources directly: ${(err as Error).message}`,
      );
    }
  }
  return gatherSignalsDirect(deps, gathered);
}
