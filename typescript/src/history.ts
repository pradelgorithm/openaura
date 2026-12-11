import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import type { Env } from "./agents.js";
import { blockers, builtins } from "./metrics.js";
import type { AuraConfig, Brief, SignalsBundle } from "./models.js";
import { briefFilename } from "./render.js";

const prefix = "<!-- aura-week-v1:";
const Snapshot = z.object({
  scope: z.string(),
  end: z.string(),
  values: z.record(z.string(), z.number().min(0).max(1e9)),
  blockers: z.array(z.string()).max(500),
  decisions: z.array(z.string()).max(500),
});
type Snapshot = z.infer<typeof Snapshot>;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export function scopeId(cfg: AuraConfig, env: Env) {
  const { github: g, gitlab: lab, azuredevops: a } = cfg.signals;
  return digest(
    JSON.stringify([
      cfg.project,
      g?.repo,
      g?.default_branch,
      lab?.project,
      a ? [env[a.org_env], env[a.project_env], a.team, [...a.repos].sort()] : null,
    ]),
  );
}

/** Only bounded numeric data and hashes cross the weekly report boundary. */
export function previousWeek(
  cwd: string,
  cfg: AuraConfig,
  end: Date,
  scope: string,
): Snapshot | null {
  const before = new Date(end.getTime() - 7 * 86400000).toISOString().slice(0, 10);
  const folder = resolve(cwd, cfg.output.folder);
  const path = join(folder, briefFilename({ project: cfg.project, period_end: before }));
  try {
    const stat = lstatSync(path);
    if (
      !stat.isFile() ||
      stat.size > 2_000_000 ||
      realpathSync(folder) !== resolve(realpathSync(cwd), cfg.output.folder)
    )
      return null;
    const marker = readFileSync(path, "utf8").trimEnd().split("\n").at(-1);
    if (!marker?.startsWith(prefix) || !marker.endsWith(" -->")) return null;
    const prior = Snapshot.parse(JSON.parse(marker.slice(prefix.length, -4)));
    return prior.scope === scope && prior.end === before ? prior : null;
  } catch {
    return null;
  }
}

export function annotate(
  brief: Brief,
  bundle: SignalsBundle,
  scope: string,
  prior: Snapshot | null,
) {
  const open = new Map([...blockers(bundle)].map(([url, title]) => [digest(url), title]));
  const decisions = new Map(
    brief.decisions_needed.filter((d) => d.trim()).map((d) => [digest(d.trim().toLowerCase()), d]),
  );
  if (prior) {
    for (const [key, title] of open)
      if (prior.blockers.includes(key))
        brief.findings.push(`Still blocked from last week — ${title}`);
    for (const [key, d] of decisions)
      if (prior.decisions.includes(key))
        brief.findings.push(`Decision repeated from last week — ${d}`);
  }
  const values: Record<string, number> = {};
  for (const s of brief.kpi_scorecard.scores)
    if (builtins.has(s.name) && typeof s.value === "number") values[s.name] = s.value;
  // Keep private render metadata out of dry-run JSON and model output.
  Object.defineProperty(brief, "weeklySnapshot", {
    value: JSON.stringify({
      scope,
      end: brief.period_end,
      values,
      blockers: [...open.keys()].slice(0, 500),
      decisions: [...decisions.keys()].slice(0, 500),
    }),
  });
}
