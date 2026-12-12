"""GitLab.com REST v4. Only page numbers may change between authenticated requests."""

from datetime import UTC, datetime
from typing import Any
from urllib.parse import quote

import httpx

from openaura.connectors.base import Connector
from openaura.models.config import GitLabConfig
from openaura.models.signals import (
    ClosedIssue,
    Commit,
    MergedPR,
    OpenBlocker,
    PipelineRun,
    Release,
    SignalSet,
)


def project_url(project: str) -> str:
    return "https://gitlab.com/api/v4/projects/" + quote(project, safe="")


def _date(value: str) -> datetime:
    return datetime.fromisoformat(value)


class GitLabConnector(Connector):
    source = "gitlab"

    def __init__(self, http: httpx.AsyncClient, config: GitLabConfig, token: str):
        super().__init__(http)
        self.base = project_url(config.project)
        self.headers = {"PRIVATE-TOKEN": token}

    async def _get(self, path: str, **params: str) -> httpx.Response:
        response = await self.http.get(
            f"{self.base}/{path}", params=params, headers=self.headers, follow_redirects=False
        )
        response.raise_for_status()
        return response

    async def fetch(self, since: datetime) -> SignalSet:
        result = SignalSet(source="gitlab")
        failed = 0
        start = since.isoformat()
        queries = [
            ("merge_requests", {"state": "merged", "updated_after": start, "scope": "all"}),
            ("issues", {"state": "closed", "updated_after": start, "scope": "all"}),
            ("issues", {"state": "opened", "labels": "blocker", "scope": "all"}),
            ("repository/commits", {"since": start}),
            ("releases", {}),
            ("pipelines", {"updated_after": start}),
        ]
        for path, params in queries:
            details = 0
            section = params.get("state", path)
            try:
                for page in range(1, 11):
                    response = await self._get(path, **params, page=str(page), per_page="100")
                    rows = response.json()
                    if not isinstance(rows, list):
                        raise TypeError("expected an array")
                    for row in rows:
                        if section == "pipelines" and row.get("status") in (
                            "success",
                            "failed",
                            "canceled",
                        ):
                            if details >= 20:
                                result.warnings.append("pipelines: detail limit reached")
                                return result
                            details += 1
                        await self._add(result, section, row, since)
                    if not response.headers.get(
                        "x-next-page"
                    ) and 'rel="next"' not in response.headers.get("link", ""):
                        break
                else:
                    result.warnings.append(f"{section}: page limit reached")
            except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError, IndexError):
                failed += 1
                result.warnings.append(f"{section}: unavailable")
        if failed == len(queries) and result.is_empty:
            result.error_message = "GitLab project unavailable"
        return result

    async def _add(
        self, result: SignalSet, section: str, row: dict[str, Any], since: datetime
    ) -> None:
        if section == "merged" and row.get("merged_at") and _date(row["merged_at"]) >= since:
            result.merged_prs.append(
                MergedPR(
                    source="gitlab",
                    title=row["title"],
                    author=(row.get("author") or {}).get("username", "unknown"),
                    created_at=row.get("created_at"),
                    merged_at=_date(row["merged_at"]),
                    url=row["web_url"],
                    labels=row.get("labels", []),
                )
            )
        elif section == "closed" and row.get("closed_at") and _date(row["closed_at"]) >= since:
            result.closed_issues.append(
                ClosedIssue(
                    source="gitlab",
                    title=row["title"],
                    closed_at=_date(row["closed_at"]),
                    url=row["web_url"],
                    labels=row.get("labels", []),
                    assignee=(row.get("assignees") or [{}])[0].get("username"),
                )
            )
        elif section == "opened":
            created = _date(row["created_at"])
            result.open_blockers.append(
                OpenBlocker(
                    source="gitlab",
                    title=row["title"],
                    created_at=created,
                    age_days=(datetime.now(UTC) - created).days,
                    url=row["web_url"],
                    label_or_tag="blocker",
                )
            )
        elif section == "repository/commits" and _date(row["committed_date"]) >= since:
            result.commits.append(
                Commit(
                    source="gitlab",
                    sha=row["id"][:7],
                    message=row["title"][:280],
                    author=row["author_name"],
                    timestamp=_date(row["committed_date"]),
                    url=row["web_url"],
                )
            )
        elif (
            section == "releases"
            and not row.get("upcoming_release")
            and _date(row["released_at"]) >= since
        ):
            result.releases.append(
                Release(
                    source="gitlab",
                    tag=row["tag_name"],
                    name=row.get("name") or row["tag_name"],
                    published_at=_date(row["released_at"]),
                    url=row["_links"]["self"],
                )
            )
        elif section == "pipelines" and row["status"] in ("success", "failed", "canceled"):
            detail = (await self._get(f"pipelines/{int(row['id'])}")).json()
            if detail.get("finished_at") and _date(detail["finished_at"]) >= since:
                result.pipeline_runs.append(
                    PipelineRun(
                        source="gitlab",
                        pipeline_name=row.get("name") or row["ref"],
                        result="succeeded" if row["status"] == "success" else row["status"],
                        finish_time=_date(detail["finished_at"]),
                        url=row["web_url"],
                    )
                )
