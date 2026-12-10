## ADDED Requirements

### Requirement: Dependencies are at least a week old
Every resolved dependency version, in both lockfiles and in CI installs, and every pinned tool and
GitHub Action version SHALL have been published at least 7 days before it is adopted. Automated
update proposals SHALL wait 7 days, except security updates.

#### Scenario: A brand-new release of a dependency
- **WHEN** a dependency publishes a version today and a contributor runs `uv lock` or `pnpm install`
- **THEN** the resolver keeps the newest version published at least 7 days ago

### Requirement: Releases need a published GitHub Release and approval
Packages SHALL be published only by the release workflow, only when a GitHub Release is published,
only when its tag equals `v` plus both package versions, and only after a maintainer approves the
`pypi` and `npm` deployments. Merging to `main` or pushing a tag SHALL NOT publish anything.

#### Scenario: Merging a feature
- **WHEN** a PR is merged to `main`
- **THEN** no package is published and no release is created

#### Scenario: A mismatched release tag
- **WHEN** a release `v0.3.0` is published while `python/pyproject.toml` says 0.2.1
- **THEN** the release workflow fails before building and nothing is uploaded

### Requirement: Distributions carry the attribution notice
Every published distribution (sdist, wheel, npm package) SHALL include `LICENSE` and `NOTICE`
identical to the repository root, and CI SHALL fail when a copy differs.

#### Scenario: Building the wheel
- **WHEN** the wheel is built
- **THEN** it contains `LICENSE` and `NOTICE` under its license files
