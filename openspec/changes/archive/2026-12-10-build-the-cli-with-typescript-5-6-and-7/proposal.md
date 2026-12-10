## Why

The TypeScript CLI pins TypeScript 7.0.2, the native compiler. Many teams and contributors still build with TypeScript 5.x or 6.x, and nothing stopped the source from adopting syntax or compiler options those versions reject. On 2026-12-10 the owner asked for TypeScript 5.x and 6.x support, guaranteed in CI. The source already type-checks and builds with TypeScript 5.9.3 and 6.0.3 today.

## What Changes

- A new CI job, `typescript-compat`, installs TypeScript 5.9.3 and 6.0.3 (the newest release of each line) beside the project and runs `tsc --noEmit` and the build with each. The existing `typescript` job keeps the pinned 7.x.
- `typescript/README.md` states that the source builds with TypeScript 5.x, 6.x and 7.x; `CONTRIBUTING.md` asks contributors to avoid syntax and options newer than TypeScript 5.9.

## Capabilities

### Modified Capabilities
- `repo-layout`: CI also builds the TypeScript CLI with TypeScript 5.x and 6.x.

## Related
- Follows: add-typescript-cli
- Supersedes: -
- PRs: -
- Source: -
- Status: shipped
