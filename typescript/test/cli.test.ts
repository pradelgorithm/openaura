import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EXIT_CONFIG, main } from "../src/cli.js";
import { sharedText } from "../src/shared.js";

let stdout = "";
let stderr = "";
vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
  stdout += String(chunk);
  return true;
});
vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
  stderr += String(chunk);
  return true;
});
afterEach(() => {
  stdout = "";
  stderr = "";
});

function project(config: string): string {
  const dir = mkdtempSync(join(tmpdir(), "aura-cli-"));
  writeFileSync(join(dir, "aura.config.yml"), config);
  return dir;
}
const GITHUB_CONFIG = "project: demo\nsignals:\n  github:\n    repo: acme/app\n";

describe("aura", () => {
  it("prints help and the manifesto", async () => {
    expect(await main([], {})).toBe(0);
    expect(stdout).toContain("Usage: aura");
    stdout = "";
    expect(await main(["manifesto"], {})).toBe(0);
    expect(stdout).toBe(sharedText("prompts/manifesto.md"));
  });

  it("validates a config and its environment", async () => {
    const dir = project(GITHUB_CONFIG);
    expect(await main(["validate"], { GITHUB_TOKEN: "t", ANTHROPIC_API_KEY: "k" }, dir)).toBe(0);
    expect(stdout).toBe("config OK: project=demo, trigger=weekly, folder=aura-docs\n");
    expect(await main(["validate"], {}, dir)).toBe(EXIT_CONFIG);
    expect(stderr).toContain("missing env vars: ANTHROPIC_API_KEY, GITHUB_TOKEN");
  });

  it("asks for the OpenRouter key for openrouter models", async () => {
    const dir = project(`${GITHUB_CONFIG}model: "openrouter:openai/gpt-6.2-sol"\n`);
    expect(await main(["validate", "-c", "aura.config.yml"], { GITHUB_TOKEN: "t" }, dir)).toBe(
      EXIT_CONFIG,
    );
    expect(stderr).toContain("missing env vars: OPENROUTER_API_KEY");
  });

  it("rejects bad configs, triggers and commands with exit 1", async () => {
    expect(await main(["validate"], {}, mkdtempSync(join(tmpdir(), "aura-empty-")))).toBe(
      EXIT_CONFIG,
    );
    expect(stderr).toContain("config file not found");
    expect(await main(["validate"], {}, project("project: x\nsignals: {}\n"))).toBe(EXIT_CONFIG);
    expect(stderr).toContain("invalid config");
    const env = { GITHUB_TOKEN: "t", ANTHROPIC_API_KEY: "k" };
    expect(await main(["run", "--trigger", "daily"], env, project(GITHUB_CONFIG))).toBe(
      EXIT_CONFIG,
    );
    expect(stderr).toContain("invalid trigger 'daily'");
    expect(await main(["run"], {}, project(GITHUB_CONFIG))).toBe(EXIT_CONFIG);
    expect(stderr).toContain("missing required env vars");
    expect(await main(["deploy"], {})).toBe(EXIT_CONFIG);
    expect(await main(["--nope"], {})).toBe(EXIT_CONFIG);
  });
});
