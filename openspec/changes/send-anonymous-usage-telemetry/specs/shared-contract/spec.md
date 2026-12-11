## ADDED Requirements

### Requirement: Telemetry cases
`shared/cases/telemetry/` SHALL hold cases of a config, trigger, dry-run flag, exit code and
environment, with the expected event properties and distinct ID, and every implementation SHALL
produce exactly those properties and that distinct ID.

#### Scenario: A GitHub project on OpenRouter in GitHub Actions
- **WHEN** an implementation builds the event for the `github-openrouter-actions` case
- **THEN** its properties and distinct ID equal the case's `expected.json`
