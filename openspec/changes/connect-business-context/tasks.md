# Tasks

## 1. Evidence and permissions

- [ ] 1.1 Define scoped configuration and context schemas, document allowlists in the wiki and test that existing configs make no vendor calls.
- [ ] 1.2 Implement deterministic reference matching in both CLIs. Add shared cases for window boundaries, ambiguous keys, duplicate pairs and hostile URLs.
- [ ] 1.3 Add a capability table template covering every item in the shared-contract delta and a sample sanitized sandbox comparison with an explicit verification status.

## 2. Independent connectors

For each vendor, document the capability table, implement scoped reads in both CLIs and replay sanitized cases from `shared/cases/connectors/`. Record a dated comparison with an authorized sandbox before marking any capability verified.

- [ ] 2.1 [Jira Cloud](https://github.com/pradelgorithm/openaura/issues/45) — test moved issue keys, restricted projects and unavailable remote links.
- [ ] 2.2 [Linear](https://github.com/pradelgorithm/openaura/issues/46) — test several issues linked to one PR, nested cursors and partial GraphQL errors.
- [ ] 2.3 [Asana](https://github.com/pradelgorithm/openaura/issues/47) — test one task in several projects and a completed but rejected approval.
- [ ] 2.4 [monday dev](https://github.com/pradelgorithm/openaura/issues/48) — test configured board column IDs, custom status labels and pagination limits.
- [ ] 2.5 [Notion](https://github.com/pradelgorithm/openaura/issues/49) — test scoped data source pages, missing properties and inaccessible relations.

## 3. Brief and integration

- [ ] 3.1 Update shared prompts and rendering. Add golden briefs and a wiki example showing a sourced goal, two citations and unchanged delivery counts.
- [ ] 3.2 Run both suites against the same failure and privacy cases. Check prompts, output, history, diagnostics and telemetry for blocked values and confirm the GitHub brief survives vendor outages.
