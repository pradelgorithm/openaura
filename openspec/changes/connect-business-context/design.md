# Design

## Context

Both CLIs gather typed GitHub signals, compute measurements in code and render a shared Liquid brief. The existing PR and issue models retain titles and URLs. Their bodies can contain useful references and unrelated private text.

## Goals / Non-Goals

Preserve a traceable link from each eligible GitHub event to its business rationale. Exclude workspace-wide indexing, automated tracker updates and guessed relationships.

## Decisions

1. Extract explicit references locally before dropping raw bodies. Resolve identifiers through scoped API requests built from trusted configuration. Match backlinks against canonical repository URLs, including full commit identities. Deduplicate by the GitHub identity plus vendor, tenant and immutable item ID.
2. Attach context separately from measured signals. Keep source state, observation time and decision or goal provenance. An older ticket can explain this week's merge without becoming a new completion.
3. Treat vendor text as untrusted data. Only send fields permitted for both model and output into brief generation. Render output-only fields and validated citation pairs directly from records. Suppress a claim if either citation is blocked. Keep private fields out of history, telemetry and diagnostics.

## Risks / Trade-offs

- Partial API coverage can hide links. Bound pages and retries, respect vendor backoff and label incomplete reads.
- Fixtures can drift. Compare each capability with authorized sandbox results, publish sanitized evidence and reopen verification on contract changes.

## Migration Plan

Introduce optional configuration with credential environment variable names. Enable each connector independently after verification. Removing the context configuration restores the existing path without vendor requests.
