## Why

Open AURA should demonstrate its weekly reporting workflow on its own public development activity.

## What Changes

- Run the Python CLI from the checked-out source every Friday and support manual previews.
- Keep the weekly Markdown briefs on the public `aura-briefs` branch.
- Use a dedicated model secret and disable telemetry for this integration.

## Impact

- Affected spec: `repo-layout`.
- Affected files: `.github/workflows/aura.yml`, `aura.config.yml`, `aura.md`, and the CI wiki guide.

## Related

- Follows: restructure-polyglot-monorepo
- Supersedes: -
- PRs: -
- Source: -
- Status: open
