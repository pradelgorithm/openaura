## Why

The run event says a brief was generated. It cannot say whether anyone found it useful, and reading a
Markdown file leaves no trace. The maintainer needs a signal from readers, including the AI agents
that consult briefs, without receiving any text that could carry names, code or customer data.

## What Changes

- New command `aura feedback --useful yes|no [--reason <choice>] [--reader human|agent]`, in both
  packages. It builds one `aura_feedback` event from fixed choices only. It takes no free text: an
  unknown choice or any extra argument is an error and nothing is sent.
- The command always prints the exact event. It sends it only when telemetry is on (the same
  switches as the run event: `AURA_TELEMETRY`, `DO_NOT_TRACK`, `telemetry: false`) and `--dry-run`
  is not set. With telemetry off the printed event can be shared by hand, so a project that keeps
  telemetry off can still give feedback directly.
- The event uses the run event's pseudonymous project ID and creates no person profile.
- Every brief ends with one line that names the command and tells AI agents to send only those
  flags, never brief content, names, links or other data.
- `shared/cases/feedback/` holds golden cases (accepted choices with their event properties, and
  rejected input); both implementations pass them.
- The Telemetry wiki page lists the new event and its fields.

Decisions:

- No free text, not even scrubbed. A scrubber cannot reliably remove a customer or patient name, and
  an agent can paste brief content into a note. Fixed choices cannot leak.
- An explicit `aura feedback` still respects a project's telemetry opt-out. An agent must not be able
  to send data from a project whose owner turned telemetry off.

## Impact

- Affected specs: `cli`, `shared-contract`, `brief-pipeline`.
- Affected code: `python/openaura/{telemetry.py,main.py}`, `typescript/src/{telemetry.ts,cli.ts}`,
  `shared/templates/brief.md.liquid`, `shared/cases/`, docs.

## Related

- Follows: `send-anonymous-usage-telemetry`
- Supersedes: -
- PRs: -
- Source: -
- Status: shipped
