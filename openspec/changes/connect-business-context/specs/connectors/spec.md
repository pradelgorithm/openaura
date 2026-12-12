## ADDED Requirements

### Requirement: Scoped read-only context
Both CLIs SHALL read Jira Cloud, Linear, Asana, monday dev and Notion data sources only when enabled, using approved HTTPS API endpoints and configured scopes. They MUST never fetch arbitrary links from evidence, follow untrusted redirects or write to a vendor.

#### Scenario: No context configured
- **WHEN** an existing configuration enables only GitHub
- **THEN** neither CLI makes a project management API call or requires new credentials

#### Scenario: Untrusted link
- **WHEN** a GitHub issue includes a lookalike vendor URL or a link outside the configured scope
- **THEN** the connector sends no request to that destination and adds no link

#### Scenario: Partial results
- **WHEN** a permission error, throttling, partial response or page limit prevents a complete lookup
- **THEN** the run retains confirmed records and GitHub evidence, warns without sensitive details and leaves unresolved links unknown

### Requirement: Explicit evidence links
Both CLIs SHALL link an in-window GitHub PR, issue or commit only by a uniquely scoped key, an exact approved item URL or a vendor backlink to that GitHub record. They SHALL retain each distinct confirmed pair once.

#### Scenario: Ambiguous reference
- **WHEN** a key could belong to Jira or Linear and only the task title resembles the PR
- **THEN** neither candidate is linked

#### Scenario: Reciprocal links
- **WHEN** a PR references two tasks and one task links back to that PR
- **THEN** the result contains two distinct pairs with both source identities preserved
