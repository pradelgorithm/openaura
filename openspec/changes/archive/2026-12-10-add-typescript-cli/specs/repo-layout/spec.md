## ADDED Requirements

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
