"""Shared pytest fixtures."""

from __future__ import annotations

import json
import os
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx
import pytest

from openaura.agents.deps import AuraDeps
from openaura.models.config import (
    AuraConfig,
    AzureDevOpsConfig,
    GitHubConfig,
    SignalsConfig,
)

_TESTS = Path(__file__).resolve().parent
# Checkout: <repo>/shared. Unpacked sdist: the copy inside the package.
_CANDIDATES = (_TESTS.parents[1] / "shared", _TESTS.parent / "openaura" / "_shared")
SHARED = next(p for p in _CANDIDATES if p.is_dir())
FIXTURES = SHARED / "fixtures"
UPDATE_SHARED = os.environ.get("AURA_UPDATE_SHARED") == "1"


def load_fixture(source: str, name: str) -> Any:
    return json.loads((FIXTURES / source / f"{name}.json").read_text())


def assert_golden(path: Path, actual: str) -> None:
    """Compare with a shared golden file; ``AURA_UPDATE_SHARED=1`` rewrites it instead."""
    if UPDATE_SHARED:
        path.write_text(actual, encoding="utf-8")
    assert path.read_text(encoding="utf-8") == actual, (
        f"{path} is out of date; regenerate with AURA_UPDATE_SHARED=1 pytest and review the diff"
    )


@pytest.fixture(autouse=True)
def _no_telemetry(monkeypatch: pytest.MonkeyPatch) -> None:
    """Tests never send usage events; test_telemetry.py turns it back on where it needs to."""
    monkeypatch.setenv("AURA_TELEMETRY", "0")


@pytest.fixture
def sample_config() -> AuraConfig:
    return AuraConfig(
        project="test-project",
        trigger="weekly",
        model="anthropic:claude-sonnet-5-5",
        signals=SignalsConfig(
            github=GitHubConfig(repo="openaura/openaura"),
            azuredevops=AzureDevOpsConfig(repos=["backend"]),
        ),
    )


@pytest.fixture
def github_only_config() -> AuraConfig:
    return AuraConfig(
        project="test-project",
        signals=SignalsConfig(github=GitHubConfig(repo="openaura/openaura")),
    )


@pytest.fixture
def test_env() -> dict[str, str]:
    return {
        "ANTHROPIC_API_KEY": "sk-test",
        "OPENAI_API_KEY": "sk-test",
        "GOOGLE_API_KEY": "gm-test",
        "OPENROUTER_API_KEY": "or-test",
        "GITHUB_TOKEN": "ghp-test",
        "AZURE_DEVOPS_ORG": "acme",
        "AZURE_DEVOPS_PROJECT": "demo",
        "AZURE_DEVOPS_TOKEN": "ado-test",
    }


@pytest.fixture
async def http_client() -> httpx.AsyncClient:
    async with httpx.AsyncClient(timeout=5) as client:
        yield client


@pytest.fixture
def deps_factory(test_env: dict[str, str]):
    async def _build(config: AuraConfig, client: httpx.AsyncClient) -> AuraDeps:
        now = datetime(2026, 4, 23, 12, 0, 0, tzinfo=UTC)
        return AuraDeps(
            config=config,
            project_context="Sprint goal: ship the thing.",
            http=client,
            period_start=datetime(2026, 4, 16, 0, 0, 0, tzinfo=UTC),
            period_end=now,
            env=test_env,
        )

    return _build
