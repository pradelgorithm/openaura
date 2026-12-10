## Why

Teams often hold one OpenRouter key instead of separate Anthropic, OpenAI and Google keys, and Pydantic AI
2 supports OpenRouter natively (`openrouter:` prefix, `OPENROUTER_API_KEY`). The unit tests run the agents on
`TestModel`, so nothing yet proves a real model can drive the gather → score → summarize pipeline and
produce a brief that cites only real evidence.

## What Changes

- `openrouter:<vendor>/<model>` model strings (e.g. `openrouter:anthropic/claude-sonnet-5.5`), via
  `pydantic-ai-slim[openrouter]`; `aura validate` requires `OPENROUTER_API_KEY` for them; the starter
  workflows pass the key; docs list it.
- An opt-in, paid live test (`AURA_LIVE_TESTS=1` + `OPENROUTER_API_KEY`): it generates random but
  plausible GitHub activity, serves it through the real GitHub connector, runs the full pipeline on a real
  model, and checks the brief renders and cites no URL that is not in the signals. `AURA_LIVE_MODELS`
  picks the models (default: the cheapest OpenRouter model with tools and JSON schema).
- The TypeScript package will publish to npm as `openaura` (was planned as `open-aura`).

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `brief-pipeline`: OpenRouter joins the supported model providers.

## Impact

- `python/openaura/agents/_core.py`, `python/pyproject.toml`, starter workflows, README, PYPI.md, the
  example config, tests; `openspec/config.yaml` (npm name).
- No behavior change for existing configs.

## Related
- Follows: restructure-polyglot-monorepo
- Supersedes: -
- PRs: #20
- Source: ~/.claude/plans/moonlit-beaming-pebble.md
- Status: shipped
