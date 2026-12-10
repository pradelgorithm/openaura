## Why

Open AURA runs inside CI, and many teams' CI images have Node but not Python. The monorepo now has a
language-neutral contract in `shared/`, so a TypeScript implementation can share the prompts, the brief
template and the test cases instead of copying them. The npm name `openaura` is free.

## What Changes

- `typescript/`: the npm package `openaura` (bin `aura`), built with TypeScript 7 (`tsc`, no bundler, so
  dependencies stay external), on Node 22.12+.
- Same commands, flags, exit codes and config file as the Python CLI: `aura run [--dry-run] [--trigger]`,
  `aura validate`, `aura manifesto`.
- Agents on the Vercel AI SDK 7 (`generateText` + tools + `Output.object`), with Zod schemas that mirror the
  Pydantic models. Providers: `anthropic:`, `openai:`, `google:`, `openrouter:`, bare names = Anthropic,
  each with the same API key variable as Python.
- GitHub and Azure DevOps connectors ported 1:1 (graceful degradation, token redaction, https only).
- Shared connector cases: `shared/cases/connectors/<source>/case.json` maps each API call to a recorded
  fixture and holds the expected signals; Python and TypeScript both run them.
- CI: a TypeScript job (Biome, `tsc`, Vitest, pack smoke test) and an npm job on release tags with
  provenance; both packages carry one version.
- The npm README carries the logo, badges and install docs.

## Capabilities

### New Capabilities
- `cli`: the `aura` commands, flags and exit codes, in every language.

### Modified Capabilities
- `repo-layout`: adds the npm package and its release.
- `shared-contract`: adds connector cases.

## Impact

- New `typescript/` folder, `pnpm-workspace.yaml` already lists it; `.github/workflows/{ci,release,codeql}.yml`;
  `.github/dependabot.yml` already watches npm at the root; README, AGENTS.md, CONTRIBUTING.md.
- New runtime npm dependencies (all Apache-2.0, MIT or ISC): `ai`, `@ai-sdk/anthropic`, `@ai-sdk/openai`,
  `@ai-sdk/google`, `@openrouter/ai-sdk-provider`, `zod`, `liquidjs`, `yaml`.
- The first npm publish is manual (npm trusted publishing needs the package to exist).

## Related
- Follows: restructure-polyglot-monorepo, support-openrouter-models
- Supersedes: -
- PRs: -
- Source: ~/.claude/plans/moonlit-beaming-pebble.md
- Status: shipped
