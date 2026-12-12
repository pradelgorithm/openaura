# Protect weekly baselines

## Why

The final review of #37 found that a completed Azure work item could still count as a blocker.
A reopening between the query and the detail request could count as a completion.
A partial rerun or another project with the same slug can also displace a useful weekly report.

## What Changes

- Show pending decisions before shipped work in the shared Markdown brief.
- Use consistent Azure states and query timestamps for completions and blockers.
- Keep the existing weekly report when a rerun loses numeric measurements. Deliver the partial report separately.
- Refuse to replace a different project's weekly snapshot and explain how to choose another output folder.

## Capabilities

### Modified Capabilities

- `connectors` — classify Azure work items at the time of each query.
- `brief-pipeline` — preserve weekly comparison data during repeat deliveries and prioritize pending decisions.

## Impact

Both CLIs, their offline tests and the wiki change. Weekly filenames stay stable for ordinary runs.
No new dependencies, credentials, telemetry, package releases or changes to repository settings.

## Related

- Follows: expand-weekly-briefs
- Supersedes: -
- PRs: #40
- Source: #37 final CodeRabbit review
- Status: open
