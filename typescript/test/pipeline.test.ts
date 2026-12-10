import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  gatherSignalsDirect,
  modelApiKeyEnvVar,
  resolveModel,
  strictJsonSchema,
} from "../src/agents.js";
import { AuraConfig, Brief, type KPIScorecard } from "../src/models.js";
import {
  AuraRunError,
  computeWindow,
  DEFAULT_LOOKBACK_DAYS,
  ON_MERGE_FALLBACK_HOURS,
  runAura,
} from "../src/orchestrator.js";
import { briefFilename, writeBrief } from "../src/render.js";
import { GITHUB_ROUTES, serveFixtures } from "./helpers.js";

afterEach(() => vi.unstubAllGlobals());
vi.spyOn(console, "warn").mockImplementation(() => {});

type MockOptions = NonNullable<ConstructorParameters<typeof MockLanguageModelV4>[0]>;
type LanguageModelV4GenerateResult = Extract<MockOptions["doGenerate"], unknown[]>[number];

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};
const reply = (text: string): LanguageModelV4GenerateResult => ({
  content: [{ type: "text", text }],
  finishReason: { unified: "stop", raw: undefined },
  usage,
  warnings: [],
});
const toolCall = (toolName: string): LanguageModelV4GenerateResult => ({
  content: [{ type: "tool-call", toolCallId: "call-1", toolName, input: "{}" }],
  finishReason: { unified: "tool-calls", raw: undefined },
  usage,
  warnings: [],
});

const config = AuraConfig.parse({
  project: "Demo",
  signals: { github: { repo: "openaura/openaura" } },
});
const env = { GITHUB_TOKEN: "ghp-test", ANTHROPIC_API_KEY: "sk-test" };
const scorecard: KPIScorecard = {
  scores: [
    {
      name: "throughput",
      value: 2,
      target: null,
      trend: "up",
      confidence: "high",
      evidence_refs: [],
      note: null,
    },
  ],
  overall_confidence: "high",
};
const summary = {
  project: "ignored",
  period_start: "2000-01-01",
  period_end: "2000-01-01",
  generated_at: "2000-01-01T00:00:00Z",
  executive_summary: "Two PRs merged.",
  sprint_activity: "Busy week.",
  kpi_scorecard: scorecard,
};
const cwd = () => mkdtempSync(join(tmpdir(), "aura-"));

describe("runAura", () => {
  it("runs gather (with a tool call) → score → summarize and stamps the brief", async () => {
    serveFixtures("https://api.github.com", GITHUB_ROUTES);
    const dir = cwd();
    const [start, end] = computeWindow("weekly", dir);
    const bundle = await gatherSignalsDirect({
      config,
      projectContext: "",
      periodStart: start,
      periodEnd: end,
      env,
    });
    const model = new MockLanguageModelV4({
      doGenerate: [
        toolCall("fetch_github"),
        reply(JSON.stringify(bundle)),
        reply(JSON.stringify(scorecard)),
        reply(JSON.stringify(summary)),
      ],
    });

    const brief = await runAura(config, "weekly", dir, { env, model });

    expect(model.doGenerateCalls).toHaveLength(4);
    expect(brief.project).toBe("Demo");
    expect(brief.kpi_scorecard).toEqual(scorecard);
    expect(brief.confidence).toBe("high");
    expect(brief.period_end).toBe(new Date().toISOString().slice(0, 10));
    expect(Brief.parse(brief)).toEqual(brief);
  });

  it("falls back to a direct fetch when the gatherer fails", async () => {
    serveFixtures("https://api.github.com", GITHUB_ROUTES);
    const model = new MockLanguageModelV4({
      doGenerate: [
        reply("not json"),
        reply(JSON.stringify(scorecard)),
        reply(JSON.stringify(summary)),
      ],
    });
    const brief = await runAura(config, "weekly", cwd(), { env, model });
    expect(brief.executive_summary).toBe("Two PRs merged.");
  });

  it("stops when every connector failed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("down", { status: 503, statusText: "Unavailable" })),
    );
    const run = runAura(config, "weekly", cwd(), {
      env,
      useAgentGatherer: false,
      model: new MockLanguageModelV4(),
    });
    await expect(run).rejects.toMatchObject({ kind: "all_connectors_failed" });
  });

  it("reports a scorer failure as an agent error", async () => {
    serveFixtures("https://api.github.com", GITHUB_ROUTES);
    const model = new MockLanguageModelV4({ doGenerate: [reply("{}")] });
    const run = runAura(config, "weekly", cwd(), { env, useAgentGatherer: false, model });
    await expect(run).rejects.toBeInstanceOf(AuraRunError);
    await expect(run).rejects.toMatchObject({ kind: "agent" });
  });
});

