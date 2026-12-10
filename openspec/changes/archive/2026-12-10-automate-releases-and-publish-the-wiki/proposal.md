## Why

Releasing meant hand-editing two version numbers, the lockfile and the notes. `openaura.__version__`
still said 0.1.2 in the 0.2.0 release. The maintainer also wants tag management, cleaner branch rules
and an extensive Wiki explaining how the project works.

## What Changes

- **One Python version source:** `pyproject.toml` reads the version from `openaura/__init__.py`
  (hatch dynamic version), which fixes the stale `__version__` and keeps the project version out of
  `uv.lock`, so a version bump never breaks `uv sync --locked`. A test pins `__version__` to the
  installed metadata.
- **release-please v5.0.0** (newest release at least a week old): a release PR bumps
  `python/openaura/__init__.py` and `typescript/package.json` together and writes `CHANGELOG.md`;
  merging it creates a draft GitHub Release with its `v*` tag; publishing the draft runs the existing
  gated release workflow.
- **Wiki:** `docs/wiki/` (Home, Architecture, Configuration, Running in CI, Development, Releasing,
  Security and Supply Chain, Repository Rules) mirrored to the GitHub Wiki by a workflow on merge.
- Repository settings applied with this change (not in code): squash-only merges titled by the PR,
  auto-delete branches, update-branch button, web sign-off; the `main` ruleset requires a PR with
  resolved threads, squash merges, linear history and 16 checks for everyone; a tag ruleset stops `v*`
  tags from moving or being deleted; classic branch protection removed; Actions may open PRs.

## Capabilities

### Modified Capabilities
- `repo-layout`: release PRs, version source, repository rules, Wiki.

## Impact

- `python/pyproject.toml`, `python/openaura/__init__.py`, `python/uv.lock`, a test;
  `release-please-config.json`, `.release-please-manifest.json`, `.github/workflows/{release-please,wiki,ci,release}.yml`;
  `docs/wiki/`; CONTRIBUTING, README, AGENTS.md.
- The Wiki sync needs the Wiki's first page to exist (created once in the GitHub UI).

## Related
- Follows: cool-down-dependencies-and-gate-releases
- Supersedes: -
- PRs: -
- Source: -
- Status: shipped
