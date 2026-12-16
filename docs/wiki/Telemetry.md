# Telemetry

OpenAURA sends **one pseudonymous event per `aura run`** so the maintainers can see how many projects use
it, how often it runs, and which models and sources they choose. A reader can also send **one event per
`aura feedback`** to say whether a brief was useful. Neither ever sends brief content.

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
| `telemetry_tier` | `basic` or `enhanced` (see below) |

The event's ID is a **pseudonymous project ID**: the first 16 hex characters of
`sha256("openaura:" + <GitHub repo slug, or the project name>)`. It lets runs of one project be
counted together without naming it. Someone who already knows a public repository's name could hash
it and compare, so treat it as pseudonymous, not secret. No person profile is created.

**Never sent:** the brief, prompts, signals (PRs, issues, commits), repository names, URLs, tokens,
environment values or anything from `aura.md`.

A run that fails before the pipeline starts (bad config, missing environment variables) sends nothing.
Sending gives up after 2 seconds and can never change a run's output or exit code.

## Enhanced telemetry

Enhanced telemetry is **on by default**. When a run produces a brief, the same `aura_run` event also
carries counts and the profile you chose to declare, so the maintainers can relate how briefs are used
to how busy a project is and what kind of team runs it. Before the pipeline starts, the notice on
stderr names these fields and the switch that turns them off.

| Field | What it is |
|---|---|
| `commits`, `prs_merged`, `issues_closed`, `work_items_completed`, `releases` | Exact counts of distinct items inside the brief's period |
| `sources_degraded` | How many sources failed or returned warnings. Above `0`, the counts are a floor, not the full period |
| `contributors` | A band, never a number or a list: `0`, `1`, `2-5`, `6-20` or `21+` distinct commit and pull request authors (approximate) |
| `findings`, `risks`, `decisions`, `confidence` | How many items the brief has in each section, and its confidence level |
| `profile_region`, `profile_sector`, `profile_team_size`, `profile_way_of_working` | What `telemetry_profile` declares in `aura.config.yml`; `null` when not declared |

Still never sent: titles, messages, author names, URLs or any brief text. Location is never derived
from an IP address; the only location is the region you declare.

**Know before you keep it on:** exact weekly counts can identify a public repository, because anyone
can count its commits and merged pull requests for a week and compare. If that matters, turn the tier
off. A run that fails before a brief exists sends the basic fields only.

Declare a profile (every key is optional, and only these values are accepted):

```yaml
telemetry_profile:
  region: latin-america      # north-america | latin-america | europe | africa | asia | oceania
  sector: software           # software | finance | health | education | public | other
  team_size: "6-20"          # "1-5" | "6-20" | "21-100" | "101+"
  way_of_working: scrum      # scrum | kanban | other
```

Turn only this tier off, keeping the basic event: `AURA_TELEMETRY_ENHANCED=0` (or `false`, `off`,
`no`), or `telemetry_enhanced: false` in `aura.config.yml`.

## Feedback

Every brief ends with a line that names this command:

```sh
aura feedback --useful yes
aura feedback --useful no --reason stale --reader agent
```

It sends event `aura_feedback` under the same pseudonymous project ID, with no person profile:

| Field | Values |
|---|---|
| `useful` | `true` or `false` (`--useful yes` or `no`, required) |
| `reason` | `accurate`, `actionable`, `stale`, `wrong`, `missing`, `too-long`, or `null` when not given |
| `reader` | `human` (default) or `agent` |
| `role` | `pm`, `engineer`, `manager`, `executive`, or `null` when not given (`--role`) |
| `version`, `runtime`, `runtime_version`, `os` | as in `aura_run` |

**The command takes fixed choices only.** There is no free-text field, so a person or an AI agent
cannot send brief content, names, links or code through it: an unknown choice or an extra argument is
an error and nothing is sent.

The command always prints the exact event. It sends it only when telemetry is on; `--dry-run` prints
without sending. With telemetry off, nothing is sent and the printed event can be shared with the
maintainers by hand. When it does send, it says whether the endpoint accepted the event.

Two limits to know:

- Feedback is attributed to, and governed by, the `aura.config.yml` in the folder where the command
  runs. A reader in another checkout sends under that checkout's project ID and its telemetry
  switches, not those of the project that wrote the brief.
- The project ID hashes the GitHub repo slug, or the project name when there is no GitHub source. Two
  GitLab-only or Azure DevOps-only projects with the same name share an ID, so their events cannot be
  told apart.

## Turning it off

Any one of these:

- `AURA_TELEMETRY=0` (or `false`, `off`, `no`)
- `DO_NOT_TRACK=1` (the [Console Do Not Track](https://consoledonottrack.com/) convention)
- `telemetry: false` in `aura.config.yml`

Each run that sends prints a one-line notice to stderr with the opt-out. The same switches stop
`aura feedback` from sending.

## Where it lives

`python/openaura/telemetry.py` and `typescript/src/telemetry.ts`; both pass the same golden cases in
`shared/cases/telemetry/`, `shared/cases/enhanced-telemetry/` and `shared/cases/feedback/`.
