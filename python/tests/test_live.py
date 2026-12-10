"""Live end-to-end runs: random GitHub activity -> real connector -> real model via OpenRouter.

Opt-in and paid (a few cents per model):

    AURA_LIVE_TESTS=1 OPENROUTER_API_KEY=... uv run pytest tests/test_live.py -s

AURA_LIVE_MODELS picks the models (comma-separated); AURA_LIVE_SEED replays a run.
"""

from __future__ import annotations

import os
import random
import re
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
import respx

from openaura.agents.orchestrator import run_aura
from openaura.models.config import AuraConfig, GitHubConfig, SignalsConfig
from openaura.output import markdown

pytestmark = pytest.mark.skipif(
    os.environ.get("AURA_LIVE_TESTS") != "1" or not os.environ.get("OPENROUTER_API_KEY"),
    reason="live LLM test: set AURA_LIVE_TESTS=1 and OPENROUTER_API_KEY",
)

# Cheapest OpenRouter model with tool calling and JSON schema output (2026-12-10).
MODELS = os.environ.get("AURA_LIVE_MODELS", "openrouter:openai/gpt-6-luna").split(",")
REPO = "synthetic/app"
VERBS = ["Add", "Fix", "Refactor", "Speed up", "Remove", "Document", "Harden", "Migrate"]
THINGS = [
    "billing webhook",
    "login flow",
    "CSV export",
    "search index",
    "rate limiter",
    "audit log",
    "dark mode",
    "onboarding email",
    "retry queue",
    "metrics dashboard",
]
PEOPLE = ["ana", "bilal", "chen", "dara", "emeka", "fatima"]
LABELS = ["bug", "feature", "docs", "performance"]


def _synthetic_github(rng: random.Random, now: datetime) -> tuple[dict[str, list[Any]], set[str]]:
    """Random but plausible GitHub API payloads, plus the URLs that fall inside the window."""
    base = f"https://github.com/{REPO}"
    in_window: set[str] = {base}

    def ts(days_ago: float) -> str:
        return (now - timedelta(days=days_ago)).isoformat().replace("+00:00", "Z")

    def title() -> str:
        return f"{rng.choice(VERBS)} {rng.choice(THINGS)}"

    pulls = []
    for n in range(100, 100 + rng.randint(5, 10)):
        pulls.append(
            {
                "title": title(),
                "user": {"login": rng.choice(PEOPLE)},
                "merged_at": ts(rng.uniform(0.2, 6.5)),
                "html_url": f"{base}/pull/{n}",
                "labels": [{"name": lbl} for lbl in rng.sample(LABELS, rng.randint(0, 2))],
            }
        )
        in_window.add(f"{base}/pull/{n}")
    # Noise the connector must drop: merged before the window, and closed without merging.
    pulls.append(
        {
            "title": "Old merge",
            "user": {"login": "ana"},
            "merged_at": ts(40),
            "html_url": f"{base}/pull/7",
            "labels": [],
        }
    )
    pulls.append(
        {
            "title": "Abandoned spike",
            "user": {"login": "chen"},
            "merged_at": None,
            "html_url": f"{base}/pull/8",
            "labels": [],
        }
    )

    closed = []
    for n in range(200, 200 + rng.randint(2, 6)):
        closed.append(
            {
                "title": f"{title()} is broken",
                "html_url": f"{base}/issues/{n}",
                "closed_at": ts(rng.uniform(0.2, 6.5)),
                "labels": [{"name": "bug"}] if rng.random() < 0.6 else [],
                "assignees": [{"login": rng.choice(PEOPLE)}],
            }
        )
        in_window.add(f"{base}/issues/{n}")

    commits = []
    for _ in range(rng.randint(8, 20)):
        sha = f"{rng.getrandbits(160):040x}"
        commits.append(
            {
                "sha": sha,
                "html_url": f"{base}/commit/{sha}",
                "commit": {
                    "message": title(),
                    "author": {"name": rng.choice(PEOPLE), "date": ts(rng.uniform(0.1, 6.9))},
                },
            }
        )
        in_window.add(f"{base}/commit/{sha}")

    blockers = [
        {
            "title": f"Blocked: {title()} waits on vendor API key",
            "html_url": f"{base}/issues/300",
            "created_at": ts(rng.randint(3, 20)),
        }
    ]
    bugs = [
        {
            "title": f"{title()} times out",
            "html_url": f"{base}/issues/{n}",
            "created_at": ts(rng.randint(1, 30)),
        }
        for n in range(310, 310 + rng.randint(0, 3))
    ]
    in_window |= {i["html_url"] for i in blockers + bugs}

    tag = f"v2.{rng.randint(1, 9)}.0"
    releases = [
        {
            "tag_name": tag,
            "name": f"Release {tag}",
            "published_at": ts(rng.uniform(0.5, 5)),
            "html_url": f"{base}/releases/tag/{tag}",
        }
    ]
    in_window.add(releases[0]["html_url"])

    payloads = {
        "pulls": pulls,
        "closed": closed,
        "commits": commits,
        "blockers": blockers,
        "bugs": bugs,
        "releases": releases,
    }
    return payloads, in_window


