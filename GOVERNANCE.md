# How Open AURA is maintained

Open AURA has one lead maintainer, [@pradelgorithm](https://github.com/pradelgorithm).
The [ownership file](.github/CODEOWNERS) identifies the reviewer for sensitive paths.

## Decisions and responsibilities

- **Contributors** propose changes in issues or pull requests, explain the user impact and
  include tests and documentation. Follow the [contribution guide](CONTRIBUTING.md).
- **Reviewers** check correctness, security, licensing and compatibility with both packages.
  They describe blocking concerns on the pull request and verify the resolution.
- **The lead maintainer** triages issues and private reports, sets priorities, reviews changes
  to the shared contract and decides when to merge a release PR. Only a human maintainer
  authorizes a release. Automation prepares the PR and publishes after the merge.

Discuss disagreements on the issue or pull request. Summarize the options and trade-offs and
ask the lead maintainer for a final decision. The maintainer records the decision and reasons
there. Keep vulnerability discussions in the [private reporting channel](SECURITY.md).
No decision overrides the [repository rules](docs/wiki/Repository-Rules.md) or
[code of conduct](CODE_OF_CONDUCT.md).

## Continuity if a maintainer becomes unavailable

**Current readiness is unverified.** The goal is to resume issue handling, review and merging,
and the ability to release both packages within seven days of a confirmed loss of support.
This procedure by itself gives nobody access.

### Before an absence

1. The lead maintainer selects a willing backup who understands both packages and the
   [release procedure](docs/wiki/Releasing.md). Record acceptance and scope privately.
2. Verify independent account access for issue management, protected PRs, security advisories,
   release environments and recovery of both registry publishers. Include project domain and
   hosting control in the handover. Use individual accounts with MFA. Never share credentials.
3. Rehearse a triage decision and a protected change in a test repository. Have the backup
   build both packages, inspect the production permissions read-only and walk through a
   release and recovery using an existing release. Do not publish a test version.
4. Record the date, roles, evidence and gaps privately. After a successful rehearsal, publish
   the date and scope here without access details. Repeat when roles or publishing access change.

### After a confirmed loss of support

- **Day 1.** The authorized backup checks access, announces responsibility through the project
  issue tracker and reviews pending security reports privately.
- **Days 2–3.** Triage open issues, check required reviewers and CI, and confirm that changes
  can follow the usual protected merge process.
- **By day 7.** Confirm release readiness for both registries and the ability to verify artifacts.
  Release only when needed, using the regular human review and release PR process.

If any permission is missing, start the relevant provider's account recovery process immediately.
Publish a status update about affected operations and keep the gap open until it has been tested.
