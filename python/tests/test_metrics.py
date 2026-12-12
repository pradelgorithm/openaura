import json
import os
from datetime import UTC, date, datetime
from pathlib import Path

import pytest

from openaura.history import annotate, previous_week, scope_id
from openaura.metrics import measure
from openaura.models.brief import Brief
from openaura.models.config import AuraConfig
from openaura.models.kpis import KPIScorecard
from openaura.models.signals import SignalsBundle, SignalSet
from openaura.output.markdown import write
from openaura.shared import shared_text


def test_weeks(tmp_path: Path):
    config = AuraConfig.model_validate(
        {
            "project": "Demo",
            "signals": {"gitlab": {"project": "team/sub/app"}},
            "custom_kpis": ["quality"],
        }
    )
    scope = scope_id(config, {})
    row = json.loads(shared_text("cases/connectors/gitlab/expected.json"))
    row["open_blockers"][0]["age_days"] = 1
    source = SignalSet.model_validate(row)
    start = datetime(2026, 4, 10, tzinfo=UTC)
    end = datetime(2026, 4, 17, 17, tzinfo=UTC)
    bundle = SignalsBundle(sets=[source, source], period_start=start, period_end=end)
    model = KPIScorecard.model_validate(
        {
            "scores": [
                {"name": "throughput", "value": 999, "target": 4, "confidence": "low"},
                {"name": "quality", "value": "OK", "confidence": "medium"},
            ],
            "overall_confidence": "high",
        }
    )
    scores = measure(config, bundle, model, {})
    assert [s.value for s in scores.scores] == [1, 27, 1, 1, "OK"]
    assert scores.scores[0].target == 4
    assert scores.scores[0].trend == "baseline"
    brief = Brief(
        project=config.project,
        period_start=start.date(),
        period_end=end.date(),
        generated_at=end,
        executive_summary="",
        sprint_activity="",
        kpi_scorecard=scores,
        decisions_needed=["Ship?"],
    )
    annotate(brief, bundle, scope, None)
    path = write(brief, tmp_path)
    assert path.read_text().endswith(shared_text("cases/weekly/marker.txt"))
    later = date(2026, 4, 24)
    assert previous_week(tmp_path, config, later, "different") is None
    prior = previous_week(tmp_path, config, later, scope)
    if not hasattr(os, "O_NOFOLLOW"):
        assert prior is None
        return
    assert prior
    source.closed_issues.clear()
    source.merged_prs[0].created_at = None
    scores = measure(config, bundle, model, prior.values)
    assert [s.trend for s in scores.scores[:4]] == ["flat", "no_signal", "flat", "down"]
    assert scores.scores[1].value is None
    assert scores.scores[3].value == 0
    annotate(brief, bundle, scope, prior)
    assert brief.findings == [
        "Still blocked from last week — Blocked",
        "Decision repeated from last week — Ship?",
    ]
    source.warnings = ["opened: unavailable"]
    assert measure(config, bundle, model, {}).scores[2].value is None
    original = path.rename(tmp_path / "original.md")
    path.symlink_to(original)
    assert previous_week(tmp_path, config, later, scope) is None
    path.unlink()
    path.write_text("X" * 2_000_000 + original.read_text())
    assert previous_week(tmp_path, config, later, scope) is None
    path.write_text("<!-- aura-week-v1:invalid -->")
    assert previous_week(tmp_path, config, later, scope) is None


def test_measurement_window_and_incomplete_history(tmp_path):
    cfg = AuraConfig.model_validate(
        {"project": "Demo", "signals": {"azuredevops": {"repos": ["app"]}}}
    )
    start = datetime(2026, 4, 10, 12, tzinfo=UTC)
    end = datetime(2026, 4, 17, 12, tzinfo=UTC)
    source = SignalSet(source="azuredevops")
    for i, timestamp in enumerate([start.replace(hour=11), start, end, end.replace(hour=13)]):
        row = {"source": "azuredevops", "title": "test", "url": f"https://example.org/{i}"}
        record = SignalSet.model_validate(
            {
                "source": "azuredevops",
                "merged_prs": [dict(row, author="test", merged_at=timestamp)],
                "closed_issues": [dict(row, labels=["bug"], closed_at=timestamp)],
                "completed_work_items": [
                    dict(
                        row,
                        id=i,
                        type="Bug",
                        assigned_to=None,
                        completed_date=timestamp,
                        url=f"https://example.org/bug/{i}",
                    )
                ],
            }
        )
        source.merged_prs.extend(record.merged_prs)
        source.closed_issues.extend(record.closed_issues)
        source.completed_work_items.extend(record.completed_work_items)
    bundle = SignalsBundle(period_start=start, period_end=end, sets=[source])
    model = KPIScorecard(scores=[], overall_confidence="high")
    scores = measure(cfg, bundle, model, {})
    assert [s.value for s in scores.scores] == [1, None, 0, 2]
    source.warnings = ["closed: item limit reached"]
    partial = measure(cfg, bundle, model, {"bug_count": 1.0})
    assert partial.scores[3].trend == "no_signal"
    brief = Brief.model_validate_json(shared_text("templates/demo.json"))
    brief.project = cfg.project
    brief.kpi_scorecard = partial
    annotate(brief, bundle, "demo", None)
    assert brief._weekly_snapshot
    assert json.loads(brief._weekly_snapshot)["values"] == {
        "throughput": 1,
        "blockers_with_azure_v2": 0,
    }
    if not hasattr(os, "O_NOFOLLOW"):
        return
    later = date(2026, 4, 24)
    brief.kpi_scorecard = scores
    annotate(brief, bundle, "demo", None)
    path = write(brief, tmp_path)
    assert previous_week(tmp_path, cfg, later, "demo").values == {
        "throughput": 1,
        "blockers": 0,
        "bug_count": 2,
    }
    path.write_text(
        path.read_text()
        .replace("blockers_with_azure_v2", "blockers")
        .replace("bug_count_with_azure_v2", "bug_count")
    )
    assert previous_week(tmp_path, cfg, later, "demo").values == {"throughput": 1}
    assert write(brief, tmp_path) == path
    assert previous_week(tmp_path, cfg, later, "demo").values["blockers"] == 0


