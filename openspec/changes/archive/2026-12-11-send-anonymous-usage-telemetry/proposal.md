## Why

The maintainer has no way to know how many projects use OpenAURA, how often it runs, or which models
and sources they use. Download counts (npm, PyPI) count installs, not runs, and say nothing about
models. A small pseudonymous event per run answers those questions without touching brief content.

## What Changes

- `aura run` sends one `aura_run` event to the project's PostHog (EU cloud, client IPs discarded) when
  the run ends: version, runtime, OS, CI provider, model provider and model, trigger, configured
  sources, KPI counts, dry-run flag and exit code. Never the brief, prompts, signals, repository
  names, URLs, tokens or environment values.
- The event's distinct ID is a pseudonymous project ID: the first 16 hex characters of
  `sha256("openaura:" + <github repo slug, else project name>)`. Events never create person profiles.
- On by default. Opt out with `AURA_TELEMETRY=0` (also `false`, `off`, `no`), `DO_NOT_TRACK=1`, or
  `telemetry: false` in `aura.config.yml`. Each run that sends prints a one-line notice to stderr.
- Sending is fire-and-forget with a 2-second timeout and can never change a run's output or exit code.
- `shared/cases/telemetry/` holds golden cases for the event properties and distinct ID; both
  implementations pass them. The config schema gains `telemetry` (default `true`).
- A Telemetry wiki page lists every field; README, npm README and PyPI README link to it.

## Impact

- Affected specs: `cli`, `shared-contract`.
- Affected code: `python/openaura/{telemetry.py,main.py,models/config.py}`,
  `typescript/src/{telemetry.ts,cli.ts,models.ts}`, `shared/`, docs.

## Related

- Follows: `publish-on-release-merge`
- Supersedes: -
- PRs: -
- Source: -
- Status: shipped
