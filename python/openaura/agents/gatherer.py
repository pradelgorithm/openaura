"""Gatherer subagent — pulls signals from every configured connector."""

from __future__ import annotations

import asyncio

from pydantic_ai import Agent, RunContext
from pydantic_ai.models import Model

from openaura.agents._core import load_agent_instructions, model_ref, render_prompt
from openaura.agents.deps import AuraDeps
from openaura.connectors.azuredevops import AzureDevOpsConnector
from openaura.connectors.base import ConnectorError
from openaura.connectors.github import GitHubConnector
from openaura.connectors.gitlab import GitLabConnector
from openaura.models.signals import SignalsBundle, SignalSet

GATHER_PROMPT = render_prompt("gather")


def build_gatherer(model: str | Model) -> Agent[AuraDeps, str]:
    """An agent that decides which connector tools to call.

    Each tool keeps the SignalSet it fetched in ``deps.gathered`` and tells the model only a short
    status, so the model never has to re-type the signals (and cannot alter them).
    """
    agent: Agent[AuraDeps, str] = Agent(
        model=model_ref(model),
        deps_type=AuraDeps,
        output_type=str,
        instructions=load_agent_instructions(),
        retries=2,
    )

    @agent.tool
    async def fetch_github(ctx: RunContext[AuraDeps]) -> str:
        """Fetch signals from GitHub for the reporting period. Returns a short status."""
        if ctx.deps.config.signals.github is None:
            return "github: not configured"
        return _keep(ctx.deps, await _safe_github(ctx.deps))

    @agent.tool
    async def fetch_azuredevops(ctx: RunContext[AuraDeps]) -> str:
        """Fetch signals from Azure DevOps for the reporting period. Returns a short status."""
        if ctx.deps.config.signals.azuredevops is None:
            return "azuredevops: not configured"
        return _keep(ctx.deps, await _safe_ado(ctx.deps))

    @agent.tool
    async def fetch_gitlab(ctx: RunContext[AuraDeps]) -> str:
        """Fetch merge requests, issues, commits, releases and pipelines from GitLab."""
        if ctx.deps.config.signals.gitlab is None:
            return "gitlab: not configured"
        return _keep(ctx.deps, await _safe_gitlab(ctx.deps))

    return agent


def _keep(deps: AuraDeps, signal_set: SignalSet) -> str:
    if not signal_set.error_message or signal_set.source not in deps.gathered:
        deps.gathered[signal_set.source] = (
            signal_set  # a failed repeat call never replaces a good set
        )
    if signal_set.error_message:
        return f"{signal_set.source}: failed ({signal_set.error_message})"
    return f"{signal_set.source}: fetched"


async def gather_signals_direct(deps: AuraDeps) -> SignalsBundle:
    """Every configured source exactly once: the set the agent already fetched, else fetched now."""
    fetchers = {"gitlab": _safe_gitlab, "github": _safe_github, "azuredevops": _safe_ado}
    sources = [s for s in fetchers if getattr(deps.config.signals, s) is not None]

    async def one(source: str) -> SignalSet:
        return deps.gathered.get(source) or await fetchers[source](deps)

    sets = await asyncio.gather(*(one(source) for source in sources))
    return SignalsBundle(
        period_start=deps.period_start, period_end=deps.period_end, sets=list(sets)
    )


async def _safe_github(deps: AuraDeps) -> SignalSet:
    cfg = deps.config.signals.github
    assert cfg is not None
    try:
        return await GitHubConnector.from_config(deps.http, cfg, deps.env).fetch_safely(
            deps.period_start
        )
    except ConnectorError as exc:
        return SignalSet(source="github", error_message=str(exc))


async def _safe_ado(deps: AuraDeps) -> SignalSet:
    cfg = deps.config.signals.azuredevops
    assert cfg is not None
    try:
        return await AzureDevOpsConnector.from_config(deps.http, cfg, deps.env).fetch_safely(
            deps.period_start
        )
    except ConnectorError as exc:
        return SignalSet(source="azuredevops", error_message=str(exc))


async def _safe_gitlab(deps: AuraDeps) -> SignalSet:
    cfg = deps.config.signals.gitlab
    assert cfg is not None
    token = deps.env.get(cfg.token_env)
    if not token:
        return SignalSet(source="gitlab", error_message="missing GitLab token")
    return await GitLabConnector(deps.http, cfg, token).fetch_safely(deps.period_start)
