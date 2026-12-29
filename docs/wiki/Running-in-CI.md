# Running in CI

The brief is meant to be generated and committed by CI. The job needs `contents: write` only to commit
the brief back; everything else is read-only.

## Generated starters

`aura init` creates one workflow for the chosen source. Each starter publishes a Markdown
artifact and uses the default Anthropic model. Set `ANTHROPIC_API_KEY` in the CI secret store.
Change the key mapping if you change providers. Review who can read the artifacts, especially
when a public repository reports on private work.

| Source | Generated file | Setup |
|---|---|---|
| `github` | `.github/workflows/aura.yml` | Runs Friday at 17:00 UTC or by dispatch on the default branch. Uses the repository token, read-only permissions and a seven-day package cooldown. For a different repo, supply a scoped token. |
| `gitlab` | `.gitlab-ci.yml` | Use a trusted runner with `aura` installed. Set protected, masked `GITLAB_TOKEN` and model key variables. Create a weekly schedule on the protected default branch. |
| `azuredevops` | `azure-pipelines.yml` | On a trusted pool named `aura` with the CLI installed, authorize the `aura-secrets` group with the model key and three Azure variables from [[Configuration]]. Adjust the main branch filter as needed. |

For weekly comparisons restore the prior trusted report to `output.folder` before `aura run`.
For reruns, also restore the current date's weekly report. Keep the original weekly
file when a rerun produces a `.partial-brief.md` file. Only the weekly file feeds the
next comparison. Serialize jobs that share an output folder. Use separate folders
for different projects, especially on systems without safe no-follow reads where
the CLI cannot inspect prior snapshots.
The generated jobs upload artifacts and leave restoration to your CI configuration.
You can also keep briefs on a separate branch. Restrict write access to your brief history.
If you already have a pipeline, integrate the steps manually.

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
consecutive runs overlap by at most a day. On-merge runs write
`YYYY-MM-DD-<project>.on-merge-brief.md`. A same-day rerun replaces the previous on-merge
report and preserves the weekly report. Update any artifact filters that use exact filenames.
