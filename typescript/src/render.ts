import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Liquid } from "liquidjs";
import { briefFilename, weeklyFilename } from "./history.js";
import type { Brief } from "./models.js";
import { sharedText } from "./shared.js";

const strict = { strictVariables: true, strictFilters: true };
const briefEngine = new Liquid({ ...strict, outputEscape: "escape" });
const promptEngine = new Liquid(strict);

/** Render the brief with `shared/templates/brief.md.liquid`, HTML-escaping every value. */
export function renderBrief(brief: Brief): string {
  const body = briefEngine.parseAndRenderSync(sharedText("templates/brief.md.liquid"), brief);
  return brief.weeklySnapshot ? `${body}\n<!-- aura-week-v1:${brief.weeklySnapshot} -->\n` : body;
}

/** Render `shared/prompts/<name>.liquid`; JSON payloads arrive pre-serialized. */
export const renderPrompt = (name: string, data: Record<string, unknown> = {}): string =>
  promptEngine.parseAndRenderSync(sharedText(`prompts/${name}.liquid`), data);

export { briefFilename };

export function writeBrief(
  brief: Brief,
  cwd: string,
  folder = "aura-docs",
  onMerge = false,
): string {
  const dir = join(cwd, folder);
  mkdirSync(dir, { recursive: true });
  const name = onMerge
    ? briefFilename(brief).replace(/-brief\.md$/, ".on-merge-brief.md")
    : weeklyFilename(cwd, folder, brief);
  const path = join(dir, name);
  const staging = mkdtempSync(join(dir, ".aura-"));
  try {
    const pending = join(staging, "report");
    writeFileSync(pending, renderBrief(brief), { flag: "wx", mode: 0o600 });
    renameSync(pending, path);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
  return path;
}
