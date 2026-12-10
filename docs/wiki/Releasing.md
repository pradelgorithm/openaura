# Releasing

Merging to `main` never publishes anything. A release takes three deliberate steps.

1. **Release PR.** On every merge to `main`, release-please keeps a PR open titled
   `chore(main): release X.Y.Z`. It bumps the version in `python/openaura/__init__.py` and
   `typescript/package.json` together and updates `CHANGELOG.md` from the Conventional Commit titles
   (`fix:` → patch, `feat:` → minor, `feat!:` → minor while we are below 1.0). Its checks need one
   "Approve workflows to run" click because a bot opened it.
2. **Draft release.** Merging the release PR creates a **draft** GitHub Release with the tag `vX.Y.Z`
   and the changelog as notes. Nothing is published yet.
3. **Publish and approve.** Review the draft and click **Publish release**. The release workflow then:
   - checks the tag equals `v` + both package versions, and stops if not;
   - builds the sdist and wheel (with build provenance);
   - waits for your approval of the **pypi** and **npm** environments (Actions → the run → Review deployments);
   - publishes to PyPI and npm with Trusted Publishing (no stored tokens; npm gets provenance);
   - attaches the Sigstore-signed Python distributions to the release.

## One-time setup

- **PyPI:** a trusted publisher for `pradelgorithm/openaura`, workflow `release.yml`, environment `pypi`.
- **npm** (npm 11.15.0 or newer): `npm trust github openaura --file release.yml --repository pradelgorithm/openaura --environment npm --allow-publish --yes`
  (needs your 2FA). A new entry expires if no CI publish uses it within two days.

## Troubleshooting

| Symptom | Cause |
|---|---|
| npm `404 … you do not have permission` | the npm trusted publisher is missing or does not match `release.yml` + `npm` |
| "release vX does not match PyPI … / npm …" | the release tag and the two package versions differ |
| Release workflow never starts | the release is still a draft, or was created with `GITHUB_TOKEN` |
| Publish job waiting | it is waiting for your environment approval |

A failed publish job can be re-run from the same run after fixing the cause; no new tag is needed.
