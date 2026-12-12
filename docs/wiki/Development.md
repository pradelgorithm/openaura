# Development

## Setup

```bash
git clone https://github.com/pradelgorithm/openaura.git && cd openaura
pnpm install                 # TypeScript package + OpenSpec (pnpm version pinned in package.json)
cd python && uv sync         # Python package; needs uv 0.11.8 or newer
```

## Checks

| | Command (from the package folder) |
|---|---|
| Python lint / format / types / security | `uv run ruff check .` · `uv run ruff format --check .` · `uv run mypy openaura` · `uv run bandit -r openaura -ll` |
| Python tests + coverage | `uv run pytest --cov=openaura --cov-fail-under=80` |
| Python dependency audit | `uv export --no-emit-project -o /tmp/req.txt && uv run pip-audit --disable-pip --require-hashes -r /tmp/req.txt` |
| npm dependency audit (repo root) | `pnpm audit` |
| TypeScript lint, format, types | `pnpm run check` (Biome + `tsc`) |
| TypeScript tests + coverage | `pnpm exec vitest run --coverage` |
| Specs (repo root) | `pnpm openspec validate --all --strict` |

CI runs all of these, Python on 3.12–3.15 and TypeScript on Node 22/24/26 (plus builds with TypeScript
5.9 and 6.0).

## Changing the shared contract

Anything in `shared/` changes behavior for every language. After a deliberate change to a model, a
prompt or the template, regenerate the golden files and review the diff:

```bash
# from the repository root
(cd python && AURA_UPDATE_SHARED=1 uv run pytest)
(cd typescript && pnpm exec vitest run)
```

## Live tests

Both languages have a live test that generates a random week of GitHub activity (including noise the
connector must drop), runs the whole pipeline on a real model, and fails if a URL in the brief's evidence
trail or risk evidence is not among the signals (prose and KPI references are not checked). It costs money, so it only runs when asked:

```bash
# from the repository root
(cd python && AURA_LIVE_TESTS=1 OPENROUTER_API_KEY=… uv run pytest tests/test_live.py -s)
(cd typescript && AURA_LIVE_TESTS=1 OPENROUTER_API_KEY=… pnpm exec vitest run test/live.test.ts)
```

`AURA_LIVE_MODELS` picks models (comma-separated, e.g. `openrouter:openai/gpt-6.2-sol`) and
`AURA_LIVE_SEED` replays a failing run.

## Plans and pull requests

Every plan is an OpenSpec change in `openspec/changes/<id>/` (proposal, tasks, spec deltas). The last
commit of the implementing PR archives it (`pnpm openspec archive <id> --yes`). PR titles follow
Conventional Commits (`feat:`, `fix:`, `feat!:` for breaking changes): they become the squash commit and
drive the next version and changelog. Dependencies must be at least 7 days old
(see [[Security and Supply Chain|Security-and-Supply-Chain]]).
