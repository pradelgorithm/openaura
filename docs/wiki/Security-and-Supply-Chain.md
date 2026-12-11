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
- **Locked installs:** CI installs with `uv sync --locked` and `pnpm install --frozen-lockfile`; the
  locked Python tree is audited with pip-audit.
- **Exact pins** for the AI frameworks and the npm runtime dependencies.

## CI and releases

- Every third-party action is pinned to a full commit SHA; checkouts never persist the token; workflow
  tokens default to read-only and each job asks only for what it needs.
- Only merging the release PR, publishing a release by hand, or re-running the release workflow on a
  published release's tag (`workflow_dispatch`, needs write access) publishes, and only from the `pypi`
  and `npm` environments, which accept `v*` tags only. Release tags cannot be moved or deleted.
- PyPI and npm use Trusted Publishing (OIDC). PyPI uploads carry build provenance and PEP 740
  attestations; npm packages carry npm provenance; the Python distributions are Sigstore-signed.

## Code

- CodeQL (Python and TypeScript), Bandit, OpenSSF Scorecard and CodeRabbit reviews on pull requests.
- Connectors only call fixed `https://` hosts (GitHub pagination follows `Link` URLs only on the API
  host), redact tokens from every error message, and never log raw
  API payloads.
- Config files hold environment variable *names*, never secrets.

## Licensing and credit

OpenAURA is Apache-2.0. Redistributions and forks must keep the copyright notices and the attribution
notices in [`NOTICE`](https://github.com/pradelgorithm/openaura/blob/main/NOTICE) (Apache-2.0 §4(d)),
which ships inside every package.
