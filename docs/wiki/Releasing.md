# Releasing

Merging an ordinary PR to `main` never publishes anything. **Merging the release PR is the release.**

1. **Release PR.** On every merge to `main`, release-please keeps a PR open titled
   `chore(main): release X.Y.Z`. It bumps the version in `python/openaura/__init__.py` and
   `typescript/package.json` together and updates `CHANGELOG.md` from the Conventional Commit titles
   (`fix:` → patch, `feat:` → minor, `feat!:` → minor while we are below 1.0). The Release PR workflow
   starts CI, CodeQL and Scorecard on it, because GitHub starts no workflows for a PR opened with the
   workflow token.
2. **Merge it.** release-please publishes the GitHub Release `vX.Y.Z` with the changelog as notes,
   then starts the release workflow on that tag, which:
   - checks the tag equals `v` + both package versions, and stops if not;
   - builds the sdist and wheel (with build provenance);
   - publishes to PyPI and npm with Trusted Publishing (no stored tokens; npm gets provenance), from
     the `pypi` and `npm` environments, which accept `v*` tags only;
   - attaches the Sigstore-signed Python distributions to the release.

A release you publish by hand in the GitHub UI also starts the release workflow.

## One-time setup

- **PyPI:** a trusted publisher for `pradelgorithm/openaura`, workflow `release.yml`, environment `pypi`.
- **npm** (npm 11.15.0 or newer): `npm trust github openaura --file release.yml --repository pradelgorithm/openaura --environment npm --allow-publish --yes`
  (needs your 2FA). A new entry expires if no CI publish uses it within two days.

## Troubleshooting

| Symptom | Cause |
|---|---|
| npm `404 … you do not have permission` | the npm trusted publisher is missing or does not match `release.yml` + `npm` |
| "release vX does not match PyPI … / npm …" | the release tag and the two package versions differ |
| Release workflow never starts | the Release PR workflow's "Publish the release" step failed; run `gh workflow run release.yml --ref vX.Y.Z` |
| Release PR has no checks | the dispatch step failed; run `gh workflow run ci.yml --ref <release branch>` (and `codeql.yml`, `scorecard.yml`) |

A failed publish job can be re-run from the same run after fixing the cause; no new tag is needed.
