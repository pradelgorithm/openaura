"""Render a Brief to a timestamped markdown file under the configured folder."""

from __future__ import annotations

from functools import cache
from pathlib import Path
from tempfile import NamedTemporaryFile

from liquid import Environment, StrictUndefined, Template

from openaura.history import dated_filename, weekly_filename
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


def write(brief: Brief, cwd: Path, folder: str = "aura-docs", *, on_merge: bool = False) -> Path:
    docs_dir = cwd / folder
    docs_dir.mkdir(parents=True, exist_ok=True)
    if on_merge:
        name = filename(brief).removesuffix("-brief.md") + ".on-merge-brief.md"
    else:
        name = weekly_filename(cwd, folder, brief)
    path = docs_dir / name
    pending = None
    try:
        with NamedTemporaryFile(
            "w", encoding="utf-8", dir=docs_dir, prefix=".aura-", delete=False
        ) as stream:
            pending = Path(stream.name)
            stream.write(render(brief))
        pending.replace(path)
    except BaseException:
        if pending is not None:
            pending.unlink(missing_ok=True)
        raise
    return path
