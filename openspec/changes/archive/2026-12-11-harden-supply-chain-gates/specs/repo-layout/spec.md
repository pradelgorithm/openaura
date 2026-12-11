## MODIFIED Requirements

### Requirement: `main` and release tags are protected
Changes to `main` SHALL arrive only through squash-merged pull requests with one approving review from
someone other than the last pusher, every review thread resolved, the branch up to date, every required
check passing and every commit signed, for every user including admins; a new push SHALL dismiss earlier
approvals. `v*` tags SHALL NOT be moved or deleted.

#### Scenario: A direct push
- **WHEN** anyone pushes a commit straight to `main`
- **THEN** GitHub rejects the push

#### Scenario: A blocking finding is open
- **WHEN** the maintainer's PR passes every check but CodeRabbit's blocking finding is unresolved
- **THEN** the PR cannot be merged until the finding is resolved and CodeRabbit approves

#### Scenario: A push after approval
- **WHEN** a commit is pushed to an approved PR
- **THEN** the approval is dismissed and the PR waits for a new one from someone other than the pusher

## ADDED Requirements

### Requirement: Known vulnerabilities fail CI
CI SHALL fail when `python/uv.lock` or `pnpm-lock.yaml` locks a package with a known advisory,
development dependencies included. A vulnerable transitive dependency whose parent still requires the
affected range SHALL be overridden to a fixed release that is at least a week old.

#### Scenario: An advisory for a locked npm package
- **WHEN** an advisory is published for a package in `pnpm-lock.yaml`
- **THEN** the npm package check fails until the package is updated or overridden

### Requirement: Releases carry signatures and build provenance
Each GitHub Release SHALL carry the Python distributions, a Sigstore bundle for each, and the build's SLSA
provenance as `open_aura-X.Y.Z.intoto.jsonl`.

#### Scenario: Verifying a downloaded wheel
- **WHEN** release `v0.3.2` is published
- **THEN** its assets include `open_aura-0.3.2.intoto.jsonl`, and `gh attestation verify` accepts the wheel against that bundle

### Requirement: Random input never leaks private text
Property-based tests SHALL feed random input to the telemetry event and to token redaction. The event
SHALL never carry the project, the repo or a model name outside the public families, and a redacted
error message SHALL never keep a token that follows `Bearer`, `Basic` or `Authorization`.

#### Scenario: A private repo and a fine-tuned model
- **WHEN** the config names a private repo and a fine-tuned model
- **THEN** the telemetry event contains neither, and reports the model as `custom`
