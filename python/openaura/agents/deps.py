"""Shared dependency container for all AURA subagents."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime

import httpx

from openaura.models.config import AuraConfig
from openaura.models.signals import SignalSet


@dataclass
class AuraDeps:
    config: AuraConfig
    project_context: str
    http: httpx.AsyncClient
    period_start: datetime
    period_end: datetime
    env: dict[str, str]
    # SignalSets the gather agent's tool calls fetched, by source (never re-typed by the model).
    gathered: dict[str, SignalSet] = field(default_factory=dict)
