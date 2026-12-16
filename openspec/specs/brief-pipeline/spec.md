# brief-pipeline Specification

## Purpose

How Open AURA turns a config and a reporting window into a scored, summarized and rendered weekly brief.

## Requirements

### Requirement: The on-merge window starts at the last brief
For the `on-merge` trigger, the reporting window SHALL start at the date of the newest brief in the
configured output folder, read from the brief filename's `YYYY-MM-DD` prefix, and SHALL fall back to the
last 24 hours only when that folder holds no brief.

#### Scenario: A brief from three days ago exists
- **WHEN** `aura-docs/` contains `2026-12-07-acme-brief.md` and the trigger is `on-merge`
- **THEN** the window starts on 2026-12-07 at 00:00 UTC

#### Scenario: No brief yet
- **WHEN** the output folder is empty or missing
- **THEN** the window covers the last 24 hours

### Requirement: Default model
When the config sets no `model`, the pipeline SHALL use `anthropic:claude-sonnet-5-5`.

#### Scenario: Config without a model
- **WHEN** `aura.config.yml` has no `model` key
- **THEN** the agents run on `anthropic:claude-sonnet-5-5`

### Requirement: The brief renders from the shared template
The Markdown brief SHALL be rendered from `shared/templates/brief.md.liquid`, HTML-escaping every value, and
SHALL fail on an undefined variable instead of rendering a blank.

#### Scenario: A PR title with markup
- **WHEN** a finding contains `<b>&</b>`
- **THEN** the brief contains `&lt;b&gt;&amp;&lt;/b&gt;`

### Requirement: Supported model providers
The `model` setting SHALL accept `anthropic:`, `openai:`, `google:` (Gemini Developer API) and `openrouter:`
model strings, and a bare model name SHALL mean Anthropic. `aura validate` SHALL require `ANTHROPIC_API_KEY`,
`OPENAI_API_KEY`, `GOOGLE_API_KEY` or `OPENROUTER_API_KEY` respectively.

#### Scenario: A Gemini model without its key
- **WHEN** the config sets `model: "google:gemini-4-neon"` and `GOOGLE_API_KEY` is unset
- **THEN** `aura validate` exits with the config error code and names `GOOGLE_API_KEY`

#### Scenario: An OpenRouter model
- **WHEN** the config sets `model: "openrouter:anthropic/claude-sonnet-5.5"`
- **THEN** `aura validate` requires `OPENROUTER_API_KEY` and the agents call that model through OpenRouter

#### Scenario: A bare model name
- **WHEN** the config sets `model: "claude-sonnet-5-5"`
- **THEN** the agents run on `anthropic:claude-sonnet-5-5`

### Requirement: A live test proves the pipeline end to end
The repository SHALL include an opt-in live test that runs the full pipeline on a real model with synthetic
GitHub signals served through the real connector, and it SHALL fail when the brief cites a URL that is not
among the signals. It SHALL never run unless `AURA_LIVE_TESTS=1` and a model key are set.

#### Scenario: A normal test run
- **WHEN** a contributor runs `uv run pytest` without `AURA_LIVE_TESTS=1`
- **THEN** the live test is skipped and no model is called

#### Scenario: A fabricated link
- **WHEN** the model cites `https://github.com/synthetic/app/pull/999`, which is not in the signals
- **THEN** the live test fails and names the URL

### Requirement: Signals come straight from the connectors
The signals bundle SHALL hold exactly one set per configured source, taken from the connector's own
result and never from model output. A set the gather agent's tool call fetched SHALL be used as is; a
configured source the agent did not fetch, or every source when the agent fails, SHALL be fetched
directly.

#### Scenario: The agent fetches GitHub only
- **WHEN** GitHub and Azure DevOps are configured and the agent calls only the GitHub tool
- **THEN** the bundle holds the GitHub set from that call and an Azure DevOps set fetched directly

#### Scenario: The agent calls no tool
- **WHEN** the agent replies without calling any tool
- **THEN** every configured source is fetched directly and the run continues

### Requirement: Reproducible measurements
Both CLIs SHALL derive throughput, cycle time, blockers and bug count from collected evidence in code before summarization. A missing measurement MUST NOT become a model guess.

#### Scenario: Missing start date
- **WHEN** merge records lack creation dates
- **THEN** cycle time is unavailable and throughput still counts distinct merges

### Requirement: Local weekly comparison
Weekly reports SHALL compare numeric measures and identify repeated blocker URLs and decisions against a compatible report ending seven days earlier. Untrusted or missing history MUST NOT prevent a run.

#### Scenario: First week
- **WHEN** no matching prior report exists
- **THEN** the brief contains current measurements without invented changes

#### Scenario: Untrusted history
- **WHEN** a prior weekly report is a symbolic link, a non-regular file or larger than 2 MB
- **THEN** the CLI skips comparison and processes the current week normally

#### Scenario: Bounded reporting window
- **WHEN** a merge or completed item falls outside the start-inclusive, end-exclusive reporting period
- **THEN** built-in measurements exclude it

#### Scenario: Partial Azure results
- **WHEN** a capped or failed Azure query leaves a section incomplete
- **THEN** retain successful records, warn and omit the affected measurements from history

#### Scenario: Same-day on-merge run
- **WHEN** an on-merge run follows a weekly run for the same project and UTC date
- **THEN** it writes a separate report and the weekly snapshot remains available

#### Scenario: Failed report replacement
- **WHEN** the writer cannot complete a replacement report
- **THEN** the previous report remains intact

### Requirement: Same-day weekly history protection
Both CLIs SHALL preserve a valid same-day weekly report if a new report omits a previously measured built-in KPI or belongs to another source scope.

#### Scenario: A source failed during a rerun
- **WHEN** a rerun for the same scope loses a numeric measurement
- **THEN** the CLI writes the new report separately, reports its path, and retains the earlier baseline for next week

#### Scenario: Another scope uses the same filename
- **WHEN** the existing weekly snapshot identifies a different source scope
- **THEN** delivery fails with guidance to choose another output folder and the old report remains intact

#### Scenario: Full rerun
- **WHEN** the same scope supplies every previously measured KPI, including any zero counts
- **THEN** the new report atomically replaces the weekly report

### Requirement: Decisions first
The shared Markdown brief SHALL show all requested decisions before the executive summary and sprint activity when a decision is pending.

#### Scenario: Decisions are pending
- **WHEN** the brief has one or more decisions
- **THEN** Decisions needed is the first section after the report header and lists each decision once in input order

#### Scenario: No decision is pending
- **WHEN** the decisions list is empty
- **THEN** the executive summary remains first and the existing empty decisions section stays below risks

### Requirement: Comparable Azure work item history
A report with Azure inputs SHALL compare only counts based on compatible blocker and closed-bug measurement rules.

#### Scenario: Upgrading the work item rules
- **WHEN** an older Azure report used different completion states or observation times
- **THEN** blocker and closed-bug counts establish fresh baselines and compatible measurements remain available

### Requirement: The brief asks for feedback without asking for data
Every rendered brief SHALL end its body with one line that names `aura feedback` and its choices, and
tells AI agents to add `--reader agent` and to send only those flags, never brief content, names, links
or other data.

#### Scenario: An agent reads a brief
- **WHEN** an implementation renders any brief
- **THEN** the last line of the body names `aura feedback --useful` and says to send only the flags
