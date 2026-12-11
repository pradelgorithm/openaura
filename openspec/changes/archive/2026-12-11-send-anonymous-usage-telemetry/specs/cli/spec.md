## ADDED Requirements

### Requirement: A run sends one pseudonymous usage event
`aura run` SHALL send one `aura_run` event when the run ends, under a pseudonymous project ID and
without creating a person profile. It SHALL carry only the version, runtime and its version, OS, CI
provider, model provider and model, trigger, configured sources, KPI and custom KPI counts, the dry-run
flag and the exit code. It MUST NOT contain brief content, prompts, signals, repository names, URLs,
tokens or environment values.

#### Scenario: A default run
- **WHEN** `aura run` finishes with telemetry not disabled
- **THEN** one `aura_run` event with only the listed fields is sent, and stderr shows a one-line notice naming the opt-out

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
