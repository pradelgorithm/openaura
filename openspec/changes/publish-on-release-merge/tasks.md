## 1. Publishing on merge

- [x] 1.1 release-please creates a published release (drop `draft` and `force-tag-creation`)
- [x] 1.2 Release PR workflow dispatches `release.yml` on the new tag; `release.yml` accepts `workflow_dispatch`
- [x] 1.3 Remove the required reviewers from the `pypi` and `npm` environments (keep the `v*` tag rule)

## 2. CI on the release PR

- [x] 2.1 Release PR workflow dispatches CI, CodeQL and Scorecard on the release branch
- [x] 2.2 Scorecard skips a dispatch on a branch other than the default branch

## 3. Docs

- [x] 3.1 Releasing and Security wiki pages, CONTRIBUTING, SECURITY, AGENTS
