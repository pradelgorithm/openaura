"""Typer CLI entrypoint — ``aura run`` and ``aura validate``."""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import sys
from pathlib import Path
from typing import Annotated

import typer
import yaml
from pydantic import ValidationError

from openaura import onboarding, telemetry
from openaura.agents._core import model_api_key_env_var
from openaura.agents.orchestrator import AuraRunError, run_aura
from openaura.manifesto import load_manifesto
from openaura.models.brief import Brief
from openaura.models.config import AuraConfig, Trigger
from openaura.output import markdown as md_out
from openaura.shared import shared_text

app = typer.Typer(add_completion=False, no_args_is_help=True, help="OpenAURA — weekly briefs.")
log = logging.getLogger("openaura")

EXIT_CONFIG = 1
EXIT_ALL_CONNECTORS_FAILED = 2
EXIT_AGENT = 3


def _resolve_trigger(flag: str | None, config: AuraConfig, env: dict[str, str]) -> Trigger:
    value = flag or env.get("AURA_TRIGGER") or config.trigger
    if value == "both":
        return "weekly"  # on-merge CI workflow sets AURA_TRIGGER=on-merge explicitly
    if value not in {"weekly", "on-merge"}:
        raise typer.BadParameter(f"invalid trigger {value!r}")
    return value  # type: ignore[return-value]


def _load_config(path: Path) -> AuraConfig:
    if not path.is_file():
        raise typer.BadParameter(f"config file not found: {path}")
    try:
        return AuraConfig.from_yaml(path)
    except (TypeError, ValidationError, ValueError) as exc:
        raise typer.BadParameter(f"invalid config: {exc}") from exc


def _required_env_vars(config: AuraConfig) -> list[str]:
    names: list[str] = []
    model_key = model_api_key_env_var(config.model)
    if model_key is not None:
        names.append(model_key)
    if config.signals.gitlab is not None:
        names.append(config.signals.gitlab.token_env)
    if config.signals.github is not None:
        names.append(config.signals.github.token_env)
    if config.signals.azuredevops is not None:
        ado = config.signals.azuredevops
        names.extend([ado.org_env, ado.project_env, ado.token_env])
    return names


def _check_env(names: list[str], env: dict[str, str]) -> list[str]:
    return [name for name in names if not env.get(name)]


@app.command()
def run(
    config: Annotated[Path, typer.Option("--config", "-c", help="Path to aura.config.yml.")] = Path(
        "aura.config.yml"
    ),
    dry_run: Annotated[
        bool, typer.Option("--dry-run", help="Print the brief JSON; don't write to disk.")
    ] = False,
    trigger: Annotated[
        str | None, typer.Option("--trigger", help="Override trigger: weekly | on-merge.")
    ] = None,
    verbose: Annotated[bool, typer.Option("--verbose", "-v", help="Debug logging.")] = False,
) -> None:
    """Run the full AURA pipeline and write the brief to the configured folder."""
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s — %(message)s",
    )
    env = dict(os.environ)
    cfg: AuraConfig | None = None
    active_trigger: Trigger | None = None
    brief: Brief | None = None
    code = 0
    try:
        try:
            cfg = _load_config(config)
            missing = _check_env(_required_env_vars(cfg), env)
            if missing:
                typer.secho(
                    f"missing required env vars: {', '.join(missing)}",
                    fg=typer.colors.RED,
                    err=True,
                )
                raise typer.Exit(EXIT_CONFIG)
            active_trigger = _resolve_trigger(trigger, cfg, env)
            if telemetry.enabled(cfg, env):
                typer.secho(telemetry.notice(cfg, env), err=True)
            brief = asyncio.run(run_aura(cfg, active_trigger, Path.cwd(), env=env))
        except typer.BadParameter as exc:
            typer.secho(str(exc), fg=typer.colors.RED, err=True)
            raise typer.Exit(EXIT_CONFIG) from exc
        except AuraRunError as exc:
            typer.secho(f"aura error ({exc.kind}): {exc.message}", fg=typer.colors.RED, err=True)
            raise typer.Exit(
                EXIT_ALL_CONNECTORS_FAILED if exc.kind == "all_connectors_failed" else EXIT_AGENT
            ) from exc

        if dry_run:
            sys.stdout.write(brief.model_dump_json(indent=2))
            sys.stdout.write("\n")
            raise typer.Exit(0)

        try:
            path = md_out.write(
                brief, Path.cwd(), folder=cfg.output.folder, on_merge=active_trigger == "on-merge"
            )
            typer.secho(f"wrote brief → {path}", fg=typer.colors.GREEN)
        except Exception as exc:
            typer.secho(f"delivery failed: {exc}", fg=typer.colors.RED, err=True)
            raise typer.Exit(EXIT_AGENT) from exc
    except typer.Exit as exc:
        code = exc.exit_code
        raise
    except KeyboardInterrupt:
        code = 130
        raise
    except Exception:
        code = 1
        raise
    finally:
        if cfg is not None and active_trigger is not None and telemetry.enabled(cfg, env):
            telemetry.send(
                cfg,
                trigger=active_trigger,
                dry_run=dry_run,
                exit_code=code,
                env=env,
                brief=brief,
            )


