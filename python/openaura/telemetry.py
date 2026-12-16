"""Pseudonymous telemetry: one event per ``aura run`` or ``aura feedback``, never brief content.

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
from openaura.models.brief import Brief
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
NOTICE_ENHANCED = (
    "OpenAURA sends pseudonymous usage data: version, model, sources, exit code, plus enhanced "
    "data (counts of commits, merged PRs, closed issues, completed work items, releases and "
    "degraded sources; a contributor band; the brief's section counts and confidence; and the "
    "team profile you declared). Never brief content, names or URLs. Basic only: "
    "AURA_TELEMETRY_ENHANCED=0. Off: AURA_TELEMETRY=0. "
    "https://github.com/pradelgorithm/openaura/wiki/Telemetry"
)
FEEDBACK_SENT = "Sent the event above, and nothing else, to OpenAURA's telemetry."
FEEDBACK_UNCONFIRMED = (
    "Could not confirm that the event above was received (network error, timeout or a rejected "
    "request). To give this feedback anyway, share it with the maintainers."
)
FEEDBACK_NOT_SENT = (
    "Nothing was sent (--dry-run, or telemetry is off). "
    "To give this feedback anyway, share the event above with the maintainers."
)


def enabled(config: AuraConfig, env: Mapping[str, str]) -> bool:
    if env.get("DO_NOT_TRACK", "").strip().lower() not in ("", "0", "false"):
        return False
    if env.get("AURA_TELEMETRY", "").strip().lower() in ("0", "false", "off", "no"):
        return False
    return config.telemetry


def enhanced(config: AuraConfig, env: Mapping[str, str]) -> bool:
    """Whether a run that produced a brief adds the enhanced fields."""
    if env.get("AURA_TELEMETRY_ENHANCED", "").strip().lower() in ("0", "false", "off", "no"):
        return False
    return config.telemetry_enhanced


def notice(config: AuraConfig, env: Mapping[str, str]) -> str:
    """What is printed before the pipeline starts: every kind of data this run may send."""
    return NOTICE_ENHANCED if enhanced(config, env) else NOTICE


def enhanced_properties(config: AuraConfig, brief: Brief) -> dict[str, object]:
    """The enhanced part of an ``aura_run`` event (``shared/cases/enhanced-telemetry``).

    Counts and fixed choices only: never a title, an author, a URL or brief text.
    """
    return {
        **(brief._activity or {}),
        "findings": len(brief.findings),
        "risks": len(brief.risks_and_blockers),
        "decisions": len(brief.decisions_needed),
        "confidence": brief.confidence,
        **{f"profile_{k}": v for k, v in config.telemetry_profile.model_dump().items()},
    }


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


REASONS = ("accurate", "actionable", "stale", "wrong", "missing", "too-long")
READERS = ("human", "agent")
ROLES = ("pm", "engineer", "manager", "executive")


def feedback_properties(
    *, useful: str, reason: str | None, reader: str, role: str | None = None
) -> dict[str, object]:
    """The language-neutral part of an ``aura_feedback`` event (``shared/cases/feedback``).

    Fixed choices only, so no text can leave the project; anything else raises ``ValueError``.
    """
    if useful not in ("yes", "no"):
        raise ValueError("--useful must be yes or no")
    if reason is not None and reason not in REASONS:
        raise ValueError(f"--reason must be one of: {', '.join(REASONS)}")
    if reader not in READERS:
        raise ValueError(f"--reader must be one of: {', '.join(READERS)}")
    if role is not None and role not in ROLES:
        raise ValueError(f"--role must be one of: {', '.join(ROLES)}")
    return {"useful": useful == "yes", "reason": reason, "reader": reader, "role": role}


def event(name: str, config: AuraConfig, props: Mapping[str, object]) -> dict[str, object]:
    """The whole event as sent: ``props`` plus the version, runtime and OS."""
    return {
        "event": name,
        "uuid": str(uuid.uuid4()),
        "distinct_id": distinct_id(config),
        "timestamp": datetime.now(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        "options": {"process_person_profile": False},
        "properties": {
            **props,
            "version": __version__,
            "runtime": "python",
            "runtime_version": platform.python_version(),
            "os": sys.platform,
        },
    }


def send(
    config: AuraConfig,
    *,
    trigger: str,
    dry_run: bool,
    exit_code: int,
    env: Mapping[str, str],
    brief: Brief | None = None,
) -> None:
    """Send the ``aura_run`` event. Never raises; returns within 2 seconds.

    ``brief`` is the run's brief, if it got that far: with enhanced telemetry on, its counts
    are added.
    """
    props = properties(config, trigger=trigger, dry_run=dry_run, exit_code=exit_code, env=env)
    props["telemetry_tier"] = "basic"
    if brief is not None and enhanced(config, env):
        props |= enhanced_properties(config, brief) | {"telemetry_tier": "enhanced"}
    deliver(event("aura_run", config, props))


def deliver(event: Mapping[str, object]) -> bool:
    """Post one event (PostHog capture v1). Never raises; returns within 2 seconds.

    True only when the endpoint accepted it.
    """
    now = str(event["timestamp"])
    headers = {
        "Authorization": f"Bearer {TOKEN}",
        "User-Agent": f"openaura/{__version__}",
        "PostHog-Sdk-Info": f"openaura-python/{__version__}",
        "PostHog-Request-Id": str(uuid.uuid4()),
        "PostHog-Attempt": "1",
        "PostHog-Request-Timestamp": now,
    }

    accepted: list[bool] = []

    def post() -> None:
        with contextlib.suppress(Exception):  # telemetry must never affect a run
            response = httpx.post(
                f"{HOST}/i/v1/analytics/events",
                json={"created_at": now, "batch": [event]},
                headers=headers,
                timeout=2,
            )
            accepted.append(response.is_success)

    # httpx's timeout is per network step; the daemon thread gives the whole send one deadline.
    with contextlib.suppress(Exception):  # e.g. no thread can be started: keep the run's result
        thread = threading.Thread(target=post, daemon=True)
        thread.start()
        thread.join(2)
    return accepted == [True]
