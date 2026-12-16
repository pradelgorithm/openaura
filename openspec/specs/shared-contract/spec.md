# shared-contract Specification

## Purpose

What lives in shared/ and how every language implementation proves it follows that contract.

## Requirements

### Requirement: Prompts and templates live once, in shared/
The agent system prompt, the manifesto, the gather / score / summarize prompts and the brief template SHALL
live in `shared/` as Markdown or Liquid, and no implementation SHALL keep its own copy of their text.
Implementations SHALL pass data into prompt templates as pre-serialized JSON strings, so a language's JSON
formatting is not part of the contract.

#### Scenario: Changing the scorer prompt
- **WHEN** a maintainer edits `shared/prompts/score.liquid`
- **THEN** every implementation sends the new prompt without any code change

### Requirement: Golden cases prove an implementation follows the contract
`shared/cases/` SHALL hold inputs with their expected outputs, and every implementation's test suite SHALL
run all of them: config files that must be accepted or rejected, briefs whose rendered Markdown must match
byte for byte, and prompt variables whose rendered prompts must match byte for byte.

#### Scenario: A rendering difference
- **WHEN** an implementation renders `shared/cases/render/<case>/brief.json`
- **THEN** its output equals `shared/cases/render/<case>/expected.md` exactly, or its tests fail

#### Scenario: A config the contract rejects
- **WHEN** an implementation loads a file from `shared/cases/config/invalid/`
- **THEN** it reports the config as invalid

### Requirement: JSON Schemas describe the data contract
`shared/schemas/` SHALL contain JSON Schemas for the config, the signals bundle, the KPI scorecard and the
brief, generated from the reference models, and a test SHALL fail when a model changes without its schema.

#### Scenario: A field is added to the brief model
- **WHEN** the model gains a field and `shared/schemas/brief.schema.json` is not regenerated
- **THEN** the schema drift test fails and names the file to regenerate

### Requirement: Connector cases
`shared/cases/connectors/<source>/case.json` SHALL map each API request a connector makes to a recorded
fixture and name the expected signals, and every implementation SHALL serve those fixtures and produce the
same signals, comparing dates as instants and ignoring `fetched_at` and `age_days`.

#### Scenario: A connector change in one language
- **WHEN** the TypeScript GitHub connector drops the closed-at filter
- **THEN** its connector case fails because an issue closed before the window appears

### Requirement: Telemetry cases
`shared/cases/telemetry/` SHALL hold cases of a config, trigger, dry-run flag, exit code and
environment, with the expected event properties and distinct ID, and every implementation SHALL
produce exactly those properties and that distinct ID.

#### Scenario: A GitHub project on OpenRouter in GitHub Actions
- **WHEN** an implementation builds the event for the `github-openrouter-actions` case
- **THEN** its properties and distinct ID equal the case's `expected.json`

### Requirement: Feedback cases
`shared/cases/feedback/` SHALL hold cases of the `useful`, `reason` and `reader` choices, with either the
expected event properties or a mark that the input is rejected, and every implementation SHALL produce
exactly those properties and reject exactly those inputs.

#### Scenario: A free-text reason
- **WHEN** an implementation builds the properties for the `rejects-free-text-reason` case
- **THEN** it reports the input as invalid

### Requirement: Enhanced telemetry cases
`shared/cases/enhanced-telemetry/` SHALL hold cases of a config, a signals bundle and a brief, with the
expected enhanced event properties, and every implementation SHALL produce exactly those properties.

#### Scenario: A GitHub project with a declared profile
- **WHEN** an implementation builds the enhanced properties for the `github-with-profile` case
- **THEN** they equal the case's `expected.json`, with no title, author name or URL in them
