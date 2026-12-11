## ADDED Requirements

### Requirement: GitLab project signals
Both implementations SHALL collect merged requests, closed issues, open blockers, commits, releases and completed pipelines from a configured GitLab.com project. They MUST confine authenticated requests to that project on the fixed API host and report failures without revealing credentials.

#### Scenario: Nested namespace
- **WHEN** the GitLab project is a nested group path
- **THEN** the connector encodes the path as a single API project identifier and counts closed items by their event dates
