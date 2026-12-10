## Why

Open AURA is a public repository whose packages run in other people's CI with their tokens. A
compromised or broken release of a dependency is most dangerous in its first days, and a release
pipeline that publishes on a tag push lets anyone who can push a tag publish. The maintainer also
wants credit kept when the project is forked.

## What Changes

- **Dependency cooldown (7 days):** uv `exclude-newer = "7 days"` (recorded in `uv.lock`), pnpm
  `minimumReleaseAge: 10080`, Dependabot `cooldown.default-days: 7` for uv, npm and Actions, and
  `npm install --before` in the CI smoke test. Pins that were younger move to the newest release at
  least a week old (e.g. `pydantic-ai-slim` 2.78.0, `ai` 7.0.188); tools too: uv 0.13.12, pnpm
  12.26.0, npm 12.2.3 in the release job, CodeQL v4.39.5.
- **pnpm hardening:** `trustPolicy: no-downgrade`, `blockExoticSubdeps`, `strictDepBuilds`.
- **Releases:** the release workflow runs on `release: published` instead of a tag push, checks the
  tag against both package versions, and attaches Sigstore-signed distributions with `gh release
  upload` (the third-party release action is removed). The `pypi` and `npm` environments require
  the maintainer's approval and accept only `v*` tags (configured in repository settings).
- **Workflows:** every checkout sets `persist-credentials: false`.
- **Attribution:** a `NOTICE` file ("Copyright 2026 OpenAURA contributors") ships in the sdist,
  wheel and npm package; Apache-2.0 §4(d) makes redistributors keep it. CI checks the package
  copies of `LICENSE` and `NOTICE` match the root.
- **CodeRabbit:** drop the deprecated `request_changes_workflow` key so a bot approval can never
  count as a review.

## Capabilities

### Modified Capabilities
- `repo-layout`: dependency cooldown, gated releases, attribution notice.

## Impact

- `.github/workflows/{ci,release,codeql,scorecard}.yml`, `.github/dependabot.yml`,
  `.coderabbit.yaml`, `pnpm-workspace.yaml`, `package.json`, `typescript/package.json`,
  `python/pyproject.toml`, both lockfiles, `NOTICE` (+ package copies), README, CONTRIBUTING,
  SECURITY, AGENTS.md.
- Contributors need uv ≥ 0.11.8 locally (older uv cannot read the relative `exclude-newer` and
  rewrites `uv.lock` without it).
- Releasing becomes: version-bump PR → publish a GitHub Release → approve the deployments.

## Related
- Follows: add-typescript-cli
- Supersedes: -
- PRs: -
- Source: -
- Status: shipped
