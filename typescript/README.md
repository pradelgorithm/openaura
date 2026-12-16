<p align="center">
  <img src="https://raw.githubusercontent.com/pradelgorithm/openaura/main/brandbook/openaura-logo.svg" alt="OpenAURA logo" width="420">
</p>

[![npm](https://img.shields.io/npm/v/openaura?logo=npm&logoColor=white)](https://www.npmjs.com/package/openaura)
[![Node](https://img.shields.io/node/v/openaura?logo=nodedotjs&logoColor=white)](https://www.npmjs.com/package/openaura)
[![CI](https://github.com/pradelgorithm/openaura/actions/workflows/ci.yml/badge.svg)](https://github.com/pradelgorithm/openaura/actions/workflows/ci.yml)
[![CodeQL](https://github.com/pradelgorithm/openaura/actions/workflows/codeql.yml/badge.svg)](https://github.com/pradelgorithm/openaura/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/pradelgorithm/openaura/badge)](https://securityscorecards.dev/viewer/?uri=github.com/pradelgorithm/openaura)
[![License](https://img.shields.io/badge/License-Apache_2.0-3b82f6.svg)](https://github.com/pradelgorithm/openaura/blob/main/LICENSE)

OpenAURA is a CI-native CLI that turns a week of delivery signals (merged PRs, closed issues,
commits, blockers, releases, pipelines, sprints) into an evidence-based project brief, and writes it
as markdown into `aura-docs/`. The agents are instructed to link every claim to the signal it came from
and to report missing data as missing, never invented.

This is the TypeScript build of OpenAURA. It reads the same `aura.config.yml`, uses the same prompts and
template, and passes the same golden tests as the Python package
([`open-aura` on PyPI](https://pypi.org/project/open-aura/)), so a team can pick whichever runtime its CI
already has. The product README lives in the
[GitHub repository](https://github.com/pradelgorithm/openaura#readme).

## Requirements

- Node.js 22.12 or newer
- A model key: Anthropic, OpenAI, Google Gemini, or one OpenRouter key for any of them
- At least one signal source: GitHub, GitLab.com or Azure DevOps

The source builds with TypeScript 5.x, 6.x and 7.x; CI type-checks and builds it with each.

## Installation

```bash
npm install -g openaura      # or run it without installing: npx openaura --help
```

The package installs the `aura` command.

## Configuration

Create `aura.config.yml` at the root of the repository where briefs should be written:

```yaml
project: "my-project"
trigger: weekly                       # weekly | on-merge | both
model: "anthropic:claude-sonnet-5-5"
# model: "openai:gpt-6.2-sol"
# model: "google:gemini-4-neon"
# model: "openrouter:anthropic/claude-sonnet-5.5"

signals:
  github:
    repo: "owner/repository"
  # azuredevops:
  #   team: "My Team"
  #   repos: [backend, frontend]

kpis: [throughput, cycle_time, blockers, bug_count]
output:
  folder: "aura-docs"
```

Optionally add `aura.md` next to it with project context (sprint goal, team, KPI targets).

Secrets stay in environment variables; the config only names them.

| Purpose | Default variable |
|---|---|
| `anthropic:` models (and bare model names) | `ANTHROPIC_API_KEY` |
| `openai:` models | `OPENAI_API_KEY` |
| `google:` models (Gemini) | `GOOGLE_API_KEY` |
| `openrouter:` models (any vendor, one key) | `OPENROUTER_API_KEY` |
| GitHub connector | `GITHUB_TOKEN` |
| GitLab.com connector | `GITLAB_TOKEN` with `read_api` |
| Azure DevOps org / project / token | `AZURE_DEVOPS_ORG`, `AZURE_DEVOPS_PROJECT`, `AZURE_DEVOPS_TOKEN` |

Token scopes: a GitHub fine-grained token needs read-only **Pull requests**, **Issues** and
**Contents**. An Azure DevOps token should be an organization-scoped personal access token with read
access to **Work Items**, **Code** and **Build**.

## CLI

Try `aura demo` offline, then run `aura init` to generate a config and CI starter in a new
repository. For GitLab.com set `signals.gitlab.project` to a full path or quoted numeric ID.
`aura doctor` checks source access without invoking a model. To compare built-in metrics
and recurring blockers or decisions, keep the previous weekly Markdown in the output folder.

```bash
aura validate                 # check the config and env vars, no API or LLM calls
aura run                      # gather → score → summarize, write the brief
aura run --dry-run            # print the brief JSON instead of writing a file
aura run --trigger on-merge   # window since the last brief instead of the last 7 days
aura manifesto                # print the AURA Protocol manifesto
```

Exit codes: `0` success, `1` config or environment error, `2` every connector failed, `3` agent or
delivery error.

## GitHub Actions

```yaml
name: AURA Weekly Brief
on:
  schedule:
    - cron: "0 17 * * 5"   # Fridays 17:00 UTC
  workflow_dispatch:
permissions:
  contents: read
jobs:
  aura:
    runs-on: ubuntu-latest
    permissions:
      contents: write      # commit the brief back
      pull-requests: read  # GitHub connector
      issues: read
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npx --yes openaura run
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
      - run: |
          git config user.name "aura-bot"
          git config user.email "aura@users.noreply.github.com"
          git add aura-docs/   # your output.folder
          git diff --staged --quiet || git commit -m "docs(aura): weekly brief $(date +%Y-%m-%d)"
          git push
```

Pin actions to commit SHAs in production workflows.

## Telemetry

OpenAURA sends one pseudonymous usage event per run (version, model, sources, exit code; never brief
content). Enhanced telemetry, on by default and named in the notice printed before each run, adds
activity counts, a contributor band and the team profile you declare; `AURA_TELEMETRY_ENHANCED=0` turns
that part off. Turn everything off with `AURA_TELEMETRY=0`, `DO_NOT_TRACK=1` or `telemetry: false`. Readers can run
`aura feedback --useful yes` (or `--useful no`) to say whether a brief helped: fixed choices only, never text. Details:
[Telemetry](https://github.com/pradelgorithm/openaura/wiki/Telemetry).

## Links

- Source: https://github.com/pradelgorithm/openaura
- Issues: https://github.com/pradelgorithm/openaura/issues
- Security policy: https://github.com/pradelgorithm/openaura/blob/main/SECURITY.md
- Python package: https://pypi.org/project/open-aura/

Licensed under Apache-2.0.
