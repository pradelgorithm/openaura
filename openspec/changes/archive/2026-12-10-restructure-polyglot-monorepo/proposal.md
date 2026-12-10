## Why

Open AURA is one Python package at the repo root. A TypeScript CLI and a GitLab connector are next, and
both implementations must behave the same: same prompts, same brief, same signals. Today the prompts are
Python f-strings, the brief template is Jinja2 (whose JavaScript port, Nunjucks, has not shipped since 2023
and renders empty lists wrongly), and the fixtures live inside the Python tests. Every dependency is also
behind: `pydantic-ai-slim` 1.85 → 2.80, mypy 1.x → 2.4, and GitHub Actions pinned 2–4 majors back.

Reading the code for this surfaced two bugs that the port would otherwise copy:
- The `on-merge` window looks for previous briefs in `output/briefs/YYYY-MM-DD.md`, but briefs are written
  to `<output.folder>/YYYY-MM-DD-<slug>-brief.md`, so it always falls back to the last 24 hours.
- GitHub's issues `since=` means "updated since", so an issue closed months ago that gets a comment counts
  as closed this week.

## What Changes

- **Layout.** `python/` (the PyPI package, its tests, `uv.lock`), `shared/` (language-neutral contract),
  root `package.json` + `pnpm-workspace.yaml` (pinned OpenSpec; the TypeScript package joins later).
- **Shared contract.** `shared/prompts/` (system prompt, manifesto, `aura.md.example`, and the gather /
  score / summarize prompts as Liquid templates), `shared/templates/brief.md.liquid`, `shared/schemas/`
  (JSON Schema exported from the Pydantic models, drift-checked), `shared/fixtures/` (recorded API
  responses) and `shared/cases/` (golden inputs and outputs every implementation must reproduce).
- **Templates.** Jinja2 → Liquid (`python-liquid`), proven byte-identical on the recorded briefs.
- **BREAKING: Python 3.12+.** `python-liquid` 3 requires it; 3.11 users stay on 0.1.x. Version 0.2.0.
- **Dependencies.** Every runtime and dev dependency to its latest release; uv replaces pip for development
  and CI; every GitHub Action re-pinned to its latest release SHA; Dependabot watches `uv`, `npm` and
  `github-actions`.
- **Models.** Default `anthropic:claude-sonnet-4-6` → `anthropic:claude-sonnet-5-5`; the OpenAI example
  moves to `openai:gpt-6.2-sol`. **Google Gemini** becomes the third provider (`google:` prefix, `GOOGLE_API_KEY`),
  example `google:gemini-4-neon`. With Pydantic AI 2, `openai:` calls OpenAI's Responses API instead of Chat Completions.
- **Connectors.** GitHub moves to REST API version `2026-03-10` (reads `assignees`, since `assignee` is
  gone) and filters closed issues by `closed_at`. Azure DevOps stays on `api-version=7.1`; docs ask for an
  organization-scoped PAT, since global PATs are being retired.
- **Bug fix.** The `on-merge` window reads the configured output folder and the brief filename's date.

## Capabilities

### New Capabilities
- `repo-layout`: folders, packaging, CI, release and dependency policy.
- `shared-contract`: what lives in `shared/` and how an implementation proves it follows it.
- `brief-pipeline`: config, the reporting window, the agents, the brief and its rendering.
- `connectors`: how each signal source is read.

### Modified Capabilities
- none (no specs existed before this change)

## Impact

- Everything under `openaura/` and `tests/` moves to `python/`; `PYPI.md` moves with it; a copy of `LICENSE`
  sits in `python/` because PEP 639 license files must live inside the project.
- `.github/workflows/{ci,release,codeql,scorecard}.yml`, `.github/dependabot.yml`, `.coderabbit.yaml`,
  the PR template, AGENTS.md, CONTRIBUTING.md, README.md, SECURITY.md.
- Users: `pip install open-aura` is unchanged; Python 3.11 is no longer supported; the default model
  changes; `files('openaura.templates')` (the CI starter workflows) keeps working; the starter workflows
  also pass `GOOGLE_API_KEY`; the install gains Google's `google-genai` SDK (Apache-2.0).

## Related
- Follows: -
- Supersedes: -
- PRs: -
- Source: ~/.claude/plans/moonlit-beaming-pebble.md
- Status: shipped
