## Why

`main` required one approving review, and with one maintainer the only reviewer able to give it was
CodeRabbit. Its free review limit ran out during ordinary work, and a new push dismissed its approval,
so a pull request that passed every check could not merge until the limit reset.

## What Changes

- The `main` ruleset no longer requires an approving review (required approvals: 0). Already applied
  to the ruleset on 2026-12-16.
- CodeRabbit stays installed and reviews when it has quota. Its review is advisory; its threads must
  still be resolved, like any review thread.
- Everything else is unchanged: pull requests only, squash merges, resolved threads, an up-to-date
  branch, the required checks and signed commits, for every user including admins.
- The trade-off, stated in SECURITY.md: the maintainer's own pull requests, including AI-assisted
  ones, merge on passing checks without a second reviewer. Restore the requirement when a second
  maintainer joins.

## Impact

- Affected specs: `repo-layout`.
- Affected files: `docs/wiki/Repository-Rules.md`, `docs/wiki/Releasing.md`, `SECURITY.md`,
  `.coderabbit.yaml` (comment only).

## Related

- Follows: `harden-supply-chain-gates`
- Supersedes: -
- PRs: -
- Source: -
- Status: shipped
