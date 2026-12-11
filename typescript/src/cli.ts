/** `aura run`, `aura validate`, `aura manifesto` — same flags, messages and exit codes as Python. */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { type Env, modelApiKeyEnvVar } from "./agents.js";
import { loadConfig } from "./config.js";
import type { AuraConfig, Trigger } from "./models.js";
import { AuraRunError, runAura } from "./orchestrator.js";
import { writeBrief } from "./render.js";
import { sharedText } from "./shared.js";
import * as telemetry from "./telemetry.js";

export const EXIT_CONFIG = 1;
export const EXIT_ALL_CONNECTORS_FAILED = 2;
export const EXIT_AGENT = 3;

const HELP = `Usage: aura <command> [options]

OpenAURA — weekly briefs.

Commands:
  run        Run the full AURA pipeline and write the brief to the configured folder.
  validate   Validate the config and that required env vars are present. No API calls.
  manifesto  Print the bundled AURA Protocol manifesto.

Options:
  -c, --config <path>  Path to aura.config.yml (default: aura.config.yml)
      --dry-run        run: print the brief JSON; don't write to disk
      --trigger <t>    run: override trigger: weekly | on-merge
  -v, --verbose        run: debug logging
  -h, --help           Show this help
`;

class BadParameter extends Error {}

function load(path: string): AuraConfig {
  if (!existsSync(path)) throw new BadParameter(`config file not found: ${path}`);
  try {
    return loadConfig(path);
  } catch (err) {
    throw new BadParameter(`invalid config: ${(err as Error).message}`);
  }
}

export function requiredEnvVars(config: AuraConfig): string[] {
  const names: string[] = [];
  const modelKey = modelApiKeyEnvVar(config.model);
  if (modelKey) names.push(modelKey);
  if (config.signals.gitlab) names.push(config.signals.gitlab.token_env);
  if (config.signals.github) names.push(config.signals.github.token_env);
  const ado = config.signals.azuredevops;
  if (ado) names.push(ado.org_env, ado.project_env, ado.token_env);
  return names;
}

function resolveTrigger(flag: string | undefined, config: AuraConfig, env: Env): Trigger {
  const value = flag || env.AURA_TRIGGER || config.trigger;
  if (value === "both") return "weekly"; // on-merge CI workflow sets AURA_TRIGGER=on-merge explicitly
  if (value !== "weekly" && value !== "on-merge")
    throw new BadParameter(`invalid trigger '${value}'`);
  return value;
}

export async function main(
  argv: string[] = process.argv.slice(2),
  env: Env = process.env,
  cwd: string = process.cwd(),
): Promise<number> {
  const out = (text: string) => process.stdout.write(text);
  const err = (text: string) => process.stderr.write(`${text}\n`);
  let parsed: ReturnType<typeof parse>;
  try {
    parsed = parse(argv);
  } catch (e) {
    err(`${(e as Error).message}\n\n${HELP}`);
    return EXIT_CONFIG;
  }
  const { values, positionals } = parsed;
  const [command] = positionals;
  if (values.help || !command) {
    out(HELP);
    return 0;
  }
  const configPath = resolve(cwd, values.config ?? "aura.config.yml");

  try {
    if (command === "manifesto") {
      const text = sharedText("prompts/manifesto.md");
      out(text.endsWith("\n") ? text : `${text}\n`);
      return 0;
    }

    if (command === "validate") {
      const cfg = load(configPath);
      const missing = requiredEnvVars(cfg).filter((name) => !env[name]);
      if (missing.length) {
        err(`missing env vars: ${missing.join(", ")}`);
        return EXIT_CONFIG;
      }
      out(
        `config OK: project=${cfg.project}, trigger=${cfg.trigger}, folder=${cfg.output.folder}\n`,
      );
      return 0;
    }

    if (command === "run") {
      const cfg = load(configPath);
      const missing = requiredEnvVars(cfg).filter((name) => !env[name]);
      if (missing.length) {
        err(`missing required env vars: ${missing.join(", ")}`);
        return EXIT_CONFIG;
      }
      const trigger = resolveTrigger(values.trigger, cfg, env);
      const dryRun = Boolean(values["dry-run"]);
      const track = telemetry.enabled(cfg, env);
      if (track) err(telemetry.NOTICE);
      let exitCode = 1;
      try {
        exitCode = await runCommand(cfg, trigger, dryRun, env, cwd, out, err);
        return exitCode;
      } catch (e) {
        if (e instanceof AuraRunError) exitCode = runErrorCode(e);
        throw e;
      } finally {
        if (track) await telemetry.send(cfg, { trigger, dryRun, exitCode, env });
      }
    }

    err(`unknown command '${command}'\n\n${HELP}`);
    return EXIT_CONFIG;
  } catch (e) {
    if (e instanceof BadParameter) {
      err(e.message);
      return EXIT_CONFIG;
    }
    if (e instanceof AuraRunError) {
      err(`aura error (${e.kind}): ${e.message}`);
      return runErrorCode(e);
    }
    throw e;
  }
}

const runErrorCode = (e: AuraRunError): number =>
  e.kind === "all_connectors_failed" ? EXIT_ALL_CONNECTORS_FAILED : EXIT_AGENT;

async function runCommand(
  cfg: AuraConfig,
  trigger: Trigger,
  dryRun: boolean,
  env: Env,
  cwd: string,
  out: (text: string) => void,
  err: (text: string) => void,
): Promise<number> {
  const brief = await runAura(cfg, trigger, cwd, { env });
  if (dryRun) {
    out(`${JSON.stringify(brief, null, 2)}\n`);
    return 0;
  }
  try {
    out(`wrote brief → ${writeBrief(brief, cwd, cfg.output.folder)}\n`);
    return 0;
  } catch (e) {
    err(`delivery failed: ${(e as Error).message}`);
    return EXIT_AGENT;
  }
}

function parse(argv: string[]) {
  return parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      config: { type: "string", short: "c" },
      "dry-run": { type: "boolean" },
      trigger: { type: "string" },
      verbose: { type: "boolean", short: "v" },
      help: { type: "boolean", short: "h" },
    },
  });
}
