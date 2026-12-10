## 1. OpenSpec and root workspace
- [x] 1.1 Root `package.json` + `pnpm-workspace.yaml`, pinned `@fission-ai/openspec`, `openspec init --tools claude`
- [x] 1.2 Write this change and validate it with `--strict`

## 2. Layout
- [x] 2.1 `git mv` the package, tests, `pyproject.toml` and `PYPI.md` into `python/`; copy `LICENSE`
- [x] 2.2 Move prompts to `shared/prompts/` and fixtures to `shared/fixtures/`
- [x] 2.3 Shared-file loader with packaged copy and checkout fallback; sdist force-include of `shared/`

## 3. Shared contract
- [x] 3.1 Record current Jinja output as `shared/cases/render/*/expected.md`
- [x] 3.2 Port the brief template to Liquid; byte-identical on every render case
- [x] 3.3 Move the gather / score / summarize prompts to Liquid; prompt golden cases
- [x] 3.4 Config golden cases (valid / invalid); the validators stay in code and the cases carry the rules to other languages
- [x] 3.5 Export JSON Schemas to `shared/schemas/` with a drift test

## 4. Upgrades and fixes
- [x] 4.1 Every Python dependency to latest; Python 3.12+; uv dependency group and `uv.lock`; version 0.2.0
- [x] 4.2 Default model `anthropic:claude-sonnet-5-5`
- [x] 4.5 Gemini provider (`google:`, `GOOGLE_API_KEY`) and current OpenAI / Gemini examples
- [x] 4.3 GitHub API `2026-03-10`, `assignees`, closed-issue filter by `closed_at`
- [x] 4.4 On-merge window from the configured folder and brief filename date

## 5. CI, release, docs
- [x] 5.1 CI on uv (3.12–3.15), package smoke test from the sdist, OpenSpec validate; every action re-pinned
- [x] 5.2 Release builds with uv; Dependabot for uv, npm, github-actions
- [x] 5.3 AGENTS.md, CONTRIBUTING.md, README.md, SECURITY.md, PR template, `.coderabbit.yaml`
- [ ] 5.4 Archive this change as the last commit
