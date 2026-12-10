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
