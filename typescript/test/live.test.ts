/**
 * Live end-to-end runs: random GitHub activity -> real connector -> real model via OpenRouter.
 * Opt-in and paid (a few cents per model):
 *   AURA_LIVE_TESTS=1 OPENROUTER_API_KEY=... pnpm exec vitest run test/live.test.ts
 * AURA_LIVE_MODELS picks the models (comma-separated); AURA_LIVE_SEED replays a run.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuraConfig } from "../src/models.js";
import { runAura } from "../src/orchestrator.js";
import { writeBrief } from "../src/render.js";

const enabled = process.env.AURA_LIVE_TESTS === "1" && !!process.env.OPENROUTER_API_KEY;
// Cheapest OpenRouter model with tool calling and JSON schema output (2026-12-10).
const MODELS = (process.env.AURA_LIVE_MODELS ?? "openrouter:openai/gpt-6-luna").split(",");
const REPO = "synthetic/app";
const BASE = `https://github.com/${REPO}`;
const VERBS = ["Add", "Fix", "Refactor", "Speed up", "Remove", "Document", "Harden", "Migrate"];
const THINGS = ["billing webhook", "login flow", "CSV export", "search index", "rate limiter"];
const PEOPLE = ["ana", "bilal", "chen", "dara", "emeka", "fatima"];

/** mulberry32: a tiny seeded PRNG so a failing run can be replayed with AURA_LIVE_SEED. */
function rng(seed: number) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  const pick = <T>(xs: T[]) => xs[int(0, xs.length - 1)] as T;
  return { next, int, pick };
}

function synthetic(seed: number) {
  const r = rng(seed);
  const now = Date.now();
  const ts = (daysAgo: number) => new Date(now - daysAgo * 86_400_000).toISOString();
  const title = () => `${r.pick(VERBS)} ${r.pick(THINGS)}`;
  const known = new Set([BASE]);
  const add = <T extends { html_url: string }>(item: T) => {
    known.add(item.html_url);
    return item;
  };
  const n = (lo: number, hi: number) => Array.from({ length: r.int(lo, hi) }, (_, i) => i);

  const pulls = n(5, 10).map((i) =>
    add({
      title: title(),
      user: { login: r.pick(PEOPLE) },
      merged_at: ts(0.2 + r.next() * 6),
      html_url: `${BASE}/pull/${100 + i}`,
      labels: [],
    }),
  );
  // Noise the connector must drop: merged before the window, and closed without merging.
  pulls.push({
    title: "Old merge",
    user: { login: "ana" },
    merged_at: ts(40),
    html_url: `${BASE}/pull/7`,
    labels: [],
  });
  pulls.push({
    title: "Abandoned spike",
    user: { login: "chen" },
    merged_at: null as unknown as string,
    html_url: `${BASE}/pull/8`,
    labels: [],
  });
  const closed = n(2, 5).map((i) =>
    add({
      title: `${title()} is broken`,
      html_url: `${BASE}/issues/${200 + i}`,
      closed_at: ts(0.2 + r.next() * 6),
      labels: [{ name: "bug" }],
      assignees: [{ login: r.pick(PEOPLE) }],
    }),
  );
  const commits = n(8, 16).map(() => {
    const sha = Array.from({ length: 40 }, () => r.int(0, 15).toString(16)).join("");
    return add({
      sha,
      html_url: `${BASE}/commit/${sha}`,
      commit: {
        message: title(),
        author: { name: r.pick(PEOPLE), date: ts(0.1 + r.next() * 6.8) },
      },
    });
  });
  const blockers = [
    add({
      title: `Blocked: ${title()} waits on vendor API key`,
      html_url: `${BASE}/issues/300`,
      created_at: ts(r.int(3, 20)),
    }),
  ];
  const tag = `v2.${r.int(1, 9)}.0`;
  const releases = [
    add({
      tag_name: tag,
      name: `Release ${tag}`,
      published_at: ts(0.5 + r.next() * 4),
      html_url: `${BASE}/releases/tag/${tag}`,
    }),
  ];
  return { routes: { pulls, closed, commits, blockers, releases }, known };
}

describe.skipIf(!enabled)("live pipeline", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(MODELS)("%s", { timeout: 300_000 }, async (model) => {
    const seed = Number(process.env.AURA_LIVE_SEED ?? Math.floor(Math.random() * 2 ** 30));
    const { routes, known } = synthetic(seed);
    const realFetch = globalThis.fetch;
    vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (url.host !== "api.github.com") return realFetch(input, init);
      const q = url.searchParams;
      const body = url.pathname.endsWith("/pulls")
        ? routes.pulls
        : url.pathname.endsWith("/commits")
          ? routes.commits
          : url.pathname.endsWith("/releases")
            ? routes.releases
            : q.get("state") === "closed"
              ? routes.closed
              : q.get("labels") === "blocker"
                ? routes.blockers
                : [];
      return Response.json(body);
    });
    const dir = mkdtempSync(join(tmpdir(), "aura-live-"));
    writeFileSync(
      join(dir, "aura.md"),
      "# Synthetic Co\nSprint goal: ship billing v2.\nTarget throughput: 8 merged PRs a week.\n",
    );
    const config = AuraConfig.parse({
      project: "Synthetic Co",
      model: model.trim(),
      signals: { github: { repo: REPO } },
    });
    const warn = vi.spyOn(console, "warn");

    const brief = await runAura(config, "weekly", dir, {
      env: { ...process.env, GITHUB_TOKEN: "synthetic" },
    });

    const cited = new Set([
      ...brief.evidence.map((e) => e.url),
      ...brief.risks_and_blockers.flatMap((r) => r.evidence.map((e) => e.url)),
    ]);
    const fabricated = [...cited].filter((u) => !known.has(u));
    const gatherer = warn.mock.calls.some((c) => String(c[0]).includes("agent gatherer failed"))
      ? "fallback"
      : "agent";
    console.log(
      `[${model}] seed=${seed} kpis=${brief.kpi_scorecard.scores.map((s) => s.name)} risks=${brief.risks_and_blockers.length} cited=${cited.size} confidence=${brief.confidence} gatherer=${gatherer}`,
    );
    expect(brief.executive_summary.trim()).not.toBe("");
    expect(fabricated, `fabricated evidence (seed ${seed})`).toEqual([]);
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
    const scored = new Set(brief.kpi_scorecard.scores.map((s) => norm(s.name)));
    expect(
      config.kpis.filter((k) => !scored.has(norm(k))),
      `KPIs not scored (seed ${seed})`,
    ).toEqual([]);
    expect(writeBrief(brief, dir)).toMatch(/synthetic-co-brief\.md$/);
  });
});
