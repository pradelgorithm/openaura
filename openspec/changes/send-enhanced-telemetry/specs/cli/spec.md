## MODIFIED Requirements

### Requirement: A run sends one pseudonymous usage event
`aura run` SHALL send one `aura_run` event when the run ends, under a pseudonymous project ID and
without creating a person profile. Its basic fields SHALL be only the version, runtime and its version,
OS, CI provider, model provider and model, trigger, configured sources, KPI and custom KPI counts, the
dry-run flag, the exit code and the telemetry tier. It MUST NOT contain brief content, prompts, signal
titles or text, repository names, URLs, tokens or environment values.

#### Scenario: A default run
- **WHEN** `aura run` finishes with telemetry not disabled
- **THEN** one `aura_run` event is sent, and stderr shows a one-line notice naming the opt-out

#### Scenario: A private model ID
- **WHEN** the config names a fine-tuned or otherwise custom model, such as `openai:ft:gpt-4o:acme:private:abc123`, or an unknown provider
- **THEN** the event says model `custom` (and provider `other` for an unknown provider), never the ID itself

### Requirement: A feedback command
Every implementation SHALL provide `aura feedback` with `--useful` (required), `--reason`, `--reader`,
`--role`, `--config/-c` and `--dry-run`. It SHALL build one `aura_feedback` event under the run event's
pseudonymous project ID, without creating a person profile, carrying only `useful`, `reason`, `reader`,
`role`, the version, the runtime and its version, and the OS.

#### Scenario: A reader found the brief useful
- **WHEN** `aura feedback --useful yes` runs with telemetry not disabled
- **THEN** one `aura_feedback` event with `useful: true`, `reason: null`, `reader: human` and `role: null` is sent, and the event is printed

### Requirement: Feedback takes fixed choices, never text
`--useful` SHALL be `yes` or `no`, `--reason` one of `accurate`, `actionable`, `stale`, `wrong`, `missing`
or `too-long`, `--reader` `human` (the default) or `agent`, and `--role` one of `pm`, `engineer`,
`manager` or `executive`. An unknown choice or any extra argument SHALL exit unsuccessfully and send
nothing.

#### Scenario: An agent passes text as a reason
- **WHEN** `aura feedback --useful no --reason "the Q3 numbers are wrong"` runs
- **THEN** it exits unsuccessfully and no event is sent

## ADDED Requirements

### Requirement: Enhanced telemetry adds counts and a declared profile
When enhanced telemetry is on and the run produced a brief, the `aura_run` event SHALL also carry the
period's counts of commits, merged pull requests, closed issues, completed work items and releases, a
band for the number of contributors, the brief's counts of findings, risks and decisions, its
confidence, and the `region`, `sector`, `team_size` and `way_of_working` the config declares in
`telemetry_profile` (null when not declared).

#### Scenario: A successful run
- **WHEN** `aura run` produces a brief with enhanced telemetry on
- **THEN** the event carries the counts, the contributor band, the brief shape and the declared profile, with `telemetry_tier: enhanced`

#### Scenario: A run that fails before a brief exists
- **WHEN** every connector fails
- **THEN** the event carries only the basic fields, with `telemetry_tier: basic`

### Requirement: Enhanced telemetry is disclosed first and can be turned off
Enhanced telemetry SHALL be on unless the config says `telemetry_enhanced: false` or
`AURA_TELEMETRY_ENHANCED` is `0`, `false`, `off` or `no`. Before the pipeline starts, the notice on
stderr SHALL name the enhanced fields and the switch that turns them off.

#### Scenario: Enhanced is on
- **WHEN** `aura run` starts with enhanced telemetry on
- **THEN** the notice names the counts and profile and says `AURA_TELEMETRY_ENHANCED=0` turns them off, before any model call

#### Scenario: Dropped to basic
- **WHEN** `AURA_TELEMETRY_ENHANCED=0` is set
- **THEN** the event carries only the basic fields and the notice does not mention enhanced data
