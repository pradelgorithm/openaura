# Releasing

Merging an ordinary PR to `main` never publishes anything. **Merging the release PR is the release.**

1. **Release PR.** On every merge to `main`, release-please keeps a PR open titled
   `chore(main): release X.Y.Z`. It bumps the version in `python/openaura/__init__.py` and
   `typescript/package.json` together and updates `CHANGELOG.md` from the Conventional Commit titles
   (`fix:` → patch, `feat:` → minor, `feat!:` → minor while we are below 1.0). The workflow acts as
   the **release GitHub App**, so the PR's checks run like on any other PR.
2. **Merge it** once it is approved: CodeRabbit approves it when its review finds nothing blocking, or
   approve it yourself (release-please authored it). release-please then publishes the GitHub Release `vX.Y.Z` with the changelog as notes,
   and that release starts the release workflow, which:
   - checks the tag equals `v` + both package versions, and stops if not;
   - builds the sdist and wheel (with build provenance);
   - publishes to PyPI and npm with Trusted Publishing (no stored tokens; npm gets provenance), from
     the `pypi` and `npm` environments, which accept `v*` tags only;
   - attaches the Sigstore-signed Python distributions and their build provenance
     (`open_aura-X.Y.Z.intoto.jsonl`) to the release.

After publishing, check the [release verification instructions](https://github.com/pradelgorithm/openaura/blob/main/docs/wiki/Security-and-Supply-Chain.md#verify-a-release).
For security fixes, complete the [private credit checklist](https://github.com/pradelgorithm/openaura/blob/main/SECURITY.md#reporter-credit-and-disclosure-checklist)
and check that the public notes identify the relevant published advisories. Link new project
achievements from the README within 48 hours of recognition.

A release you publish by hand in the GitHub UI also starts the release workflow. If a publish job
fails, fix the cause and use **Re-run failed jobs** on that run: a new run would publish to PyPI and
npm again, and the registry that already has the version would fail it. A re-run reuses that run's
built files, and the PyPI step skips a file PyPI already has, so a partial upload finishes cleanly.

Without the App, release-please falls back to the workflow token. GitHub starts no workflows for a PR or
release made with that token, so the release PR gets no checks (close and reopen it to run them, since
checks from a manually started run do not count for a PR), and the workflow starts the release
workflow itself after the merge.

## One-time setup

- **Release GitHub App:** create a GitHub App (Settings → Developer settings → GitHub Apps → New) with
  no webhook and repository permissions **Contents: Read and write**, **Pull requests: Read and write**
  and **Issues: Read and write**. Install it on `pradelgorithm/openaura` only. In the repository, add
  the variable `RELEASE_APP_CLIENT_ID` (the App's Client ID) and the secret `RELEASE_APP_PRIVATE_KEY`
  (a private key generated on the App's page).
- **PyPI:** a trusted publisher for `pradelgorithm/openaura`, workflow `release.yml`, environment `pypi`.
- **npm** (npm 11.15.0 or newer): `npm trust github openaura --file release.yml --repository pradelgorithm/openaura --environment npm --allow-publish --yes`
  (needs your 2FA). A new entry expires if no CI publish uses it within two days.

## Troubleshooting

| Symptom | Cause |
|---|---|
| npm `404 … you do not have permission` | the npm trusted publisher is missing or does not match `release.yml` + `npm` |
| "release vX does not match PyPI … / npm …" | the release tag and the two package versions differ |
| No release or tag after merging the release PR | the release-please step of the Release PR workflow failed; fix the cause and re-run that run |
| Release `vX.Y.Z` exists but the release workflow never started | without the App, the fallback dispatch failed; run `gh workflow run release.yml --ref vX.Y.Z` |
| "no GitHub Release for vX" / "still a draft" | the release workflow was dispatched on a tag without a published release |
| Release PR says "approval required" after you updated its branch | the last push needs someone else's approval: wait for CodeRabbit's |
| Release PR has no checks | the release App is not configured: set it up, then close and reopen the PR (setting it up alone starts nothing) |

A failed publish job can be re-run from the same run after fixing the cause; no new tag is needed.
