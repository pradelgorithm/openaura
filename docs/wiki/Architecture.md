# Architecture

## The pipeline

```text
aura.config.yml + aura.md
        │
        ▼
 reporting window ──► gather ──► score ──► summarize ──► render ──► aura-docs/YYYY-MM-DD-<project>-brief.md
                     (tools)    (KPIs)    (brief)      (Liquid)
```

1. **Window.** `weekly` covers the last 7 days. `on-merge` starts at the date of the newest brief in the
   output folder (read from the `YYYY-MM-DD-…-brief.md` file name) and falls back to the last 24 hours.
   `both` runs weekly; the on-merge workflow sets `AURA_TRIGGER=on-merge`.
2. **Gather.** An agent calls one tool per configured connector (`fetch_github`, `fetch_gitlab`, `fetch_azuredevops`).
   Each tool keeps the `SignalSet` it fetched and tells the model only a short status, so the model
   never re-types (or alters) the signals. OpenAURA then builds the `SignalsBundle` in code: one set
   per configured source, the one the tool fetched or, for a source the agent skipped (or if the agent
   fails), a direct fetch. If every source failed or came back empty, the run stops with exit code 2.
3. **Score.** The scorer extracts targets from project context and evaluates custom KPIs.
   Code replaces built-in values and trends before the summarizer sees the scorecard.
4. **Summarize.** An agent writes the `Brief`: executive summary, sprint activity, findings, risks with
   evidence links, decisions needed, next focus and the evidence trail.
5. **Stamp and render.** OpenAURA overwrites the fields it knows better than the model (project, period,
   generated time, scorecard, confidence, connector warnings), renders `brief.md.liquid` with HTML
   escaping, and writes the file.

All three agents share one system prompt: `aura.core.md` (the locked rules: cite evidence, never
fabricate, never soften risks) followed by the AURA Protocol manifesto.

## Connectors

| Source | Reads | API |
|---|---|---|
| GitHub | merged PRs, closed issues (by close date), commits, open `blocker`/`bug` issues, releases | REST `2026-03-10` |
| GitLab.com | merged requests, closed issues, open `blocker` issues, commits, releases and finished pipelines | REST v4 |
| Azure DevOps | completed work items (WIQL), `Blocked`-tagged items, completed PRs per repo, current sprint snapshot, pipeline runs | `api-version=7.1` |

Connectors are https-only, never log tokens (error messages are redacted, including
`Authorization: Bearer …`), and degrade instead of crashing: a failing connector becomes a warning in the
brief, and a failing optional section (for example pipelines) is skipped.

GitLab requests up to ten pages of 100 rows per section and details for up to 20 completed
pipelines. The brief warns about limits and unavailable sections.

## Weekly measurements

The four built-ins use distinct evidence URLs from the collected records. Custom metrics can
use project-specific definitions. The built-ins keep the same definitions across projects.

| Metric | Measurement |
|---|---|
| `throughput` | Count of merged pull and merge requests. Select Azure `repos` to include those requests. |
| `cycle_time` | Mean hours from creation to merge, rounded to hundredths. The note shows how many merges have usable timestamps. |
| `blockers` | Open items explicitly labeled `blocker` or tagged `Blocked`. A bug label alone does not count. |
| `bug_count` | Closed issues labeled `bug` and completed Azure Bug work items. |

Merges and closed items count from the start instant up to, but excluding, the end instant.
Azure queries pull requests by closure date. For completed work items it uses the transition
into the current Done, Closed or Resolved state. Later edits do not count as completions.
The blocker query excludes all three completed states. Each work item batch uses
its own query timestamp when Azure supplies one. A missing transition timestamp or
unconfirmed completion state makes the closed count unavailable. GitHub warns if ten pages
leave more potential merges, closed issues or explicit blockers to count.
Azure limits collection to 200 completed items, 100 blockers and 100 merges per selected
repository. If results exceed a limit, the affected metrics show `no_signal` and are excluded
from history. A missing source or failed relevant query yields `no_signal`. A measured empty count is zero.
`baseline` means there is no comparable previous value. Up and down describe numeric direction.

Weekly Markdown ends with an `aura-week-v1` comment containing measured values, the end date,
a hash of the project and sources, and hashes of up to 500 blocker URLs and 500 decisions.
The next weekly run looks in the same output folder for the report ending exactly seven UTC
dates earlier. On systems without no-follow file opens, comparisons are disabled. Symbolic links,
non-regular files, reports over 2 MB, missing or malformed markers and changed project scopes
fall back to a baseline. Only numeric comparisons reach the summarizer. Repeated blocker
URLs and matching decision text (trimmed and lowercased) add findings using current text.
A reworded decision may be missed. Absence does not prove resolution. On-merge reports
skip this comparison. Weekly runs keep `YYYY-MM-DD-<project>-brief.md`. On-merge runs
write `YYYY-MM-DD-<project>.on-merge-brief.md` so they cannot replace the weekly snapshot.
Both writers finish the new report in the output folder before atomically replacing the old one.

On systems with safe no-follow reads, if a same-day rerun loses a previously measured built-in KPI, the CLI writes
`YYYY-MM-DD-<project>.partial-brief.md` and prints its path. The weekly report stays
available for next week's comparison. A measured zero counts as a value. A rerun
with all the previous measurements replaces the weekly report. If the existing
weekly marker identifies a different project or source configuration, delivery stops.
Choose another `output.folder` for that project.

Without safe no-follow reads, the CLI cannot check the existing snapshot. A rerun
replaces the weekly file. Save a separate copy before rerunning. If the report
path itself is a symbolic link, delivery replaces the link and leaves its target
untouched. A symbolic link in the output folder path prevents weekly delivery.

For reports that include Azure, blocker and closed-bug counts use separate keys
in weekly history. This prevents misleading trends across changes to completion
states or the time at which items were read. Other metrics remain comparable.

## Reading the brief

When a decision is pending, **Decisions needed** comes first, above the executive
summary and sprint activity. All decisions stay in their original order. With no
decisions pending, the brief starts with the executive summary.

## One contract, two languages

```text
shared/        language-neutral, no code
  prompts/     aura.core.md, manifesto.md, aura.md.example, gather|score|summarize.liquid
  templates/   brief.md.liquid
  schemas/     JSON Schemas exported from the Python models
  fixtures/    recorded GitHub, GitLab.com and Azure DevOps API responses
  cases/       golden cases every implementation must pass
python/        PyPI package (Pydantic, Pydantic AI, python-liquid)
typescript/    npm package (Zod, Vercel AI SDK, liquidjs)
```

Parity is enforced by tests, not code generation. Both test suites run every case in `shared/cases/`:

| Case | Proves |
|---|---|
| `render/<case>/` | the same brief renders to byte-identical markdown |
| `prompts/<case>/` | the same variables render byte-identical prompts |
| `system-prompt.txt` | the full system prompt is identical |
| `config/valid`, `config/invalid` | both accept and reject the same configs |
| `connectors/<source>/case.json` | the same recorded API responses produce the same signals |
| `schemas/*.schema.json` | the TypeScript Zod models have the same fields and required fields |

Python is the reference: `AURA_UPDATE_SHARED=1 uv run pytest` (from `python/`) regenerates the golden files after a
deliberate change, and the TypeScript tests then have to match them. A third language only needs to
read `shared/` and pass the same cases.

The TypeScript agents send models a strict JSON Schema (every field required, no `format` or
`default`) because OpenAI-style strict structured output rejects anything else, then validate the reply
with the full Zod model.
