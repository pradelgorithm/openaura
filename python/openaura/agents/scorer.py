"""Scorer subagent — evaluates KPIs and emits a scorecard."""

from __future__ import annotations

from pydantic_ai import Agent
from pydantic_ai.models import Model

from openaura.agents._core import load_agent_instructions, model_ref, render_prompt
from openaura.agents.deps import AuraDeps
from openaura.models.kpis import KPIScorecard
from openaura.models.signals import SignalsBundle


def build_scorer(model: str | Model) -> Agent[AuraDeps, KPIScorecard]:
    return Agent(
        model=model_ref(model),
        deps_type=AuraDeps,
        output_type=KPIScorecard,
        instructions=load_agent_instructions(),
        retries=2,
    )


def score_prompt(signals: SignalsBundle, kpis: list[str], project_context: str) -> str:
    return render_prompt(
        "score",
        kpis=kpis,
        project_context=project_context,
        signals_json=signals.model_dump_json(indent=2),
    )
