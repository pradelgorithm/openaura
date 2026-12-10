## ADDED Requirements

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
