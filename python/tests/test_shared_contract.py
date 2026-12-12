"""Golden cases from shared/ — every Open AURA implementation must pass the same ones."""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Any

import httpx
import pytest
import respx
from pydantic import BaseModel, ValidationError

from openaura.agents._core import load_agent_instructions, render_prompt
from openaura.connectors.azuredevops import AzureDevOpsConnector
from openaura.connectors.base import Connector
from openaura.connectors.github import GitHubConnector
from openaura.connectors.gitlab import GitLabConnector
from openaura.models import (
    AuraConfig,
    AzureDevOpsConfig,
    Brief,
    GitHubConfig,
    KPIScorecard,
    SignalsBundle,
)
from openaura.models.config import GitLabConfig
from openaura.output import markdown
from tests.conftest import SHARED, assert_golden, load_fixture

CASES = SHARED / "cases"


def _ids(paths: list[Path]) -> list[str]:
    return [p.name for p in paths]


RENDER_CASES = sorted((CASES / "render").iterdir())
PROMPT_CASES = sorted((CASES / "prompts").iterdir())
VALID_CONFIGS = sorted((CASES / "config" / "valid").glob("*.yml"))
INVALID_CONFIGS = sorted((CASES / "config" / "invalid").glob("*.yml"))
SCHEMAS: dict[str, type[BaseModel]] = {
    "aura.config": AuraConfig,
    "signals-bundle": SignalsBundle,
    "kpi-scorecard": KPIScorecard,
    "brief": Brief,
}


@pytest.mark.parametrize("case", RENDER_CASES, ids=_ids(RENDER_CASES))
def test_render_case(case: Path) -> None:
    brief = Brief.model_validate_json((case / "brief.json").read_text(encoding="utf-8"))
    assert_golden(case / "expected.md", markdown.render(brief))


@pytest.mark.parametrize("case", PROMPT_CASES, ids=_ids(PROMPT_CASES))
def test_prompt_case(case: Path) -> None:
    data = json.loads((case / "vars.json").read_text(encoding="utf-8"))
    for expected in sorted(case.glob("*.txt")):
        assert_golden(expected, render_prompt(expected.stem, **data))


def test_system_prompt_case() -> None:
    assert_golden(CASES / "system-prompt.txt", load_agent_instructions())


@pytest.mark.parametrize("path", VALID_CONFIGS, ids=_ids(VALID_CONFIGS))
def test_valid_config_case(path: Path) -> None:
    AuraConfig.from_yaml(path)


@pytest.mark.parametrize("path", INVALID_CONFIGS, ids=_ids(INVALID_CONFIGS))
def test_invalid_config_case(path: Path) -> None:
    with pytest.raises((ValidationError, TypeError)):
        AuraConfig.from_yaml(path)


@pytest.mark.parametrize("name", SCHEMAS)
def test_shared_schema_is_current(name: str) -> None:
    schema = json.dumps(SCHEMAS[name].model_json_schema(), indent=2, sort_keys=True) + "\n"
    assert_golden(SHARED / "schemas" / f"{name}.schema.json", schema)


CONNECTOR_CASES = sorted((CASES / "connectors").iterdir())


def _connector(case: dict[str, Any], http: httpx.AsyncClient) -> Connector:
    if case["source"] == "gitlab":
        return GitLabConnector(http, GitLabConfig(**case["config"]), token="test")
    if case["source"] == "github":
        return GitHubConnector(http, GitHubConfig(**case["config"]), token="test")
    return AzureDevOpsConnector(
        http, AzureDevOpsConfig(**case["config"]), case["org"], case["project"], token="test"
    )


@pytest.mark.parametrize("case_dir", CONNECTOR_CASES, ids=_ids(CONNECTOR_CASES))
async def test_connector_case(case_dir: Path) -> None:
    case = json.loads((case_dir / "case.json").read_text(encoding="utf-8"))
    with respx.mock(assert_all_called=True) as mock:
        for route in case["routes"]:
            fixtures = [load_fixture(*name.split("/")) for name in route["fixtures"]]
            responses = [httpx.Response(200, json=f) for f in fixtures]
            mock.request(
                route["method"],
                case.get("encoded_base_url", case["base_url"]) + route["path"],
                params=route.get("query"),
            ).mock(side_effect=responses)
        async with httpx.AsyncClient() as http:
            signals = await _connector(case, http).fetch(datetime.fromisoformat(case["since"]))
    # fetched_at and age_days depend on the wall clock, so they stay out of the contract.
    data = signals.model_dump(mode="json", exclude={"fetched_at"})
    for blocker in data["open_blockers"]:
        blocker.pop("age_days")
    assert_golden(case_dir / "expected.json", json.dumps(data, indent=2, sort_keys=True) + "\n")
