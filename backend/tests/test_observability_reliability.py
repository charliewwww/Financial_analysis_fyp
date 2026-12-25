"""
Cycle 223 — Track 223B (EXACTLY 5 pytest tests):
Stage-reliability rollups & top-failing-stage diagnostics on
GET /api/v1/observability/summary plus CSV export endpoints.
"""

from __future__ import annotations

import csv
import io
import json
from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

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
    duration_seconds: float = 1.5,
    slot_wait_ms: int = 0,
    prompt_tokens: int = 0,
    completion_tokens: int = 0,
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


async def _insert_run_stat(
    engine: AsyncEngine,
    *,
    run_id: str,
    refetch_count: int = 0,
    retrieval_hits: int = 8,
    same_ticker_share: float = 0.9,
    articles_by_source: dict[str, int] | None = None,
) -> None:
    ts = datetime.now(timezone.utc).isoformat()
    async with engine.begin() as conn:
        await conn.execute(
            text(
                """
                INSERT INTO run_stats (
                    run_id, articles_by_source, retrieval_hits,
                    same_ticker_share, refetch_count, created_at
                )
                VALUES (
                    :run_id, :articles_by_source, :retrieval_hits,
                    :same_ticker_share, :refetch_count, :created_at
                )
                """
            ),
            {
                "run_id": run_id,
                "articles_by_source": json.dumps(articles_by_source or {"news": 5}),
                "retrieval_hits": retrieval_hits,
                "same_ticker_share": same_ticker_share,
                "refetch_count": refetch_count,
                "created_at": ts,
            },
        )


