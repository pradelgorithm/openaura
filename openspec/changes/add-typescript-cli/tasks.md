## 1. Shared
- [x] 1.1 Connector cases (`shared/cases/connectors/{github,azuredevops}`), run by pytest

## 2. TypeScript package
- [x] 2.1 Package, tsconfig, Biome, Vitest; shared loader; Zod models; config loading
- [x] 2.2 Liquid rendering of the brief and prompts; golden render, prompt and config cases pass
- [x] 2.3 GitHub and Azure DevOps connectors; connector cases pass
- [x] 2.4 Agents on the AI SDK (four providers), orchestrator, CLI with the same exit codes
- [x] 2.5 npm README with logo, badges and install docs

## 3. CI, release, docs
- [x] 3.1 TypeScript CI job, pack smoke test, version lockstep check, CodeQL for TypeScript
- [x] 3.2 npm release job with provenance (the first publish is manual, tracked in the PR)
- [x] 3.3 README, AGENTS.md, CONTRIBUTING.md
- [x] 3.4 Live run on OpenRouter through the TypeScript CLI
- [ ] 3.5 Archive this change as the last commit
