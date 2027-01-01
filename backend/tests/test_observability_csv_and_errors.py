"""
Cycle 237 — Track 237A (EXACTLY 5 pytest tests):
Observability CSV formula-injection guard (`_sanitize_csv_cell`),
table allowlist (`_ALLOWED_CSV_TABLES`), `Cache-Control: no-store`,
and `error_breakdown` aggregation on `GET /api/v1/observability/summary`.
"""

from __future__ import annotations

import csv
import io
from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

from app.api.routes.observability import (
    _ALLOWED_CSV_TABLES,
    _csv_response,
    _sanitize_csv_cell,
)

TEST_USER = "operator@example.com"


@pytest.fixture
def api_client(engine: AsyncEngine):
    """FastAPI TestClient wired to the per-test in-memory SQLite AsyncEngine."""
    with (
        patch("app.main.init_engine", return_value=None),
        patch("app.main.create_all_tables", new_callable=AsyncMock),
        patch(
            "app.main.agent_repo.ensure_builtin_agents_for_engine",
            new_callable=AsyncMock,
        ),
        patch("app.main._reconcile_orphaned_runs", new_callable=AsyncMock),
        patch("app.main.dispose_engine", new_callable=AsyncMock),
        patch("app.main.start_scheduler"),
        patch("app.main.stop_scheduler"),
        patch("app.db.engine.get_engine", return_value=engine),
    ):
        from app.core.auth import get_current_user, require_admin
        from app.db.engine import get_db
        from app.main import app

        async def _override_db():
            async with engine.begin() as conn:
                yield conn

        async def _override_user():
            return TEST_USER

        app.dependency_overrides[get_db] = _override_db
        app.dependency_overrides[get_current_user] = _override_user
        app.dependency_overrides[require_admin] = _override_user

        with TestClient(app, raise_server_exceptions=True) as client:
            yield client

        app.dependency_overrides.clear()


async def _insert_stage_metric(
    engine: AsyncEngine,
    *,
    run_id: str,
    node_name: str,
    duration_seconds: float = 1.25,
    slot_wait_ms: int = 10,
    prompt_tokens: int = 100,
    completion_tokens: int = 40,
    outcome: str = "ok",
    error_class: str | None = None,
) -> None:
    ts = datetime.now(timezone.utc).isoformat()
    async with engine.begin() as conn:
        await conn.execute(
            text(
                """
                INSERT INTO run_stage_metrics (
                    run_id, node_name, started_at, finished_at,
                    duration_seconds, slot_wait_ms, prompt_tokens, completion_tokens,
                    retries, outcome, error_class
                )
                VALUES (
                    :run_id, :node_name, :started_at, :finished_at,
                    :duration_seconds, :slot_wait_ms, :prompt_tokens, :completion_tokens,
                    0, :outcome, :error_class
                )
                """
            ),
            {
                "run_id": run_id,
                "node_name": node_name,
                "started_at": ts,
                "finished_at": ts,
                "duration_seconds": duration_seconds,
                "slot_wait_ms": slot_wait_ms,
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "outcome": outcome,
                "error_class": error_class,
            },
        )


