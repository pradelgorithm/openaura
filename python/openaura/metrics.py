"""Measure built-ins from distinct evidence, keeping targets and custom scores."""

from datetime import datetime

from openaura.models.config import AuraConfig
from openaura.models.kpis import KPIScore, KPIScorecard
from openaura.models.signals import SignalsBundle

BUILTINS = {"throughput", "cycle_time", "blockers", "bug_count"}


def blockers(bundle: SignalsBundle) -> dict[str, str]:
    return {
        str(b.url): b.title
        for s in bundle.sets
        for b in s.open_blockers
        if b.label_or_tag.lower() in {"blocked", "blocker"}
    }


def measure(
    cfg: AuraConfig, bundle: SignalsBundle, model: KPIScorecard, previous: dict[str, float]
) -> KPIScorecard:
    sets = bundle.sets

    def in_window(instant: datetime) -> bool:
        return instant.tzinfo is not None and bundle.period_start <= instant < bundle.period_end

    merges = {str(p.url): p for s in sets for p in s.merged_prs if in_window(p.merged_at)}
    durations: dict[str, int] = {}
    for url, pr in merges.items():
        if pr.created_at and pr.created_at.tzinfo and pr.merged_at.tzinfo:
            ms = int(pr.merged_at.timestamp() * 1000) - int(pr.created_at.timestamp() * 1000)
            if ms >= 0:
                durations[url] = ms
    bugs = dict.fromkeys(
        str(i.url)
        for s in sets
        for i in s.closed_issues
        if in_window(i.closed_at) and any(label.lower() == "bug" for label in i.labels)
    )
    bugs.update(
        dict.fromkeys(
            str(w.url)
            for s in sets
            for w in s.completed_work_items
            if w.type.lower() == "bug" and in_window(w.completed_date)
        )
    )
    blocked = blockers(bundle)
    merge_source = any(
        s.source != "azuredevops" or (cfg.signals.azuredevops and cfg.signals.azuredevops.repos)
        for s in sets
    )

    def available(section: str) -> bool:
        return bool(sets) and not any(
            s.degraded or any(w.startswith(section + ":") for w in s.warnings) for s in sets
        )

    n = len(durations)
    hours = (sum(durations.values()) + 18000 * n) // (36000 * n) / 100 if n else None
    measurements: dict[str, tuple[float | None, list[str], str]] = {
        "throughput": (
            len(merges) if merge_source and available("merged") else None,
            list(merges),
            "Merged requests",
        ),
        "cycle_time": (
            hours if merge_source and available("merged") else None,
            list(durations),
            f"Mean hours to merge ({n}/{len(merges)} dated)",
        ),
        "blockers": (
            len(blocked) if available("opened") else None,
            list(blocked),
            "Open explicit blockers",
        ),
        "bug_count": (len(bugs) if available("closed") else None, list(bugs), "Closed bugs"),
    }
    scores = []
    inferred = {s.name: s for s in model.scores}
    for name in dict.fromkeys(cfg.kpis + cfg.custom_kpis):
        candidate = inferred.get(name)
        if name not in measurements:
            scores.append(candidate or KPIScore(name=name, value=None, confidence="low"))
            continue
        value, refs, note = measurements[name]
        if isinstance(value, float) and value.is_integer():
            value = int(value)
        score = KPIScore(
            name=name,
            value=value,
            target=candidate.target if candidate else None,
            confidence="low",
            note="Insufficient data",
        )
        if value is not None:
            score.confidence = "medium" if name == "cycle_time" and n < len(merges) else "high"
            score.evidence_refs = refs or [s.source + ":" + name for s in sets]
            score.note = note
            score.trend = "baseline"
            prior = previous.get(name)
            if prior is not None:
                score.trend = "up" if value > prior else "down" if value < prior else "flat"
                score.note = (
                    f"{note}. Previous week {int(prior) if float(prior).is_integer() else prior}."
                )
        scores.append(score)
    confidence = model.overall_confidence
    if bundle.warnings() and confidence == "high":
        confidence = "medium"
    return KPIScorecard(scores=scores, overall_confidence=confidence)


def _band(count: int) -> str:
    for limit, band in ((0, "0"), (1, "1"), (5, "2-5"), (20, "6-20")):
        if count <= limit:
            return band
    return "21+"


def activity_counts(signals: SignalsBundle) -> dict[str, object]:
    """The period's activity as counts, for enhanced telemetry. Never titles, authors or URLs."""
    sets = signals.sets

    def in_window(instant: datetime) -> bool:  # like `measure`: a connector may return later items
        return instant.tzinfo is not None and signals.period_start <= instant < signals.period_end

    commits = [c for s in sets for c in s.commits if in_window(c.timestamp)]
    merges = [p for s in sets for p in s.merged_prs if in_window(p.merged_at)]
    issues = [i for s in sets for i in s.closed_issues if in_window(i.closed_at)]
    items = [w for s in sets for w in s.completed_work_items if in_window(w.completed_date)]
    releases = [r for s in sets for r in s.releases if in_window(r.published_at)]
    return {
        # Distinct by URL, like `measure`: two sources can report the same item.
        "commits": len({str(c.url) for c in commits}),
        "prs_merged": len({str(p.url) for p in merges}),
        "issues_closed": len({str(i.url) for i in issues}),
        "work_items_completed": len({str(w.url) for w in items}),
        "releases": len({str(r.url) for r in releases}),
        # A band, not a number: this one is about people. Commit and PR author names can differ
        # for one person, so it is approximate.
        "contributors": _band(len({c.author for c in commits} | {p.author for p in merges})),
        # Above zero means the counts are a floor: that many sources failed or were incomplete.
        "sources_degraded": sum(1 for s in sets if s.error_message or s.warnings),
    }
