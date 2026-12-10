import { SignalSet, type SourceName } from "../models.js";

/** Raised for setup problems (missing env vars, plain-http URLs); mapped to an error SignalSet. */
export class ConnectorError extends Error {}

/** A non-2xx response or a network failure. */
export class HttpError extends Error {}

export function requireHttps(url: string): string {
  if (!url.startsWith("https://")) {
    throw new ConnectorError(`connector base URL must be https://, got: '${url}'`);
  }
  return url;
}

/** Remove anything that could leak a bearer or basic token from an error message. */
export function redact(message: string): string {
  // Tokens after Bearer/Basic first: "Authorization: Bearer <t>" would otherwise only lose "Bearer".
  return message
    .replace(/(bearer\s+)\S+/gi, "$1***")
    .replace(/(basic\s+)\S+/gi, "$1***")
    .replace(/(authorization[:=]\s*)\S+/gi, "$1***")
    .slice(0, 500);
}

export const errorSet = (source: SourceName, message: string): SignalSet =>
  SignalSet.parse({ source, error_message: message });

/** Never throws: a failing connector degrades the brief instead of aborting the run. */
export async function fetchSafely(
  source: SourceName,
  fetchSignals: () => Promise<SignalSet>,
): Promise<SignalSet> {
  try {
    return await fetchSignals();
  } catch (err) {
    const message = redact(err instanceof Error ? err.message : String(err));
    console.warn(`connector ${source} failed: ${message}`);
    return errorSet(source, message);
  }
}

/** Normalize like Pydantic's HttpUrl (WHATWG URL rules), so both languages emit the same URLs. */
export const href = (url: string): string => new URL(url).href;

/** ISO 8601 in UTC without milliseconds, as the Python connectors send it. */
export const iso = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, "Z");

export const isHttpError = (err: unknown): boolean => err instanceof HttpError;

export async function httpRequest(
  method: "GET" | "POST",
  url: string,
  options: {
    headers: Record<string, string>;
    params?: Record<string, string | number>;
    body?: unknown;
  },
): Promise<Response> {
  const target = new URL(url);
  for (const [key, value] of Object.entries(options.params ?? {})) {
    target.searchParams.set(key, String(value));
  }
  let response: Response;
  try {
    response = await fetch(target, {
      method,
      headers:
        options.body === undefined
          ? options.headers
          : { ...options.headers, "Content-Type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      redirect: "error", // like httpx in the Python build: a redirect never takes the token elsewhere
      signal: AbortSignal.timeout(30_000),
    });
  } catch (err) {
    throw new HttpError(
      `request to ${target.origin}${target.pathname} failed: ${(err as Error).message}`,
    );
  }
  if (!response.ok) {
    throw new HttpError(
      `${response.status} ${response.statusText} for ${target.origin}${target.pathname}`,
    );
  }
  return response;
}
