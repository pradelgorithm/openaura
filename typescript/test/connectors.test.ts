import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AzureDevOpsConnector } from "../src/connectors/azuredevops.js";
import { ConnectorError, httpRequest, redact, requireHttps } from "../src/connectors/base.js";
import { GitHubConnector } from "../src/connectors/github.js";
import { GitLabConnector } from "../src/connectors/gitlab.js";
import { AzureDevOpsConfig, GitHubConfig, GitLabConfig } from "../src/models.js";
import { SHARED_DIR } from "../src/shared.js";
import { type Route, serveFixtures } from "./helpers.js";

afterEach(() => vi.unstubAllGlobals());

const CASES = join(SHARED_DIR, "cases", "connectors");
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/;

/** Dates compare as instants; fetched_at and age_days depend on the wall clock. */
function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalize);
  if (typeof value === "string" && ISO_DATETIME.test(value)) return new Date(value).toISOString();
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => key !== "fetched_at" && key !== "age_days")
        .map(([key, v]) => [key, normalize(v)]),
    );
  }
  return value;
}

describe("connector cases", () => {
  it.each(readdirSync(CASES).sort())("%s", async (name) => {
    const read = (file: string) => JSON.parse(readFileSync(join(CASES, name, file), "utf8"));
    const c = read("case.json") as {
      source: string;
      since: string;
      base_url: string;
      config: unknown;
      org: string;
      project: string;
      routes: Route[];
    };
    const fetchMock = serveFixtures(c.base_url, c.routes);
    const connector =
      c.source === "gitlab"
        ? new GitLabConnector(GitLabConfig.parse(c.config), "test")
        : c.source === "github"
          ? new GitHubConnector(GitHubConfig.parse(c.config), "test")
          : new AzureDevOpsConnector(AzureDevOpsConfig.parse(c.config), c.org, c.project, "test");
    const signals = await connector.fetch(new Date(c.since));
    expect(normalize(signals)).toEqual(normalize(read("expected.json")));
    expect(fetchMock).toHaveBeenCalled();
  });
});

describe("degradation", () => {
  it("returns an error set and never leaks the token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 401, statusText: "Unauthorized" })),
    );
    const connector = new GitHubConnector(GitHubConfig.parse({ repo: "a/b" }), "ghp_secret");
    const signals = await connector.fetchSafely(new Date("2026-04-16T00:00:00Z"));
    expect(signals.error_message).toContain("401");
    expect(JSON.stringify(signals)).not.toContain("ghp_secret");
  });

  it("follows pagination links only on the API host", async () => {
    const fetchMock = vi.fn(
      async () => new Response("[]", { headers: { link: '<http://evil.example/p2>; rel="next"' } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const connector = new GitHubConnector(GitHubConfig.parse({ repo: "a/b" }), "ghp_secret");
    await connector.fetch(new Date("2026-04-16T00:00:00Z"));
    const urls = fetchMock.mock.calls.map((call: unknown[]) => String(call[0]));
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.every((u) => u.startsWith("https://api.github.com/"))).toBe(true);
  });

  it("never follows redirects", async () => {
    const fetchMock = vi.fn(async (_url: URL, _init: RequestInit) => new Response("[]"));
    vi.stubGlobal("fetch", fetchMock);
    await httpRequest("GET", "https://api.github.com/x", { headers: {} });
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ redirect: "error" });
  });

  it("lists an issue labelled both blocker and bug once", async () => {
    const issue = {
      title: "Deploys hang",
      html_url: "https://github.com/a/b/issues/9",
      created_at: "2026-04-20T10:00:00Z",
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: URL) => {
        const label = new URL(url).searchParams.get("labels");
        const body = label === "blocker" || label === "bug" ? [issue] : [];
        return new Response(JSON.stringify(body));
      }),
    );
    const connector = new GitHubConnector(GitHubConfig.parse({ repo: "a/b" }), "t");
    const signals = await connector.fetch(new Date("2026-04-16T00:00:00Z"));
    expect(signals.open_blockers.map((b) => [b.url, b.label_or_tag])).toEqual([
      ["https://github.com/a/b/issues/9", "blocker"],
    ]);
  });

  it("requires tokens and https", () => {
    expect(() => GitHubConnector.fromConfig(GitHubConfig.parse({ repo: "a/b" }), {})).toThrow(
      ConnectorError,
    );
    expect(() =>
      AzureDevOpsConnector.fromConfig(AzureDevOpsConfig.parse({}), { AZURE_DEVOPS_ORG: "o" }),
    ).toThrow(/AZURE_DEVOPS_PROJECT, AZURE_DEVOPS_TOKEN/);
    expect(() => requireHttps("http://example.com")).toThrow(ConnectorError);
    const redacted = redact("Authorization: Bearer abc123 and basic xyz, authorization=raw");
    expect(redacted).not.toMatch(/abc123|xyz|raw/);
  });

  it("keeps Azure DevOps going when an optional section fails", async () => {
    serveFixtures("https://dev.azure.com/acme/demo", [
      { method: "POST", path: "/_apis/wit/wiql", fixtures: ["azuredevops/wiql_completed"] },
      {
        method: "POST",
        path: "/_apis/wit/workitemsbatch",
        fixtures: ["azuredevops/workitemsbatch_completed"],
      },
    ]);
    const connector = new AzureDevOpsConnector(AzureDevOpsConfig.parse({}), "acme", "demo", "test");
    const signals = await connector.fetch(new Date("2026-04-16T00:00:00Z"));
    expect(signals.error_message).toBeNull();
    expect(signals.completed_work_items).toHaveLength(2);
    expect(signals.pipeline_runs).toEqual([]);
  });
});

it("keeps GitLab pagination on the project and flags missing sections", async () => {
  const pages: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: URL, init: RequestInit) => {
      expect(url.host).toBe("gitlab.com");
      expect(new Headers(init.headers).get("PRIVATE-TOKEN")).toBe("test");
      if (url.pathname.endsWith("/merge_requests")) {
        pages.push(url.searchParams.get("page") ?? "");
        if (pages.length === 1)
          return Response.json([], { headers: { link: '<https://example.invalid/>; rel="next"' } });
        return Response.json([
          {
            title: "Merged",
            merged_at: "2026-01-02T00:00:00Z",
            web_url: "https://gitlab.com/a/b/-/merge_requests/4",
          },
        ]);
      }
      if (url.pathname.endsWith("/releases"))
        return Response.json([
          { tag_name: "private", released_at: "2026-01-02T00:00:00Z", _links: { self: "invalid" } },
        ]);
      if (url.pathname.endsWith("/pipelines")) return new Response("private", { status: 403 });
      return Response.json([]);
    }),
  );
  const data = await new GitLabConnector(
    GitLabConfig.parse({ project: "123" }),
    "test",
  ).fetchSafely(new Date("2026-01-01"));
  expect(data.warnings).toEqual(["releases: unavailable", "pipelines: unavailable"]);
  expect(pages).toEqual(["1", "2"]);
  expect(data.merged_prs).toHaveLength(1);
  expect(data.error_message).toBeNull();
});
