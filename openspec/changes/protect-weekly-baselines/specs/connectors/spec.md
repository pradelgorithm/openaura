## ADDED Requirements

### Requirement: Consistent Azure work item states
Both clients SHALL exclude Done, Closed and Resolved items from Azure open blockers and use the query's view of work item state when fetching details.

#### Scenario: A completed item keeps its tag
- **WHEN** a completed item and an active item both retain a Blocked tag
- **THEN** only the active item can be an open blocker

#### Scenario: An item reopens
- **WHEN** a completed item reopens between the query and the batch read
- **THEN** the reopening time cannot become a completion timestamp
