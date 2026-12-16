/** `aura run`, `aura validate`, `aura manifesto` — same flags, messages and exit codes as Python. */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { type Env, modelApiKeyEnvVar } from "./agents.js";
import { loadConfig } from "./config.js";
import { type AuraConfig, Brief, type Trigger } from "./models.js";
import { diagnose, initialize } from "./onboarding.js";
import { AuraRunError, runAura } from "./orchestrator.js";
import { renderBrief, writeBrief } from "./render.js";
import { sharedText } from "./shared.js";
import * as telemetry from "./telemetry.js";

export const EXIT_CONFIG = 1;
export const EXIT_ALL_CONNECTORS_FAILED = 2;
export const EXIT_AGENT = 3;

const HELP = `Usage: aura <command> [options]

OpenAURA — weekly briefs.

Commands:
  init       Create a config and weekly CI starter without overwriting files.
  doctor     Check config, environment and source read access without model calls.
  demo       Print a fictional brief offline, without credentials.
  run        Run the full AURA pipeline and write the brief to the configured folder.
  validate   Validate the config and that required env vars are present. No API calls.
  feedback   Say whether a brief was useful. Fixed choices only: never text or brief content.
  manifesto  Print the bundled AURA Protocol manifesto.

Options:
      --project <name> init: project name
      --source <name>  init: github, gitlab or azuredevops
      --repo <path>    init: repository path or GitLab project ID (optional on Azure)
      --offline        doctor: skip connector requests
  -c, --config <path>  Path to aura.config.yml (default: aura.config.yml)
      --dry-run        run: print the brief JSON; don't write to disk. feedback: print the event; send nothing
      --trigger <t>    run: override trigger: weekly | on-merge
  -v, --verbose        run: debug logging
      --useful <yes|no>  feedback: was the brief useful (required)
      --reason <choice>  feedback: accurate | actionable | stale | wrong | missing | too-long
      --reader <who>     feedback: human | agent (default: human)
      --role <role>      feedback: pm | engineer | manager | executive
  -h, --help           Show this help
`;

class BadParameter extends Error {}

const FEEDBACK_OPTIONS = ["useful", "reason", "reader", "role", "config", "dry-run"];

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
    if (command === "demo") {
      out(`${renderBrief(Brief.parse(JSON.parse(sharedText("templates/demo.json")))).trimEnd()}\n`);
      return 0;
    }
    if (command === "init") {
      try {
        const path = await initialize(cwd, values);
        out(`Created aura.config.yml and ${path}. Set credentials and run aura doctor.\n`);
        return 0;
      } catch {
        err("Init failed. Check your project, source, repository and existing files.");
        return EXIT_CONFIG;
      }
    }
    if (command === "doctor") {
      let cfg: AuraConfig;
      try {
        cfg = loadConfig(configPath);
      } catch {
        err("Missing or invalid configuration.");
        return EXIT_CONFIG;
      }
      const names = requiredEnvVars(cfg);
      if (
        !modelApiKeyEnvVar(cfg.model) ||
        !cfg.model.slice(cfg.model.indexOf(":") + 1).trim() ||
        names.some((name) => typeof name !== "string" || !/^[A-Za-z_][A-Za-z_0-9]*$/.test(name))
      ) {
        err("Check model provider and environment variable names.");
        return EXIT_CONFIG;
      }
      const missing = names.filter((name) => !env[name]?.trim());
      if (missing.length) {
        err(`Missing environment variables: ${missing.join(", ")}`);
        return EXIT_CONFIG;
      }
      out("Configuration and environment OK. Model credentials were not tested.\n");
      if (!values.offline) {
        const errors = await diagnose(cfg, env);
        if (errors.length) {
          for (const message of errors) err(message);
          err("Check connectivity, token permissions and project access.");
          return EXIT_CONFIG;
        }
        out("Source read checks passed.\n");
      }
      return 0;
    }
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

    if (command === "feedback") {
      const cfg = load(configPath);
      let props: Record<string, unknown>;
      try {
        // Free text has nowhere to go: a stray argument is an error, not a note.
        if (positionals.length > 1) throw new Error(`unexpected argument '${positionals[1]}'`);
        const stray = Object.keys(values).find((name) => !FEEDBACK_OPTIONS.includes(name));
        if (stray) throw new Error(`--${stray} is not a feedback option`);
        props = telemetry.feedbackProperties(values);
      } catch (e) {
        throw new BadParameter((e as Error).message);
      }
      const event = telemetry.buildEvent("aura_feedback", cfg, props);
      out(`${JSON.stringify(event, null, 2)}\n`);
      if (values["dry-run"] || !telemetry.enabled(cfg, env)) {
        err(telemetry.FEEDBACK_NOT_SENT);
        return 0;
      }
      err(
        (await telemetry.deliver(event)) ? telemetry.FEEDBACK_SENT : telemetry.FEEDBACK_UNCONFIRMED,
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
      if (track) err(telemetry.notice(cfg, env));
      let exitCode = 1;
      let brief: Brief | undefined;
      try {
        exitCode = await runCommand(cfg, trigger, dryRun, env, cwd, out, err, (b) => {
          brief = b;
        });
        return exitCode;
      } catch (e) {
        if (e instanceof AuraRunError) exitCode = runErrorCode(e);
        throw e;
      } finally {
        if (track) await telemetry.send(cfg, { trigger, dryRun, exitCode, env }, brief);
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
  onBrief: (brief: Brief) => void,
): Promise<number> {
  const brief = await runAura(cfg, trigger, cwd, { env });
  onBrief(brief);
  if (dryRun) {
    out(`${JSON.stringify(brief, null, 2)}\n`);
    return 0;
  }
  try {
    const path = writeBrief(brief, cwd, cfg.output.folder, trigger === "on-merge");
    out(`wrote brief → ${path}\n`);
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
      project: { type: "string" },
      source: { type: "string" },
      repo: { type: "string" },
      offline: { type: "boolean" },
      config: { type: "string", short: "c" },
      "dry-run": { type: "boolean" },
      trigger: { type: "string" },
      verbose: { type: "boolean", short: "v" },
      useful: { type: "string" },
      reason: { type: "string" },
      reader: { type: "string" },
      role: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
}
