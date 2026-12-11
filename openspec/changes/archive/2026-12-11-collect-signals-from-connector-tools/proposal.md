## Why

The gather agent called the connector tools and then had to re-type every signal as one structured
`SignalsBundle`. With Claude (directly or through OpenRouter) that schema is too large for the
provider's structured-output grammar ("The compiled grammar is too large"), so every run failed the
agent step and fell back to fetching directly: a wasted model call and an error line on each run
(seen in the first CI runs of the Landings and Loma integrations). Re-typing the signals also lets a
model drop or alter evidence, and a bundle with no sources let a run continue with no signals.

## What Changes

- Each connector tool stores the `SignalSet` it fetched and returns only a short status to the model;
  the gather agent's output is plain text and is not used as data.
- The bundle is built in code: every configured source exactly once, the set the agent's tool call
  fetched or, for a source it did not call (or when the agent fails), a direct fetch.
- The gather prompt asks the agent to call each enabled tool once and reply with a short line.
- Python and TypeScript change the same way; the gather prompt's golden files are regenerated.

## Impact

- Affected specs: `brief-pipeline`.
- Affected code: `python/openaura/agents/{gatherer,orchestrator,deps}.py`,
  `typescript/src/{agents,orchestrator}.ts`, `shared/prompts/gather.liquid`, `shared/cases/prompts/`, docs.

## Related

- Follows: `send-anonymous-usage-telemetry`
- Supersedes: -
- PRs: -
- Source: -
- Status: shipped