def _norm(name: str) -> str:
    return re.sub(r"[^a-z]", "", name.lower())


@pytest.mark.parametrize("model", MODELS)
async def test_full_pipeline_on_synthetic_signals(
    model: str, tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    seed = int(os.environ.get("AURA_LIVE_SEED", random.randrange(1 << 30)))
    payloads, known_urls = _synthetic_github(random.Random(seed), datetime.now(UTC))
    (tmp_path / "aura.md").write_text(
        "# Synthetic Co\nSprint goal: ship billing v2.\nTarget throughput: 8 merged PRs a week.\n",
        encoding="utf-8",
    )
    config = AuraConfig(
        project="Synthetic Co",
        model=model.strip(),
        signals=SignalsConfig(github=GitHubConfig(repo=REPO)),
    )
    api = f"https://api.github.com/repos/{REPO}"

    with respx.mock(assert_all_called=False) as mock:
        mock.route(host="openrouter.ai").pass_through()
        mock.get(f"{api}/pulls").respond(json=payloads["pulls"])
        mock.get(f"{api}/issues", params={"state": "closed"}).respond(json=payloads["closed"])
        mock.get(f"{api}/issues", params={"state": "open", "labels": "blocker"}).respond(
            json=payloads["blockers"]
        )
        mock.get(f"{api}/issues", params={"state": "open", "labels": "bug"}).respond(
            json=payloads["bugs"]
        )
        mock.get(f"{api}/commits").respond(json=payloads["commits"])
        mock.get(f"{api}/releases").respond(json=payloads["releases"])
        brief = await run_aura(config, "weekly", tmp_path, env={"GITHUB_TOKEN": "synthetic"})

    cited = {str(link.url) for link in brief.evidence}
    cited |= {str(link.url) for risk in brief.risks_and_blockers for link in risk.evidence}
    print(
        f"\n[{model}] seed={seed} kpis={[s.name for s in brief.kpi_scorecard.scores]} "
        f"risks={len(brief.risks_and_blockers)} cited={len(cited)} confidence={brief.confidence} "
        f"gatherer={'fallback' if 'agent gatherer failed' in caplog.text else 'agent'}"
    )

    assert brief.executive_summary.strip()
    assert not cited - known_urls, f"fabricated evidence (seed {seed}): {cited - known_urls}"
    scored = {_norm(s.name) for s in brief.kpi_scorecard.scores}
    missing = [k for k in config.kpis if _norm(k) not in scored]
    assert not missing, f"KPIs not scored (seed {seed}): {missing}"
    path = markdown.write(brief, tmp_path)
    assert "Synthetic Co" in path.read_text(encoding="utf-8")
