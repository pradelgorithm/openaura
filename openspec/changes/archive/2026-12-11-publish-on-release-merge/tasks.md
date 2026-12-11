## 1. Publishing on merge

- [x] 1.1 release-please creates a published release (drop `draft` and `force-tag-creation`)
- [x] 1.2 release-please uses the release App's token; without it, the workflow dispatches `release.yml` on the new tag
- [x] 1.4 `release.yml` accepts `workflow_dispatch` only for a tag with a published release
- [x] 1.3 Remove the required reviewers from the `pypi` and `npm` environments (keep the `v*` tag rule)

## 2. CI on the release PR

- [x] 2.1 The release PR is opened by the release App, so `pull_request` checks run (documented one-time App setup)

## 3. Docs

- [x] 3.1 Releasing and Security wiki pages, CONTRIBUTING, SECURITY, AGENTS
