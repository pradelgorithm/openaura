## Decisions

**CodeRabbit is the required reviewer.** The project has one maintainer, who cannot approve their own PRs.
CodeRabbit's docs state its approval counts toward GitHub's required approvals. Scorecard v5.7.0 counts
any `APPROVED` review from a login other than the PR author (`probes/codeApproved/impl.go`), although
its docs say bot reviews should not count. So the Code-Review score may rise, and may fall again if
Scorecard starts filtering bots. The gate is worth having either way: it blocks a merge while a blocking
finding is open.

**No bypass actor.** A bypass would let the maintainer skip the review with one click, and the gate would
quickly stop meaning anything. An outage is handled by editing the ruleset, which the audit log records.

**Last-push approval and stale-review dismissal.** These stop "approve, then push more". If the
maintainer updates a release PR's branch, their own approval no longer counts, but CodeRabbit reviews
release PRs and approves them.

**Override, not ignore.** The `tar` advisories are fixed in tar 8, and `skills` (the newest included) still
asks for `^7.5.22`. `skills` only calls `tar.x({ strict, filter, … })`, which tar 8 keeps. OpenSpec
validates with the override in place.

**Provenance file name.** The attestation action writes JSON Lines of Sigstore bundles, each wrapping
an in-toto SLSA statement, so `.intoto.jsonl` describes the content. `gh attestation verify --bundle`
reads it.

**What stays unpinned.** The npm package smoke test installs the packed tarball with `npm install` on
purpose, so it resolves dependencies like a user's install does. The Scorecard annotation records why.

**Property tests in TypeScript only.** Scorecard recognizes fast-check, and for Python only Atheris. The
Python twins of these functions follow the same shared telemetry cases.
