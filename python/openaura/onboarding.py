"""Create a weekly starter and probe read access without model calls."""

import base64
import json
import os
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import quote

import httpx

from openaura.connectors.gitlab import project_url
from openaura.models.config import AuraConfig
from openaura.shared import shared_text

WORKFLOWS = {
    "github": ".github/workflows/aura.yml",
    "azuredevops": "azure-pipelines.yml",
    "gitlab": ".gitlab-ci.yml",
}


def initialize(cwd: Path, project: str, source: str, repo: str) -> str:
    if source not in WORKFLOWS or not project.strip():
        raise ValueError("invalid project or source")
    if source == "github" and not re.fullmatch(r"[a-zA-Z0-9_-]+/[a-zA-Z0-9_.-]+", repo):
        raise ValueError("invalid repository")
    key = "project" if source == "gitlab" else "repo"
    settings = {key: repo} if source != "azuredevops" else {"repos": [repo] if repo else []}
    AuraConfig.model_validate({"project": project, "signals": {source: settings}})
    config = cwd / "aura.config.yml"
    workflow = cwd / WORKFLOWS[source]
    if any(p.is_symlink() or p.exists() for p in [config, workflow]):
        raise FileExistsError
    if source == "github" and any(p.is_symlink() for p in [cwd / ".github", workflow.parent]):
        raise FileExistsError
    template = shared_text(f"templates/init/{source}.yml")
    title = json.dumps(project, ensure_ascii=False)
    settings_json = json.dumps(settings, ensure_ascii=False, separators=(",", ":"))
    content = f"project: {title}\ntrigger: weekly\nsignals:\n  {source}: {settings_json}\n"
    # Escape YAML line breaks without splitting non-BMP characters into surrogate pairs.
    content = (
        content.replace("\x85", r"\u0085").replace("\u2028", r"\u2028").replace("\u2029", r"\u2029")
    )
    workflow.parent.mkdir(parents=True, exist_ok=True)
    # Publish only complete files. Linking fails if a destination appeared during staging.
    with TemporaryDirectory(dir=cwd, prefix=".aura-init-") as staging:
        pending = Path(staging) / config.name
        starter = Path(staging) / workflow.name
        pending.write_text(content, encoding="utf-8")
        starter.write_text(template, encoding="utf-8")
        config.hardlink_to(pending)
        try:
            workflow.hardlink_to(starter)
        except (OSError, KeyboardInterrupt):
            if os.path.samestat(config.lstat(), pending.stat()):
                config.unlink()
            raise
    return WORKFLOWS[source]


def probes(cfg: AuraConfig, env: dict[str, str]) -> list[tuple[str, str, dict[str, str]]]:
    checks = []
    if g := cfg.signals.github:
        base = "https://api.github.com/repos/" + quote(g.repo, safe="/")
        auth = {"Authorization": "Bearer " + env[g.token_env], "X-GitHub-Api-Version": "2026-03-10"}
        for path in ["pulls", "issues", "commits"]:
            checks.append(("github " + path, base + "/" + path + "?per_page=1", auth))
    if lab := cfg.signals.gitlab:
        for path in ["merge_requests", "issues", "repository/commits", "releases", "pipelines"]:
            checks.append(
                (
                    "gitlab " + path,
                    project_url(lab.project) + "/" + path + "?per_page=1",
                    {"PRIVATE-TOKEN": env[lab.token_env]},
                )
            )
    if a := cfg.signals.azuredevops:
        base = (
            "https://dev.azure.com/"
            + quote(env[a.org_env], safe="")
            + "/"
            + quote(env[a.project_env], safe="")
            + "/_apis/"
        )
        auth = {
            "Authorization": "Basic " + base64.b64encode((":" + env[a.token_env]).encode()).decode()
        }
        paths = [
            "wit/workitemtypes",
            "pipelines",
            *["git/repositories/" + quote(repo, safe="") for repo in a.repos],
        ]
        for path in paths:
            checks.append(
                ("azuredevops " + path.split("/")[0], base + path + "?api-version=7.1", auth)
            )
    return checks


def diagnose(cfg: AuraConfig, env: dict[str, str]) -> list[str]:
    errors = []
    with httpx.Client(timeout=10, follow_redirects=False) as client:
        for label, url, headers in probes(cfg, env):
            try:
                with client.stream("GET", url, headers=headers) as response:
                    if not response.is_success:
                        errors.append(f"{label} returned HTTP {response.status_code}")
                    elif "json" not in response.headers.get("content-type", ""):
                        errors.append(f"{label} returned an unexpected response")
            except (httpx.HTTPError, ValueError):
                errors.append(f"{label} connection failed")
    return errors
