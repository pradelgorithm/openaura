import {
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import type { Env } from "./agents.js";
import { projectUrl } from "./connectors/gitlab.js";
import { AuraConfig } from "./models.js";
import { sharedText } from "./shared.js";

const workflows = new Map([
  ["github", ".github/workflows/aura.yml"],
  ["gitlab", ".gitlab-ci.yml"],
  ["azuredevops", "azure-pipelines.yml"],
]);

type Options = {
  project?: string | undefined;
  source?: string | undefined;
  repo?: string | undefined;
};

export async function initialize(cwd: string, opts: Options) {
  let rl: ReturnType<typeof createInterface> | undefined;
  let lines: AsyncIterator<string> | undefined;
  async function ask(label: string) {
    if (!lines) {
      rl = createInterface({ input: process.stdin, output: process.stdout });
      lines = rl[Symbol.asyncIterator]();
    }
    process.stdout.write(`${label}: `);
    const answer = await lines.next();
    if (answer.done) throw new Error("Input required");
    return answer.value;
  }
  try {
    const project = opts.project ?? (await ask("Project name"));
    const source = opts.source ?? (await ask("Source (github, gitlab, azuredevops)"));
    const filename = workflows.get(source);
    if (!filename || !project.trim()) throw new Error("Invalid source or project");
    const repo =
      opts.repo ??
      (source === "azuredevops" ? "" : await ask("Repository path or GitLab project ID"));
    if (source === "github" && !/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+$/.test(repo))
      throw new Error("Invalid repository");
    const settings =
      source === "azuredevops"
        ? { repos: repo ? [repo] : [] }
        : { [source === "github" ? "repo" : "project"]: repo };
    AuraConfig.parse({ project, signals: { [source]: settings } });
    const config = join(cwd, "aura.config.yml");
    const workflow = join(cwd, filename);
    const template = sharedText(`templates/init/${source}.yml`);
    const text =
      `project: ${JSON.stringify(project)}\ntrigger: weekly\nsignals:\n  ${source}: ${JSON.stringify(settings)}\n`
        .replaceAll("\u0085", "\\u0085")
        .replaceAll("\u2028", "\\u2028")
        .replaceAll("\u2029", "\\u2029");
    const stat = (p: string) => lstatSync(p, { throwIfNoEntry: false });
    if (
      stat(config) ||
      stat(workflow) ||
      (source === "github" &&
        (stat(join(cwd, ".github"))?.isSymbolicLink() || stat(dirname(workflow))?.isSymbolicLink()))
    )
      throw new Error("Existing file or link");
    mkdirSync(dirname(workflow), { recursive: true });
    const staging = mkdtempSync(join(cwd, ".aura-init-"));
    try {
      const pending = join(staging, "config");
      const starter = join(staging, "workflow");
      writeFileSync(pending, text, { flag: "wx" });
      writeFileSync(starter, template, { flag: "wx" });
      // Hard links publish complete files without replacing a concurrent creator's work.
      linkSync(pending, config);
      try {
        linkSync(starter, workflow);
      } catch (e) {
        const original = lstatSync(pending, { bigint: true });
        const current = lstatSync(config, { bigint: true, throwIfNoEntry: false });
        if (current?.ino === original.ino && current.dev === original.dev) unlinkSync(config);
        throw e;
      }
    } finally {
      rmSync(staging, { recursive: true, force: true });
    }
    return filename;
  } finally {
    rl?.close();
  }
}

type Probe = [string, string, Record<string, string>];
function probes(cfg: AuraConfig, env: Env) {
  const checks: Probe[] = [];
  const { github: g, gitlab: lab, azuredevops: a } = cfg.signals;
  if (g) {
    const base = `https://api.github.com/repos/${g.repo.split("/").map(encodeURIComponent).join("/")}`;
    for (const path of ["pulls", "issues", "commits"])
      checks.push([
        `github ${path}`,
        `${base}/${path}?per_page=1`,
        { "X-GitHub-Api-Version": "2026-03-10", Authorization: `Bearer ${env[g.token_env]}` },
      ]);
  }
  if (lab) {
    for (const path of ["merge_requests", "issues", "repository/commits", "releases", "pipelines"])
      checks.push([
        `gitlab ${path}`,
        `${projectUrl(lab.project)}/${path}?per_page=1`,
        { "PRIVATE-TOKEN": env[lab.token_env] ?? "" },
      ]);
  }
  if (a) {
    const base = `https://dev.azure.com/${encodeURIComponent(env[a.org_env] ?? "")}/${encodeURIComponent(env[a.project_env] ?? "")}/_apis/`;
    const auth = {
      Authorization: `Basic ${Buffer.from(`:${env[a.token_env]}`).toString("base64")}`,
    };
    for (const path of [
      "wit/workitemtypes",
      "pipelines",
      ...a.repos.map((r) => `git/repositories/${encodeURIComponent(r)}`),
    ])
      checks.push([`azuredevops ${path.split("/")[0]}`, `${base + path}?api-version=7.1`, auth]);
  }
  return checks;
}

export async function diagnose(cfg: AuraConfig, env: Env) {
  const errors: string[] = [];
  for (const [label, url, headers] of probes(cfg, env)) {
    try {
      const response = await fetch(url, {
        headers,
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
      });
      await response.body?.cancel();
      if (!response.ok) errors.push(`${label} returned HTTP ${response.status}`);
      else if (!response.headers.get("content-type")?.includes("json"))
        errors.push(`${label} returned an unexpected response`);
    } catch {
      errors.push(`${label} connection failed`);
    }
  }
  return errors;
}
