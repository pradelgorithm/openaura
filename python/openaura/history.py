"""Local, versioned weekly comparisons. Never feed prior report text to a model."""

import hashlib
import json
import os
import stat
from datetime import date, timedelta
from pathlib import Path

from pydantic import BaseModel, ConfigDict, Field

from openaura.metrics import BUILTINS, blockers
from openaura.models.brief import Brief
from openaura.models.config import AuraConfig
from openaura.models.signals import SignalsBundle
from openaura.output.markdown import dated_filename

PREFIX = "<!-- aura-week-v1:"
LIMIT = 2_000_000


class Snapshot(BaseModel):
    model_config = ConfigDict(strict=True, allow_inf_nan=False)
    scope: str
    end: str
    values: dict[str, float]
    blockers: list[str] = Field(max_length=500)
    decisions: list[str] = Field(max_length=500)


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def scope_id(cfg: AuraConfig, env: dict[str, str]) -> str:
    a = cfg.signals.azuredevops
    g = cfg.signals.github
    lab = cfg.signals.gitlab
    identity = [
        cfg.project,
        g.repo if g else None,
        g.default_branch if g else None,
        lab.project if lab else None,
        [env.get(a.org_env), env.get(a.project_env), a.team, sorted(a.repos)] if a else None,
    ]
    return digest(json.dumps(identity, ensure_ascii=False, separators=(",", ":")))


def previous_week(cwd: Path, cfg: AuraConfig, end: date, scope: str) -> Snapshot | None:
    before = (end - timedelta(days=7)).isoformat()
    folder = cwd / cfg.output.folder
    path = folder / dated_filename(cfg.project, before)
    try:
        if folder.resolve() != cwd.resolve() / cfg.output.folder or not hasattr(os, "O_NOFOLLOW"):
            return None
        flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK
        with os.fdopen(os.open(path, flags), "rb") as stream:
            info = os.fstat(stream.fileno())
            if not stat.S_ISREG(info.st_mode) or info.st_size > LIMIT:
                return None
            raw = stream.read(LIMIT + 1)
        if len(raw) > LIMIT:
            return None
        marker = raw.decode().rstrip().split("\n")[-1]
        if not marker.startswith(PREFIX) or not marker.endswith(" -->"):
            return None
        prior = Snapshot.model_validate_json(marker[len(PREFIX) : -4])
        if (
            prior.end == before
            and prior.scope == scope
            and all(0 <= v <= 1e9 for v in prior.values.values())
        ):
            return prior
    except (OSError, ValueError, RuntimeError):
        pass
    return None


def annotate(brief: Brief, bundle: SignalsBundle, scope: str, prior: Snapshot | None) -> None:
    open_items = {digest(url): title for url, title in blockers(bundle).items()}
    decisions = {digest(d.strip().lower()): d for d in brief.decisions_needed if d.strip()}
    if prior:
        brief.findings.extend(
            "Still blocked from last week — " + title
            for k, title in open_items.items()
            if k in prior.blockers
        )
        brief.findings.extend(
            "Decision repeated from last week — " + d
            for k, d in decisions.items()
            if k in prior.decisions
        )
    values = {
        s.name: s.value
        for s in brief.kpi_scorecard.scores
        if s.name in BUILTINS and isinstance(s.value, (float, int))
    }
    brief._weekly_snapshot = json.dumps(
        {
            "scope": scope,
            "end": brief.period_end.isoformat(),
            "values": values,
            "blockers": list(open_items)[:500],
            "decisions": list(decisions)[:500],
        },
        separators=(",", ":"),
    )
