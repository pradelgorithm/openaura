# repo-layout Specification

## Purpose

How the repository is organized per language, packaged, tested in CI, released and kept on current dependencies.

## Requirements

### Requirement: One folder per implementation, one shared contract
The repository SHALL keep each language implementation in its own top-level folder with its own manifest
and lockfile (`python/` for the PyPI package), and SHALL keep everything implementations share in
`shared/`, which contains no executable code.

#### Scenario: A contributor works on the Python package
- **WHEN** they run `uv sync` and `uv run pytest` inside `python/`
- **THEN** the tests read prompts, templates, fixtures and cases from `shared/` with no copy step

### Requirement: Published packages carry the shared contract
Every published package SHALL contain the `shared/` files it reads at runtime, and SHALL run from an
install with no repository checkout present.

#### Scenario: Installing the wheel built from the sdist
- **WHEN** the sdist is built, a wheel is built from that sdist and installed in a clean environment
- **THEN** `aura manifesto` prints the manifesto and `aura validate` accepts the example config

### Requirement: Supported Python versions
The Python package SHALL support CPython 3.12 and every newer release that is not end-of-life, and CI SHALL
test each of them.

#### Scenario: Installing on Python 3.11
- **WHEN** a user runs `pip install open-aura` on Python 3.11
- **THEN** pip resolves a 0.1.x release, not 0.2.0 or later

### Requirement: Dependencies and actions stay current and pinned
Runtime dependencies SHALL be declared with tested lower bounds and the AI framework pinned exactly; the
development environment SHALL be locked (`uv.lock`, `pnpm-lock.yaml`); every GitHub Action SHALL be pinned to
a full commit SHA; and Dependabot SHALL propose updates for the `uv`, `npm` and `github-actions` ecosystems.

#### Scenario: A new action release
- **WHEN** an action used in `.github/workflows/` publishes a new release
- **THEN** Dependabot opens a PR that updates the pinned SHA and its version comment

### Requirement: The npm package
`typescript/` SHALL publish to npm as `openaura` with the `aura` binary, keep its dependencies external
(no bundling), carry the shared prompts, template and schemas but not the test data, and release from the
same `v*.*.*` tag and version as the PyPI package, with npm provenance.

#### Scenario: Installing from npm
- **WHEN** a user runs `npm install -g openaura` and `aura manifesto` outside any checkout
- **THEN** the manifesto prints, read from the package's own copy of `shared/`

#### Scenario: Versions drift
- **WHEN** `python/pyproject.toml` and `typescript/package.json` carry different versions
- **THEN** CI fails

### Requirement: The TypeScript CLI builds with TypeScript 5.x, 6.x and 7.x
`typescript/` SHALL type-check and build with the newest TypeScript 5.x and 6.x releases as well as its pinned 7.x compiler, and CI SHALL check each on every pull request.

#### Scenario: Code a 5.x compiler rejects
- **WHEN** a change uses syntax or a compiler option that TypeScript 5.9 or 6.0 does not support
- **THEN** the `typescript-compat` CI job fails for that compiler

### Requirement: Dependencies are at least a week old
Every resolved dependency version, in both lockfiles and in CI installs, and every pinned tool and
GitHub Action version SHALL have been published at least 7 days before it is adopted. Automated
update proposals SHALL wait 7 days, except security updates.

#### Scenario: A brand-new release of a dependency
- **WHEN** a dependency publishes a version today and a contributor runs `uv lock` or `pnpm install`
- **THEN** the resolver keeps the newest version published at least 7 days ago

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

### Requirement: Distributions carry the attribution notice
Every published distribution (sdist, wheel, npm package) SHALL include `LICENSE` and `NOTICE`
identical to the repository root, and CI SHALL fail when a copy differs.

#### Scenario: Building the wheel
- **WHEN** the wheel is built
- **THEN** it contains `LICENSE` and `NOTICE` under its license files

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

### Requirement: The Python version has one source
The Python package version SHALL be read from `openaura/__init__.py`, and `openaura.__version__` SHALL
equal the installed package metadata.

#### Scenario: A version bump
- **WHEN** the release PR changes `__version__` to 0.3.0
- **THEN** the built wheel is 0.3.0 and `uv sync --locked` still succeeds without relocking

### Requirement: `main` and release tags are protected
Changes to `main` SHALL arrive only through squash-merged pull requests with every review thread
resolved, the branch up to date, every required check passing and every commit signed, for every user
including admins. An approving review SHALL NOT be required while the project has one maintainer;
automated review is advisory. `v*` tags SHALL NOT be moved or deleted.

#### Scenario: A direct push
- **WHEN** anyone pushes a commit straight to `main`
- **THEN** GitHub rejects the push

#### Scenario: A blocking finding is open
- **WHEN** the maintainer's PR passes every check but a review thread, such as a CodeRabbit finding, is unresolved
- **THEN** the PR cannot be merged until the thread is resolved

#### Scenario: A push after approval
- **WHEN** a commit is pushed to a PR, whether or not CodeRabbit has reviewed or approved it
- **THEN** the PR can merge once its checks pass and its threads are resolved, without waiting for an approval

### Requirement: The Wiki is generated from the repository
The GitHub Wiki SHALL mirror `docs/wiki/` on every merge that changes it, so documentation is reviewed
like code.

#### Scenario: A docs change
- **WHEN** a PR that edits `docs/wiki/Releasing.md` merges
- **THEN** the Wiki's Releasing page shows the new text

### Requirement: Known vulnerabilities fail CI
CI SHALL fail when `python/uv.lock` or `pnpm-lock.yaml` locks a package with a known advisory,
development dependencies included. A vulnerable transitive dependency whose parent still requires the
affected range SHALL be overridden to a fixed release that is at least a week old.

#### Scenario: An advisory for a locked npm package
- **WHEN** an advisory is published for a package in `pnpm-lock.yaml`
- **THEN** the npm package check fails until the package is updated or overridden

### Requirement: Releases carry signatures and build provenance
Each GitHub Release SHALL carry the Python distributions, a Sigstore bundle for each, and the build's SLSA
provenance as `open_aura-X.Y.Z.intoto.jsonl`.

#### Scenario: Verifying a downloaded wheel
- **WHEN** release `v0.3.2` is published
- **THEN** its assets include `open_aura-0.3.2.intoto.jsonl`, and `gh attestation verify` accepts the wheel against that bundle

### Requirement: Random input never leaks private text
Property-based tests SHALL feed random input to the telemetry event and to token redaction. The event
SHALL never carry the project, the repo or a model name outside the public families, and a redacted
error message SHALL never keep a token that follows `Bearer`, `Basic` or `Authorization`.

#### Scenario: A private repo and a fine-tuned model
- **WHEN** the config names a private repo and a fine-tuned model
- **THEN** the telemetry event contains neither, and reports the model as `custom`

### Requirement: Open AURA reports on its own public repository

The Open AURA repository SHALL run the checked-out CLI every Friday to summarize its own public
delivery activity and preserve the generated Markdown on the `aura-briefs` branch.

#### Scenario: The Friday run succeeds
- **WHEN** the scheduled workflow produces a brief
- **THEN** it uploads the Markdown artifact and stores the dated file on the `aura-briefs` branch

#### Scenario: A contributor manually previews a brief
- **WHEN** a maintainer triggers the workflow on `main` without selecting publication
- **THEN** the workflow uploads the Markdown artifact with no Git write
