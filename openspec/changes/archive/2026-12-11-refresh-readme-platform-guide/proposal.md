# Explain where Open AURA runs and what it reads

## Why

The README mixes signal collection with CI scheduling and describes only the Python pipeline.
A GitLab user needs to know which data the CLI can read before setting up a job.

## What Changes

- Show how either runtime reads GitHub and Azure DevOps and writes a Markdown brief.
- Compare GitHub Actions, Azure Pipelines and GitLab CI/CD. Include a scheduled GitLab example.
- Use a theme-aware Mermaid diagram and link live Silver progress beside the earned badge.

## Capabilities

Documentation only. The supported connectors, CLI, templates and release process stay the same.

## Impact

The repository README and its links to the existing guide and sample brief.

## Related

- Follows: document-maintainer-practices
- Supersedes: -
- PRs: #36
- Source: -
- Status: open
