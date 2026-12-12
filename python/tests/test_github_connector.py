"""GitHub connector tests — drive fixtures through respx."""

from __future__ import annotations

from datetime import UTC, datetime

import httpx
import pytest
import respx

from openaura.connectors.base import _redact
from openaura.connectors.github import GitHubConnector
from openaura.models.config import GitHubConfig
from tests.conftest import load_fixture


@pytest.mark.asyncio
async def test_github_fetch_parses_all_signal_types():
    since = datetime(2026, 4, 16, 0, 0, 0, tzinfo=UTC)
    config = GitHubConfig(repo="openaura/openaura")

    with respx.mock(assert_all_called=False) as respx_mock:
        respx_mock.get("https://api.github.com/repos/openaura/openaura/pulls").mock(
            return_value=httpx.Response(200, json=load_fixture("github", "pulls_closed"))
        )
        respx_mock.get(
            "https://api.github.com/repos/openaura/openaura/issues",
            params={"state": "closed"},
        ).mock(return_value=httpx.Response(200, json=load_fixture("github", "issues_closed")))
        respx_mock.get("https://api.github.com/repos/openaura/openaura/commits").mock(
            return_value=httpx.Response(200, json=load_fixture("github", "commits"))
        )
        respx_mock.get(
            "https://api.github.com/repos/openaura/openaura/issues",
            params={"state": "open", "labels": "blocker"},
        ).mock(return_value=httpx.Response(200, json=load_fixture("github", "issues_open_blocker")))
        respx_mock.get(
            "https://api.github.com/repos/openaura/openaura/issues",
            params={"state": "open", "labels": "bug"},
        ).mock(return_value=httpx.Response(200, json=load_fixture("github", "issues_open_bug")))
        respx_mock.get("https://api.github.com/repos/openaura/openaura/releases").mock(
            return_value=httpx.Response(200, json=load_fixture("github", "releases"))
        )

        async with httpx.AsyncClient(timeout=5) as client:
            connector = GitHubConnector(client, config, token="ghp_test")
            signals = await connector.fetch(since)

    assert len(signals.merged_prs) == 2
    assert {pr.author for pr in signals.merged_prs} == {"alice", "bob"}
    assert len(signals.closed_issues) == 1
    assert signals.closed_issues[0].title == "Timeout on long runs"
    assert signals.closed_issues[0].assignee == "alice"  # first of `assignees`
    assert len(signals.commits) == 2
    assert signals.commits[0].sha == "a1b2c3d"
    assert len(signals.open_blockers) == 1
    assert signals.open_blockers[0].label_or_tag == "blocker"
    assert len(signals.releases) == 1
    assert signals.releases[0].tag == "v0.1.0"
    assert signals.error_message is None


@pytest.mark.asyncio
async def test_github_fetch_safely_swallows_5xx():
    since = datetime(2026, 4, 16, 0, 0, 0, tzinfo=UTC)
    config = GitHubConfig(repo="openaura/openaura")

    with respx.mock(assert_all_called=False) as respx_mock:
        respx_mock.get(url__startswith="https://api.github.com/").mock(
            return_value=httpx.Response(500, text="boom")
        )
        async with httpx.AsyncClient(timeout=5) as client:
            connector = GitHubConnector(client, config, token="ghp_test")
            signals = await connector.fetch_safely(since)

    assert signals.error_message is not None
    assert signals.merged_prs == []
    assert signals.source == "github"


@pytest.mark.asyncio
async def test_github_from_config_missing_token():
    config = GitHubConfig(repo="o/r", token_env="NOPE")
    async with httpx.AsyncClient() as client:
        with pytest.raises(Exception) as exc:
            GitHubConnector.from_config(client, config, env={})
        assert "NOPE" in str(exc.value)


def test_redact_hides_tokens_after_the_authorization_scheme():
    redacted = _redact("Authorization: Bearer abc123 and basic xyz, authorization=raw")
    assert "abc123" not in redacted
    assert "xyz" not in redacted
    assert "raw" not in redacted


@pytest.mark.asyncio
async def test_github_pagination_stays_on_the_api_host():
    config = GitHubConfig(repo="o/r")
    with respx.mock(assert_all_called=False) as respx_mock:
        respx_mock.get("https://api.github.com/repos/o/r/pulls").mock(
            return_value=httpx.Response(
                200, json=[{"n": 1}], headers={"link": '<http://evil.example/p2>; rel="next"'}
            )
        )
        evil = respx_mock.get(url__startswith="http://evil.example/")
        async with httpx.AsyncClient(timeout=5) as client:
            connector = GitHubConnector(client, config, token="ghp_test")
            pages = await connector._paginate("/repos/o/r/pulls")
    assert pages == [{"n": 1}]
    assert not evil.called


@pytest.mark.asyncio
async def test_an_issue_labelled_blocker_and_bug_is_one_blocker():
    issue = {
        "title": "Deploys hang",
        "html_url": "https://github.com/o/r/issues/9",
        "created_at": "2026-04-20T10:00:00Z",
    }
    config = GitHubConfig(repo="o/r")
    with respx.mock(assert_all_called=False) as mock:
        mock.get(
            "https://api.github.com/repos/o/r/issues", params={"state": "open", "labels": "blocker"}
        ).mock(return_value=httpx.Response(200, json=[issue]))
        mock.get(
            "https://api.github.com/repos/o/r/issues", params={"state": "open", "labels": "bug"}
        ).mock(return_value=httpx.Response(200, json=[issue]))
        mock.get(url__startswith="https://api.github.com/").mock(
            return_value=httpx.Response(200, json=[])
        )
        async with httpx.AsyncClient(timeout=5) as client:
            signals = await GitHubConnector(client, config, token="t").fetch(
                datetime(2026, 4, 16, tzinfo=UTC)
            )
    assert [(str(b.url), b.label_or_tag) for b in signals.open_blockers] == [
        ("https://github.com/o/r/issues/9", "blocker")
    ]


@pytest.mark.parametrize("has_more", [True, False])
async def test_warn_only_if_merge_pages_remain(has_more):
    pages = []

    def respond(request: httpx.Request) -> httpx.Response:
        if not request.url.path.endswith("/pulls"):
            return httpx.Response(200, json=[])
        pages.append(request.url)
        headers = {}
        if len(pages) < 10 or has_more:
            headers["link"] = (
                f'<https://api.github.com/repos/org/app/pulls?page={len(pages) + 1}>; rel="next"'
            )
        return httpx.Response(
            200,
            json=[
                {
                    "title": "Merged",
                    "html_url": f"https://github.com/org/app/pull/{len(pages)}",
                    "merged_at": "2026-04-18T12:00:00Z",
                }
            ],
            headers=headers,
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        connector = GitHubConnector(client, GitHubConfig(repo="org/app"), "test")
        result = await connector.fetch(datetime(2026, 4, 16, tzinfo=UTC))
    assert len(pages) == len(result.merged_prs) == 10
    assert result.warnings == (["merged: page limit reached"] if has_more else [])
