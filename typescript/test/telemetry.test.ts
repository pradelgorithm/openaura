import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EXIT_AGENT, EXIT_ALL_CONNECTORS_FAILED, EXIT_CONFIG, main } from "../src/cli.js";
import { AuraConfig } from "../src/models.js";
import { AuraRunError, runAura } from "../src/orchestrator.js";
import { SHARED_DIR } from "../src/shared.js";
import * as telemetry from "../src/telemetry.js";

vi.mock("../src/orchestrator.js", async (original) => ({
  ...(await original<typeof import("../src/orchestrator.js")>()),
  runAura: vi.fn(),
}));

let stderr = "";
vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
  stderr += String(chunk);
  return true;
});
vi.spyOn(process.stdout, "write").mockImplementation(() => true);
afterEach(() => {
  stderr = "";
  vi.unstubAllGlobals();
});

const CASES = join(SHARED_DIR, "cases", "telemetry");

describe("shared telemetry cases", () => {
  it.each(readdirSync(CASES).sort())("%s", (name) => {
    const read = (file: string) => JSON.parse(readFileSync(join(CASES, name, file), "utf8"));
    const c = read("case.json");
    const expected = read("expected.json");
    const cfg = AuraConfig.parse(c.config);
    const props = telemetry.properties(cfg, {
      trigger: c.trigger,
      dryRun: c.dry_run,
      exitCode: c.exit_code,
      env: c.env,
    });
    expect(props).toEqual(expected.properties);
    expect(telemetry.distinctId(cfg)).toBe(expected.distinct_id);
  });
});

describe("opt-out", () => {
  const cfg = (on: boolean) =>
    AuraConfig.parse({ project: "p", signals: { github: { repo: "o/r" } }, telemetry: on });
  it.each([
    [{}, true, true],
    [{ AURA_TELEMETRY: "0" }, true, false],
    [{ AURA_TELEMETRY: "Off" }, true, false],
    [{ DO_NOT_TRACK: "1" }, true, false],
    [{ DO_NOT_TRACK: "0" }, true, true],
    [{}, false, false],
  ])("%j with telemetry: %s → %s", (env, on, expected) => {
    expect(telemetry.enabled(cfg(on), env)).toBe(expected);
  });
});

describe("aura run", () => {
  const dir = () => {
    const d = mkdtempSync(join(tmpdir(), "aura-telemetry-"));
    writeFileSync(join(d, "aura.config.yml"), "project: p\nsignals:\n  github:\n    repo: o/r\n");
    return d;
  };
  const env = { GITHUB_TOKEN: "ghp_secret", ANTHROPIC_API_KEY: "sk-secret" };

  it("sends one anonymous event with the exit code, and prints the notice", async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    expect(await main(["run", "--trigger", "x"], env, dir())).toBe(EXIT_CONFIG);
    expect(fetchMock).not.toHaveBeenCalled(); // the pipeline never started

    vi.mocked(runAura).mockRejectedValueOnce(new AuraRunError("all_connectors_failed", "none"));
    expect(await main(["run"], env, dir())).toBe(EXIT_ALL_CONNECTORS_FAILED);
    expect(stderr).toContain("AURA_TELEMETRY=0");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${telemetry.HOST}/i/v1/analytics/events`);
    const sent = String(init?.body);
    const [event] = JSON.parse(sent).batch;
    expect(event.event).toBe("aura_run");
    expect(event.options).toEqual({ process_person_profile: false });
    expect(event.properties.exit_code).toBe(EXIT_ALL_CONNECTORS_FAILED);
    expect(sent).not.toMatch(/ghp_secret|sk-secret|o\/r/);
  });

  it("sends nothing when opted out", async () => {
    const fetchMock = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    vi.mocked(runAura).mockRejectedValueOnce(new AuraRunError("agent", "boom"));
    expect(await main(["run"], { ...env, AURA_TELEMETRY: "0" }, dir())).toBe(EXIT_AGENT);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(stderr).not.toContain("AURA_TELEMETRY=0");
  });

  it("keeps the exit code when the send fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("network down");
      }),
    );
    vi.mocked(runAura).mockRejectedValueOnce(new AuraRunError("agent", "boom"));
    expect(await main(["run"], env, dir())).toBe(EXIT_AGENT);
  });
});
