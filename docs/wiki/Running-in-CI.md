# Running in CI

The brief is meant to be generated and committed by CI. The job needs `contents: write` only to commit
the brief back; everything else is read-only.

## GitHub Actions (Python)

Starter workflows ship inside the Python package (`weekly`, `on-merge`, `both`) and for Azure Pipelines:

```bash
mkdir -p .github/workflows && python -c "from importlib.resources import files; import shutil; shutil.copy(files('openaura.templates') / 'github-actions.yml', '.github/workflows/aura.yml')"
```

## GitHub Actions (Node)

```yaml
name: AURA Weekly Brief
on:
  schedule:
    - cron: "0 17 * * 5"   # Fridays 17:00 UTC
  workflow_dispatch:
permissions:
  contents: read
jobs:
  aura:
    runs-on: ubuntu-latest
    permissions:
      contents: write      # commit the brief back
      pull-requests: read  # GitHub connector
      issues: read
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npx --yes openaura run
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
      - run: |
          git config user.name "aura-bot"
          git config user.email "aura@users.noreply.github.com"
          git add aura-docs/   # your output.folder
          git diff --staged --quiet || git commit -m "docs(aura): weekly brief $(date +%Y-%m-%d)"
          git push
```

Pin actions to commit SHAs in production workflows, and only pass the model key your `model` needs.
If your default branch requires pull requests, `git push` is rejected: push the brief to a branch and
open a pull request instead (for example with `gh pr create`, which needs `pull-requests: write`).

## Open AURA's own weekly brief

The Open AURA repository runs the checked-out CLI on Fridays at 17:17 UTC. It reads public
activity from the repository and keeps the dated Markdown files on the
[`aura-briefs` branch](https://github.com/pradelgorithm/openaura/tree/aura-briefs), which the
first publication creates.

Add a dedicated, spending-limited OpenRouter key as the `AURA_OPENROUTER_API_KEY` secret in the
GitHub Actions environment `aura-brief`. Restrict the environment to the `main` branch.
Use **Actions → Open AURA weekly brief → Run workflow** on `main` to preview the brief as a
downloadable artifact. Select **Publish the brief to the aura-briefs branch** to publish a
manual run. Scheduled runs publish automatically after successful generation. Treat the public
reports as AI-generated summaries and verify claims against their source links.

## On-merge briefs

Run `aura run --trigger on-merge` (or set `AURA_TRIGGER=on-merge`) from a workflow on pushes to your
main branch. The window starts on the date of the newest brief already in the output folder, so
consecutive runs overlap by at most a day. Two runs on the same day write the same file: the later brief
replaces the earlier one in the tree (the earlier one stays in git history).
