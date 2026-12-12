import {
  constants,
  lstatSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { annotate, previousWeek, scopeId } from "../src/history.js";
import { measure } from "../src/metrics.js";
import { AuraConfig, Brief, KPIScorecard, SignalSet } from "../src/models.js";
import { writeBrief } from "../src/render.js";
import { sharedText } from "../src/shared.js";

it("deduplicates observations and reads the same weekly marker as Python", () => {
  const cwd = mkdtempSync(join(tmpdir(), "aura-"));
  const cfg = AuraConfig.parse({
    project: "Demo",
    signals: { gitlab: { project: "team/sub/app" } },
    custom_kpis: ["quality"],
  });
  const scope = scopeId(cfg, {});
  const row = JSON.parse(sharedText("cases/connectors/gitlab/expected.json"));
  row.open_blockers[0].age_days = 1;
  const source = SignalSet.parse({ ...row, fetched_at: "2026-04-17T00:00:00Z" });
  const bundle = {
    sets: [source, source],
    period_start: "2026-04-10T00:00:00Z",
    period_end: "2026-04-17T17:00:00Z",
  };
  const model = KPIScorecard.parse({
    scores: [
      { name: "throughput", value: 999, target: 4, confidence: "low" },
      { name: "quality", value: "OK", confidence: "medium" },
    ],
    overall_confidence: "high",
  });
  const scores = measure(cfg, bundle, model, {});
  expect(scores.scores.map((s) => s.value)).toEqual([1, 27, 1, 1, "OK"]);
  expect(scores.scores[0]).toMatchObject({ target: 4, trend: "baseline" });
  const brief = Brief.parse({
    project: cfg.project,
    period_start: "2026-04-10",
    period_end: "2026-04-17",
    generated_at: bundle.period_end,
    executive_summary: "",
    sprint_activity: "",
    kpi_scorecard: scores,
    decisions_needed: ["Ship?"],
  });
  annotate(brief, bundle, scope, null);
  const path = writeBrief(brief, cwd);
  expect(readFileSync(path, "utf8").endsWith(sharedText("cases/weekly/marker.txt"))).toBe(true);
  const later = new Date("2026-04-24");
  expect(previousWeek(cwd, cfg, later, "different")).toBeNull();
  const prior = previousWeek(cwd, cfg, later, scope);
  if (!constants.O_NOFOLLOW) {
    expect(prior).toBeNull();
    return;
  }
  if (!prior) throw new Error("Missing snapshot");
  source.closed_issues = [];
  source.merged_prs = source.merged_prs.map((p) => ({ ...p, created_at: null }));
  const next = measure(cfg, bundle, model, prior.values);
  expect(next.scores.slice(0, 4).map((s) => s.trend)).toEqual([
    "flat",
    "no_signal",
    "flat",
    "down",
  ]);
  expect(next.scores[1]?.value).toBeNull();
  expect(next.scores[3]?.value).toBe(0);
  const nextBrief = Brief.parse(brief);
  annotate(nextBrief, bundle, scope, prior);
  expect(nextBrief.findings).toEqual([
    "Still blocked from last week — Blocked",
    "Decision repeated from last week — Ship?",
  ]);
  source.warnings = ["opened: unavailable"];
  expect(measure(cfg, bundle, model, {}).scores[2]?.value).toBeNull();
  const original = join(cwd, "original.md");
  renameSync(path, original);
  symlinkSync(original, path);
  expect(previousWeek(cwd, cfg, later, scope)).toBeNull();
  unlinkSync(path);
  writeFileSync(path, "X".repeat(2_000_000) + readFileSync(original, "utf8"));
  expect(previousWeek(cwd, cfg, later, scope)).toBeNull();
  writeFileSync(path, "<!-- aura-week-v1:invalid -->");
  expect(previousWeek(cwd, cfg, later, scope)).toBeNull();
});

it("counts only events in the half-open period and omits incomplete values from history", () => {
  const cfg = AuraConfig.parse({ project: "Demo", signals: { azuredevops: { repos: ["app"] } } });
  const start = "2026-04-10T12:00:00Z",
    end = "2026-04-17T12:00:00Z";
  const sets = ["2026-04-10T11:00:00Z", start, end, "2026-04-17T13:00:00Z"].map((time, i) => {
    const row = { source: "azuredevops", title: "test", url: `https://example.org/${i}` };
    return SignalSet.parse({
      source: row.source,
      merged_prs: [{ ...row, author: "test", merged_at: time }],
      closed_issues: [{ ...row, labels: ["bug"], closed_at: time }],
      completed_work_items: [
        {
          ...row,
          id: i,
          assigned_to: null,
          type: "Bug",
          completed_date: time,
          url: `https://example.org/bug/${i}`,
        },
      ],
    });
  });
  const bundle = { period_start: start, period_end: end, sets };
  const model = KPIScorecard.parse({ scores: [], overall_confidence: "high" });
  const scores = measure(cfg, bundle, model, {});
  expect(scores.scores.map((s) => s.value)).toEqual([1, null, 0, 2]);
  for (const set of sets) set.warnings = ["closed: item limit reached"];
  const partial = measure(cfg, bundle, model, { bug_count: 1 });
  expect(partial.scores[3]?.trend).toBe("no_signal");
  const brief: Brief = Brief.parse(JSON.parse(sharedText("templates/demo.json")));
  brief.project = cfg.project;
  brief.kpi_scorecard = partial;
  annotate(brief, bundle, "demo", null);
  expect(JSON.parse(brief.weeklySnapshot ?? "{}").values).toEqual({
    throughput: 1,
    blockers_with_azure_v2: 0,
  });
  if (!constants.O_NOFOLLOW) return;
  const cwd = mkdtempSync(join(tmpdir(), "aura-azure-"));
  const later = new Date("2026-04-24");
  const complete = { ...brief, kpi_scorecard: scores };
  annotate(complete, bundle, "demo", null);
  const path = writeBrief(complete, cwd);
  expect(previousWeek(cwd, cfg, later, "demo")?.values).toEqual({
    throughput: 1,
    blockers: 0,
    bug_count: 2,
  });
  writeFileSync(
    path,
    readFileSync(path, "utf8")
      .replace("blockers_with_azure_v2", "blockers")
      .replace("bug_count_with_azure_v2", "bug_count"),
  );
  expect(previousWeek(cwd, cfg, later, "demo")?.values).toEqual({ throughput: 1 });
  expect(writeBrief(complete, cwd)).toBe(path);
  expect(previousWeek(cwd, cfg, later, "demo")?.values.blockers).toBe(0);
});

it.skipIf(!constants.O_NOFOLLOW)(
  "protects same-day weekly baselines and accepts measured zeros",
  () => {
    const cwd = mkdtempSync(join(tmpdir(), "aura-week-"));
    const cfg = AuraConfig.parse({ project: "Demo", signals: { gitlab: { project: "team/app" } } });
    const scope = scopeId(cfg, {});
    const later = new Date("2026-04-24");
    function deliver(values: Record<string, number>, identity = scope) {
      const brief = Brief.parse({
        ...JSON.parse(sharedText("templates/demo.json")),
        project: cfg.project,
      });
      const weeklySnapshot = JSON.stringify({
        scope: identity,
        end: brief.period_end,
        values,
        blockers: [],
        decisions: [],
      });
      return writeBrief({ ...brief, weeklySnapshot }, cwd);
    }
    const values = { throughput: 0, bug_count: 2 };
    const path = deliver(values);
    const saved = readFileSync(path);
    const partial = deliver({ bug_count: 1 });
    expect(partial).toMatch(/2026-04-17-demo\.partial-brief\.md$/);
    expect(readFileSync(partial, "utf8").split("<!-- aura-week-v1:").at(-1)).not.toContain(
      '"throughput"',
    );
    expect(readFileSync(path)).toEqual(saved);
    expect(previousWeek(cwd, cfg, later, scope)?.values).toEqual(values);
    expect(() => deliver(values, "other-project")).toThrow("another output folder");
    expect(readFileSync(path)).toEqual(saved);
    const zeros = { throughput: 0, bug_count: 0 };
    expect(deliver(zeros)).toBe(path);
    expect(previousWeek(cwd, cfg, later, scope)?.values).toEqual(zeros);

    const original = join(cwd, "external.md");
    renameSync(path, original);
    symlinkSync(original, path);
    expect(deliver(values)).toBe(path);
    expect(lstatSync(path).isSymbolicLink()).toBe(false);
    expect(previousWeek(cwd, cfg, later, scope)?.values).toEqual(values);
    expect(readFileSync(original, "utf8")).toContain('"bug_count":0');
  },
);
