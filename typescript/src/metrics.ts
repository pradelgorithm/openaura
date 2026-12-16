import type { AuraConfig, KPIScorecard, SignalsBundle } from "./models.js";

export const builtins = new Set(["throughput", "cycle_time", "blockers", "bug_count"]);
export function blockers(bundle: SignalsBundle) {
  return new Map(
    bundle.sets
      .flatMap((s) => s.open_blockers)
      .filter((b) => ["blocked", "blocker"].includes(b.label_or_tag.toLowerCase()))
      .map((b) => [b.url, b.title]),
  );
}

export function measure(
  cfg: AuraConfig,
  bundle: SignalsBundle,
  model: KPIScorecard,
  previous: Record<string, number>,
): KPIScorecard {
  const { sets } = bundle;
  const start = Date.parse(bundle.period_start);
  const end = Date.parse(bundle.period_end);
  const inWindow = (instant: string) => {
    const time = Date.parse(instant);
    return start <= time && time < end;
  };
  const merges = new Map(
    sets
      .flatMap((s) => s.merged_prs)
      .filter((p) => inWindow(p.merged_at))
      .map((p) => [p.url, p]),
  );
  const durations = new Map<string, number>();
  for (const [url, pr] of merges) {
    if (!pr.created_at) continue;
    const ms = Date.parse(pr.merged_at) - Date.parse(pr.created_at);
    if (ms >= 0) durations.set(url, ms);
  }
  const bugs = new Set(
    sets
      .flatMap((s) => s.closed_issues)
      .filter((i) => inWindow(i.closed_at) && i.labels.some((l) => l.toLowerCase() === "bug"))
      .map((i) => i.url),
  );
  for (const w of sets.flatMap((s) => s.completed_work_items))
    if (w.type.toLowerCase() === "bug" && inWindow(w.completed_date)) bugs.add(w.url);
  const blocked = blockers(bundle);
  const mergeSource = sets.some(
    (s) => s.source !== "azuredevops" || cfg.signals.azuredevops?.repos.length,
  );
  const available = (section: string) =>
    sets.length > 0 &&
    sets.every((s) => !s.error_message && !s.warnings.some((w) => w.startsWith(`${section}:`)));
  const n = durations.size;
  const hours = n
    ? Math.floor(([...durations.values()].reduce((a, b) => a + b, 0) + 18000 * n) / (36000 * n)) /
      100
    : null;
  const measurements = new Map<string, [number | null, string[], string]>([
    [
      "throughput",
      [
        mergeSource && available("merged") ? merges.size : null,
        [...merges.keys()],
        "Merged requests",
      ],
    ],
    [
      "cycle_time",
      [
        mergeSource && available("merged") ? hours : null,
        [...durations.keys()],
        `Mean hours to merge (${n}/${merges.size} dated)`,
      ],
    ],
    [
      "blockers",
      [available("opened") ? blocked.size : null, [...blocked.keys()], "Open explicit blockers"],
    ],
    ["bug_count", [available("closed") ? bugs.size : null, [...bugs], "Closed bugs"]],
  ]);
  const scores: KPIScorecard["scores"] = [];
  for (const name of new Set([...cfg.kpis, ...cfg.custom_kpis])) {
    const candidate = model.scores.find((s) => s.name === name);
    const measurement = measurements.get(name);
    const score: KPIScorecard["scores"][number] = {
      name,
      value: null,
      target: candidate?.target ?? null,
      trend: "no_signal",
      confidence: "low",
      evidence_refs: [],
      note: null,
    };
    if (!measurement) {
      scores.push(candidate ?? score);
      continue;
    }
    const [value, refs, note] = measurement;
    score.value = value;
    score.note = "Insufficient data";
    if (value !== null) {
      score.confidence = name === "cycle_time" && n < merges.size ? "medium" : "high";
      score.evidence_refs = refs.length ? refs : sets.map((s) => `${s.source}:${name}`);
      score.note = note;
      score.trend = "baseline";
      const prior = previous[name];
      if (prior !== undefined) {
        score.trend = value > prior ? "up" : value < prior ? "down" : "flat";
        score.note = `${note}. Previous week ${prior}.`;
      }
    }
    scores.push(score);
  }
  const partial = sets.some((s) => s.error_message || s.warnings.length);
  return {
    scores,
    overall_confidence:
      partial && model.overall_confidence === "high" ? "medium" : model.overall_confidence,
  };
}

const band = (count: number): string =>
  count === 0 ? "0" : count === 1 ? "1" : count <= 5 ? "2-5" : count <= 20 ? "6-20" : "21+";

/** The period's activity as counts, for enhanced telemetry. Never titles, authors or URLs. */
export function activityCounts(bundle: SignalsBundle): Record<string, unknown> {
  const sets = bundle.sets;
  const start = Date.parse(bundle.period_start);
  const end = Date.parse(bundle.period_end);
  // Like `measure`: a connector may return items from after the period.
  const inWindow = (instant: string) => start <= Date.parse(instant) && Date.parse(instant) < end;
  const distinct = (items: { url: string }[]) => new Set(items.map((item) => item.url)).size;
  const commits = sets.flatMap((s) => s.commits).filter((c) => inWindow(c.timestamp));
  const merges = sets.flatMap((s) => s.merged_prs).filter((p) => inWindow(p.merged_at));
  return {
    // Distinct by URL, like `measure`: two sources can report the same item.
    commits: distinct(commits),
    prs_merged: distinct(merges),
    issues_closed: distinct(
      sets.flatMap((s) => s.closed_issues).filter((i) => inWindow(i.closed_at)),
    ),
    work_items_completed: distinct(
      sets.flatMap((s) => s.completed_work_items).filter((w) => inWindow(w.completed_date)),
    ),
    releases: distinct(sets.flatMap((s) => s.releases).filter((r) => inWindow(r.published_at))),
    // A band, not a number: this one is about people. Commit and PR author names can differ
    // for one person, so it is approximate.
    contributors: band(new Set([...commits, ...merges].map((item) => item.author)).size),
    // Above zero means the counts are a floor: that many sources failed or were incomplete.
    sources_degraded: sets.filter((s) => s.error_message !== null || s.warnings.length > 0).length,
  };
}
