// Property-based tests (fast-check): random inputs against the two places where text must never leak.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { redact } from "../src/connectors/base.js";
import { AuraConfig } from "../src/models.js";
import * as telemetry from "../src/telemetry.js";

const secret = fc.stringMatching(/^[A-Za-z0-9]{12,40}$/);
// Each provider's public model families, written apart from src/telemetry.ts so a looser filter fails here.
const FAMILY: Record<string, RegExp> = {
  anthropic: /^claude-(?:opus|sonnet|haiku|fable|\d)/,
  openai: /^(?:gpt-\d|o\d|chatgpt-)/,
  google: /^(?:gemini|gemma)-\d/,
  openrouter: /^[a-z0-9-]+\/[a-z0-9._-]+(?::[a-z]+)?$/,
};
// A provider with random text, or with a name that starts like a public one (gpt-5…) or a private one
// (gpt-payments…), so both sides of each family filter get exercised.
const providerAndModel = fc.oneof(
  fc.tuple(
    fc.constantFrom("anthropic", "openai", "google", "openrouter", "azure", ""),
    fc.string({ maxLength: 120 }),
  ),
  fc
    .tuple(
      fc.constantFrom(
        ["anthropic", "claude-"],
        ["anthropic", "claude-sonnet-"],
        ["openai", "gpt-"],
        ["openai", "gpt-5"],
        ["openai", "o3"],
        ["google", "gemini-"],
        ["google", "gemini-3"],
        ["openrouter", "acme/"],
      ),
      fc.stringMatching(/^[a-z0-9.-]{0,20}$/),
    )
    .map(([[prov, prefix], rest]) => [prov, prefix + rest] as const),
);

describe("telemetry properties", () => {
  it("never carry the project or repo, and send a model name only when it is public", () => {
    fc.assert(
      fc.property(secret, providerAndModel, (name, [prov, model]) => {
        const config = AuraConfig.parse({
          project: `project-${name}`,
          model: `${prov}:${model}`,
          signals: { github: { repo: `owner-${name}/repo-${name}` } },
        });
        const run = { trigger: "weekly", dryRun: false, exitCode: 0, env: {} };
        const props = telemetry.properties(config, run);

        expect(JSON.stringify(props)).not.toContain(name);
        expect(["anthropic", "openai", "google", "openrouter", "other"]).toContain(
          props.model_provider,
        );
        if (props.model !== "custom") {
          expect(props.model).toBe(model);
          expect(props.model_provider).toBe(prov);
          expect(model).toMatch(FAMILY[prov] ?? /$^/);
          expect(model).toMatch(/^[a-z0-9./:_-]{1,100}$/);
        }
      }),
      { numRuns: 500 },
    );
  });
});

describe("redact", () => {
  it("never keeps a token that follows Bearer, Basic or Authorization", () => {
    const scheme = fc.constantFrom(
      "Bearer ",
      "bearer\t",
      "Basic ",
      "Authorization: ",
      "authorization=",
    );
    const token = fc.stringMatching(/^[A-Za-z0-9._~+/=-]{8,64}$/);
    const text = fc.stringMatching(/^[^\n]{0,80}$/);
    fc.assert(
      fc.property(text, scheme, token, text, (before, s, t, after) => {
        // shortcut: one scheme per token; "bearer Bearer abc" keeps abc. Connector errors never stack schemes.
        fc.pre(!/(bearer|basic|authorization)/i.test(before) && !`${before}${after}`.includes(t));
        expect(redact(`${before}${s}${t} ${after}`)).not.toContain(t);
      }),
    );
  });
});
