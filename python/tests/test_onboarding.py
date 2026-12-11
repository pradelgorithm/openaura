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
    command = ["init", "--project", "Demo: test", "--source", source, "--repo", repo]
    assert runner.invoke(app, command).exit_code == 0
    config = Path("aura.config.yml")
    assert AuraConfig.from_yaml(config).project == "Demo: test"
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
