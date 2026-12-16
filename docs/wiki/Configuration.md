# Configuration

Put `aura.config.yml` at the root of the repository where briefs should be written. It stores the
*names* of environment variables, never secrets.

```yaml
project: "my-project"              # required
trigger: weekly                    # weekly | on-merge | both
schedule: "friday-5pm"             # documentation only; the cron lives in your CI workflow
model: "anthropic:claude-sonnet-5-5"

signals:                           # at least one source
  github:
    repo: "owner/repository"       # exactly owner/name
    token_env: GITHUB_TOKEN
    default_branch: main
  gitlab:
    project: "group/subgroup/repository"  # or a quoted numeric project ID
    token_env: GITLAB_TOKEN
  azuredevops:
    org_env: AZURE_DEVOPS_ORG
    project_env: AZURE_DEVOPS_PROJECT
    token_env: AZURE_DEVOPS_TOKEN
    team: "My Team"                # optional, for the sprint snapshot
    repos: [backend, frontend]     # optional, for completed PRs

kpis: [throughput, cycle_time, blockers, bug_count]
custom_kpis: []
output:
  folder: "aura-docs"              # relative, no '..'
telemetry: true                    # pseudonymous usage event per run; see Telemetry
telemetry_enhanced: true           # adds activity counts and telemetry_profile; see Telemetry
telemetry_profile:                 # optional, fixed choices only
  sector: software
  team_size: "6-20"
```

Add an optional `aura.md` next to it with project context (sprint goal, team, KPI targets); a starter
ships as `aura.md.example`.

## Models and keys

| `model` prefix | Example | Key |
|---|---|---|
| `anthropic:` (or a bare name) | `anthropic:claude-sonnet-5-5` (default) | `ANTHROPIC_API_KEY` |
| `openai:` | `openai:gpt-6.2-sol` | `OPENAI_API_KEY` |
| `google:` | `google:gemini-4-neon`, `google:gemini-4-hydrogen` | `GOOGLE_API_KEY` |
| `openrouter:` | `openrouter:anthropic/claude-sonnet-5.5` | `OPENROUTER_API_KEY` |

OpenRouter takes any slug from <https://openrouter.ai/models>, so one key reaches every vendor.

## Token scopes

- **GitHub:** the Actions `GITHUB_TOKEN` works. A fine-grained personal token needs read-only
  **Pull requests**, **Issues** and **Contents**.
- **GitLab.com** requires a token with `read_api` and read access to the selected project.
  Self-managed hosts are unsupported. Use `signals.gitlab.project` for the path or ID.
- **Azure DevOps:** an organization-scoped personal access token with read access to **Work Items**,
  **Code** and **Build** (Microsoft is retiring all-organization tokens).

## Setup checks

Run `aura demo` to see a fictional report offline. Run `aura init` in a new checkout to create
a config and CI file. For automation, supply `--project` and `--source` (`github`, `gitlab`
or `azuredevops`). Use `--repo` for the GitHub slug, GitLab path or ID, or an optional Azure repository.
The wizard never asks for credentials. A file collision stops creation.

Init writes both files in a private staging directory, then installs each with a hard link.
Use a checkout that supports hard links on one filesystem. If installing the workflow fails,
init rolls back its configuration. A forced stop between the two links can leave just the
complete configuration. Inspect both paths before retrying. If the workflow is missing,
move the generated config aside, repeat the same command and compare the saved config.

`aura doctor --offline` checks configuration, model provider and required variable presence.
`aura doctor` also probes read access to source endpoints with authenticated GET requests.
A failure exits with code 1. Check the project path and token permissions for 401, 403 or 404.
These probes do not validate model credentials, run a model or guarantee every API operation will work.
None of these setup commands sends telemetry.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | success |
| 1 | config or environment error (missing file, invalid config, missing env var, bad trigger) |
| 2 | every configured connector failed or returned nothing |
| 3 | an agent failed, or the brief could not be written |
