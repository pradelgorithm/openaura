# Contributing to OpenAURA

Thanks for your interest in contributing! OpenAURA is small and opinionated — the rules
below keep it that way.

## Ground rules

- **Evidence first.** The core agent rule (`shared/prompts/aura.core.md`) is the
  soul of the project. Changes there require maintainer review and a written rationale
  in the PR description.
- **One contract, every language.** Prompts, the brief template, schemas, fixtures and golden
  cases live in `shared/`. Change them there, never in a language folder, and run every
  implementation's tests.
- **No raw LLM calls.** Every LLM interaction goes through Pydantic AI (Python) or the Vercel AI SDK
  (TypeScript). PRs that add
  provider SDK calls like `anthropic.messages.create(...)` or `client.responses.create(...)`
  will be rejected.
- **No secrets in config.** Config files hold env var *names*, never values.
- **Graceful degradation.** A failing connector must produce a warning, never an exception.
- **Stateless.** No databases, no servers, no persistent processes.

## Development setup

```bash
git clone https://github.com/pradelgorithm/openaura.git
cd openaura/python
uv sync            # creates .venv with the locked runtime + dev dependencies
```

The Python package lives in `python/` and needs [uv](https://docs.astral.sh/uv/). Root-level
tooling (OpenSpec) uses pnpm: `pnpm install` at the repo root.

## Running the checks

Before opening a PR, run from `python/`:

```bash
uv run ruff check .                                 # lint
uv run ruff format --check .                        # formatting
uv run mypy openaura                                # type-check (strict)
uv run bandit -r openaura -ll                       # security lint
uv run pytest --cov=openaura --cov-fail-under=80    # tests, shared golden cases, coverage
uv export --no-emit-project -o /tmp/req.txt && uv run pip-audit --disable-pip --require-hashes -r /tmp/req.txt
```

For the TypeScript package, from `typescript/`: `pnpm run check` (Biome + `tsc`) and
`pnpm exec vitest run --coverage`. The source must also build with TypeScript 5.x and 6.x, not
only the pinned 7.x: avoid syntax and compiler options newer than TypeScript 5.9. CI checks both
(the `typescript-compat` job).

When you change a model, a prompt or the template on purpose, regenerate the shared golden
files with `AURA_UPDATE_SHARED=1 uv run pytest` and review the diff. From the repo root,
`pnpm openspec validate --all --strict` checks the specs.

CI runs the same checks on every PR; they must all pass before merge.

## Dependencies

New or updated dependencies (Python, npm, GitHub Actions, and tools such as uv, pnpm and npm)
must be **at least 7 days old**. uv, pnpm and Dependabot enforce this; pick the newest release
that is a week old, pin it exactly where the project already pins, and run `uv lock` /
`pnpm install` so the lockfiles stay consistent. Use **uv 0.11.8 or newer**: older uv cannot
read the relative `exclude-newer` setting and rewrites `uv.lock` without the cooldown.

## Releasing

Merging to `main` never publishes anything. To release:

1. Open a PR that bumps the version in `python/pyproject.toml` and `typescript/package.json`
   (they must match) and runs `uv lock` in `python/` (uv 0.11.8 or newer).
2. After it merges, create a **GitHub Release** with tag `vX.Y.Z` on `main` and generated notes.
3. The release workflow checks the tag against both versions and builds; approve the `pypi`
   and `npm` deployments under **Actions** when asked. Sigstore-signed distributions are then
   attached to the release.

## Commit style

[Conventional Commits](https://www.conventionalcommits.org/). Examples:

- `feat: add slack output handler`
- `fix(connectors): retry GitHub 502 once`
- `docs: clarify on-merge trigger`
- `chore(deps): bump pydantic-ai`

## DCO sign-off

All commits must be signed off under the [Developer Certificate of Origin](https://developercertificate.org/):

```bash
git commit -s -m "feat: ..."
```

The CI enforces this.

## AI-assisted contributions

AI-assisted and agentic development is allowed, but the human contributor is accountable
for the final contribution.

- Human review is required before merge for any agentic change.
- AI agents must not add `Signed-off-by` trailers. Only the human submitter may certify
  the DCO.
- Disclose substantial AI assistance in the PR body or with an `Assisted-by:` trailer,
  for example: `Assisted-by: Codex:gpt-5.4`.
- Review AI-generated content for correctness, tests, maintainability, security impact,
  and Apache-2.0 license compatibility before submitting.
- Do not submit generated code or docs that you cannot explain and maintain.
- If the change affects authentication, secrets, CI/CD, releases, dependencies,
  networking, file I/O, or bundled instructions, include a short security and license
  review note in the PR.

## Signed commits

We also require GPG- or Sigstore-signed commits on `main`. Set up commit signing
[per GitHub's docs](https://docs.github.com/en/authentication/managing-commit-signature-verification).

## Pull request checklist

- [ ] Tests added or updated (coverage ≥ 80% retained)
- [ ] `ruff`, `mypy`, `bandit`, `pip-audit` all clean locally
- [ ] Commits signed off and signed
- [ ] Updated `CHANGELOG` entry if user-facing
- [ ] No new deps without a rationale in the PR description
- [ ] No changes to `aura.core.md` without maintainer sign-off
- [ ] AI-assisted changes disclosed and reviewed by a human for security and licensing
      impact

## Reporting security issues

See [`SECURITY.md`](SECURITY.md). Do not file public issues for security problems.
