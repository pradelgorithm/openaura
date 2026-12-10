import { readFileSync } from "node:fs";
import { join } from "node:path";
import { vi } from "vitest";
import { SHARED_DIR } from "../src/shared.js";

export interface Route {
  method: string;
  path: string;
  query?: Record<string, string>;
  fixtures: string[];
}

export const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(SHARED_DIR, "fixtures", `${name}.json`), "utf8"));

/** Stub global fetch: each route answers with its fixtures in order (the last one repeats). */
export function serveFixtures(baseUrl: string, routes: Route[]) {
  const queues = routes.map((route) => ({ ...route, left: [...route.fixtures] }));
  const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const route = queues.find(
      (r) =>
        r.method === (init?.method ?? "GET") &&
        decodeURIComponent(url.origin + url.pathname) === baseUrl + r.path &&
        Object.entries(r.query ?? {}).every(([k, v]) => url.searchParams.get(k) === v),
    );
    if (!route) return new Response("not mocked", { status: 404, statusText: "Not Found" });
    const name = (route.left.length > 1 ? route.left.shift() : route.left[0]) as string;
    return Response.json(fixture(name));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export const GITHUB_ROUTES: Route[] = JSON.parse(
  readFileSync(join(SHARED_DIR, "cases", "connectors", "github", "case.json"), "utf8"),
).routes;
