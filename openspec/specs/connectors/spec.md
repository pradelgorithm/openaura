# connectors Specification

## Purpose

How each signal source (GitHub, Azure DevOps, and later others) is read into typed signals for the reporting window.

## Requirements

### Requirement: GitHub uses REST API version 2026-03-10
The GitHub connector SHALL send `X-GitHub-Api-Version: 2026-03-10` and SHALL read an issue's assignee from
the `assignees` list.

#### Scenario: A closed issue with two assignees
- **WHEN** a closed issue lists `assignees` `[alice, bob]`
- **THEN** its `ClosedIssue.assignee` is `alice`

### Requirement: Closed issues are counted by close date
The GitHub connector SHALL include a closed issue only when its `closed_at` falls inside the reporting
window, whatever its update time.

#### Scenario: An old issue gets a comment
- **WHEN** an issue closed 60 days ago is commented on during the window
- **THEN** it is not reported as closed in this window

### Requirement: Azure DevOps stays on api-version 7.1 with a scoped token
The Azure DevOps connector SHALL send `api-version=7.1`, and the documentation SHALL ask for an
organization-scoped personal access token with read access to work items, code and builds.

#### Scenario: Reading pipelines
- **WHEN** the connector lists pipeline runs
- **THEN** every request carries `api-version=7.1`

### Requirement: GitLab project signals
Both implementations SHALL collect merged requests, closed issues, open blockers, commits, releases and completed pipelines from a configured GitLab.com project. They MUST confine authenticated requests to that project on the fixed API host and report failures without revealing credentials.

#### Scenario: Nested namespace
- **WHEN** the GitLab project is a nested group path
- **THEN** the connector encodes the path as a single API project identifier and counts closed items by their event dates

### Requirement: Complete measurement inputs
Azure DevOps SHALL use pull request closure dates and work item state transitions. Both CLIs SHALL warn about missing Azure completion timestamps and GitHub page limits that can affect measurements.

#### Scenario: Edited after closure
- **WHEN** an already closed Azure Bug was edited in the reporting window without a state change
- **THEN** the edit does not count as a completion

### Requirement: Consistent Azure work item states
Both clients SHALL exclude Done, Closed and Resolved items from Azure open blockers and use the query's view of work item state when fetching details.

#### Scenario: A completed item keeps its tag
- **WHEN** a completed item and an active item both retain a Blocked tag
- **THEN** only the active item can be an open blocker

#### Scenario: An item reopens
- **WHEN** a completed item reopens between the query and the batch read
- **THEN** the reopening time cannot become a completion timestamp
