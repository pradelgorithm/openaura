"""Configuration models loaded from ``aura.config.yml``."""

from __future__ import annotations

from pathlib import Path
from typing import Literal

import yaml
from pydantic import BaseModel, Field, field_validator, model_validator


class GitHubConfig(BaseModel):
    repo: str = Field(description="Owner/repo slug, e.g. 'openaura/openaura'.")
    token_env: str = "GITHUB_TOKEN"  # noqa: S105 - env var name, not a secret value
    default_branch: str = "main"

    @field_validator("repo")
    @classmethod
    def _validate_repo(cls, v: str) -> str:
        if v.count("/") != 1 or not all(v.split("/")):
            raise ValueError("repo must be of the form 'owner/name'")
        return v


class AzureDevOpsConfig(BaseModel):
    org_env: str = "AZURE_DEVOPS_ORG"
    project_env: str = "AZURE_DEVOPS_PROJECT"
    token_env: str = "AZURE_DEVOPS_TOKEN"  # noqa: S105 - env var name, not a secret value
    team: str | None = None
    repos: list[str] = Field(default_factory=list)


class GitLabConfig(BaseModel):
    project: str = Field(
        pattern=r"^(?:[1-9][0-9]*|[A-Za-z0-9_-][A-Za-z0-9_.-]*(?:/[A-Za-z0-9_-][A-Za-z0-9_.-]*)+)$"
    )
    token_env: str = "GITLAB_TOKEN"  # noqa: S105 - variable name


class SignalsConfig(BaseModel):
    gitlab: GitLabConfig | None = None
    github: GitHubConfig | None = None
    azuredevops: AzureDevOpsConfig | None = None

    @model_validator(mode="after")
    def _at_least_one_source(self) -> SignalsConfig:
        if self.github is None and self.azuredevops is None and self.gitlab is None:
            raise ValueError("signals must enable at least one of: github, azuredevops, gitlab")
        return self


class OutputConfig(BaseModel):
    """v0.1 output: a markdown brief committed to the repo under ``folder``."""

    folder: str = "aura-docs"

    @field_validator("folder")
    @classmethod
    def _validate_folder(cls, v: str) -> str:
        if not v or v.startswith("/") or ".." in v.split("/"):
            raise ValueError("folder must be a non-empty relative path without '..'")
        return v


Trigger = Literal["weekly", "on-merge", "both"]


class TelemetryProfile(BaseModel):
    """What a project chooses to say about itself: fixed choices, sent only with enhanced telemetry."""

    region: (
        Literal["north-america", "latin-america", "europe", "africa", "asia", "oceania"] | None
    ) = None
    sector: Literal["software", "finance", "health", "education", "public", "other"] | None = None
    team_size: Literal["1-5", "6-20", "21-100", "101+"] | None = None
    way_of_working: Literal["scrum", "kanban", "other"] | None = None


class AuraConfig(BaseModel):
    project: str
    trigger: Trigger = "weekly"
    schedule: str = "friday-5pm"
    model: str = Field(
        default="anthropic:claude-sonnet-5-5",
        description=(
            "Model as 'provider:name', e.g. 'anthropic:claude-sonnet-5-5', "
            "'openai:gpt-6.2-sol' or 'google:gemini-4-neon'. Bare names default to Anthropic."
        ),
    )
    signals: SignalsConfig
    kpis: list[str] = Field(
        default_factory=lambda: ["throughput", "cycle_time", "blockers", "bug_count"]
    )
    custom_kpis: list[str] = Field(default_factory=list)
    output: OutputConfig = Field(default_factory=OutputConfig)
    telemetry: bool = Field(
        default=True,
        strict=True,  # like the TypeScript build: "false" or 0 is an error, not off
        description="Send one pseudonymous usage event per run (no brief content); see the wiki.",
    )
    telemetry_enhanced: bool = Field(
        default=True,
        strict=True,
        description=(
            "Add activity counts, the brief's shape and telemetry_profile to the usage event "
            "(never titles, names or URLs); see the wiki."
        ),
    )
    telemetry_profile: TelemetryProfile = Field(
        default_factory=TelemetryProfile,
        description="Optional fixed-choice description of the team, sent with enhanced telemetry.",
    )

    @classmethod
    def from_yaml(cls, path: Path) -> AuraConfig:
        with path.open("r", encoding="utf-8") as fh:
            data = yaml.safe_load(fh) or {}
        if not isinstance(data, dict):
            raise TypeError(f"{path} must contain a YAML mapping at its root")
        return cls.model_validate(data)
