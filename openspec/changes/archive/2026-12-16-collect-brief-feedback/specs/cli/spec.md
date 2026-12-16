## ADDED Requirements

### Requirement: A feedback command
Every implementation SHALL provide `aura feedback` with `--useful` (required), `--reason`, `--reader`,
`--config/-c` and `--dry-run`. It SHALL build one `aura_feedback` event under the run event's
pseudonymous project ID, without creating a person profile, carrying only `useful`, `reason`, `reader`,
the version, the runtime and its version, and the OS.

#### Scenario: A reader found the brief useful
- **WHEN** `aura feedback --useful yes` runs with telemetry not disabled
- **THEN** one `aura_feedback` event with `useful: true`, `reason: null` and `reader: human` is sent, and the event is printed

### Requirement: Feedback takes fixed choices, never text
`--useful` SHALL be `yes` or `no`, `--reason` one of `accurate`, `actionable`, `stale`, `wrong`, `missing`
or `too-long`, and `--reader` `human` (the default) or `agent`. An unknown choice or any extra argument
SHALL exit unsuccessfully and send nothing.

#### Scenario: An agent passes text as a reason
- **WHEN** `aura feedback --useful no --reason "the Q3 numbers are wrong"` runs
- **THEN** it exits unsuccessfully and no event is sent

### Requirement: Feedback respects the telemetry opt-out
`aura feedback` SHALL always print the event it built. It SHALL send that event only when telemetry is
not disabled by `AURA_TELEMETRY`, `DO_NOT_TRACK` or `telemetry: false`, and `--dry-run` is not set.
Otherwise it SHALL send nothing, say so, and exit 0.

#### Scenario: Telemetry is off
- **WHEN** `aura feedback --useful no --reason stale` runs with `AURA_TELEMETRY=0`
- **THEN** the event is printed, nothing is sent, and the exit code is 0

#### Scenario: A preview
- **WHEN** `aura feedback --useful yes --dry-run` runs with telemetry on
- **THEN** the event is printed and nothing is sent
