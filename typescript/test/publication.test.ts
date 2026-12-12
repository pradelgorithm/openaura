import {
  linkSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { Brief } from "../src/models.js";
import { initialize } from "../src/onboarding.js";
import { renderBrief, writeBrief } from "../src/render.js";
import { sharedText } from "../src/shared.js";

vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  return {
    ...fs,
    linkSync: vi.fn(fs.linkSync),
    renameSync: vi.fn(fs.renameSync),
    writeFileSync: vi.fn(fs.writeFileSync),
  };
});

const fs = await vi.importActual<typeof import("node:fs")>("node:fs");
const setup = { project: "Demo", source: "gitlab", repo: "123" };
const dirs: string[] = [];
function project() {
  const dir = mkdtempSync(join(tmpdir(), "aura-files-"));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  vi.resetAllMocks();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

it("keeps the weekly snapshot through a merge and a failed rerun", () => {
  const cwd = project();
  const brief = Brief.parse(JSON.parse(sharedText("cases/render/full/brief.json")));
  const path = writeBrief({ ...brief, weeklySnapshot: "previous" }, cwd);
  const original = readFileSync(path);
  const merge = writeBrief(brief, cwd, "aura-docs", true);
  expect(merge).toMatch(/acme-app-co\.on-merge-brief\.md$/);
  expect(merge).not.toBe(writeBrief({ ...brief, project: "Acme App Co On Merge" }, cwd));
  expect(readFileSync(merge, "utf8")).toBe(renderBrief(brief));
  expect(readFileSync(path)).toEqual(original);
  const before = readdirSync(dirname(path));
  vi.mocked(renameSync).mockImplementationOnce(() => {
    throw new Error("failed rename");
  });
  expect(() => writeBrief(brief, cwd)).toThrow("failed rename");
  expect(readdirSync(dirname(path))).toEqual(before);
  expect(readFileSync(path)).toEqual(original);
  writeBrief(brief, cwd);
  expect(readFileSync(path, "utf8")).toBe(renderBrief(brief));
});

it.each([true, false])(
  "protects concurrent files when config replacement is %s",
  async (replaceConfig) => {
    const dir = project();
    const config = join(dir, "aura.config.yml");
    const workflow = join(dir, ".gitlab-ci.yml");
    vi.mocked(linkSync).mockImplementation((source, target) => {
      if (target === workflow) {
        if (replaceConfig) {
          unlinkSync(config);
          writeFileSync(config, "user config");
        }
        writeFileSync(workflow, "user workflow");
      }
      fs.linkSync(source, target);
    });
    await expect(initialize(dir, setup)).rejects.toMatchObject({ code: "EEXIST" });
    expect(readFileSync(workflow, "utf8")).toBe("user workflow");
    if (replaceConfig) expect(readFileSync(config, "utf8")).toBe("user config");
    else expect(readdirSync(dir)).toEqual([".gitlab-ci.yml"]);
  },
);

it.each([1, 2])("discards a partial write to starter file %i and allows retry", async (index) => {
  const dir = project();
  let count = 0;
  vi.mocked(writeFileSync).mockImplementation((file, data, options) => {
    if (++count === index) {
      fs.writeFileSync(file, "partial", options);
      throw new Error("disk full");
    }
    fs.writeFileSync(file, data, options);
  });
  await expect(initialize(dir, setup)).rejects.toThrow("disk full");
  expect(readdirSync(dir)).toEqual([]);
  await expect(initialize(dir, setup)).resolves.toBe(".gitlab-ci.yml");
});
