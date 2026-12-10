"""Read the language-neutral contract in the repo's ``shared/`` folder."""

from __future__ import annotations

from functools import cache
from importlib.resources import files
from pathlib import Path

# Installed: the sdist copies shared/ to openaura/_shared. Checkout: read <repo>/shared directly.
_CHECKOUT = Path(__file__).resolve().parents[2] / "shared"


@cache
def shared_text(rel_path: str) -> str:
    """Return a file under ``shared/`` (e.g. ``"prompts/manifesto.md"``) as text."""
    bundled = files("openaura").joinpath("_shared", *rel_path.split("/"))
    source = bundled if bundled.is_file() else _CHECKOUT / rel_path
    return source.read_text(encoding="utf-8")
