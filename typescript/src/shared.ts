import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Installed: `prepack` copies shared/ to <package>/_shared. Checkout: read <repo>/shared directly.
const bundled = fileURLToPath(new URL("../_shared/", import.meta.url));
export const SHARED_DIR = existsSync(bundled)
  ? bundled
  : fileURLToPath(new URL("../../shared/", import.meta.url));

const cache = new Map<string, string>();

/** Return a file under `shared/` (e.g. `"prompts/manifesto.md"`) as text. */
export function sharedText(relPath: string): string {
  let text = cache.get(relPath);
  if (text === undefined) {
    text = readFileSync(SHARED_DIR + relPath, "utf8");
    cache.set(relPath, text);
  }
  return text;
}
