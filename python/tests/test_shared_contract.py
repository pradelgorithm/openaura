"""Golden cases from shared/ — every Open AURA implementation must pass the same ones."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from pydantic import BaseModel, ValidationError

from openaura.agents._core import render_prompt
from openaura.models import AuraConfig, Brief, KPIScorecard, SignalsBundle
from openaura.output import markdown
from tests.conftest import SHARED, assert_golden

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
