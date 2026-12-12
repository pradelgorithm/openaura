"""Azure DevOps connector tests via respx."""

from __future__ import annotations

import json
from datetime import UTC, datetime

import httpx
import pytest
import respx

from openaura.connectors.azuredevops import AzureDevOpsConnector
from openaura.models.config import AzureDevOpsConfig
from tests.conftest import load_fixture

BASE = "https://dev.azure.com/acme/demo"


@pytest.mark.asyncio
async def test_azuredevops_fetch_populates_all_sections():
    since = datetime(2026, 4, 16, 0, 0, 0, tzinfo=UTC)
    config = AzureDevOpsConfig(team="Demo Team", repos=["backend"])

    with respx.mock(assert_all_called=False) as respx_mock:
        wiql_calls = iter(
            [
                httpx.Response(200, json=load_fixture("azuredevops", "wiql_completed")),
                httpx.Response(200, json=load_fixture("azuredevops", "wiql_blocked")),
            ]
        )
        respx_mock.post(f"{BASE}/_apis/wit/wiql").mock(side_effect=lambda _r: next(wiql_calls))

        batch_calls = iter(
            [
                httpx.Response(200, json=load_fixture("azuredevops", "workitemsbatch_completed")),
                httpx.Response(200, json=load_fixture("azuredevops", "workitemsbatch_blocked")),
            ]
        )
        respx_mock.post(f"{BASE}/_apis/wit/workitemsbatch").mock(
            side_effect=lambda _r: next(batch_calls)
        )

        respx_mock.get(f"{BASE}/_apis/git/repositories/backend/pullrequests").mock(
            return_value=httpx.Response(200, json=load_fixture("azuredevops", "pullrequests"))
        )
        respx_mock.get(f"{BASE}/Demo Team/_apis/work/teamsettings/iterations").mock(
            return_value=httpx.Response(200, json=load_fixture("azuredevops", "iterations_current"))
        )
        respx_mock.get(
            f"{BASE}/Demo Team/_apis/work/teamsettings/iterations/iter-42/workitems"
        ).mock(
            return_value=httpx.Response(
                200, json=load_fixture("azuredevops", "iteration_workitems")
            )
        )
        respx_mock.get(f"{BASE}/_apis/pipelines").mock(
            return_value=httpx.Response(200, json=load_fixture("azuredevops", "pipelines"))
        )
        respx_mock.get(f"{BASE}/_apis/pipelines/5/runs").mock(
            return_value=httpx.Response(200, json=load_fixture("azuredevops", "pipeline_runs"))
        )

        async with httpx.AsyncClient(timeout=5) as client:
            connector = AzureDevOpsConnector(
                client, config, org="acme", project="demo", token="pat-xyz"
            )
            signals = await connector.fetch(since)

    assert len(signals.completed_work_items) == 2
    assert signals.completed_work_items[0].assigned_to == "Alice"
    assert len(signals.open_blockers) == 1
    assert signals.open_blockers[0].title.startswith("Waiting")
    assert len(signals.merged_prs) == 1
    assert signals.merged_prs[0].author == "Alice"
    assert signals.sprint_snapshot is not None
    assert signals.sprint_snapshot.sprint_name == "Sprint 42"
    assert signals.sprint_snapshot.committed_count == 3
    results = {run.result for run in signals.pipeline_runs}
    assert {"succeeded", "failed"}.issubset(results)


@pytest.mark.asyncio
async def test_azuredevops_fetch_safely_on_wiql_error():
    since = datetime(2026, 4, 16, 0, 0, 0, tzinfo=UTC)
    config = AzureDevOpsConfig()

    with respx.mock(assert_all_called=False) as respx_mock:
        respx_mock.post(f"{BASE}/_apis/wit/wiql").mock(
            return_value=httpx.Response(401, text="unauthorized")
        )
        async with httpx.AsyncClient(timeout=5) as client:
            connector = AzureDevOpsConnector(
                client, config, org="acme", project="demo", token="pat-xyz"
            )
            signals = await connector.fetch_safely(since)

    assert signals.error_message is not None or signals.is_empty


@pytest.mark.asyncio
async def test_azuredevops_builds_basic_auth_header():
    config = AzureDevOpsConfig()
    async with httpx.AsyncClient() as client:
        connector = AzureDevOpsConnector(client, config, org="acme", project="demo", token="my-pat")
        headers = connector._headers()
    # base64(b":my-pat") == "Om15LXBhdA=="
    assert headers["Authorization"] == "Basic Om15LXBhdA=="


