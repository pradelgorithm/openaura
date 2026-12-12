## ADDED Requirements

### Requirement: Reproducible measurements
Both CLIs SHALL derive throughput, cycle time, blockers and bug count from collected evidence in code before summarization. A missing measurement MUST NOT become a model guess.

#### Scenario: Missing start date
- **WHEN** merge records lack creation dates
- **THEN** cycle time is unavailable and throughput still counts distinct merges

### Requirement: Local weekly comparison
Weekly reports SHALL compare numeric measures and identify repeated blocker URLs and decisions against a compatible report ending seven days earlier. Untrusted or missing history MUST NOT prevent a run.

#### Scenario: First week
- **WHEN** no matching prior report exists
- **THEN** the brief contains current measurements without invented changes

#### Scenario: Untrusted history
- **WHEN** a prior weekly report is a symbolic link, a non-regular file or larger than 2 MB
- **THEN** the CLI skips comparison and processes the current week normally

#### Scenario: Bounded reporting window
- **WHEN** a merge or completed item falls outside the start-inclusive, end-exclusive reporting period
- **THEN** built-in measurements exclude it

#### Scenario: Partial Azure results
- **WHEN** a capped or failed Azure query leaves a section incomplete
- **THEN** retain successful records, warn and omit the affected measurements from history

#### Scenario: Same-day on-merge run
- **WHEN** an on-merge run follows a weekly run for the same project and UTC date
- **THEN** it writes a separate report and the weekly snapshot remains available

#### Scenario: Failed report replacement
- **WHEN** the writer cannot complete a replacement report
- **THEN** the previous report remains intact
