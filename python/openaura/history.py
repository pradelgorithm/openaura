"""Local, versioned weekly comparisons. Never feed prior report text to a model."""

import errno
import hashlib
import json
import os
import re
import stat
from datetime import date, timedelta
from pathlib import Path

from pydantic import BaseModel, ConfigDict, Field

from openaura.metrics import BUILTINS, blockers
from openaura.models.brief import Brief
from openaura.models.config import AuraConfig
from openaura.models.signals import SignalsBundle

PREFIX = "<!-- aura-week-v1:"
LIMIT = 2_000_000
AZURE_KEYS = {"blockers": "blockers_with_azure_v2", "bug_count": "bug_count_with_azure_v2"}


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


def dated_filename(project: str, end: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", project.lower()).strip("-") or "project"
    return f"{end}-{slug}-brief.md"


def _read_snapshot(cwd: Path, folder: str, name: str, end: str) -> Snapshot | None:
    directory = cwd / folder
    if directory.resolve() != cwd.resolve() / folder:
        raise ValueError("Choose an output folder without symbolic links")
    if not hasattr(os, "O_NOFOLLOW"):
        return None
    flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK
    try:
        with os.fdopen(os.open(directory / name, flags), "rb") as stream:
            info = os.fstat(stream.fileno())
            if not stat.S_ISREG(info.st_mode) or info.st_size > LIMIT:
                return None
            raw = stream.read(LIMIT + 1)
        if len(raw) != info.st_size:
            return None
        marker = raw.decode().rstrip().split("\n")[-1]
        if not marker.startswith(PREFIX) or not marker.endswith(" -->"):
            return None
        prior = Snapshot.model_validate_json(marker[len(PREFIX) : -4])
        if prior.end == end and all(0 <= v <= 1e9 for v in prior.values.values()):
            return prior
    except OSError as exc:
        # A no-follow open refused the final link. Atomic replacement won't follow it.
        if exc.errno not in (errno.ENOENT, errno.ELOOP):
            raise
    except ValueError:
        pass
    return None


def previous_week(cwd: Path, cfg: AuraConfig, end: date, scope: str) -> Snapshot | None:
    before = (end - timedelta(days=7)).isoformat()
    try:
        prior = _read_snapshot(cwd, cfg.output.folder, dated_filename(cfg.project, before), before)
    except (OSError, ValueError, RuntimeError):
        return None
    if prior is None or prior.scope != scope:
        return None
    if cfg.signals.azuredevops:
        for metric, key in AZURE_KEYS.items():
            prior.values.pop(metric, None)
            if key in prior.values:
                prior.values[metric] = prior.values.pop(key)
    return prior


def weekly_filename(cwd: Path, folder: str, brief: Brief) -> str:
    end = brief.period_end.isoformat()
    name = dated_filename(brief.project, end)
    if not brief._weekly_snapshot:
        return name
    prior = _read_snapshot(cwd, folder, name, end)
    if prior is None:
        return name
    current = Snapshot.model_validate_json(brief._weekly_snapshot)
    if prior.scope != current.scope:
        raise ValueError(
            "Weekly report belongs to another project scope. Choose another output folder."
        )
    measured = prior.values.keys() & (BUILTINS | set(AZURE_KEYS.values()))
    for metric, key in AZURE_KEYS.items():
        if key in current.values:
            measured.discard(metric)
    if measured - current.values.keys():
        return name.removesuffix("-brief.md") + ".partial-brief.md"
    return name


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
    # Older readers also skip the incompatible counts when rolling back.
    if any(s.source == "azuredevops" for s in bundle.sets):
        for metric, key in AZURE_KEYS.items():
            if metric in values:
                values[key] = values.pop(metric)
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
