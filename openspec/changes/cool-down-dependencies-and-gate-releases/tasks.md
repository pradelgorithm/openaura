## 1. Cooldown
- [x] 1.1 uv `exclude-newer`, pnpm `minimumReleaseAge` + trust settings, Dependabot `cooldown`, CI `--before`
- [x] 1.2 Re-pin every dependency, tool and Action to the newest release at least 7 days old; relock both lockfiles

## 2. Releases
- [x] 2.1 Release workflow on `release: published`, tag/version check, `gh release upload`, pinned npm
- [x] 2.2 `pypi` and `npm` environments: required reviewer, `v*` tags only (repository settings)
- [x] 2.3 `persist-credentials: false` on every checkout

## 3. Attribution and docs
- [x] 3.1 NOTICE in root, sdist, wheel and npm package; CI copy check; README license section
- [x] 3.2 CONTRIBUTING (dependencies, releasing), SECURITY, AGENTS.md; CodeRabbit config cleanup
- [ ] 3.3 Archive this change as the last commit
