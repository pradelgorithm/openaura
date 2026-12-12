## Why

OpenSSF Scorecard rates the repository 6.8. Most of the gap is real, not cosmetic:

- The pnpm lockfile holds `tar@7.5.24` (dev-only, via `@fission-ai/openspec` → `skills`), which has 18
  advisories fixed in tar 8. Nothing in CI audits the npm side, so it went unnoticed.
- `main` merges with zero approvals, so no change is reviewed before it lands.
- Releases carry Sigstore signatures but not the build provenance the release workflow already creates.
- Nothing feeds random input to the code that must never leak text: the telemetry event and token
  redaction.
- Three CI steps install from npm without a lockfile.

## What Changes

- Override `tar` to 8.1.1 in `pnpm-workspace.yaml`, and fail CI on any advisory in the pnpm lockfile
  (`pnpm audit` in the npm package check, beside pip-audit for Python).
- Require one approving review on `main` from someone other than the last pusher, and dismiss approvals
  on a new push. CodeRabbit's `auto_approvals` approves once its blocking findings are resolved; an
  author cannot approve their own PR through it. Require signed commits on `main`; GitHub signs the
  squash merges.
- Attach the SLSA build provenance (`open_aura-X.Y.Z.intoto.jsonl`) to each GitHub Release.
- Add fast-check property tests for the telemetry event and `redact()`.
- Install the older TypeScript releases with `npm ci` from `typescript/compat/`, and use the npm that Node
  24.23.0 bundles for publishing instead of `npm install -g`.
- Fix `.github/scorecard.yml` (it claimed review rules main did not have) and the stale CODEOWNERS paths.

## Impact

- Maintainer: a PR merges only after CodeRabbit (or, for release-please and Dependabot PRs, the
  maintainer) approves. There is no bypass; if CodeRabbit is unavailable, an admin edits the ruleset,
  and the audit log records it.
- Release assets gain one file per release. PyPI and npm uploads do not change.
- Repository settings change outside the diff: the `Protect main` ruleset (approvals, last-push
  approval, stale-review dismissal, signed commits).

## Related

- Follows: `publish-on-release-merge`
- Supersedes: -
- PRs: #34
- Source: -
- Status: shipped
