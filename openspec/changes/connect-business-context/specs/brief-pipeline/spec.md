## ADDED Requirements

### Requirement: Permission to disclose context
Both CLIs SHALL deny vendor fields by default and enforce separate allowlists for model input and published output, including links. Logs and telemetry MUST exclude private context, identifiers, URLs and credentials.

#### Scenario: Restricted output
- **WHEN** a ticket is readable but publication of its URL or goal is disabled
- **THEN** the brief omits the linked claim and discloses no blocked field, including through generated text or history

### Requirement: Verifiable business context
A linked goal or decision SHALL be grounded in a permitted vendor record and cite both that record and the GitHub evidence. Tracker state, GitHub delivery events and deployment evidence SHALL remain distinct. Context MUST NOT change delivery counts.

#### Scenario: Approved goal
- **WHEN** a merged PR links to a task stating an approved goal and both citations are permitted
- **THEN** readers can follow both links and see the stated goal without an inferred business outcome

#### Scenario: An older ticket explains a new merge
- **WHEN** a PR merged this week references a task completed last month and edited this week
- **THEN** the goal can explain the merge but the edit cannot count as a completion this week

#### Scenario: Completion without deployment
- **WHEN** two tasks marked Done reference the same merged PR and there is no deployment evidence
- **THEN** throughput counts one merge and the brief makes no deployment claim
