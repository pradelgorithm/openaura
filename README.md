<!-- markdownlint-disable MD033 MD041 -->
<div align="center">

<a href="https://openaura.org/"><img src="brandbook/openaura-logo.svg" alt="OpenAURA" width="360"></a>

**A weekly project brief you can verify.**

Turn GitHub, GitLab.com and Azure DevOps activity into a weekly Markdown brief with links to the work.

[Read a sample](https://openaura.org/#brief-title) · [Quick start](#quick-start) · [Run in CI](#run-in-ci) · [Manifesto](MANIFESTO.md) · [Wiki](https://github.com/pradelgorithm/openaura/wiki)

[![PyPI](https://img.shields.io/pypi/v/open-aura?logo=pypi)](https://pypi.org/project/open-aura/)
[![npm](https://img.shields.io/npm/v/openaura?logo=npm)](https://www.npmjs.com/package/openaura)
[![CI](https://github.com/pradelgorithm/openaura/actions/workflows/ci.yml/badge.svg)](https://github.com/pradelgorithm/openaura/actions/workflows/ci.yml)
[![Coverage](https://codecov.io/gh/pradelgorithm/openaura/graph/badge.svg)](https://codecov.io/gh/pradelgorithm/openaura)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache_2.0-lightgrey)](LICENSE)

[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18025/badge)](https://www.bestpractices.dev/en/projects/18025)
[![OpenSSF Silver progress](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fwww.bestpractices.dev%2Fen%2Fprojects%2F18025.json&query=%24.badge_percentage_1&label=OpenSSF%20Silver%20progress&suffix=%25&color=lightgrey)](https://www.bestpractices.dev/en/projects/18025/silver)
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/pradelgorithm/openaura/badge)](https://securityscorecards.dev/viewer/?uri=github.com/pradelgorithm/openaura)
[![CodeQL](https://github.com/pradelgorithm/openaura/actions/workflows/codeql.yml/badge.svg)](https://github.com/pradelgorithm/openaura/actions/workflows/codeql.yml)

</div>

## Inside a weekly brief

OpenAURA reads the last seven days of work by default. It writes a Markdown file in
`aura-docs/` that your team can review, edit and keep alongside the code.

> **Example · Billing migration**<br>
> The team shipped the billing rewrite in v2.0. Payment webhook retries still fail 3% of the time.
>
> **Evidence** · [Issue #88 and pipeline run 412](shared/cases/render/full/expected.md#risks-and-blockers)<br>
> **Decision** · Should the team approve the v2 migration window?<br>
> **Next step** · Fix the webhook retries.

[Read the full fictional brief](shared/cases/render/full/expected.md) to see the KPI scorecard,
the missing bug count and the connector warning. [Rule 10 of the manifesto](MANIFESTO.md#10-humans-decide)
leaves the decision with the team.

## How it works

AURA stands for **Agentic Updates, Reviews, and Accountability**. Your CI job runs the CLI,
which gathers evidence, scores project metrics and uses a model to draft the brief.

```mermaid
---
config:
  theme: neutral
---
flowchart LR
    accTitle: From a CI job to a weekly brief
    accDescr: GitHub Actions, Azure Pipelines or GitLab CI/CD starts aura run. The CLI gathers evidence from GitHub, GitLab.com or Azure DevOps, measures KPIs and summarizes the results in Markdown.

    actions["GitHub Actions"] --> run(["aura run"])
    pipelines["Azure Pipelines"] --> run
    gitlab["GitLab CI/CD"] --> run

    run --> gather["Gather evidence"]
    github["GitHub"] --> gather
    azure["Azure DevOps"] --> gather
    lab["GitLab.com"] --> gather
    gather --> score["Measure and compare KPIs"] --> summarize["Summarize"]
    summarize --> brief@{ shape: doc, label: "Markdown brief" }
```

Choose **where the job runs** independently of **where the work happens**. For example,
a GitLab CI/CD job can report on GitHub pull requests and Azure Boards work items together.

| Data source | What Open AURA reads |
| --- | --- |
| GitHub | Merged pull requests, closed issues, commits, releases and open issues labeled `bug` or `blocker` |
| GitLab.com | Merged requests, closed issues, open `blocker` issues, commits, releases and completed pipelines |
| Azure DevOps | Completed and blocked work items, completed pull requests for selected repositories, the current sprint and pipeline runs |

The CLI counts distinct merges, open blockers and closed bugs, and measures mean hours to merge.
Keep last week’s Markdown in the output folder to compare values and flag recurring blockers
and decisions. See [measurement rules](docs/wiki/Architecture.md#weekly-measurements). Add metrics
with `custom_kpis` in `aura.config.yml` and explain targets in [`aura.md`](shared/prompts/aura.md.example).
A metric without evidence gets `no_signal`. If every connector fails or returns no data,
the CLI exits with code 2 without writing a brief.

## Quick start

### 1. Install one CLI

Both packages provide the `aura` command and use the same configuration, prompts and
Markdown template.

| Runtime | Install | Implementation |
| --- | --- | --- |
| Python 3.12+ | `pip install open-aura` | [Pydantic AI](python/) |
| Node.js 22.12+ | `npm install -g openaura` | [TypeScript and the Vercel AI SDK](typescript/) |

After installing, run `aura manifesto` to read the ten rules locally. It needs no credentials.

### 2. Choose your sources

Try `aura demo` for an offline [sample brief](shared/cases/demo/expected.md). Run `aura init`
in your repository for guided setup, or supply all the answers at once.

```bash
aura init --project checkout --source gitlab --repo your-group/checkout
```

This creates `aura.config.yml` and a [weekly CI starter](docs/wiki/Running-in-CI.md#generated-starters).
It stops if either file exists. Review artifact access before enabling CI.
For manual setup, keep any combination of the sources below and replace the example names.

```yaml
project: checkout
trigger: weekly
model: "anthropic:claude-sonnet-5-5"
signals:
  github:
    repo: your-org/checkout
  gitlab:
    project: your-group/checkout
  azuredevops:
    team: Payments
    repos: [checkout-api]
output:
  folder: aura-docs
```

For Azure DevOps, `team` selects a sprint team and `repos` selects repositories for pull
requests. Both fields are optional. Use `azuredevops: {}` to keep the connector with
its defaults. Add an optional [`aura.md`](shared/prompts/aura.md.example) next to the
config for sprint goals, project terminology and KPI targets.

### 3. Set environment variables

Store tokens and model keys in your environment or CI secret store. Set only the variables
for the sources and model you use.

| Component | Variables | Access |
| --- | --- | --- |
| GitHub | `GITHUB_TOKEN` | Read contents, issues and pull requests on the source repository |
| GitLab.com | `GITLAB_TOKEN` | Project read access with `read_api`. Use a nested project path or a quoted numeric ID. |
| Azure DevOps | `AZURE_DEVOPS_ORG`, `AZURE_DEVOPS_PROJECT`, `AZURE_DEVOPS_TOKEN` | Read work items, code and builds in the selected organization |
| Model | `ANTHROPIC_API_KEY` for the example above | The model provider receives project context and delivery data. Choose a provider approved for that data. |

For OpenAI, Google or OpenRouter, change `model` and set the matching environment variable
listed in the [configuration guide](docs/wiki/Configuration.md#models-and-keys).

### 4. Generate a brief

Check the configuration and required environment variables locally first.

```bash
aura validate
```

When validation passes, generate the brief. This step calls the connectors and your model
provider and may incur charges.

```bash
aura run
```

For the example above, look for `aura-docs/YYYY-MM-DD-checkout-brief.md`.
Review the evidence and any connector warnings before sharing the file.

| Command | When to use it |
| --- | --- |
| `aura doctor` | Check config, environment and source access without a model call. Add `--offline` to skip network requests. |
| `aura feedback` | Say whether a brief was useful: `--useful yes` or `--useful no`, optional `--reason` and `--reader`. Fixed choices only; `--dry-run` prints the event without sending. |
| `aura run --dry-run` | Preview the brief as JSON without writing a file. This still calls the model and may incur charges. |
| `aura run --trigger on-merge` | Report from the date of the latest brief, or the last 24 hours if none exists. Writes a separate `*.on-merge-brief.md` file. |
| `aura manifesto` | Read the principles behind the brief. |

## Run in CI

`aura init` generates an artifact-based starter. The examples below give additional delivery options.
Your CI scheduler decides **when** to run. The CLI's `trigger` selects the reporting window.
Pass the source variables and model key to the job, then choose how to keep the output.
The CLI writes the file locally. Only a job that pushes a commit needs repository write access.

| Platform | Setup | Where the brief goes |
| --- | --- | --- |
| GitHub Actions | Copy the [weekly workflow](python/openaura/templates/github-actions.yml) to `.github/workflows/aura.yml`. It runs Fridays at 17:00 UTC or on manual dispatch. | The starter commits `aura-docs/` and pushes. For protected branches, use a separate branch and a pull request. |
| Azure Pipelines | Use the [scheduled pipeline](python/openaura/templates/azure-pipelines.yml) with the `aura-secrets` variable group. | The starter writes to the agent workspace. Add a publish step to retain `aura-docs/` as a pipeline artifact. |
| GitLab CI/CD | Add the job below to `.gitlab-ci.yml` and create a [pipeline schedule](https://docs.gitlab.com/ci/pipelines/schedules/) on the protected default branch. | The job uploads the brief as an artifact with maintainer download access. |

The GitHub starter passes GitHub credentials and the Azure starter passes Azure credentials.
For a second source, map its variables into the same run step. See [Running in CI](docs/wiki/Running-in-CI.md)
for Node.js and on-merge examples.

### GitLab CI/CD example

Use a trusted runner with `aura` installed. Configure [protected CI/CD variables](https://docs.gitlab.com/ci/variables/#protect-a-cicd-variable)
for the selected sources and provider. Mask tokens and keys. Keep the artifact path in sync
with `output.folder`.

```yaml
weekly-brief:
  rules:
    - if: '$CI_PIPELINE_SOURCE == "schedule" && $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH && $CI_COMMIT_REF_PROTECTED == "true"'
  script:
    - aura validate
    - aura run
  artifacts:
    access: maintainer
    paths:
      - aura-docs/
    expire_in: 7 days
```

## Telemetry

Open AURA sends one pseudonymous usage event per run. It includes the version, model,
sources and exit code. Enhanced telemetry, on by default and named in the notice each run prints
first, adds counts of commits, merged PRs and closed issues, a contributor band and the team profile
you declare; `AURA_TELEMETRY_ENHANCED=0` turns that part off. Brief content stays out of telemetry.
Set `AURA_TELEMETRY=0`,
`DO_NOT_TRACK=1` or `telemetry: false` to opt out. Readers can run `aura feedback --useful yes`
(or `--useful no`) to say whether a brief helped; it accepts fixed choices only, never text. See
[Telemetry](docs/wiki/Telemetry.md).

## Contributing

Help [connect GitHub work to business decisions in OpenAURA 1.0](https://github.com/pradelgorithm/openaura/issues/41).
You can [write a sample brief](https://github.com/pradelgorithm/openaura/issues/42) without a vendor account.

Start with the [contribution guide](CONTRIBUTING.md), [roadmap](ROADMAP.md) and
[governance and continuity procedure](GOVERNANCE.md). Follow the [code of conduct](CODE_OF_CONDUCT.md)
and [agent instructions](AGENTS.md). Report vulnerabilities through the [security policy](SECURITY.md).

Read the [AURA Protocol](MANIFESTO.md) and [core instructions](shared/prompts/aura.core.md)
for the rules that govern each brief. The [Python](python/) and [TypeScript](typescript/)
implementations share
[prompts](shared/prompts/), a [brief template](shared/templates/brief.md.liquid),
[schemas](shared/schemas/) and [test cases](shared/cases/). Propose changes through
[OpenSpec](openspec/). The [wiki source](docs/wiki/) covers architecture, development,
release verification and repository rules.

## License

Open AURA is licensed under [Apache 2.0](LICENSE). For redistribution terms and attribution,
see [Section 4](LICENSE) and [NOTICE](NOTICE).
