from datetime import UTC, datetime

import httpx

from openaura.connectors.gitlab import GitLabConnector
from openaura.models.config import GitLabConfig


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