class TestObservabilityCsvAndErrors:
    def test_sanitize_csv_cell_prefixes_formula_strings_and_preserves_numbers(self) -> None:
        assert _sanitize_csv_cell("=SUM(A1)") == "'=SUM(A1)"
        assert _sanitize_csv_cell("+cmd") == "'+cmd"
        assert _sanitize_csv_cell("-2+3") == "'-2+3"
        assert _sanitize_csv_cell("@IMPORT") == "'@IMPORT"
        assert _sanitize_csv_cell("\t=1") == "'\t=1"
        assert _sanitize_csv_cell("\r=1") == "'\r=1"
        assert _sanitize_csv_cell("=CMD|'/C calc'!A0") == "'=CMD|'/C calc'!A0"

        # Normal strings, empty strings, None, and real int/float values stay untouched
        assert _sanitize_csv_cell("UpstreamError") == "UpstreamError"
        assert _sanitize_csv_cell("fetch_filings") == "fetch_filings"
        assert _sanitize_csv_cell("") == ""
        assert _sanitize_csv_cell(None) is None
        assert _sanitize_csv_cell(-3.14) == -3.14
        assert _sanitize_csv_cell(42) == 42

    @pytest.mark.asyncio
    async def test_stage_metrics_csv_sanitizes_formula_injection_and_sets_no_store_header(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        await _insert_stage_metric(
            engine,
            run_id="inj-run-1",
            node_name="=CMD|'/C calc'!A0",
            duration_seconds=2.5,
            outcome="error",
            error_class="+1+1",
        )
        await _insert_stage_metric(
            engine,
            run_id="inj-run-2",
            node_name="@SUM(A1)",
            duration_seconds=1.75,
            outcome="error",
            error_class="-2+3",
        )
        await _insert_stage_metric(
            engine,
            run_id="safe-run-3",
            node_name="fetch_news",
            duration_seconds=0.9,
            outcome="ok",
            error_class=None,
        )

        resp = api_client.get("/api/v1/observability/stage-metrics.csv")
        assert resp.status_code == 200
        assert resp.headers["content-type"].startswith("text/csv")
        assert resp.headers.get("cache-control") == "no-store"
        assert 'attachment; filename="run_stage_metrics.csv"' in resp.headers["content-disposition"]

        rows = list(csv.DictReader(io.StringIO(resp.text)))
        assert len(rows) == 3
        by_run = {row["run_id"]: row for row in rows}
        assert by_run["inj-run-1"]["node_name"] == "'=CMD|'/C calc'!A0"
        assert by_run["inj-run-1"]["error_class"] == "'+1+1"
        assert by_run["inj-run-1"]["duration_seconds"] == "2.5"
        assert by_run["inj-run-2"]["node_name"] == "'@SUM(A1)"
        assert by_run["inj-run-2"]["error_class"] == "'-2+3"
        assert by_run["safe-run-3"]["node_name"] == "fetch_news"
        assert by_run["safe-run-3"]["error_class"] == ""

    def test_run_stats_csv_sets_no_store_header_and_returns_id_header_when_empty(
        self, api_client: TestClient
    ) -> None:
        resp = api_client.get("/api/v1/observability/run-stats.csv")
        assert resp.status_code == 200
        assert resp.headers["content-type"].startswith("text/csv")
        assert resp.headers.get("cache-control") == "no-store"
        assert 'attachment; filename="run_stats.csv"' in resp.headers["content-disposition"]

        lines = [line for line in resp.text.splitlines() if line.strip()]
        assert lines == ["id"]

    @pytest.mark.asyncio
    async def test_csv_response_rejects_disallowed_table_names_with_value_error(
        self, engine: AsyncEngine
    ) -> None:
        assert _ALLOWED_CSV_TABLES == frozenset({"run_stage_metrics", "run_stats"})
        async with engine.begin() as conn:
            for bad_table in (
                "users",
                "predictions",
                "run_stats; DROP TABLE users;--",
                "run_stage_metrics UNION SELECT * FROM users",
                "",
            ):
                with pytest.raises(ValueError, match="Unsupported CSV export table"):
                    await _csv_response(conn, bad_table, "bad.csv")

    @pytest.mark.asyncio
    async def test_summary_returns_sorted_error_breakdown_and_empty_list_when_clean(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        # Clean state: empty list when zero failures
        empty_resp = api_client.get("/api/v1/observability/summary")
        assert empty_resp.status_code == 200
        empty_body = empty_resp.json()
        assert empty_body["error_breakdown"] == []
        assert empty_body["stage_reliability_pct"] is None
        assert empty_body["top_failing_stage"] is None

        # Passing runs only -> still empty error_breakdown
        for i in range(2):
            await _insert_stage_metric(
                engine,
                run_id=f"clean-{i}",
                node_name="fetch_prices",
                outcome="ok",
                error_class=None,
            )
        clean_resp = api_client.get("/api/v1/observability/summary")
        assert clean_resp.status_code == 200
        clean_body = clean_resp.json()
        assert clean_body["error_breakdown"] == []
        assert clean_body["stage_reliability_pct"] == 100.0
        assert clean_body["top_failing_stage"] is None

        # Mixed failures: TimeoutError (3), RateLimitError (2), AuthError (2 -> alpha before RateLimitError), unknown (1)
        for i in range(3):
            await _insert_stage_metric(
                engine,
                run_id=f"err-to-{i}",
                node_name="fetch_filings",
                outcome="error",
                error_class="TimeoutError",
            )
        for i in range(2):
            await _insert_stage_metric(
                engine,
                run_id=f"err-rl-{i}",
                node_name="validate_reasoning",
                outcome="error",
                error_class="RateLimitError",
            )
        for i in range(2):
            await _insert_stage_metric(
                engine,
                run_id=f"err-au-{i}",
                node_name="fetch_news",
                outcome="ok",
                error_class="AuthError",
            )
        await _insert_stage_metric(
            engine,
            run_id="err-unk-0",
            node_name="synthesize_thesis",
            outcome="error",
            error_class=None,
        )

        resp = api_client.get("/api/v1/observability/summary")
        assert resp.status_code == 200
        body = resp.json()
        assert body["error_breakdown"] == [
            {"error_class": "TimeoutError", "count": 3},
            {"error_class": "AuthError", "count": 2},
            {"error_class": "RateLimitError", "count": 2},
            {"error_class": "unknown", "count": 1},
        ]
        assert body["total_stage_runs"] == 10
        assert body["total_stage_failures"] == 8
        assert body["stage_reliability_pct"] == 20.0
        assert body["top_failing_stage"] == {
            "node_name": "fetch_filings",
            "failures": 3,
            "n": 3,
            "failure_rate_pct": 100.0,
        }
