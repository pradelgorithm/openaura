## ADDED Requirements

### Requirement: Releases are prepared by a release PR
A release PR SHALL bump the Python and npm versions together and update `CHANGELOG.md` from the
Conventional Commits merged since the last release, and merging it SHALL only create a draft GitHub
Release with its `v*` tag. Publishing still requires a maintainer to publish the draft and approve the
deployments.

#### Scenario: A feature is merged
- **WHEN** a `feat:` PR is merged to `main` after 0.2.0
- **THEN** the release PR proposes 0.3.0 in both packages and in `CHANGELOG.md`, and nothing is published

### Requirement: The Python version has one source
The Python package version SHALL be read from `openaura/__init__.py`, and `openaura.__version__` SHALL
equal the installed package metadata.

#### Scenario: A version bump
- **WHEN** the release PR changes `__version__` to 0.3.0
- **THEN** the built wheel is 0.3.0 and `uv sync --locked` still succeeds without relocking

### Requirement: `main` and release tags are protected
Changes to `main` SHALL arrive only through squash-merged pull requests with every review thread
resolved, the branch up to date and every required check passing, for every user including admins; `v*`
tags SHALL NOT be moved or deleted.

#### Scenario: A direct push
- **WHEN** anyone pushes a commit straight to `main`
- **THEN** GitHub rejects the push

### Requirement: The Wiki is generated from the repository
The GitHub Wiki SHALL mirror `docs/wiki/` on every merge that changes it, so documentation is reviewed
like code.

#### Scenario: A docs change
- **WHEN** a PR that edits `docs/wiki/Releasing.md` merges
- **THEN** the Wiki's Releasing page shows the new text
