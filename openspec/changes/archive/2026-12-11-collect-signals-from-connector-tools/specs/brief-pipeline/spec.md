## ADDED Requirements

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
