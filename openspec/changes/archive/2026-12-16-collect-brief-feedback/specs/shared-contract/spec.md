## ADDED Requirements

### Requirement: Feedback cases
`shared/cases/feedback/` SHALL hold cases of the `useful`, `reason` and `reader` choices, with either the
expected event properties or a mark that the input is rejected, and every implementation SHALL produce
exactly those properties and reject exactly those inputs.

#### Scenario: A free-text reason
- **WHEN** an implementation builds the properties for the `rejects-free-text-reason` case
- **THEN** it reports the input as invalid
