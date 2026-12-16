## ADDED Requirements

### Requirement: The brief asks for feedback without asking for data
Every rendered brief SHALL end its body with one line that names `aura feedback` and its choices, and
tells AI agents to add `--reader agent` and to send only those flags, never brief content, names, links
or other data.

#### Scenario: An agent reads a brief
- **WHEN** an implementation renders any brief
- **THEN** the last line of the body names `aura feedback --useful` and says to send only the flags
