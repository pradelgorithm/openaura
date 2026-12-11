## RENAMED Requirements

- FROM: `### Requirement: Releases need a published GitHub Release and approval`
- TO: `### Requirement: Only the release workflow publishes, from a v* tag`

## MODIFIED Requirements

### Requirement: Only the release workflow publishes, from a v* tag
Packages SHALL be published only by the release workflow, only for a published GitHub Release whose
`v*` tag equals `v` plus both package versions, and only from the `pypi` and `npm` environments, which
accept `v*` tags only. Merging an ordinary PR to `main` or pushing a tag SHALL NOT publish anything.

#### Scenario: Merging a feature
- **WHEN** a PR other than the release PR is merged to `main`
- **THEN** no package is published and no release is created

#### Scenario: A mismatched release tag
- **WHEN** a release `v0.3.0` is published while `python/openaura/__init__.py` says 0.2.1
- **THEN** the release workflow fails before building and nothing is uploaded

### Requirement: Releases are prepared by a release PR
A release PR SHALL bump the Python and npm versions together and update `CHANGELOG.md` from the
Conventional Commits merged since the last release, and with the release GitHub App configured its
required checks SHALL run on it as on any PR. Merging
it SHALL publish the GitHub Release with its `v*` tag and start the release workflow, which publishes to
PyPI and npm without further approval.

#### Scenario: A feature is merged
- **WHEN** a `feat:` PR is merged to `main` after 0.2.0, with the release GitHub App configured
- **THEN** the release PR proposes 0.3.0 in both packages and in `CHANGELOG.md`, its required checks run, and nothing is published

#### Scenario: The release PR is merged
- **WHEN** the maintainer merges the release PR for 0.3.0
- **THEN** release `v0.3.0` is published and the release workflow publishes 0.3.0 to PyPI and npm
