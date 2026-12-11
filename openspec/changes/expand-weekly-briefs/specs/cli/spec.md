## ADDED Requirements

### Requirement: Guided onboarding
Both packages SHALL provide interactive init and a noninteractive equivalent to create configuration and a weekly CI example without overwriting files.

#### Scenario: Existing configuration
- **WHEN** init finds an existing configuration
- **THEN** it leaves that file untouched and returns a nonzero status

### Requirement: Safe diagnostics and preview
Both CLIs SHALL provide doctor to check settings and source access, and demo to render a fictional brief offline. Neither command SHALL invoke a model, print credentials or send telemetry.

#### Scenario: Offline demo
- **WHEN** a user runs aura demo in an empty directory
- **THEN** both implementations print identical Markdown without credentials or network access
