# Repository Rules

## `main`

`main` is protected by a repository ruleset that applies to everyone, including admins (no bypass):

- changes arrive only through a pull request (no direct pushes);
- no approving review is required (paused on 2026-12-16): with one maintainer the only possible
  approver was CodeRabbit, and its free review limit kept blocking merges. CodeRabbit reviews
  each PR once, when it becomes ready for review, if it has quota (1 review per hour in December 2026).
  Later pushes are not reviewed: comment `@coderabbitai review` to ask again. Its findings are advisory.
  Restore one required approval when a second maintainer joins;
- every review thread must be resolved;
- every commit on `main` is signed (GitHub signs the squash merges);
- merges are **squash only**, so every PR is one commit on `main`, titled with the PR title;
- linear history; no force pushes; the branch cannot be deleted;
- the branch must be up to date and these checks must pass: Python 3.12–3.15, pip-audit, the Python
  package check, TypeScript on Node 22/24/26, builds with TypeScript 5.9 and 6.0, the npm package check,
  OpenSpec validate, CodeQL (Python and TypeScript) and Scorecard.

## Branches

Merged branches are deleted automatically, and the PR page offers "Update branch" when it falls behind.
Name branches after the change (`<user>/<what-it-does>`).

## Tags

`v*` tags are protected by a tag ruleset: once created they cannot be moved or deleted. Tags are created
by the release flow (see [[Releasing]]).

## Sign-off and AI assistance

Commits are signed off by their human author (DCO); web-based commits require sign-off. AI agents never
add `Signed-off-by` for a person and disclose their help with an `Assisted-by:` trailer.
