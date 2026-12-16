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

const FEEDBACK_CASES = join(SHARED_DIR, "cases", "feedback");

describe("shared feedback cases", () => {
  it.each(readdirSync(FEEDBACK_CASES).sort())("%s", (name) => {
    const read = (file: string) =>
      JSON.parse(readFileSync(join(FEEDBACK_CASES, name, file), "utf8"));
    const expected = read("expected.json");
    if (expected.invalid) expect(() => telemetry.feedbackProperties(read("case.json"))).toThrow();
    else expect(telemetry.feedbackProperties(read("case.json"))).toEqual(expected.properties);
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

  it("sends one event with the exit code, and prints the notice", async () => {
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

describe("aura feedback", () => {
  const dir = () => {
    const d = mkdtempSync(join(tmpdir(), "aura-feedback-"));
    writeFileSync(join(d, "aura.config.yml"), "project: p\nsignals:\n  github:\n    repo: o/r\n");
    return d;
  };
  const stubFetch = () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };

  it("sends only the fixed choices", async () => {
    const fetchMock = stubFetch();
    const args = ["feedback", "--useful", "no", "--reason", "stale", "--reader", "agent"];
    expect(await main(args, {}, dir())).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sent = String(fetchMock.mock.calls[0]?.[1]?.body);
    const [event] = JSON.parse(sent).batch;
    expect(event.event).toBe("aura_feedback");
    expect(event.options).toEqual({ process_person_profile: false });
    expect(Object.keys(event.properties).sort()).toEqual(
      ["os", "reader", "reason", "runtime", "runtime_version", "useful", "version"].sort(),
    );
    expect(event.properties.useful).toBe(false);
    expect(sent).not.toMatch(/o\/r/);
    expect(stderr).toContain("Sent the event above");
  });

  it.each([
    [["--dry-run"], {}],
    [[], { AURA_TELEMETRY: "0" }],
    [[], { DO_NOT_TRACK: "1" }],
  ])("prints and sends nothing with %j %j", async (extra, env) => {
    const fetchMock = stubFetch();
    expect(await main(["feedback", "--useful", "yes", ...extra], env, dir())).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(stderr).toContain("Nothing was sent");
  });

  it.each([
    [["--useful", "no", "--reason", "the Q3 numbers for Acme are wrong"]],
    [["--useful", "yes", "the brief was great"]],
    [["--reason", "stale"]],
  ])("rejects free text: %j", async (args) => {
    const fetchMock = stubFetch();
    expect(await main(["feedback", ...args], {}, dir())).toBe(EXIT_CONFIG);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