describe("computeWindow", () => {
  const now = new Date("2026-04-23T12:00:00Z");

  it("covers the last week, or since the newest brief on merge", () => {
    const dir = cwd();
    expect(computeWindow("weekly", dir, "aura-docs", now)[0]).toEqual(
      new Date(now.getTime() - DEFAULT_LOOKBACK_DAYS * 86_400_000),
    );
    expect(computeWindow("on-merge", dir, "docs", now)[0]).toEqual(
      new Date(now.getTime() - ON_MERGE_FALLBACK_HOURS * 3_600_000),
    );
    mkdirSync(join(dir, "docs"));
    for (const name of ["2026-04-15-demo-brief.md", "2026-04-20-demo-brief.md", "notes.md"]) {
      writeFileSync(join(dir, "docs", name), "brief");
    }
    expect(computeWindow("on-merge", dir, "docs", now)[0]).toEqual(
      new Date("2026-04-20T00:00:00Z"),
    );
  });
});

describe("models and output", () => {
  it("sends models a strict schema: every field required, no format or default", () => {
    const strict = strictJsonSchema(z.toJSONSchema(Brief, { io: "output" }));
    const text = JSON.stringify(strict);
    expect(text).not.toMatch(/"(format|default)":/);
    const check = (node: unknown): void => {
      if (Array.isArray(node)) {
        node.forEach(check);
        return;
      }
      if (!node || typeof node !== "object") return;
      const n = node as Record<string, unknown>;
      if (n.type === "object" && n.properties) {
        expect(n.required).toEqual(Object.keys(n.properties));
        expect(n.additionalProperties).toBe(false);
      }
      Object.values(n).forEach(check);
    };
    check(strict);
  });

  it("resolves every provider prefix and its key", () => {
    for (const model of [
      "claude-sonnet-5-5",
      "openai:gpt-6.2-sol",
      "google:gemini-4-neon",
      "openrouter:anthropic/claude-sonnet-5.5",
    ]) {
      expect(resolveModel(model, {})).toBeTruthy();
    }
    expect(() => resolveModel("ollama:llama", {})).toThrow(/unsupported model provider/);
    expect(modelApiKeyEnvVar("claude-sonnet-5-5")).toBe("ANTHROPIC_API_KEY");
    expect(modelApiKeyEnvVar("openrouter:openai/gpt-6.2-sol")).toBe("OPENROUTER_API_KEY");
    expect(modelApiKeyEnvVar("google:gemini-4-neon")).toBe("GOOGLE_API_KEY");
    expect(modelApiKeyEnvVar("ollama:llama")).toBeNull();
  });

  it("names and writes the brief like Python", () => {
    const brief = Brief.parse({ ...summary, project: "Demo Project!", period_end: "2026-04-23" });
    expect(briefFilename(brief)).toBe("2026-04-23-demo-project-brief.md");
    expect(briefFilename({ ...brief, project: "!!!" })).toBe("2026-04-23-project-brief.md");
    expect(writeBrief(brief, cwd(), "docs")).toMatch(/docs\/2026-04-23-demo-project-brief\.md$/);
  });
});
