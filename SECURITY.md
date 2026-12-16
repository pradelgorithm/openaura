# Security Policy

## Supported versions

OpenAURA is pre-1.0. Only the latest minor release receives security patches.

Check the [latest release](https://github.com/pradelgorithm/openaura/releases/latest) for the current
minor series. For example, when the latest release is 0.3.1, the supported series is 0.3.x.
Upgrade older installations with `pip install --upgrade open-aura` or `npm install -g openaura@latest`.
Read the [changelog](CHANGELOG.md) for changes before updating CI.

## Reporting a vulnerability

[Report a vulnerability privately](https://github.com/pradelgorithm/openaura/security/advisories/new)
through GitHub Security Advisories. Keep security reports out of public issues.

Please include:

- A description of the issue and the impact you expect.
- Steps to reproduce, or a proof-of-concept if available.
- The version / commit SHA you tested.
- Your disclosure preferences (coordinated vs. immediate).

## Response SLA

| Stage | Target |
|-------|--------|
| Initial acknowledgement | within 3 business days |
| Triage / severity assessment | within 7 business days |
| Fix released for critical / high | within 30 days of triage |
| Fix released for medium / low | within 90 days |

We publish a [GitHub Security Advisory](https://github.com/pradelgorithm/openaura/security/advisories)
once a fix ships. Credit each reporter using the name or alias they approve. Honor requests
for anonymity. If a reporter has not replied, thank an unnamed reporter without identifying
details and offer to update the credit later.

## Reporter credit and disclosure checklist

The maintainer tracks each report in its **private** advisory. Keep the reporter's details and
reproduction steps there until coordinated disclosure. Use this checklist before closing a report.

- [ ] Record the receipt date, acknowledgment date, affected versions, severity, owner and target fix date.
- [ ] Ask each reporter privately how they want to be credited or whether they prefer anonymity.
      Record their choice and the exact approved attribution. If consent is unclear, follow up
      privately and use the unnamed acknowledgment until they reply.
- [ ] Link the fix, regression test, affected and fixed versions, and any assigned CVE or GHSA.
      Document the reason if the report is a duplicate or does not affect the project.
- [ ] At disclosure, credit every consenting reporter in the advisory and link it in the release
      notes. Check the published page for correct attribution and the absence of private details.
- [ ] Record the public URL and verification date privately. Correct omissions promptly and
      recheck resolved reports from the past year before renewing a badge assessment.

For upstream-only alerts, record the upstream advisory and dependency update in the change.
Keep any separate report of an Open AURA vulnerability in the private process above.

## Scope

**In scope**

- Both CLI implementations (`python/` and `typescript/`), the contract in `shared/` and the shipped CI templates.
- Default configurations and documented use patterns.
- Supply-chain concerns (tampering with releases, build provenance).

**Out of scope**

- Vulnerabilities in upstream dependencies — please report those to the upstream project.
- Findings requiring a compromised local machine, physical access, or exfiltrated secrets.
- Denial-of-service against a user's own CI minutes budget via misconfigured schedules.

## Secrets handling expectations

OpenAURA runs in CI and reads signals from external APIs. It:

- Accepts secrets only from environment variables (never from config files).
- Redacts recognized token formats in the shared connector error handler. Azure DevOps work item
  query (WIQL) errors can bypass that handler. Treat error messages as sensitive and review them
  before sharing logs or briefs.
- Requires `https://` base URLs on all connector calls.

If you find a path where a secret leaks to logs, output briefs, or any third party,
that is **always in scope** and qualifies for a security advisory regardless of severity.

See the [threat model and security assurance](docs/wiki/Security-Assurance.md) for trust boundaries,
controls, tests and limitations.

## Agentic development security expectations

Open AURA allows AI-assisted and agentic development, but generated changes are never
accepted on trust alone. A human contributor and human reviewer must review agentic
changes for security and licensing impact before merge.

For agentic changes, reviewers should pay special attention to:

- secret handling, logging, and redaction paths
- connector authentication and external API calls
- CI/CD, release, provenance, and signing workflows
- new or changed dependencies, including license compatibility
- file I/O, shell execution, network access, and generated templates

AI agents must not certify the DCO or make license assertions on behalf of a human
contributor. The human submitter remains responsible for reviewing generated code,
ensuring Apache-2.0 compatibility, and documenting any relevant attribution or notices.

## Hardening this project ships with

- CodeQL (Python and TypeScript) scans on every push and PR; OpenSSF Scorecard runs weekly.
- **Dependency cooldown:** no package version younger than 7 days is installed or proposed:
  uv `exclude-newer = "7 days"`, pnpm `minimumReleaseAge`, Dependabot `cooldown` (security
  updates are not delayed), and the same cutoff for tool versions (uv, pnpm, npm, Actions).
- pnpm refuses trust downgrades (`trustPolicy: no-downgrade`), git/URL sub-dependencies and
  unapproved install scripts; lockfiles are always installed with `--locked`/`--frozen-lockfile`.
- Third-party GitHub Actions pinned to full commit SHAs; checkouts never persist the token.
- Only merging the release PR, a release a maintainer publishes, or a maintainer re-running the
  release workflow on a published release's tag (`workflow_dispatch`) publishes, and only from the
  `pypi` and `npm` environments, which accept `v*` tags only.
- PyPI and npm publish via Trusted Publishing (OIDC, no stored tokens); PyPI artifacts carry
  SLSA build provenance and PEP 740 attestations, npm packages carry npm provenance, and the
  Python distributions are signed with Sigstore on the GitHub Release, next to their SLSA build
  provenance (`*.intoto.jsonl`).
- Every PR to `main` needs resolved review threads and passing checks; commits on `main` are signed.
  An approving review is not required while the project has one maintainer, so the maintainer's own
  PRs merge without a second reviewer; CodeRabbit's automated review is advisory.
- pip-audit and `pnpm audit` fail CI on any known vulnerability in either lockfile.

## Security automation

The Socket GitHub App supplies a dependency inventory and PR alert checks.
See the [dependency review and verification guide](docs/wiki/Security-and-Supply-Chain.md).

This repository keeps security automation under `.github/`:

- `.github/workflows/codeql.yml` runs CodeQL on pushes to `main`, pull requests to
  `main`, Mondays at 06:37 UTC, and manual dispatch.
- `.github/workflows/scorecard.yml` runs OpenSSF Scorecard on pushes to `main`,
  Tuesdays at 04:15 UTC, and manual dispatch.
- `.github/workflows/ci.yml` runs linting, type checks, Bandit, tests, coverage,
  dependency audit, package build, `twine check`, and install smoke testing.
- `.github/workflows/release.yml` runs when the release PR is merged (or a GitHub Release is
  published): it checks the tag matches both package versions, builds, and publishes to PyPI and npm via
  Trusted Publishing, generates build provenance attestations, and attaches Sigstore-signed
  distributions and the provenance to the release.
- `.github/release.yml` configures GitHub's automatically generated release notes.
- `.github/dependabot.yml` proposes dependency and GitHub Actions updates.

To run either security review on demand:

1. Open the repository on GitHub.
2. Go to **Actions**.
3. Select **CodeQL** or **OpenSSF Scorecard**.
4. Click **Run workflow** on `main`.

You can also trigger them from the GitHub CLI:

```bash
gh workflow run CodeQL --ref main
gh workflow run "OpenSSF Scorecard" --ref main
```
