import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Liquid } from "liquidjs";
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

export function briefFilename(brief: Pick<Brief, "project" | "period_end">): string {
  const slug =
    brief.project
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "project";
  return `${brief.period_end}-${slug}-brief.md`;
}

export function writeBrief(brief: Brief, cwd: string, folder = "aura-docs"): string {
  const dir = join(cwd, folder);
  mkdirSync(dir, { recursive: true });
  const path = join(dir, briefFilename(brief));
  writeFileSync(path, renderBrief(brief), "utf8");
  return path;
}
