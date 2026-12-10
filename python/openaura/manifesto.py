"""Package access to the AURA Protocol manifesto."""

from __future__ import annotations

from openaura.shared import shared_text


def load_manifesto() -> str:
    """Return the bundled AURA manifesto markdown."""
    return shared_text("prompts/manifesto.md")


__all__ = ["load_manifesto"]
