# Security and Supply Chain

OpenAURA runs inside other people's CI with their tokens, so the build and the release path are locked
down. Report vulnerabilities privately, as described in
[SECURITY.md](https://github.com/pradelgorithm/openaura/blob/main/SECURITY.md).

## Dependencies

- **7-day cooldown.** No package version younger than a week is installed or proposed: uv
  `exclude-newer = "7 days"` (recorded in `uv.lock`), `UV_EXCLUDE_NEWER` for `uvx` and `uv build`, pnpm
  `minimumReleaseAge`, `npm install --before` in CI, and a Dependabot `cooldown` (security updates are not
  delayed). Tools (uv, pnpm, npm) and GitHub Actions follow the same rule.
- **pnpm policies:** `trustPolicy: no-downgrade` (a package that loses provenance fails the install),
  `blockExoticSubdeps` (no git or URL sub-dependencies), `strictDepBuilds` (no unapproved install scripts).
- **Locked installs:** CI installs with `uv sync --locked`, `pnpm install --frozen-lockfile` and `npm ci`
  (the older TypeScript releases in `typescript/compat/`). pip-audit checks the locked Python tree and
  `pnpm audit` the pnpm lockfile; a vulnerable transitive dependency nobody has fixed upstream is
  overridden in `pnpm-workspace.yaml`.
- **Exact pins** for the AI frameworks and the npm runtime dependencies.

## Reviewing dependency changes

Socket reviews dependency changes through its GitHub App. Check **Socket Security: Project
Report** for the inventory and **Socket Security: Pull Request Alerts** for changes relative
to the base branch. Confirm that the scan lists `python/uv.lock`, `pnpm-lock.yaml` and
`typescript/compat/package-lock.json`. A successful report means the scan completed.
Review its findings separately from the lockfile audits.

For a new alert, identify the affected manifest, direct dependency and resolved version.
Check the upstream advisory and whether the relevant behavior is used. Document the resolution
or evidence of non-applicability in the PR. Keep sensitive findings in the private reporting
channel. An update still has to meet the seven-day rule and pass both relevant package checks.

## CI and releases

- Every third-party action is pinned to a full commit SHA; checkouts never persist the token; workflow
  tokens default to read-only and each job asks only for what it needs.
- Only merging the release PR, publishing a release by hand, or re-running the release workflow on a
  published release's tag (`workflow_dispatch`, needs write access) publishes, and only from the `pypi`
  and `npm` environments, which accept `v*` tags only. Release tags cannot be moved or deleted.
- PyPI and npm use Trusted Publishing (OIDC). PyPI uploads carry build provenance and PEP 740
  attestations. npm publishes provenance. The Python distributions are signed with Sigstore.
  See [[Security Assurance|Security-Assurance]] for the threat model and limits of these controls.

## Verify a release

Start with the expected version and the official [GitHub release](https://github.com/pradelgorithm/openaura/releases).
For example, in a new directory, download the 0.3.1 wheel and verify its build attestation
against the repository, workflow and tag before installing it.

```bash
gh release download v0.3.1 -R pradelgorithm/openaura -p '*.whl'
gh attestation verify open_aura-0.3.1-py3-none-any.whl -R pradelgorithm/openaura \
  --signer-workflow pradelgorithm/openaura/.github/workflows/release.yml --source-ref refs/tags/v0.3.1
```

For a source distribution substitute the matching `.tar.gz`. For releases that attach
`open_aura-X.Y.Z.intoto.jsonl`, download it and add `--bundle open_aura-X.Y.Z.intoto.jsonl`
to the verification command after updating the filenames and tag. Version 0.3.1 provides
online attestations and separate `.sigstore.json` signatures. Its release has no JSONL asset.

The [GitHub CLI verifier](https://cli.github.com/manual/gh_attestation_verify) checks the
signature against trusted roots and the artifact digest. Keyless signing uses a short-lived
certificate with the signing identity and public key. There is no long-lived maintainer signing
key to copy from a release page. A signature on a commit does not sign a lightweight tag.

For the source, open the release tag's commit on GitHub and check its **Verified** signature
and the full SHA against the source revision in the verified provenance. For example,
[v0.3.1](https://github.com/pradelgorithm/openaura/releases/tag/v0.3.1) points to
[84f5a63](https://github.com/pradelgorithm/openaura/commit/84f5a63837fc1563404e72ace35d44a2b72de9cb).
Use the verified revision when checking out source.

For npm, run `npm audit signatures` in a project with the exact version installed. Check the
[package provenance](https://www.npmjs.com/package/openaura) for the expected repository,
workflow and source commit. npm obtains public registry keys and verifies available attestations
as described in [npm's verification guide](https://docs.npmjs.com/verifying-registry-signatures/).
Stop if verification fails or the identity or version differs from the one you expected.

## Code

- CodeQL (Python and TypeScript), Bandit and OpenSSF Scorecard; every PR needs an approving review
  (see [[Repository Rules|Repository-Rules]]).
- Property-based tests (fast-check) feed random input to the telemetry event and to token redaction:
  the event never carries the project, repo or a private model name, and an error never keeps a token.
- Connectors only call fixed `https://` hosts (GitHub pagination follows `Link` URLs only on the API
  host), redact tokens from every error message, and never log raw
  API payloads.
- Config files hold environment variable *names*, never secrets.

## Licensing and credit

OpenAURA is Apache-2.0. Redistributions and forks must keep the copyright notices and the attribution
notices in [`NOTICE`](https://github.com/pradelgorithm/openaura/blob/main/NOTICE) (Apache-2.0 §4(d)),
which ships inside every package.
