import json
from datetime import UTC, date, datetime
from pathlib import Path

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
    end = datetime(2026, 4, 17, tzinfo=UTC)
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
