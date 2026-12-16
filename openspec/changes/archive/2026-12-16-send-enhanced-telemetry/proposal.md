## Why

The run event says which model and sources a project uses. It cannot say how busy the project is or
what kind of team runs it, so feedback on briefs cannot be related to pull request volume, team size
or sector. Those are the comparisons the maintainer's research needs.

## What Changes

- A second tier, **enhanced telemetry**, adds fields to the `aura_run` event of a run that produced a
  brief: counts of commits, merged pull requests, closed issues, completed work items and releases in
  the period; a band for the number of contributors; counts of the brief's findings, risks and
  decisions and its confidence; and the team profile the project declared.
- The profile is new optional config, `telemetry_profile`, with fixed choices for `region`, `sector`,
  `team_size` and `way_of_working`. Nothing is inferred: location is never derived from an IP address.
- Enhanced telemetry is on by default and disclosed first: the notice printed before the pipeline
  starts names the enhanced fields and both switches. `telemetry_enhanced: false` or
  `AURA_TELEMETRY_ENHANCED=0` drops to the basic event; the existing switches still turn everything off.
- Every event says which tier it carries (`telemetry_tier`).
- `aura feedback` gains an optional `--role` (`pm`, `engineer`, `manager`, `executive`).
- `shared/cases/enhanced-telemetry/` holds golden cases; both implementations pass them.

Decisions:

- Exact counts, not bands, for activity: banded counts would blunt the analysis. The cost is stated
  on the Telemetry page: exact weekly counts can identify a public repository.
- Contributors are a band, never a list or an exact number, because that field is about people.
- On by default at the maintainer's request. The alternative, opt-in, was considered and is the
  safer reading of EU ePrivacy rules; the Telemetry page says how to turn the tier off.

## Impact

- Affected specs: `cli`, `shared-contract`.
- Affected code: `python/openaura/{telemetry.py,metrics.py,main.py,models/}`,
  `typescript/src/{telemetry.ts,metrics.ts,cli.ts,models.ts,orchestrator.ts}`, `shared/`, docs.

## Related

- Follows: `send-anonymous-usage-telemetry`, `collect-brief-feedback`
- Supersedes: -
- PRs: -
- Source: -
- Status: shipped
