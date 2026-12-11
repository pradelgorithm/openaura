## Why

The project has one maintainer. Releasing took four steps: merge the release PR, publish the draft
release, then approve the `pypi` and `npm` deployments. Merging the release PR is already the
reviewed decision, so the later clicks add nothing. Also, release-please opens its PR with the
workflow token, and GitHub starts no workflows for that, so the required checks never ran and the
release PR could not be merged.

## What Changes

- release-please publishes the GitHub Release and its `v*` tag when the release PR is merged (no draft).
- release-please acts as a release GitHub App, so its PR runs the required checks like any PR and the
  release it publishes starts `release.yml`, which publishes to PyPI and npm with Trusted Publishing.
  (Checks from a dispatched run do not count for a PR, so dispatching them is not an option.)
- Without the App, release-please falls back to the workflow token and the workflow starts
  `release.yml` on the new tag with `workflow_dispatch`; `release.yml` then requires a published
  release for that tag.
- The `pypi` and `npm` environments no longer need an approval; they still accept only `v*` tags.
- Docs (Releasing, Security, CONTRIBUTING, SECURITY, AGENTS) describe the new flow.

## Impact

- Affected specs: `repo-layout`.
- Affected code: `.github/workflows/{release,release-please,scorecard}.yml`, `release-please-config.json`, docs.

## Related

- Follows: `automate-releases-and-publish-the-wiki`
- Supersedes: -
- PRs: #28
- Source: -
- Status: shipped
