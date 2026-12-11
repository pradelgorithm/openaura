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
2. **Gather.** An agent calls one tool per configured connector (`fetch_github`, `fetch_azuredevops`).
   Each tool keeps the `SignalSet` it fetched and tells the model only a short status, so the model
   never re-types (or alters) the signals. OpenAURA then builds the `SignalsBundle` in code: one set
   per configured source, the one the tool fetched or, for a source the agent skipped (or if the agent
   fails), a direct fetch. If every source failed or came back empty, the run stops with exit code 2.
3. **Score.** An agent scores each configured KPI (`throughput`, `cycle_time`, `blockers`, `bug_count`,
   plus `custom_kpis`) into a `KPIScorecard`, using `no_signal` when there is no evidence.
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
| Azure DevOps | completed work items (WIQL), `Blocked`-tagged items, completed PRs per repo, current sprint snapshot, pipeline runs | `api-version=7.1` |

Connectors are https-only, never log tokens (error messages are redacted, including
`Authorization: Bearer …`), and degrade instead of crashing: a failing connector becomes a warning in the
brief, and a failing optional section (for example pipelines) is skipped.

## One contract, two languages

```text
shared/        language-neutral, no code
  prompts/     aura.core.md, manifesto.md, aura.md.example, gather|score|summarize.liquid
  templates/   brief.md.liquid
  schemas/     JSON Schemas exported from the Python models
  fixtures/    recorded GitHub and Azure DevOps API responses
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
