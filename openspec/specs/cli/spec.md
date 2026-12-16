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

### Requirement: Telemetry can be turned off
No event SHALL be sent and no notice printed when `AURA_TELEMETRY` is `0`, `false`, `off` or `no`, when
`DO_NOT_TRACK` is set to anything other than empty, `0` or `false`, or when the config says
`telemetry: false`.

#### Scenario: Opted out by environment
- **WHEN** `AURA_TELEMETRY=0` or `DO_NOT_TRACK=1` is set
- **THEN** no event is sent and no notice is printed

#### Scenario: Opted out in the config
- **WHEN** `aura.config.yml` says `telemetry: false`
- **THEN** no event is sent and no notice is printed

### Requirement: Telemetry never changes a run
Sending SHALL give up after 2 seconds, and a failed send SHALL NOT change the run's output or exit code.

#### Scenario: The telemetry endpoint is down
- **WHEN** the event cannot be delivered
- **THEN** the run's output and exit code are the same as with telemetry disabled

### Requirement: Guided onboarding
Both packages SHALL provide interactive init and a noninteractive equivalent to create configuration and a weekly CI example without overwriting files.

#### Scenario: Existing configuration
- **WHEN** init finds an existing configuration
- **THEN** it leaves that file untouched and returns a nonzero status

#### Scenario: Failed starter installation
- **WHEN** writing either starter file fails or another process creates the workflow first
- **THEN** init exits unsuccessfully, leaves no partial starter and preserves the other process's file

### Requirement: Safe diagnostics and preview
Both CLIs SHALL provide doctor to check settings and source access, and demo to render a fictional brief offline. Neither command SHALL invoke a model, print credentials or send telemetry.

#### Scenario: Offline demo
- **WHEN** a user runs aura demo in an empty directory
- **THEN** both implementations print identical Markdown without credentials or network access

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

### Requirement: Enhanced telemetry adds counts and a declared profile
When enhanced telemetry is on and the run produced a brief, the `aura_run` event SHALL also carry the
period's counts of commits, merged pull requests, closed issues, completed work items and releases, the
number of degraded sources, a band for the number of contributors, the brief's counts of findings, risks and decisions, its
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