@app.command()
def validate(
    config: Annotated[Path, typer.Option("--config", "-c", help="Path to aura.config.yml.")] = Path(
        "aura.config.yml"
    ),
) -> None:
    """Validate the config and that required env vars are present. No API calls."""
    env = dict(os.environ)
    try:
        cfg = _load_config(config)
    except typer.BadParameter as exc:
        typer.secho(str(exc), fg=typer.colors.RED, err=True)
        raise typer.Exit(EXIT_CONFIG) from exc
    missing = _check_env(_required_env_vars(cfg), env)
    if missing:
        typer.secho(f"missing env vars: {', '.join(missing)}", fg=typer.colors.RED, err=True)
        raise typer.Exit(EXIT_CONFIG)
    typer.secho(
        f"config OK: project={cfg.project}, trigger={cfg.trigger}, folder={cfg.output.folder}",
        fg=typer.colors.GREEN,
    )


@app.command()
def feedback(
    *,
    useful: Annotated[str, typer.Option("--useful", help="Was the brief useful: yes | no.")],
    reason: Annotated[
        str | None,
        typer.Option("--reason", help="One of: " + " | ".join(telemetry.REASONS) + "."),
    ] = None,
    reader: Annotated[
        str, typer.Option("--reader", help="Who read the brief: human | agent.")
    ] = "human",
    role: Annotated[
        str | None,
        typer.Option("--role", help="Your role: " + " | ".join(telemetry.ROLES) + "."),
    ] = None,
    config: Annotated[Path, typer.Option("--config", "-c", help="Path to aura.config.yml.")] = Path(
        "aura.config.yml"
    ),
    dry_run: Annotated[
        bool, typer.Option("--dry-run", help="Print the event; send nothing.")
    ] = False,
) -> None:
    """Say whether a brief was useful. Fixed choices only: never text or brief content."""
    try:
        cfg = _load_config(config)
        props = telemetry.feedback_properties(
            useful=useful, reason=reason, reader=reader, role=role
        )
    except (typer.BadParameter, ValueError) as exc:
        typer.secho(str(exc), fg=typer.colors.RED, err=True)
        raise typer.Exit(EXIT_CONFIG) from exc
    event = telemetry.event("aura_feedback", cfg, props)
    sys.stdout.write(json.dumps(event, indent=2) + "\n")
    if dry_run or not telemetry.enabled(cfg, dict(os.environ)):
        typer.secho(telemetry.FEEDBACK_NOT_SENT, err=True)
        return
    if telemetry.deliver(event):
        typer.secho(telemetry.FEEDBACK_SENT, err=True)
    else:
        typer.secho(telemetry.FEEDBACK_UNCONFIRMED, fg=typer.colors.YELLOW, err=True)


@app.command()
def init(
    project: Annotated[str | None, typer.Option("--project")] = None,
    source: Annotated[str | None, typer.Option("--source")] = None,
    repo: Annotated[str | None, typer.Option("--repo")] = None,
) -> None:
    """Create a config and weekly CI starter without overwriting files."""
    if project is None:
        project = typer.prompt("Project name")
    if source is None:
        source = typer.prompt("Source (github, gitlab, azuredevops)")
    if repo is None and source in {"github", "gitlab"}:
        repo = typer.prompt("Repository path or GitLab project ID")
    try:
        path = onboarding.initialize(Path.cwd(), project, source, repo or "")
    except (OSError, ValueError) as exc:
        typer.echo(
            "Init failed. Check your project, source, repository and existing files.", err=True
        )
        raise typer.Exit(EXIT_CONFIG) from exc
    typer.echo(f"Created aura.config.yml and {path}. Set credentials and run aura doctor.")


@app.command()
def doctor(
    config: Annotated[Path, typer.Option("--config", "-c")] = Path("aura.config.yml"),
    offline: Annotated[bool, typer.Option("--offline", help="Skip connector requests.")] = False,
) -> None:
    """Check config, environment and read access without calling the model."""
    try:
        cfg = AuraConfig.from_yaml(config)
    except (OSError, yaml.YAMLError, ValueError, TypeError) as exc:
        typer.echo("Missing or invalid configuration.", err=True)
        raise typer.Exit(EXIT_CONFIG) from exc
    env = dict(os.environ)
    names = _required_env_vars(cfg)
    if (
        not model_api_key_env_var(cfg.model)
        or not cfg.model.split(":", 1)[-1].strip()
        or not all(re.fullmatch(r"[A-Za-z_][A-Za-z_0-9]*", name) for name in names)
    ):
        typer.echo("Check model provider and environment variable names.", err=True)
        raise typer.Exit(EXIT_CONFIG)
    missing = [name for name in names if not env.get(name, "").strip()]
    if missing:
        typer.echo("Missing environment variables: " + ", ".join(missing), err=True)
        raise typer.Exit(EXIT_CONFIG)
    typer.echo("Configuration and environment OK. Model credentials were not tested.")
    if not offline:
        errors = onboarding.diagnose(cfg, env)
        if errors:
            for error in errors:
                typer.echo(error, err=True)
            typer.echo("Check connectivity, token permissions and project access.", err=True)
            raise typer.Exit(EXIT_CONFIG)
        typer.echo("Source read checks passed.")


@app.command()
def demo() -> None:
    """Print a fictional brief offline, without credentials."""
    brief = Brief.model_validate_json(shared_text("templates/demo.json"))
    typer.echo(md_out.render(brief).rstrip())


@app.command()
def manifesto() -> None:
    """Print the bundled AURA Protocol manifesto."""
    text = load_manifesto()
    sys.stdout.write(text)
    if not text.endswith("\n"):
        sys.stdout.write("\n")


if __name__ == "__main__":
    app()
