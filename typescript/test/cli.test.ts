import { existsSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EXIT_CONFIG, main } from "../src/cli.js";
import { loadConfig } from "../src/config.js";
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

describe("onboarding", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it("renders an offline demo without reading config", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const dir = project("signals: [never-echo");
    expect(await main(["demo"], {}, dir)).toBe(0);
    expect(stdout).toBe(sharedText("cases/demo/expected.md"));
    expect(await main(["doctor"], {}, dir)).toBe(1);
    expect(stderr).not.toContain("never-echo");
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([
    ["github", "team/app", ".github/workflows/aura.yml"],
    ["gitlab", "123", ".gitlab-ci.yml"],
    ["azuredevops", "App", "azure-pipelines.yml"],
  ])("generates a %s starter and protects both files", async (source, repo, path) => {
    const dir = mkdtempSync(join(tmpdir(), "aura-cli-"));
    const args = [
      "init",
      "--project",
      "Demo: Café\u0085test 🚀",
      "--source",
      source,
      "--repo",
      repo,
    ];
    expect(await main(args, {}, dir)).toBe(0);
    const config = join(dir, "aura.config.yml");
    expect(loadConfig(config).project).toBe("Demo: Café\u0085test 🚀");
    expect(readFileSync(join(dir, path), "utf8")).toBe(sharedText(`templates/init/${source}.yml`));
    writeFileSync(config, "preserve");
    expect(await main(args, {}, dir)).toBe(1);
    expect(readFileSync(config, "utf8")).toBe("preserve");
    unlinkSync(config);
    expect(await main(args, {}, dir)).toBe(1);
    expect(existsSync(config)).toBe(false);
  });
  it("checks only source access, skips redirects and keeps credentials private", async () => {
    const dir = project("project: Demo\nsignals:\n  gitlab:\n    project: team/sub/app\n");
    const env = { GITLAB_TOKEN: "never-echo", ANTHROPIC_API_KEY: "never-echo" };
    const fetch = vi.fn(async () => new Response("never-echo", { status: 403 }));
    vi.stubGlobal("fetch", fetch);
    expect(await main(["doctor"], {}, dir)).toBe(1);
    expect(await main(["doctor", "--offline"], env, dir)).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
    expect(await main(["doctor"], env, dir)).toBe(1);
    expect(stderr).toContain("403");
    expect(stderr + stdout).not.toContain("never-echo");
    expect(fetch).toHaveBeenCalledTimes(5);
    expect(fetch).toHaveBeenCalledWith(
      "https://gitlab.com/api/v4/projects/team%2Fsub%2Fapp/issues?per_page=1",
      expect.objectContaining({ redirect: "manual" }),
    );
    fetch.mockImplementation(async () => Response.json([]));
    expect(await main(["doctor"], env, dir)).toBe(0);
  });
});
