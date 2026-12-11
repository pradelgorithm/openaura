# Telemetry

OpenAURA sends **one pseudonymous event per `aura run`** so the maintainers can see how many projects use
it, how often it runs, and which models and sources they choose. It never sends brief content.

## What is sent

Event `aura_run`, to the project's PostHog (EU cloud, client IP addresses discarded), when the run ends:

| Field | Example |
|---|---|
| `version`, `runtime`, `runtime_version`, `os` | `0.3.0`, `node`, `24.22.3`, `linux` |
| `ci` | `github-actions`, `azure-pipelines`, `gitlab`, `other` or `none` |
| `model_provider`, `model` | `openrouter`, `anthropic/claude-sonnet-5.5`. Only names from a provider's public model families are sent (`claude-…`, `gpt-<n>…`/`o<n>…`, `gemini-<n>…`/`gemma-<n>…`, OpenRouter `vendor/model`); fine-tunes, deployment names, URLs and anything else are sent as `custom`, unknown providers as `other` |
| `trigger`, `dry_run`, `exit_code` | `weekly`, `false`, `0` |
| `sources` | Configured source types only, drawn from `azuredevops`, `github` and `gitlab` |
| `kpi_count`, `custom_kpi_count` | `4`, `1` |

The event's ID is a **pseudonymous project ID**: the first 16 hex characters of
`sha256("openaura:" + <GitHub repo slug, or the project name>)`. It lets runs of one project be
counted together without naming it. Someone who already knows a public repository's name could hash
it and compare, so treat it as pseudonymous, not secret. No person profile is created.

**Never sent:** the brief, prompts, signals (PRs, issues, commits), repository names, URLs, tokens,
environment values or anything from `aura.md`.

A run that fails before the pipeline starts (bad config, missing environment variables) sends nothing.
Sending gives up after 2 seconds and can never change a run's output or exit code.

## Turning it off

Any one of these:

- `AURA_TELEMETRY=0` (or `false`, `off`, `no`)
- `DO_NOT_TRACK=1` (the [Console Do Not Track](https://consoledonottrack.com/) convention)
- `telemetry: false` in `aura.config.yml`

Each run that sends prints a one-line notice to stderr with the opt-out.

## Where it lives

`python/openaura/telemetry.py` and `typescript/src/telemetry.ts`; both pass the same golden cases in
`shared/cases/telemetry/`.
