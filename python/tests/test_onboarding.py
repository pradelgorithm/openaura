from pathlib import Path

import httpx
import pytest
import respx
import yaml
from typer.testing import CliRunner

from openaura.main import app
from openaura.models.config import AuraConfig
from openaura.onboarding import WORKFLOWS
from openaura.shared import shared_text

runner = CliRunner()


@pytest.mark.parametrize(
    "source,repo", [("github", "team/app"), ("gitlab", "123"), ("azuredevops", "App")]
)
def test_init_doctor(tmp_path, monkeypatch, source, repo):
    monkeypatch.chdir(tmp_path)
    command = ["init", "--project", "Demo: Café\u0085test 🚀", "--source", source, "--repo", repo]
    assert runner.invoke(app, command).exit_code == 0
    config = Path("aura.config.yml")
    assert AuraConfig.from_yaml(config).project == "Demo: Café\u0085test 🚀"
    workflow = Path(WORKFLOWS[source])
    assert yaml.safe_load(workflow.read_text())
    config.write_text("preserve")
    assert runner.invoke(app, command).exit_code == 1
    assert config.read_text() == "preserve"
    config.unlink()
    assert runner.invoke(app, command).exit_code == 1
    assert not config.exists()


def test_interactive_and_read_checks(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    assert runner.invoke(app, ["init"], input="Demo\ngitlab\nteam/sub/app\n").exit_code == 0
    monkeypatch.delenv("GITLAB_TOKEN", raising=False)
    assert runner.invoke(app, ["doctor"]).exit_code == 1
    monkeypatch.setenv("GITLAB_TOKEN", "never-echo")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "never-echo")
    with respx.mock(assert_all_called=False) as router:
        assert runner.invoke(app, ["doctor", "--offline"]).exit_code == 0
        assert not router.calls
        route = router.get(host="gitlab.com").mock(
            return_value=httpx.Response(403, text="never-echo")
        )
        result = runner.invoke(app, ["doctor"])
        assert (
            result.exit_code == 1 and "403" in result.output and "never-echo" not in result.output
        )
        assert route.call_count == 5
        route.mock(return_value=httpx.Response(200, json=[]))
        assert runner.invoke(app, ["doctor"]).exit_code == 0


def test_demo_and_invalid_config(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    with respx.mock():
        result = runner.invoke(app, ["demo"])
        assert result.exit_code == 0 and result.output == shared_text("cases/demo/expected.md")
        assert not list(tmp_path.iterdir())
        Path("aura.config.yml").write_text("signals: [never-echo")
        result = runner.invoke(app, ["doctor"])
        assert result.exit_code == 1 and "never-echo" not in result.output


def test_init_rejects_symlink(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    Path(".github").symlink_to(tmp_path, target_is_directory=True)
    assert runner.invoke(app, ["init"], input="Demo\ngithub\nteam/app\n").exit_code == 1
    assert not Path("aura.config.yml").exists()
    assert not Path("workflows").exists()


def test_doctor_probes_scoped_sources_and_sanitizes_errors(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    Path("aura.config.yml").write_text(
        "project: Demo\nsignals:\n  github: {repo: org/app}\n  azuredevops: {repos: [My Repo]}\n"
    )
    for name in ("ANTHROPIC_API_KEY", "GITHUB_TOKEN", "AZURE_DEVOPS_TOKEN"):
        monkeypatch.setenv(name, "never-echo")
    monkeypatch.setenv("AZURE_DEVOPS_ORG", "org")
    monkeypatch.setenv("AZURE_DEVOPS_PROJECT", "My Team")
    with respx.mock() as router:
        github = router.get(host="api.github.com").mock(
            side_effect=[
                httpx.Response(302, headers={"location": "https://example.invalid/"}),
                httpx.Response(200, text="never-echo"),
                httpx.ConnectError("never-echo"),
            ]
        )
        azure = router.get(host="dev.azure.com").respond(200, json={})
        result = runner.invoke(app, ["doctor"])
    assert result.exit_code == 1
    assert "HTTP 302" in result.output
    assert "unexpected response" in result.output
    assert "connection failed" in result.output
    assert "never-echo" not in result.output
    assert github.call_count == azure.call_count == 3
    assert github.calls[0].request.headers["X-GitHub-Api-Version"] == "2026-03-10"
    assert azure.calls[-1].request.url.path == "/org/My Team/_apis/git/repositories/My Repo"
    assert azure.calls[-1].request.url.params["api-version"] == "7.1"


def test_bad_setup_inputs_and_unknown_provider(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    for source, repo in [("github", "no-slash"), ("other", "team/app")]:
        assert (
            runner.invoke(
                app, ["init", "--project", "Demo", "--source", source, "--repo", repo]
            ).exit_code
            == 1
        )
    assert not list(tmp_path.iterdir())
    Path("aura.config.yml").write_text(
        "project: Demo\nmodel: unknown:test\nsignals:\n  azuredevops: {}\n"
    )
    assert runner.invoke(app, ["doctor", "--offline"]).exit_code == 1


def test_init_rolls_back_config_when_workflow_creation_fails(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    original_open = Path.open

    def refuse_workflow(path, *args, **kwargs):
        if path.name == ".gitlab-ci.yml":
            raise PermissionError
        return original_open(path, *args, **kwargs)

    monkeypatch.setattr(Path, "open", refuse_workflow)
    result = runner.invoke(app, ["init"], input="Demo\ngitlab\n123\n")
    assert result.exit_code == 1
    assert not list(tmp_path.iterdir())


@pytest.mark.parametrize("replace_config", [False, True])
def test_init_preserves_concurrent_files(tmp_path, monkeypatch, replace_config):
    monkeypatch.chdir(tmp_path)
    link = Path.hardlink_to
    config = tmp_path / "aura.config.yml"
    workflow = tmp_path / ".gitlab-ci.yml"

    def race(path, target):
        if path == workflow:
            if replace_config:
                config.unlink()
                config.write_text("user config")
            workflow.write_text("user workflow")
        link(path, target)

    monkeypatch.setattr(Path, "hardlink_to", race)
    assert runner.invoke(app, ["init"], input="Demo\ngitlab\n123\n").exit_code == 1
    assert workflow.read_text() == "user workflow"
    if replace_config:
        assert config.read_text() == "user config"
    else:
        assert not config.exists()
    assert not list(tmp_path.glob(".aura-init-*"))


@pytest.mark.parametrize("filename", ["aura.config.yml", ".gitlab-ci.yml"])
def test_init_discards_partial_writes(tmp_path, monkeypatch, filename):
    monkeypatch.chdir(tmp_path)
    write = Path.write_text

    def partial(path, data, **kwargs):
        if path.name == filename:
            write(path, data[:3], **kwargs)
            raise OSError("disk full")
        return write(path, data, **kwargs)

    with monkeypatch.context() as patch:
        patch.setattr(Path, "write_text", partial)
        assert runner.invoke(app, ["init"], input="Demo\ngitlab\n123\n").exit_code == 1
    assert not list(tmp_path.iterdir())
    assert runner.invoke(app, ["init"], input="Demo\ngitlab\n123\n").exit_code == 0
