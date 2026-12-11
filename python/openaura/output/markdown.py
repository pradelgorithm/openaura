"""Render a Brief to a timestamped markdown file under the configured folder."""

from __future__ import annotations

import re
from functools import cache
from pathlib import Path

from liquid import Environment, StrictUndefined, Template

from openaura.models.brief import Brief
from openaura.shared import shared_text


@cache
def _template() -> Template:
    env = Environment(autoescape=True, undefined=StrictUndefined)
    return env.parse(shared_text("templates/brief.md.liquid"))


def render(brief: Brief) -> str:
    content = _template().render(brief.model_dump(mode="json"))
    if brief._weekly_snapshot:
        content += f"\n<!-- aura-week-v1:{brief._weekly_snapshot} -->\n"
    return content


def filename(brief: Brief) -> str:
    return dated_filename(brief.project, brief.period_end.isoformat())


def dated_filename(project: str, end: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", project.lower()).strip("-") or "project"
    return f"{end}-{slug}-brief.md"


def write(brief: Brief, cwd: Path, folder: str = "aura-docs") -> Path:
    docs_dir = cwd / folder
    docs_dir.mkdir(parents=True, exist_ok=True)
    path = docs_dir / filename(brief)
    path.write_text(render(brief), encoding="utf-8")
    return path
