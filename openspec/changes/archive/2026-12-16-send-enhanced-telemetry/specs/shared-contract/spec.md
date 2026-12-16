## ADDED Requirements

### Requirement: Enhanced telemetry cases
`shared/cases/enhanced-telemetry/` SHALL hold cases of a config, a signals bundle and a brief, with the
expected enhanced event properties, and every implementation SHALL produce exactly those properties.

#### Scenario: A GitHub project with a declared profile
- **WHEN** an implementation builds the enhanced properties for the `github-with-profile` case
- **THEN** they equal the case's `expected.json`, with no title, author name or URL in them
