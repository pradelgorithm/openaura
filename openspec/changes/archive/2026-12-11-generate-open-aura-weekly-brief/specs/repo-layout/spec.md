## ADDED Requirements

### Requirement: Open AURA reports on its own public repository

The Open AURA repository SHALL run the checked-out CLI every Friday to summarize its own public
delivery activity and preserve the generated Markdown on the `aura-briefs` branch.

#### Scenario: The Friday run succeeds
- **WHEN** the scheduled workflow produces a brief
- **THEN** it uploads the Markdown artifact and stores the dated file on the `aura-briefs` branch

#### Scenario: A contributor manually previews a brief
- **WHEN** a maintainer triggers the workflow on `main` without selecting publication
- **THEN** the workflow uploads the Markdown artifact with no Git write
