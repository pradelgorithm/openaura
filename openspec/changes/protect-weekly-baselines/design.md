# Design

## Context

Both implementations fetch Azure IDs and details separately. Weekly comparison reads a bounded marker at the end of the dated Markdown report.

## Goals / Non-Goals

Keep Azure status and event times consistent. Preserve usable history on sequential reruns.
Distributed locking and custom workflow-state mapping are out of scope.

## Decisions

Reuse one set of completed states for both queries. Carry each WIQL result's own `asOf` into its batch. Check returned states before mapping records and warn when a completion is uncertain.

Use the existing bounded, no-follow history reader to inspect same-day weekly markers.
Route weaker reruns to `<date>-<slug>.partial-brief.md` without inventing observations from earlier runs. Keep the weekly reader on the canonical path. Reject a scope mismatch with folder guidance. Keep on-merge reports independent.

Keep the shared template's existing decision heading and list order. Promote it ahead of the executive summary only when populated. The offline demo uses the same template.

## Risks / Trade-offs

Jobs sharing a checkout should serialize writes. A machine without safe history reads cannot validate a prior scope. Document how to isolate output folders there. A runner must retain the canonical artifact for comparisons.
