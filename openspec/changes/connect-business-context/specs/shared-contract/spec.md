## ADDED Requirements

### Requirement: Evidence of vendor parity
Each connector SHALL document each claimed read capability against official API references, version or dated schema, operations, scopes, field mappings, pagination, limits, errors and known gaps. Verification SHALL require a dated, authorized sandbox comparison for that contract and passing offline cases in Python and TypeScript.

#### Scenario: Fixture coverage only
- **WHEN** both CLIs agree but a capability lacks a current sandbox comparison
- **THEN** the capability remains unverified and the documentation states the gap

#### Scenario: Different handling of missing access
- **WHEN** both CLIs replay a sanitized case with a restricted item on a later page
- **THEN** the case fails if either CLI deviates from the expected links, warnings, field restrictions, citations or counts
