"""Pseudonymous usage telemetry: one event per ``aura run``, never brief content.

Every field and the opt-out: https://github.com/pradelgorithm/openaura/wiki/Telemetry
"""

from __future__ import annotations

import contextlib
import hashlib
import platform
import re
import sys
import threading
import uuid
from collections.abc import Mapping
from datetime import UTC, datetime

import httpx

from openaura import __version__
from openaura.agents._core import model_id
from openaura.models.config import AuraConfig

HOST = "https://eu.i.posthog.com"
# Each provider's public model families (OpenRouter: its public vendor/model catalog slugs).
# Anything else, such as fine-tunes ("ft:…:org:…"), deployment names, URLs or typos, is "custom".
_PUBLIC_MODELS = {
    "anthropic": re.compile(r"claude-(?:opus|sonnet|haiku|fable|\d)[a-z0-9.-]*"),
    "openai": re.compile(r"(?:gpt-\d|o\d|chatgpt-)[a-z0-9.-]*"),
    "google": re.compile(r"(?:gemini|gemma)-\d[a-z0-9.-]*"),
    "openrouter": re.compile(r"[a-z0-9-]+/[a-z0-9._-]+(?::[a-z]+)?"),
}
TOKEN = "phc_ph3UvkGzDY249n5XSVFJ6kTSQhK6G84QDed7H2gqpH7c"  # noqa: S105 - public, write-only project token
NOTICE = (
    "OpenAURA sends pseudonymous usage data (version, model, sources, exit code; never brief "
    "content). Opt out with AURA_TELEMETRY=0: https://github.com/pradelgorithm/openaura/wiki/Telemetry"
)


def enabled(config: AuraConfig, env: Mapping[str, str]) -> bool:
    if env.get("DO_NOT_TRACK", "").strip().lower() not in ("", "0", "false"):
        return False
    if env.get("AURA_TELEMETRY", "").strip().lower() in ("0", "false", "off", "no"):
        return False
    return config.telemetry


def distinct_id(config: AuraConfig) -> str:
    """Pseudonymous project ID: a hash of the GitHub repo slug, else of the project name."""
    key = config.signals.github.repo if config.signals.github else config.project
    return hashlib.sha256(f"openaura:{key}".encode()).hexdigest()[:16]


def _ci(env: Mapping[str, str]) -> str:
    if env.get("GITHUB_ACTIONS") == "true":
        return "github-actions"
    if env.get("TF_BUILD"):
        return "azure-pipelines"
    if env.get("GITLAB_CI"):
        return "gitlab"
    return "other" if env.get("CI") == "true" else "none"


def properties(
    config: AuraConfig, *, trigger: str, dry_run: bool, exit_code: int, env: Mapping[str, str]
) -> dict[str, object]:
    """The language-neutral part of the event (``shared/cases/telemetry``)."""
    provider, _, model = model_id(config.model).partition(":")
    public = _PUBLIC_MODELS.get(provider)
    return {
        "model_provider": provider if public else "other",
        "model": model if public and len(model) <= 100 and public.fullmatch(model) else "custom",
        "trigger": trigger,
        "sources": [
            s for s in ("azuredevops", "github", "gitlab") if getattr(config.signals, s) is not None
        ],
        "kpi_count": len(config.kpis),
        "custom_kpi_count": len(config.custom_kpis),
        "dry_run": dry_run,
        "exit_code": exit_code,
        "ci": _ci(env),
    }


def send(
    config: AuraConfig, *, trigger: str, dry_run: bool, exit_code: int, env: Mapping[str, str]
) -> None:
    """Send the event (PostHog capture v1). Never raises; returns within 2 seconds."""
    now = datetime.now(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    event = {
        "event": "aura_run",
        "uuid": str(uuid.uuid4()),
        "distinct_id": distinct_id(config),
        "timestamp": now,
        "options": {"process_person_profile": False},
        "properties": {
            **properties(config, trigger=trigger, dry_run=dry_run, exit_code=exit_code, env=env),
            "version": __version__,
            "runtime": "python",
            "runtime_version": platform.python_version(),
            "os": sys.platform,
        },
    }
    headers = {
        "Authorization": f"Bearer {TOKEN}",
        "User-Agent": f"openaura/{__version__}",
        "PostHog-Sdk-Info": f"openaura-python/{__version__}",
        "PostHog-Request-Id": str(uuid.uuid4()),
        "PostHog-Attempt": "1",
        "PostHog-Request-Timestamp": now,
    }

    def post() -> None:
        with contextlib.suppress(Exception):  # telemetry must never affect a run
            httpx.post(
                f"{HOST}/i/v1/analytics/events",
                json={"created_at": now, "batch": [event]},
                headers=headers,
                timeout=2,
            )

    # httpx's timeout is per network step; the daemon thread gives the whole send one deadline.
    with contextlib.suppress(Exception):  # e.g. no thread can be started: keep the run's result
        thread = threading.Thread(target=post, daemon=True)
        thread.start()
        thread.join(2)
