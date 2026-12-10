# cli Specification

## Purpose

The `aura` command every language ships: its subcommands, flags, messages and exit codes.

## Requirements

### Requirement: The same CLI in every language
Every implementation SHALL provide the `aura` command with `run` (`--config/-c`, `--dry-run`, `--trigger`,
`--verbose/-v`), `validate` (`--config/-c`) and `manifesto`, read the same `aura.config.yml`, and exit with
1 for a config or environment error, 2 when every connector failed, and 3 for an agent or delivery error.

#### Scenario: Missing key
- **WHEN** `aura validate` runs with `model: "openrouter:openai/gpt-6.2-sol"` and no `OPENROUTER_API_KEY`
- **THEN** it prints the missing variable names and exits 1, in Python and in TypeScript

#### Scenario: The manifesto
- **WHEN** a user runs `npx openaura manifesto`
- **THEN** it prints `shared/prompts/manifesto.md` exactly
