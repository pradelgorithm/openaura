## 1. Vulnerabilities

- [x] 1.1 Override `tar` to 8.1.1 in `pnpm-workspace.yaml`; `pnpm audit` reports none
- [x] 1.2 `pnpm audit` step in the npm package check
- [x] 1.3 Dismiss the Dependabot alerts filed against the deleted root `pyproject.toml` as inaccurate

## 2. Review and branch rules

- [x] 2.1 `.coderabbit.yaml`: `auto_approvals.enabled`, `allow_author_approval: false`
- [x] 2.2 `Protect main` ruleset: 1 approval, last-push approval, dismiss stale reviews, required signatures
- [x] 2.3 CODEOWNERS paths and `.github/scorecard.yml` annotations match the repository

## 3. Releases and pinning

- [x] 3.1 Attach `open_aura-X.Y.Z.intoto.jsonl` (build provenance) to the GitHub Release
- [x] 3.2 Publish with the npm bundled in Node 24.23.0; TypeScript compat builds install with `npm ci`

## 4. Property tests

- [x] 4.1 fast-check properties for the telemetry event and `redact()`

## 5. Docs

- [x] 5.1 Repository Rules, Releasing, Security and Supply Chain, Development, SECURITY, AGENTS
