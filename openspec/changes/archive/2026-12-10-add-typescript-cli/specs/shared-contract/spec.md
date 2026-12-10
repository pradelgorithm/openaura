## ADDED Requirements

### Requirement: Connector cases
`shared/cases/connectors/<source>/case.json` SHALL map each API request a connector makes to a recorded
fixture and name the expected signals, and every implementation SHALL serve those fixtures and produce the
same signals, comparing dates as instants and ignoring `fetched_at` and `age_days`.

#### Scenario: A connector change in one language
- **WHEN** the TypeScript GitHub connector drops the closed-at filter
- **THEN** its connector case fails because an issue closed before the window appears
