## Why

The project has one maintainer. Releasing took four steps: merge the release PR, publish the draft
release, then approve the `pypi` and `npm` deployments. Merging the release PR is already the
reviewed decision, so the later clicks add nothing. Also, release-please opens its PR with the
workflow token, and GitHub starts no workflows for that, so the required checks never ran and the
release PR could not be merged.

## What Changes

- release-please publishes the GitHub Release and its `v*` tag when the release PR is merged (no draft).
- The Release PR workflow then starts `release.yml` on that tag (`workflow_dispatch`, the one event
  the workflow token may trigger), which publishes to PyPI and npm with Trusted Publishing.
- The `pypi` and `npm` environments no longer need an approval; they still accept only `v*` tags.
- When release-please opens or updates its PR, the workflow starts CI, CodeQL and Scorecard on the
  release branch so the required checks report. Scorecard can only analyse the default branch outside
  pull_request events, so its job is skipped there (a skipped job counts as passing).
- Docs (Releasing, Security, CONTRIBUTING, SECURITY, AGENTS) describe the new flow.

## Impact

- Affected specs: `repo-layout`.
- Affected code: `.github/workflows/{release,release-please,scorecard}.yml`, `release-please-config.json`, docs.

## Related

- Follows `automate-releases-and-publish-the-wiki` (archived).