class TestObservabilityReliability:
    def test_empty_summary_returns_zero_stage_totals_and_null_reliability(
        self, api_client: TestClient
    ) -> None:
        resp = api_client.get("/api/v1/observability/summary")
        assert resp.status_code == 200
        body = resp.json()
        assert body["empty"] is True
        assert body["stages"] == []
        assert body["runs"] == 0
        assert body["total_stage_runs"] == 0
        assert body["total_stage_failures"] == 0
        assert body["stage_reliability_pct"] is None
        assert body["top_failing_stage"] is None

    @pytest.mark.asyncio
    async def test_all_passing_stages_return_full_reliability_and_no_top_failing_stage(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        for i in range(3):
            await _insert_stage_metric(
                engine,
                run_id=f"pass-run-{i}",
                node_name="fetch_news",
                duration_seconds=2.4,
            )
        for i in range(2):
            await _insert_stage_metric(
                engine,
                run_id=f"pass-run-{i}",
                node_name="validate_reasoning",
                duration_seconds=12.0,
                prompt_tokens=1500,
                completion_tokens=400,
            )
            await _insert_stage_metric(
                engine,
                run_id=f"pass-run-{i}",
                node_name="synthesize_thesis",
                duration_seconds=8.5,
                prompt_tokens=1200,
                completion_tokens=300,
            )
            await _insert_run_stat(engine, run_id=f"pass-run-{i}")

        resp = api_client.get("/api/v1/observability/summary")
        assert resp.status_code == 200
        body = resp.json()
        assert body["empty"] is False
        assert body["runs"] == 2
        assert body["total_stage_runs"] == 7
        assert body["total_stage_failures"] == 0
        assert body["stage_reliability_pct"] == 100.0
        assert body["top_failing_stage"] is None

    @pytest.mark.asyncio
    async def test_mixed_stages_compute_reliability_pct_and_select_highest_failure_stage(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        # validate_reasoning: 4 runs, 1 failure (outcome='error') -> 25.0%
        for i in range(3):
            await _insert_stage_metric(
                engine, run_id=f"mix-vr-ok-{i}", node_name="validate_reasoning"
            )
        await _insert_stage_metric(
            engine,
            run_id="mix-vr-err-0",
            node_name="validate_reasoning",
            outcome="error",
        )

        # fetch_filings: 5 runs, 3 failures (2 outcome='error' + 1 error_class) -> 60.0%
        for i in range(2):
            await _insert_stage_metric(
                engine, run_id=f"mix-ff-ok-{i}", node_name="fetch_filings"
            )
        for i in range(2):
            await _insert_stage_metric(
                engine,
                run_id=f"mix-ff-err-{i}",
                node_name="fetch_filings",
                outcome="error",
            )
        await _insert_stage_metric(
            engine,
            run_id="mix-ff-cls-0",
            node_name="fetch_filings",
            outcome="ok",
            error_class="TimeoutError",
        )

        # synthesize_thesis: 4 passing runs
        for i in range(4):
            await _insert_stage_metric(
                engine, run_id=f"mix-st-ok-{i}", node_name="synthesize_thesis"
            )

        resp = api_client.get("/api/v1/observability/summary")
        assert resp.status_code == 200
        body = resp.json()
        assert body["empty"] is False
        assert body["total_stage_runs"] == 13
        assert body["total_stage_failures"] == 4
        assert body["stage_reliability_pct"] == round((9 / 13) * 100, 1)
        assert body["top_failing_stage"] == {
            "node_name": "fetch_filings",
            "failures": 3,
            "n": 5,
            "failure_rate_pct": 60.0,
        }

    @pytest.mark.asyncio
    async def test_tie_breaking_prefers_higher_failure_rate_then_alphabetical_node_name(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        # fetch_news: 2 failures / 10 runs = 20.0%
        for i in range(8):
            await _insert_stage_metric(
                engine, run_id=f"tie-fn-ok-{i}", node_name="fetch_news"
            )
        for i in range(2):
            await _insert_stage_metric(
                engine,
                run_id=f"tie-fn-err-{i}",
                node_name="fetch_news",
                outcome="error",
            )

        # validate_reasoning: 2 failures / 4 runs = 50.0% (beats fetch_news on failure_rate_pct)
        for i in range(2):
            await _insert_stage_metric(
                engine, run_id=f"tie-vr-ok-{i}", node_name="validate_reasoning"
            )
        for i in range(2):
            await _insert_stage_metric(
                engine,
                run_id=f"tie-vr-err-{i}",
                node_name="validate_reasoning",
                outcome="error",
            )

        resp_rate = api_client.get("/api/v1/observability/summary")
        assert resp_rate.status_code == 200
        body_rate = resp_rate.json()
        assert body_rate["total_stage_runs"] == 14
        assert body_rate["total_stage_failures"] == 4
        assert body_rate["top_failing_stage"] == {
            "node_name": "validate_reasoning",
            "failures": 2,
            "n": 4,
            "failure_rate_pct": 50.0,
        }

        # analyze_filings: 2 failures / 4 runs = 50.0% (ties rate & failures, wins alphabetically)
        for i in range(2):
            await _insert_stage_metric(
                engine, run_id=f"tie-af-ok-{i}", node_name="analyze_filings"
            )
        for i in range(2):
            await _insert_stage_metric(
                engine,
                run_id=f"tie-af-err-{i}",
                node_name="analyze_filings",
                outcome="error",
            )

        resp_alpha = api_client.get("/api/v1/observability/summary")
        assert resp_alpha.status_code == 200
        body_alpha = resp_alpha.json()
        assert body_alpha["total_stage_runs"] == 18
        assert body_alpha["total_stage_failures"] == 6
        assert body_alpha["stage_reliability_pct"] == 66.7
        assert body_alpha["top_failing_stage"] == {
            "node_name": "analyze_filings",
            "failures": 2,
            "n": 4,
            "failure_rate_pct": 50.0,
        }

    @pytest.mark.asyncio
    async def test_csv_exports_return_text_csv_headers_and_rows_alongside_upgraded_summary(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        await _insert_stage_metric(
            engine,
            run_id="csv-run-1",
            node_name="fetch_prices",
            duration_seconds=0.8,
            outcome="ok",
        )
        await _insert_stage_metric(
            engine,
            run_id="csv-run-1",
            node_name="fetch_filings",
            duration_seconds=3.2,
            outcome="error",
            error_class="UpstreamError",
        )
        await _insert_run_stat(
            engine,
            run_id="csv-run-1",
            refetch_count=1,
            retrieval_hits=10,
            same_ticker_share=0.85,
            articles_by_source={"sec": 2, "news": 4},
        )

        summary_resp = api_client.get("/api/v1/observability/summary")
        assert summary_resp.status_code == 200
        summary = summary_resp.json()
        assert summary["total_stage_runs"] == 2
        assert summary["total_stage_failures"] == 1
        assert summary["stage_reliability_pct"] == 50.0
        assert summary["top_failing_stage"] == {
            "node_name": "fetch_filings",
            "failures": 1,
            "n": 1,
            "failure_rate_pct": 100.0,
        }

        stage_csv_resp = api_client.get("/api/v1/observability/stage-metrics.csv")
        assert stage_csv_resp.status_code == 200
        assert stage_csv_resp.headers["content-type"].startswith("text/csv")
        assert 'filename="run_stage_metrics.csv"' in stage_csv_resp.headers["content-disposition"]
        stage_rows = list(csv.DictReader(io.StringIO(stage_csv_resp.text)))
        assert len(stage_rows) == 2
        assert {r["node_name"] for r in stage_rows} == {"fetch_prices", "fetch_filings"}
        assert any(r["error_class"] == "UpstreamError" for r in stage_rows)

        stats_csv_resp = api_client.get("/api/v1/observability/run-stats.csv")
        assert stats_csv_resp.status_code == 200
        assert stats_csv_resp.headers["content-type"].startswith("text/csv")
        assert 'filename="run_stats.csv"' in stats_csv_resp.headers["content-disposition"]
        stats_rows = list(csv.DictReader(io.StringIO(stats_csv_resp.text)))
        assert len(stats_rows) == 1
        assert stats_rows[0]["run_id"] == "csv-run-1"
        assert stats_rows[0]["refetch_count"] == "1"
