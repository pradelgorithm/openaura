from datetime import UTC, datetime

import httpx
from pydantic_ai.models.test import TestModel

from openaura.agents.deps import AuraDeps
from openaura.agents.gatherer import build_gatherer, gather_signals_direct
from openaura.connectors.gitlab import GitLabConnector
from openaura.models.config import AuraConfig, GitLabConfig


async def test_pagination_and_partial_access():
    seen = []

    def respond(request: httpx.Request) -> httpx.Response:
        assert request.url.host == "gitlab.com"
        assert request.headers["PRIVATE-TOKEN"] == "test"
        if request.url.path.endswith("/merge_requests"):
            seen.append(request.url.params["page"])
            if len(seen) == 1:
                return httpx.Response(
                    200, json=[], headers={"link": '<https://example.invalid/>; rel="next"'}
                )
            return httpx.Response(
                200,
                json=[
                    {
                        "title": "Merged",
                        "merged_at": "2026-01-02T00:00:00Z",
                        "web_url": "https://gitlab.com/a/b/-/merge_requests/4",
                    }
                ],
            )
        if request.url.path.endswith("/releases"):
            return httpx.Response(
                200,
                json=[
                    {
                        "tag_name": "private",
                        "released_at": "2026-01-02T00:00:00Z",
                        "_links": {"self": "invalid"},
                    }
                ],
            )
        if request.url.path.endswith("/pipelines"):
            return httpx.Response(403, text="private")
        return httpx.Response(200, json=[])

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as http:
        signals = await GitLabConnector(http, GitLabConfig(project="123"), "test").fetch_safely(
            datetime(2026, 1, 1, tzinfo=UTC)
        )
    assert seen == ["1", "2"]
    assert signals.warnings == ["releases: unavailable", "pipelines: unavailable"]
    assert len(signals.merged_prs) == 1
    assert signals.error_message is None


async def test_pagination_and_pipeline_detail_limits():
    details = []

    def respond(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/merge_requests"):
            return httpx.Response(200, json=[], headers={"x-next-page": "999"})
        if request.url.path.endswith("/pipelines"):
            return httpx.Response(200, json=[{"id": i, "status": "success"} for i in range(1, 22)])
        if "/pipelines/" in request.url.path:
            details.append(request.url.path)
            return httpx.Response(200, json={"finished_at": None})
        return httpx.Response(200, json=[])

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as http:
        signals = await GitLabConnector(http, GitLabConfig(project="123"), "test").fetch(
            datetime(2026, 1, 1, tzinfo=UTC)
        )
    assert len(details) == 20
    assert signals.warnings == ["merged: page limit reached", "pipelines: detail limit reached"]
    assert not signals.pipeline_runs


async def test_gather_gitlab_tool_and_direct_fallback():
    def respond(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"unexpected": "private"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as http:
        deps = AuraDeps(
            config=AuraConfig.model_validate(
                {"project": "Demo", "signals": {"gitlab": {"project": "123"}}}
            ),
            project_context="",
            http=http,
            period_start=datetime(2026, 1, 1, tzinfo=UTC),
            period_end=datetime(2026, 1, 8, tzinfo=UTC),
            env={},
        )
        missing = await gather_signals_direct(deps)
        assert missing.sets[0].error_message == "missing GitLab token"
        deps.env["GITLAB_TOKEN"] = "test"
        await build_gatherer(TestModel()).run("go", deps=deps)
        assert list(deps.gathered) == ["gitlab"]
        assert deps.gathered["gitlab"].error_message == "GitLab project unavailable"
        assert "private" not in deps.gathered["gitlab"].model_dump_json()
