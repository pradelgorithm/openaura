/** Golden cases from shared/ — every Open AURA implementation must pass the same ones. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { agentInstructions } from "../src/agents.js";
import { loadConfig } from "../src/config.js";
import { AuraConfig, Brief, KPIScorecard, SignalsBundle } from "../src/models.js";
import { renderBrief, renderPrompt } from "../src/render.js";
import { SHARED_DIR } from "../src/shared.js";

const CASES = join(SHARED_DIR, "cases");
const read = (...parts: string[]) => readFileSync(join(CASES, ...parts), "utf8");
const list = (...parts: string[]) => readdirSync(join(CASES, ...parts)).sort();

describe("render cases", () => {
  it.each(list("render"))("%s", (name) => {
    const brief = Brief.parse(JSON.parse(read("render", name, "brief.json")));
    expect(renderBrief(brief)).toBe(read("render", name, "expected.md"));
  });
});

describe("prompt cases", () => {
  it.each(list("prompts"))("%s", (name) => {
    const vars = JSON.parse(read("prompts", name, "vars.json"));
    for (const file of list("prompts", name).filter((f) => f.endsWith(".txt"))) {
      expect(renderPrompt(file.slice(0, -4), vars), file).toBe(read("prompts", name, file));
    }
  });

  it("system prompt", () => {
    expect(agentInstructions()).toBe(read("system-prompt.txt"));
  });
});

describe("config cases", () => {
  it.each(list("config", "valid"))("valid: %s", (file) => {
    expect(() => loadConfig(join(CASES, "config", "valid", file))).not.toThrow();
  });
  it.each(list("config", "invalid"))("invalid: %s", (file) => {
    expect(() => loadConfig(join(CASES, "config", "invalid", file))).toThrow();
  });
});

/** Every field path in a JSON Schema, `!`-suffixed when required; follows $ref, anyOf and arrays. */
function fieldPaths(schema: Record<string, unknown>, root = schema, prefix = ""): Set<string> {
  const out = new Set<string>();
  const resolve = (s: Record<string, unknown>): Record<string, unknown> => {
    const ref = s.$ref as string | undefined;
    const defs = root.$defs as Record<string, Record<string, unknown>> | undefined;
    return ref ? resolve(defs?.[ref.split("/").pop() as string] ?? {}) : s;
  };
  const walk = (raw: Record<string, unknown>, path: string) => {
    const s = resolve(raw);
    for (const branch of (s.anyOf as Record<string, unknown>[] | undefined) ?? [])
      walk(branch, path);
    if (s.items) walk(s.items as Record<string, unknown>, `${path}[]`);
    const props = (s.properties ?? {}) as Record<string, Record<string, unknown>>;
    const required = new Set((s.required as string[] | undefined) ?? []);
    for (const [key, value] of Object.entries(props)) {
      const child = path ? `${path}.${key}` : key;
      out.add(required.has(key) ? `${child}!` : child);
      walk(value, child);
    }
  };
  walk(schema, prefix);
  return out;
}

describe("schemas match shared/schemas", () => {
  const models = {
    "aura.config": AuraConfig,
    "signals-bundle": SignalsBundle,
    "kpi-scorecard": KPIScorecard,
    brief: Brief,
  };
  it.each(Object.entries(models))("%s", (name, model) => {
    const reference = JSON.parse(
      readFileSync(join(SHARED_DIR, "schemas", `${name}.schema.json`), "utf8"),
    );
    const ours = z.toJSONSchema(model, { io: "input", unrepresentable: "any" }) as Record<
      string,
      unknown
    >;
    const expected = [...fieldPaths(reference)].sort();
    expect(expected.length).toBeGreaterThan(3);
    expect([...fieldPaths(ours)].sort()).toEqual(expected);
  });
});
