## ADDED Requirements

### Requirement: Same-day weekly history protection
Both CLIs SHALL preserve a valid same-day weekly report if a new report omits a previously measured built-in KPI or belongs to another source scope.

#### Scenario: A source failed during a rerun
- **WHEN** a rerun for the same scope loses a numeric measurement
- **THEN** the CLI writes the new report separately, reports its path, and retains the earlier baseline for next week

#### Scenario: Another scope uses the same filename
- **WHEN** the existing weekly snapshot identifies a different source scope
- **THEN** delivery fails with guidance to choose another output folder and the old report remains intact

#### Scenario: Full rerun
- **WHEN** the same scope supplies every previously measured KPI, including any zero counts
- **THEN** the new report atomically replaces the weekly report

### Requirement: Decisions first
The shared Markdown brief SHALL show all requested decisions before the executive summary and sprint activity when a decision is pending.

#### Scenario: Decisions are pending
- **WHEN** the brief has one or more decisions
- **THEN** Decisions needed is the first section after the report header and lists each decision once in input order

#### Scenario: No decision is pending
- **WHEN** the decisions list is empty
- **THEN** the executive summary remains first and the existing empty decisions section stays below risks

### Requirement: Comparable Azure work item history
A report with Azure inputs SHALL compare only counts based on compatible blocker and closed-bug measurement rules.

#### Scenario: Upgrading the work item rules
- **WHEN** an older Azure report used different completion states or observation times
- **THEN** blocker and closed-bug counts establish fresh baselines and compatible measurements remain available
