"""Summarizer subagent — writes each section of the brief."""

from __future__ import annotations

from pydantic_ai import Agent
from pydantic_ai.models import Model

from openaura.agents._core import load_agent_instructions, model_ref, render_prompt
from openaura.agents.deps import AuraDeps
from openaura.models.brief import Brief
from openaura.models.kpis import KPIScorecard
from openaura.models.signals import SignalsBundle


def build_summarizer(model: str | Model) -> Agent[AuraDeps, Brief]:
    return Agent(
        model=model_ref(model),
        deps_type=AuraDeps,
        output_type=Brief,
        instructions=load_agent_instructions(),
        retries=2,
    )


def summarize_prompt(
    project: str,
    signals: SignalsBundle,
    scorecard: KPIScorecard,
    project_context: str,
) -> str:
    return render_prompt(
        "summarize",
        project=project,
        project_context=project_context,
        period_start=signals.period_start.date().isoformat(),
        period_end=signals.period_end.date().isoformat(),
        scorecard_json=scorecard.model_dump_json(indent=2),
        signals_json=signals.model_dump_json(indent=2),
    )
