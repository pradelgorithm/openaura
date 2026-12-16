<p align="center">
  <img src="https://raw.githubusercontent.com/pradelgorithm/openaura/main/brandbook/openaura-logo.svg" alt="OpenAURA logo" width="420">
</p>

[![PyPI](https://img.shields.io/pypi/v/open-aura?logo=pypi&logoColor=white)](https://pypi.org/project/open-aura/)
[![Python](https://img.shields.io/pypi/pyversions/open-aura?logo=python&logoColor=white)](https://pypi.org/project/open-aura/)
[![CI](https://github.com/pradelgorithm/openaura/actions/workflows/ci.yml/badge.svg)](https://github.com/pradelgorithm/openaura/actions/workflows/ci.yml)
[![CodeQL](https://github.com/pradelgorithm/openaura/actions/workflows/codeql.yml/badge.svg)](https://github.com/pradelgorithm/openaura/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/pradelgorithm/openaura/badge)](https://securityscorecards.dev/viewer/?uri=github.com/pradelgorithm/openaura)
[![Coverage](https://codecov.io/gh/pradelgorithm/openaura/graph/badge.svg)](https://codecov.io/gh/pradelgorithm/openaura)
[![License](https://img.shields.io/badge/License-Apache_2.0-3b82f6.svg)](https://github.com/pradelgorithm/openaura/blob/main/LICENSE)

OpenAURA is a CI-native Python CLI that generates recurring project briefs from
delivery signals and writes markdown reports into `aura-docs/`.

This page is the technical package reference. The human/product README lives in the
[GitHub repository](https://github.com/pradelgorithm/openaura#readme).

## Requirements

- Python 3.12 or newer
- A model key: Anthropic, OpenAI, Google Gemini, or one OpenRouter key for any of them
- At least one signal connector, currently GitHub, GitLab.com or Azure DevOps

The project CI verifies Python 3.12, 3.13, 3.14, and 3.15.

## Installation

```bash
python -m pip install open-aura
```

The package installs the `aura` console command.

## Configuration

Create `aura.config.yml` at the root of the repository where briefs should be written:

```yaml
project: "my-project"
trigger: weekly
schedule: "friday-5pm"
model: "anthropic:claude-sonnet-5-5"

signals:
  github:
    repo: "owner/repository"
    token_env: GITHUB_TOKEN
    default_branch: main

kpis:
  - throughput
  - cycle_time
  - blockers
  - bug_count

custom_kpis: []

output:
  folder: "aura-docs"
```

Supported `trigger` values are:

- `weekly`
- `on-merge`
- `both`

The `schedule` field is documentation for humans. The actual cron schedule belongs
in your CI workflow.

## Environment Variables

OpenAURA reads secret values from environment variables. The config file stores only
the variable names.

| Purpose | Default variable |
|---|---|
| Anthropic models | `ANTHROPIC_API_KEY` |
| OpenAI models | `OPENAI_API_KEY` |
| Google Gemini models | `GOOGLE_API_KEY` |
| OpenRouter models | `OPENROUTER_API_KEY` |
| GitHub connector | `GITHUB_TOKEN` |
| GitLab.com connector | `GITLAB_TOKEN` with `read_api` |
| Azure DevOps org | `AZURE_DEVOPS_ORG` |
| Azure DevOps project | `AZURE_DEVOPS_PROJECT` |
| Azure DevOps token | `AZURE_DEVOPS_TOKEN` |

Model strings beginning with `anthropic:` require `ANTHROPIC_API_KEY`, `openai:` (for example
`openai:gpt-6.2-sol`) requires `OPENAI_API_KEY`, `google:` (for example `google:gemini-4-neon`)
requires `GOOGLE_API_KEY`, and `openrouter:` (for example `openrouter:anthropic/claude-sonnet-5.5`)
requires `OPENROUTER_API_KEY`.

Token scopes: a GitHub fine-grained token needs read-only **Pull requests**, **Issues** and
**Contents**. An Azure DevOps token should be an organization-scoped personal access token with
read access to **Work Items**, **Code** and **Build**.

## CLI

Try `aura demo` offline, then run `aura init` to generate a config and CI starter in a new
repository. For GitLab.com set `signals.gitlab.project` to a full path or quoted numeric ID.
`aura doctor` checks source access without invoking a model. To compare built-in metrics
and recurring blockers or decisions, keep the previous weekly Markdown in the output folder.

```bash
aura validate
aura run
aura run --dry-run
aura run --trigger on-merge
aura manifesto
```

`aura validate` checks the config and required environment variables without making
API or LLM calls.

`aura run` gathers signals, scores the project state, summarizes the brief, and writes
markdown to the configured output folder.

`aura run --dry-run` prints the structured brief JSON instead of writing a file.

## GitHub Actions

Install OpenAURA in a workflow with pip:

```yaml
- uses: actions/setup-python@v7
  with:
    python-version: "3.13"

- run: python -m pip install open-aura
- run: aura validate
- run: aura run
  env:
    GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
    ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
    OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
    GOOGLE_API_KEY: ${{ secrets.GOOGLE_API_KEY }}
    OPENROUTER_API_KEY: ${{ secrets.OPENROUTER_API_KEY }}
```

The repository includes starter workflow templates for weekly, on-merge, and combined
trigger modes.

## Output

By default, briefs are written to:

```text
aura-docs/
```

Each brief is markdown, intended to be committed back to the same repository by CI.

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
