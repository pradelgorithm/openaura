## MODIFIED Requirements

### Requirement: Supported model providers
The `model` setting SHALL accept `anthropic:`, `openai:`, `google:` (Gemini Developer API) and `openrouter:`
model strings, and a bare model name SHALL mean Anthropic. `aura validate` SHALL require `ANTHROPIC_API_KEY`,
`OPENAI_API_KEY`, `GOOGLE_API_KEY` or `OPENROUTER_API_KEY` respectively.

#### Scenario: A Gemini model without its key
- **WHEN** the config sets `model: "google:gemini-4-neon"` and `GOOGLE_API_KEY` is unset
- **THEN** `aura validate` exits with the config error code and names `GOOGLE_API_KEY`

#### Scenario: An OpenRouter model
- **WHEN** the config sets `model: "openrouter:anthropic/claude-sonnet-5.5"`
- **THEN** `aura validate` requires `OPENROUTER_API_KEY` and the agents call that model through OpenRouter

#### Scenario: A bare model name
- **WHEN** the config sets `model: "claude-sonnet-5-5"`
- **THEN** the agents run on `anthropic:claude-sonnet-5-5`

## ADDED Requirements

### Requirement: A live test proves the pipeline end to end
The repository SHALL include an opt-in live test that runs the full pipeline on a real model with synthetic
GitHub signals served through the real connector, and it SHALL fail when the brief cites a URL that is not
among the signals. It SHALL never run unless `AURA_LIVE_TESTS=1` and a model key are set.

#### Scenario: A normal test run
- **WHEN** a contributor runs `uv run pytest` without `AURA_LIVE_TESTS=1`
- **THEN** the live test is skipped and no model is called

#### Scenario: A fabricated link
- **WHEN** the model cites `https://github.com/synthetic/app/pull/999`, which is not in the signals
- **THEN** the live test fails and names the URL
