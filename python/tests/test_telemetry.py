"""Telemetry: the shared cases, the opt-outs, and that a failed send never changes a run."""

from __future__ import annotations

import json
import time
from pathlib import Path

import httpx
import pytest
import respx
from typer.testing import CliRunner

from openaura import main as cli
from openaura import telemetry
from openaura.metrics import activity_counts
from openaura.models.brief import Brief
from openaura.models.config import AuraConfig
from openaura.models.signals import SignalsBundle
from tests.conftest import SHARED, assert_golden

CASES = sorted((SHARED / "cases" / "telemetry").iterdir())
FEEDBACK_CASES = sorted((SHARED / "cases" / "feedback").iterdir())
ENHANCED_CASES = sorted((SHARED / "cases" / "enhanced-telemetry").iterdir())
ENDPOINT = f"{telemetry.HOST}/i/v1/analytics/events"


@pytest.mark.parametrize("case", CASES, ids=[c.name for c in CASES])
def test_shared_case(case: Path) -> None:
    c = json.loads((case / "case.json").read_text())
    expected = json.loads((case / "expected.json").read_text())
    cfg = AuraConfig.model_validate(c["config"])
    props = telemetry.properties(
        cfg, trigger=c["trigger"], dry_run=c["dry_run"], exit_code=c["exit_code"], env=c["env"]
    )
    assert props == expected["properties"]
    assert telemetry.distinct_id(cfg) == expected["distinct_id"]


@pytest.mark.parametrize(
    ("env", "config_value", "on"),
    [
        ({}, True, True),
        ({"AURA_TELEMETRY": "0"}, True, False),
        ({"AURA_TELEMETRY": "Off"}, True, False),
        ({"DO_NOT_TRACK": "1"}, True, False),
        ({"DO_NOT_TRACK": "0"}, True, True),
        ({}, False, False),
    ],
)
def test_opt_out(env: dict[str, str], config_value: bool, on: bool) -> None:
    cfg = AuraConfig.model_validate(
        {"project": "p", "signals": {"github": {"repo": "o/r"}}, "telemetry": config_value}
    )
    assert telemetry.enabled(cfg, env) is on


def _project(tmp_path: Path) -> Path:
    path = tmp_path / "aura.config.yml"
    path.write_text('project: "p"\nsignals:\n  github:\n    repo: "o/r"\n')
    return path


