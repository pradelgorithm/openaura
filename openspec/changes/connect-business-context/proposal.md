# Connect delivery evidence to business decisions

## Why

GitHub can show a merged fix while the reason for it lives in a product ticket. The [1.0 roadmap](https://github.com/pradelgorithm/openaura/issues/41) aims to let readers check both the work and its stated goal.

## What Changes

- Offer optional read-only context from Jira Cloud, Linear, Asana, monday dev and Notion data sources.
- Resolve explicit references on GitHub work in the reporting window. Cite both sources for a linked decision or goal.
- Let operators control what reaches a model and what appears in a brief. Document and test each supported API capability.

## Capabilities

### Modified Capabilities

- `connectors` — scoped vendor reads and explicit links.
- `brief-pipeline` — field permissions, evidence and delivery counts.
- `shared-contract` — parity checks for both CLIs and each vendor.

## Impact

Planned work spans Python and TypeScript, shared schemas, fixtures, prompts, rendering and configuration docs. Existing configurations keep their behavior.

## Related

- Follows: expand-weekly-briefs
- Supersedes: -
- PRs: -
- Source: https://github.com/pradelgorithm/openaura/issues/41
- Status: open