@pytest.mark.skipif(not hasattr(os, "O_NOFOLLOW"), reason="safe history opens unavailable")
def test_same_day_weekly_delivery(tmp_path):
    cfg = AuraConfig.model_validate(
        {"project": "Demo", "signals": {"gitlab": {"project": "team/app"}}}
    )
    scope = scope_id(cfg, {})
    later = date(2026, 4, 24)

    def deliver(values, identity=scope):
        brief = Brief.model_validate_json(shared_text("templates/demo.json"))
        brief.project = cfg.project
        brief._weekly_snapshot = json.dumps(
            {
                "scope": identity,
                "end": brief.period_end.isoformat(),
                "values": values,
                "blockers": [],
                "decisions": [],
            }
        )
        return write(brief, tmp_path)

    values = {"throughput": 0, "bug_count": 2}
    path = deliver(values)
    saved = path.read_bytes()
    partial = deliver({"bug_count": 1})
    assert partial.name == "2026-04-17-demo.partial-brief.md"
    assert '"throughput"' not in partial.read_text().split("<!-- aura-week-v1:")[-1]
    assert path.read_bytes() == saved
    assert previous_week(tmp_path, cfg, later, scope).values == values
    with pytest.raises(ValueError, match="another output folder"):
        deliver(values, "other-project")
    assert path.read_bytes() == saved
    zeros = {"throughput": 0, "bug_count": 0}
    assert deliver(zeros) == path
    assert previous_week(tmp_path, cfg, later, scope).values == zeros

    original = path.rename(tmp_path / "external.md")
    path.symlink_to(original)
    assert deliver(values) == path
    assert not path.is_symlink()
    assert previous_week(tmp_path, cfg, later, scope).values == values
    assert '"bug_count": 0' in original.read_text()


def test_history_requires_safe_local_files(tmp_path, monkeypatch):
    cfg = AuraConfig.model_validate({"project": "Demo", "signals": {"gitlab": {"project": "123"}}})
    scope = scope_id(cfg, {})
    later = date(2026, 4, 24)
    external = tmp_path / "external"
    external.mkdir()
    folder = tmp_path / cfg.output.folder
    folder.symlink_to(external, target_is_directory=True)
    assert previous_week(tmp_path, cfg, later, scope) is None
    brief = Brief.model_validate_json(shared_text("templates/demo.json"))
    brief._weekly_snapshot = "unused"
    with pytest.raises(ValueError, match="symbolic links"):
        write(brief, tmp_path)
    assert not list(external.iterdir())
    folder.unlink()
    folder.mkdir()
    path = folder / "2026-04-17-demo-brief.md"
    path.write_text("Old brief without a marker")
    assert previous_week(tmp_path, cfg, later, scope) is None
    with monkeypatch.context() as patch:
        patch.delattr(os, "O_NOFOLLOW", raising=False)
        assert previous_week(tmp_path, cfg, later, scope) is None


@pytest.mark.skipif(not hasattr(os, "O_NOFOLLOW"), reason="safe history opens unavailable")
def test_history_rejects_mismatched_dates_and_truncated_reads(tmp_path, monkeypatch):
    cfg = AuraConfig.model_validate({"project": "Demo", "signals": {"gitlab": {"project": "123"}}})
    later = date(2026, 4, 24)
    folder = tmp_path / cfg.output.folder
    folder.mkdir()
    path = folder / "2026-04-17-demo-brief.md"
    marker = shared_text("cases/weekly/marker.txt")
    scope = json.loads(marker.strip().removeprefix("<!-- aura-week-v1:").removesuffix(" -->"))[
        "scope"
    ]
    path.write_text(marker.replace("2026-04-17", "2026-04-16"))
    assert previous_week(tmp_path, cfg, later, scope) is None
    path.write_text(marker)
    assert previous_week(tmp_path, cfg, later, scope) is not None
    path.write_text(marker + "extra")

    # Simulate a concurrent truncation that leaves a valid marker but changes the size.
    original = os.fstat

    def truncate_after_stat(fd):
        info = original(fd)
        os.truncate(path, len(marker.encode()))
        return info

    with monkeypatch.context() as patch:
        patch.setattr(os, "fstat", truncate_after_stat)
        assert previous_week(tmp_path, cfg, later, scope) is None


@pytest.mark.skipif(not hasattr(os, "O_NOFOLLOW"), reason="safe history opens unavailable")
def test_unreadable_report_is_not_overwritten(tmp_path, monkeypatch):
    brief = Brief.model_validate_json(shared_text("templates/demo.json"))
    path = write(brief, tmp_path)
    path.write_text("protected")
    brief._weekly_snapshot = "unused"

    original_open = os.open

    def deny_read(file, flags, *args, **kwargs):
        if file == path and flags & os.O_ACCMODE == os.O_RDONLY:
            raise PermissionError("unreadable")
        return original_open(file, flags, *args, **kwargs)

    with monkeypatch.context() as patch:
        patch.setattr(os, "open", deny_read)
        with pytest.raises(PermissionError):
            write(brief, tmp_path)
    assert path.read_text() == "protected"