def test_run_sends_one_event_and_a_notice(tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("AURA_TELEMETRY")
    monkeypatch.delenv("DO_NOT_TRACK", raising=False)
    monkeypatch.setenv("GITHUB_TOKEN", "ghp_secret")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-secret")
    with respx.mock(assert_all_called=False) as mock:
        route = mock.post(ENDPOINT).mock(return_value=httpx.Response(200, json={"results": {}}))
        result = CliRunner().invoke(
            cli.app, ["run", "-c", str(_project(tmp_path)), "--trigger", "x"]
        )
    assert (
        result.exit_code == cli.EXIT_CONFIG
    )  # invalid trigger: no event, the pipeline never started
    assert not route.called

    async def fake_run(*_args, **_kwargs):
        raise cli.AuraRunError("all_connectors_failed", "nothing")

    monkeypatch.setattr(cli, "run_aura", fake_run)
    with respx.mock(assert_all_called=False) as mock:
        route = mock.post(ENDPOINT).mock(return_value=httpx.Response(200, json={"results": {}}))
        result = CliRunner().invoke(cli.app, ["run", "-c", str(_project(tmp_path))])
    assert result.exit_code == cli.EXIT_ALL_CONNECTORS_FAILED
    assert "AURA_TELEMETRY=0" in result.output
    body = json.loads(route.calls.last.request.content)
    (event,) = body["batch"]
    assert event["event"] == "aura_run"
    assert event["options"] == {"process_person_profile": False}
    assert event["properties"]["exit_code"] == cli.EXIT_ALL_CONNECTORS_FAILED
    sent = route.calls.last.request.content.decode()
    assert "ghp_secret" not in sent and "sk-secret" not in sent and "o/r" not in sent


def test_a_failed_send_never_changes_the_exit_code(tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("AURA_TELEMETRY")
    monkeypatch.delenv("DO_NOT_TRACK", raising=False)
    monkeypatch.setenv("GITHUB_TOKEN", "t")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "k")

    async def fake_run(*_args, **_kwargs):
        raise cli.AuraRunError("agent", "boom")

    monkeypatch.setattr(cli, "run_aura", fake_run)
    with respx.mock(assert_all_called=False) as mock:
        mock.post(ENDPOINT).mock(side_effect=httpx.ConnectError("down"))
        result = CliRunner().invoke(cli.app, ["run", "-c", str(_project(tmp_path))])
    assert result.exit_code == cli.EXIT_AGENT


def test_send_returns_within_its_deadline_on_a_slow_endpoint(tmp_path) -> None:
    cfg = AuraConfig.model_validate({"project": "p", "signals": {"github": {"repo": "o/r"}}})

    def slow(_request: httpx.Request) -> httpx.Response:
        time.sleep(5)
        return httpx.Response(200)

    with respx.mock(assert_all_called=False) as mock:
        mock.post(ENDPOINT).mock(side_effect=slow)
        start = time.monotonic()
        telemetry.send(cfg, trigger="weekly", dry_run=False, exit_code=0, env={})
        assert time.monotonic() - start < 3


@pytest.mark.parametrize(
    ("env", "ci"),
    [
        ({"GITHUB_ACTIONS": "true"}, "github-actions"),
        ({"TF_BUILD": "True"}, "azure-pipelines"),
        ({"GITLAB_CI": "true"}, "gitlab"),
        ({"CI": "true"}, "other"),
        ({"CI": "false"}, "none"),
        ({}, "none"),
    ],
)
def test_ci_provider(env: dict[str, str], ci: str) -> None:
    cfg = AuraConfig.model_validate({"project": "p", "signals": {"github": {"repo": "o/r"}}})
    props = telemetry.properties(cfg, trigger="weekly", dry_run=False, exit_code=0, env=env)
    assert props["ci"] == ci


def test_ctrl_c_is_reported_as_130(tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("AURA_TELEMETRY")
    monkeypatch.delenv("DO_NOT_TRACK", raising=False)
    monkeypatch.setenv("GITHUB_TOKEN", "t")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "k")

    async def interrupted(*_args, **_kwargs):
        raise KeyboardInterrupt

    monkeypatch.setattr(cli, "run_aura", interrupted)
    with respx.mock(assert_all_called=False) as mock:
        route = mock.post(ENDPOINT).mock(return_value=httpx.Response(200, json={"results": {}}))
        CliRunner().invoke(cli.app, ["run", "-c", str(_project(tmp_path))])
    (event,) = json.loads(route.calls.last.request.content)["batch"]
    assert event["properties"]["exit_code"] == 130


def test_a_thread_that_cannot_start_never_raises(monkeypatch) -> None:
    def no_threads(*_args, **_kwargs):
        raise RuntimeError("can't start new thread")

    monkeypatch.setattr(telemetry.threading.Thread, "start", no_threads)
    cfg = AuraConfig.model_validate({"project": "p", "signals": {"github": {"repo": "o/r"}}})
    telemetry.send(cfg, trigger="weekly", dry_run=False, exit_code=0, env={})


def test_an_unexpected_error_is_reported_as_1(tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("AURA_TELEMETRY")
    monkeypatch.delenv("DO_NOT_TRACK", raising=False)
    monkeypatch.setenv("GITHUB_TOKEN", "t")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "k")

    async def crash(*_args, **_kwargs):
        raise RuntimeError("bug")

    monkeypatch.setattr(cli, "run_aura", crash)
    with respx.mock(assert_all_called=False) as mock:
        route = mock.post(ENDPOINT).mock(return_value=httpx.Response(200, json={"results": {}}))
        result = CliRunner().invoke(cli.app, ["run", "-c", str(_project(tmp_path))])
    assert isinstance(result.exception, RuntimeError)
    (event,) = json.loads(route.calls.last.request.content)["batch"]
    assert event["properties"]["exit_code"] == 1


@pytest.mark.parametrize("case", FEEDBACK_CASES, ids=[c.name for c in FEEDBACK_CASES])
def test_shared_feedback_case(case: Path) -> None:
    choices = json.loads((case / "case.json").read_text())
    expected = json.loads((case / "expected.json").read_text())
    if expected.get("invalid"):
        with pytest.raises(ValueError, match="must be"):
            telemetry.feedback_properties(**choices)
    else:
        assert telemetry.feedback_properties(**choices) == expected["properties"]


def test_feedback_sends_only_the_fixed_choices(tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("AURA_TELEMETRY")
    monkeypatch.delenv("DO_NOT_TRACK", raising=False)
    args = ["feedback", "-c", str(_project(tmp_path)), "--useful", "no", "--reason", "stale"]
    with respx.mock(assert_all_called=False) as mock:
        route = mock.post(ENDPOINT).mock(return_value=httpx.Response(200, json={"results": {}}))
        result = CliRunner().invoke(cli.app, [*args, "--reader", "agent"])
    assert result.exit_code == 0
    (event,) = json.loads(route.calls.last.request.content)["batch"]
    assert event["event"] == "aura_feedback"
    assert event["options"] == {"process_person_profile": False}
    assert set(event["properties"]) == {
        *("useful", "reason", "reader", "role"),
        *("version", "runtime", "runtime_version", "os"),
    }
    assert event["properties"]["useful"] is False
    assert "o/r" not in route.calls.last.request.content.decode()
    assert '"aura_feedback"' in result.output  # the event is shown to whoever sent it


@pytest.mark.parametrize(
    ("extra", "env"),
    [(["--dry-run"], {}), ([], {"AURA_TELEMETRY": "0"}), ([], {"DO_NOT_TRACK": "1"})],
)
def test_feedback_prints_and_sends_nothing_when_off(tmp_path, monkeypatch, extra, env) -> None:
    monkeypatch.delenv("AURA_TELEMETRY")
    for name, value in env.items():
        monkeypatch.setenv(name, value)
    args = ["feedback", "-c", str(_project(tmp_path)), "--useful", "yes", *extra]
    with respx.mock(assert_all_called=False) as mock:
        route = mock.post(ENDPOINT).mock(return_value=httpx.Response(200, json={"results": {}}))
        result = CliRunner().invoke(cli.app, args)
    assert result.exit_code == 0
    assert not route.called
    assert '"useful": true' in result.output
    assert "Nothing was sent" in result.output


@pytest.mark.parametrize(
    "args",
    [
        ["--useful", "no", "--reason", "the Q3 numbers for Acme are wrong"],
        ["--useful", "yes", "the brief was great"],
        ["--reason", "stale"],
    ],
)
def test_feedback_rejects_free_text(tmp_path, monkeypatch, args) -> None:
    monkeypatch.delenv("AURA_TELEMETRY")
    monkeypatch.delenv("DO_NOT_TRACK", raising=False)
    with respx.mock(assert_all_called=False) as mock:
        route = mock.post(ENDPOINT).mock(return_value=httpx.Response(200, json={"results": {}}))
        result = CliRunner().invoke(cli.app, ["feedback", "-c", str(_project(tmp_path)), *args])
    assert result.exit_code != 0
    assert not route.called


@pytest.mark.parametrize("case", ENHANCED_CASES, ids=[c.name for c in ENHANCED_CASES])
def test_shared_enhanced_case(case: Path) -> None:
    c = json.loads((case / "case.json").read_text())
    brief = Brief.model_validate(c["brief"])
    brief._activity = activity_counts(SignalsBundle.model_validate(c["signals"]))
    props = telemetry.enhanced_properties(AuraConfig.model_validate(c["config"]), brief)
    text = json.dumps({"properties": props}, indent=2) + "\n"
    assert "Private" not in text and "http" not in text and "ana" not in text
    assert_golden(case / "expected.json", text)


def _brief() -> Brief:
    case = json.loads((ENHANCED_CASES[-1] / "case.json").read_text())
    brief = Brief.model_validate(case["brief"])
    brief._activity = activity_counts(SignalsBundle.model_validate(case["signals"]))
    return brief


@pytest.mark.parametrize(
    ("env", "tier", "notice"),
    [
        ({}, "enhanced", "AURA_TELEMETRY_ENHANCED=0"),
        ({"AURA_TELEMETRY_ENHANCED": "0"}, "basic", ""),
    ],
)
def test_a_run_discloses_then_sends_its_tier(tmp_path, monkeypatch, env, tier, notice) -> None:
    monkeypatch.delenv("AURA_TELEMETRY")
    monkeypatch.delenv("DO_NOT_TRACK", raising=False)
    monkeypatch.setenv("GITHUB_TOKEN", "t")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "k")
    monkeypatch.delenv("AURA_TELEMETRY_ENHANCED", raising=False)
    for name, value in env.items():
        monkeypatch.setenv(name, value)
    seen: list[str] = []

    async def fake_run(*_args, **_kwargs):
        seen.append("pipeline")
        return _brief()

    monkeypatch.setattr(cli, "run_aura", fake_run)
    with respx.mock(assert_all_called=False) as mock:
        route = mock.post(ENDPOINT).mock(return_value=httpx.Response(200, json={"results": {}}))
        result = CliRunner().invoke(cli.app, ["run", "-c", str(_project(tmp_path)), "--dry-run"])
    assert result.exit_code == 0
    assert notice in result.output and ("enhanced" in result.output) is (tier == "enhanced")
    assert result.output.index("AURA_TELEMETRY=0") < result.output.index(
        '"project"'
    )  # disclosed first
    (event,) = json.loads(route.calls.last.request.content)["batch"]
    assert event["properties"]["telemetry_tier"] == tier
    assert ("prs_merged" in event["properties"]) is (tier == "enhanced")
    assert ("profile_sector" in event["properties"]) is (tier == "enhanced")


def test_a_run_without_a_brief_stays_basic(tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("AURA_TELEMETRY")
    monkeypatch.delenv("DO_NOT_TRACK", raising=False)
    monkeypatch.setenv("GITHUB_TOKEN", "t")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "k")

    async def fake_run(*_args, **_kwargs):
        raise cli.AuraRunError("all_connectors_failed", "nothing")

    monkeypatch.setattr(cli, "run_aura", fake_run)
    with respx.mock(assert_all_called=False) as mock:
        route = mock.post(ENDPOINT).mock(return_value=httpx.Response(200, json={"results": {}}))
        CliRunner().invoke(cli.app, ["run", "-c", str(_project(tmp_path))])
    (event,) = json.loads(route.calls.last.request.content)["batch"]
    assert event["properties"]["telemetry_tier"] == "basic"
    assert "commits" not in event["properties"]


def test_the_enhanced_notice_names_every_enhanced_field() -> None:
    notice = telemetry.NOTICE_ENHANCED
    for word in ("commits", "merged PRs", "closed issues", "work items", "releases", "degraded"):
        assert word in notice
    for word in ("contributor band", "section counts", "confidence", "profile"):
        assert word in notice


def test_feedback_says_when_delivery_is_not_confirmed(tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("AURA_TELEMETRY")
    monkeypatch.delenv("DO_NOT_TRACK", raising=False)
    args = ["feedback", "-c", str(_project(tmp_path)), "--useful", "yes"]
    with respx.mock(assert_all_called=False) as mock:
        mock.post(ENDPOINT).mock(return_value=httpx.Response(400))
        result = CliRunner().invoke(cli.app, args)
    assert result.exit_code == 0
    assert "Could not confirm" in result.output and "Sent the event" not in result.output


def test_activity_outside_the_period_is_not_counted() -> None:
    case = json.loads((ENHANCED_CASES[-1] / "case.json").read_text())
    github = case["signals"]["sets"][0]
    github["commits"][0]["timestamp"] = case["signals"]["period_end"]  # the end is exclusive
    github["warnings"] = ["rate limited"]
    counts = activity_counts(SignalsBundle.model_validate(case["signals"]))
    assert counts["commits"] == 2 and counts["sources_degraded"] == 1