async def test_optional_measurement_failures_are_visible():
    def respond(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/wiql") and b"Blocked" not in request.content:
            return httpx.Response(200, json={"workItems": []})
        return httpx.Response(403)

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        connector = AzureDevOpsConnector(
            client, AzureDevOpsConfig(repos=["app"]), org="org", project="proj", token="test"
        )
        signals = await connector.fetch(datetime(2026, 1, 1, tzinfo=UTC))
    assert signals.error_message is None
    assert signals.warnings == ["opened: unavailable", "merged: unavailable"]


async def test_azure_limits_invalidate_only_incomplete_sections():
    def respond(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path.endswith("/wiql"):
            count = 101 if b"Blocked" in request.content else 201
            return httpx.Response(200, json={"workItems": [{"id": i} for i in range(count)]})
        if path.endswith("/pullrequests"):
            assert request.url.params["$top"] == "101"
            return httpx.Response(
                200,
                json={
                    "value": [
                        {"pullRequestId": i, "closedDate": "2026-04-18T00:00:00Z"}
                        for i in range(101)
                    ]
                },
            )
        return httpx.Response(200, json={"value": []})

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        connector = AzureDevOpsConnector(
            client, AzureDevOpsConfig(repos=["app"]), org="org", project="proj", token="test"
        )
        signals = await connector.fetch(datetime(2026, 4, 16, tzinfo=UTC))
    assert len(signals.merged_prs) == 100
    assert signals.warnings == [
        f"{key}: item limit reached" for key in ("closed", "opened", "merged")
    ]


async def test_azure_edits_are_not_completions():
    requests = []

    def respond(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        if request.url.path.endswith("/wiql") and b"Blocked" not in request.content:
            return httpx.Response(200, json={"workItems": [{"id": 1}, {"id": 2}]})
        if request.url.path.endswith("/workitemsbatch"):
            fields = {
                "System.State": "Closed",
                "System.WorkItemType": "Bug",
                "System.ChangedDate": "2026-04-18T12:00:00Z",
            }
            return httpx.Response(
                200,
                json={
                    "value": [
                        {
                            "fields": {
                                **fields,
                                "System.Id": 1,
                                "Microsoft.VSTS.Common.StateChangeDate": "2026-04-01T12:00:00Z",
                            }
                        },
                        {"fields": {**fields, "System.Id": 2}},
                    ]
                },
            )
        return httpx.Response(200, json={"value": []})

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        connector = AzureDevOpsConnector(
            client, AzureDevOpsConfig(repos=["app"]), org="org", project="proj", token="test"
        )
        result = await connector.fetch(datetime(2026, 4, 16, tzinfo=UTC))
    assert b"Microsoft.VSTS.Common.StateChangeDate" in requests[0].content
    assert b"Microsoft.VSTS.Common.StateChangeDate" in requests[1].content
    assert not result.completed_work_items
    assert result.warnings == ["closed: missing state change date"]


async def test_azure_work_items_use_their_query_snapshot():
    requests = []
    stamps = ["2026-04-20T10:00:00Z", "2026-04-20T10:01:00Z"]

    def respond(request: httpx.Request) -> httpx.Response:
        if request.method != "POST":
            return httpx.Response(200, json={"value": []})
        body = json.loads(request.content)
        requests.append(body)
        if "query" in body:
            blocked = "Blocked" in body["query"]
            ids = [3, 4, 5, 6] if blocked else [1, 2]
            return httpx.Response(
                200, json={"asOf": stamps[int(blocked)], "workItems": [{"id": i} for i in ids]}
            )
        states = ["Closed", "Active", "Done", "Closed", "Resolved", "Active"]
        return httpx.Response(
            200,
            json={
                "value": [
                    {
                        "fields": {
                            "System.Id": i,
                            "System.State": states[i - 1],
                            "System.Title": f"Item {i}",
                            "System.WorkItemType": "Bug",
                            "System.CreatedDate": "2026-04-10T12:00:00Z",
                            "Microsoft.VSTS.Common.StateChangeDate": "2026-04-18T12:00:00Z",
                        }
                    }
                    for i in body["ids"]
                ]
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        result = await AzureDevOpsConnector(
            client, AzureDevOpsConfig(), "org", "proj", "test"
        ).fetch(datetime(2026, 4, 16, tzinfo=UTC))
    assert "[System.State] NOT IN ('Done', 'Closed', 'Resolved')" in requests[2]["query"]
    assert [r["asOf"] for r in requests[1::2]] == stamps
    assert all("System.State" in r["fields"] for r in requests[1::2])
    assert [w.id for w in result.completed_work_items] == [1]
    assert [b.title for b in result.open_blockers] == ["Item 6"]
    assert result.warnings == ["closed: unconfirmed completion state"]


async def test_missing_azure_states_warn_once_per_section():
    def respond(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/wiql"):
            return httpx.Response(200, json={"workItems": [{"id": i} for i in range(1, 5)]})
        if request.url.path.endswith("/workitemsbatch"):
            return httpx.Response(
                200,
                json={
                    "value": [
                        {"fields": {"System.Id": i, "System.State": state}}
                        for i, state in enumerate([None, "", "Closed", "Done"], start=1)
                    ]
                },
            )
        return httpx.Response(200, json={"value": []})

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        result = await AzureDevOpsConnector(
            client, AzureDevOpsConfig(), "org", "proj", "test"
        ).fetch(datetime(2026, 4, 16, tzinfo=UTC))
    assert not result.completed_work_items
    assert not result.open_blockers
    assert result.warnings == [
        "closed: unconfirmed completion state",
        "closed: missing state change date",
        "opened: missing work item state",
    ]
