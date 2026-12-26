"""Batch queue behaviour. No model calls and no 92-name scan."""

import asyncio
import math
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import text

from app.api.routes.pipeline import _execute_batch, create_pipeline_batch
from app.services.batches import (
    create_batch,
    get_batch,
    preflight,
    request_cancel,
    retry_failed,
    run_bounded,
    should_skip,
    stance_changes,
)


def test_batch_routes_do_not_consult_the_daily_quota():
    assert "_enforce_run_quota" not in create_pipeline_batch.__code__.co_names
    assert "_enforce_run_quota" not in _execute_batch.__code__.co_names


def test_preflight_and_stance_order():
    plan = preflight(10, 4, cost_per_run=0.2)
    assert plan["runs"] == 40
    assert plan["exempt_from_daily_quota"] is True
    assert plan["eta_seconds"] == math.ceil(plan["runs"] / plan["llm_pool"]) * 90
    assert plan["in_flight_cap"] == plan["llm_pool"]
    assert "model calls" in plan["note"]
    assert "8 stocks" not in plan["note"]
    changes = stance_changes(
        {"NVDA": {"short": {"stance": "BUY"}, "medium": {"stance": "HOLD"}}},
        {
            "NVDA": {"short": {"stance": "AVOID"}, "medium": {"stance": "BUY"}},
            "AMD": {"short": {"stance": "HOLD"}},
        },
    )
    assert [row["kind"] for row in changes] == ["downgrade", "upgrade", "new"]


def test_skip_recent_window():
    now = datetime(2026, 12, 5, tzinfo=timezone.utc)
    assert should_skip(now - timedelta(hours=3), now=now, hours=12) is True
    assert should_skip(now - timedelta(hours=13), now=now, hours=12) is False
    assert should_skip(now - timedelta(hours=1), now=now, hours=0) is False


async def test_run_bounded_stays_within_eight():
    current = {"n": 0, "peak": 0}
    lock = asyncio.Lock()

    async def worker(_item: int) -> None:
        async with lock:
            current["n"] += 1
            current["peak"] = max(current["peak"], current["n"])
        await asyncio.sleep(0.02)
        async with lock:
            current["n"] -= 1

    peak = await run_bounded(list(range(20)), worker, limit=8)
    assert peak <= 8
    assert current["peak"] <= 8


async def test_create_skips_a_recent_scan_and_cancel_retry(db):
    now = datetime.now(timezone.utc)
    await db.execute(
        text(
            """
            INSERT INTO pipeline_runs
                (run_id, ticker, sector_id, status, created_at, finished_at, user_email)
            VALUES
                ('run-old', 'NVDA', 'general', 'completed', :created, :finished, 'operator@example.com')
            """
        ),
        {"created": now.isoformat(), "finished": now.isoformat()},
    )
    record = await create_batch(
        db,
        user_email="operator@example.com",
        tickers=["NVDA", "AMD"],
        agent_ids=[1, 2],
        skip_hours=12,
        cost_per_run=0.1,
    )
    by_ticker = {item["ticker"]: item["status"] for item in record["items"]}
    assert by_ticker["NVDA"] == "skipped"
    assert by_ticker["AMD"] == "queued"
    assert record["stock_count"] == 2

    await db.execute(
        text(
            "UPDATE pipeline_batch_items SET status = 'failed', error = 'model queue' WHERE ticker = 'AMD'"
        )
    )
    await request_cancel(db, record["id"])
    cancelled = await get_batch(db, record["id"])
    assert cancelled["cancel_requested"] in {1, True}
    retried = await retry_failed(db, record["id"])
    assert "AMD" in retried
    again = await get_batch(db, record["id"])
    amd = next(item for item in again["items"] if item["ticker"] == "AMD")
    assert amd["status"] == "queued"


# ══════════════════════════════════════════════════════════════════
# Batch retry HTTP route preflight reliability tests (Cycle 209B)
# ══════════════════════════════════════════════════════════════════


def test_retry_batch_route_does_not_consult_daily_quota():
    from app.api.routes.pipeline import retry_pipeline_batch

    assert "_enforce_run_quota" not in retry_pipeline_batch.__code__.co_names


async def _seed_failed_batch(engine, *, tickers: list[str] | None = None) -> dict:
    async with engine.begin() as conn:
        record = await create_batch(
            conn,
            user_email="operator@example.com",
            tickers=tickers or ["NVDA", "AMD"],
            agent_ids=[1, 2],
            skip_hours=0,
            cost_per_run=0.1,
        )
        await conn.execute(
            text(
                """
                UPDATE pipeline_batch_items
                SET status = 'failed', error = 'Connection refused to Ollama'
                WHERE batch_id = :batch_id AND ticker = 'AMD'
                """
            ),
            {"batch_id": record["id"]},
        )
        await conn.execute(
            text(
                """
                UPDATE pipeline_batches
                SET status = 'completed', failed_count = 1
                WHERE id = :batch_id
                """
            ),
            {"batch_id": record["id"]},
        )
        return await get_batch(conn, record["id"])


async def test_retry_batch_returns_404_for_unknown_batch_without_llm_preflight(
    engine,
    monkeypatch,
):
    from unittest.mock import AsyncMock

    import httpx

    from app.api.routes import pipeline as pipeline_routes
    from app.core.auth import get_current_user
    from app.main import app

    ensure_ready = AsyncMock(
        side_effect=AssertionError("_ensure_llm_ready must not run for missing batches")
    )
    execute_mock = AsyncMock()
    monkeypatch.setattr("app.db.engine.get_engine", lambda: engine)
    monkeypatch.setattr(pipeline_routes, "_ensure_llm_ready", ensure_ready)
    monkeypatch.setattr(pipeline_routes, "_execute_batch", execute_mock)

    app.dependency_overrides[get_current_user] = lambda: "operator@example.com"
    try:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            resp = await client.post("/api/v1/pipeline/batches/nonexistent-batch/retry")
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 404
    assert resp.json()["detail"] == "Batch not found."
    ensure_ready.assert_not_awaited()
    execute_mock.assert_not_awaited()


async def test_retry_batch_fails_fast_503_when_llm_offline_without_mutating_db_or_scheduling(
    engine,
    monkeypatch,
):
    from unittest.mock import AsyncMock

    import httpx
    from fastapi import HTTPException

    from app.api.routes import pipeline as pipeline_routes
    from app.core.auth import get_current_user
    from app.main import app

    seeded = await _seed_failed_batch(engine)

    offline_detail = (
        "LLM provider is not reachable right now. "
        "Start Ollama or switch provider in Settings."
    )
    ensure_ready = AsyncMock(
        side_effect=HTTPException(status_code=503, detail=offline_detail)
    )
    execute_mock = AsyncMock()
    monkeypatch.setattr("app.db.engine.get_engine", lambda: engine)
    monkeypatch.setattr(pipeline_routes, "_ensure_llm_ready", ensure_ready)
    monkeypatch.setattr(pipeline_routes, "_execute_batch", execute_mock)

    app.dependency_overrides[get_current_user] = lambda: "operator@example.com"
    try:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            resp = await client.post(
                f"/api/v1/pipeline/batches/{seeded['id']}/retry",
                json={"dry_run": False},
            )
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 503
    assert resp.json()["detail"] == offline_detail
    ensure_ready.assert_awaited_once_with(api_key="", base_url="", model="")
    execute_mock.assert_not_awaited()

    # Verify DB state stayed strictly unmutated (failed item was NOT reset to queued)
    async with engine.begin() as conn:
        after = await get_batch(conn, seeded["id"])
    amd = next(item for item in after["items"] if item["ticker"] == "AMD")
    assert amd["status"] == "failed"
    assert amd["error"] == "Connection refused to Ollama"
    assert after["status"] == "completed"


async def test_retry_batch_dry_run_skips_llm_preflight_and_requeues_failed_items(
    engine,
    monkeypatch,
):
    from unittest.mock import AsyncMock

    import httpx

    from app.api.routes import pipeline as pipeline_routes
    from app.core.auth import get_current_user
    from app.main import app

    seeded = await _seed_failed_batch(engine)

    ensure_ready = AsyncMock(
        side_effect=AssertionError("_ensure_llm_ready must be skipped for dry_run")
    )
    execute_mock = AsyncMock()
    monkeypatch.setattr("app.db.engine.get_engine", lambda: engine)
    monkeypatch.setattr(pipeline_routes, "_ensure_llm_ready", ensure_ready)
    monkeypatch.setattr(pipeline_routes, "_execute_batch", execute_mock)

    app.dependency_overrides[get_current_user] = lambda: "operator@example.com"
    try:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            resp = await client.post(
                f"/api/v1/pipeline/batches/{seeded['id']}/retry",
                json={"dry_run": True},
            )
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 200
    payload = resp.json()
    amd_view = next(item for item in payload["items"] if item["ticker"] == "AMD")
    assert amd_view["status"] == "queued"
    assert amd_view["error"] is None
    ensure_ready.assert_not_awaited()
    execute_mock.assert_awaited_once()
    assert execute_mock.await_args.args[0] == seeded["id"]
    assert execute_mock.await_args.args[1] == "operator@example.com"
    assert execute_mock.await_args.args[2]["dry_run"] is True

    async with engine.begin() as conn:
        after = await get_batch(conn, seeded["id"])
    amd_db = next(item for item in after["items"] if item["ticker"] == "AMD")
    assert amd_db["status"] == "queued"
    assert amd_db["error"] is None


async def test_retry_batch_live_preflight_passes_byo_credentials_and_requeues_failed_items(
    engine,
    monkeypatch,
):
    from unittest.mock import AsyncMock

    import httpx

    from app.api.routes import pipeline as pipeline_routes
    from app.core.auth import get_current_user
    from app.main import app

    seeded = await _seed_failed_batch(engine)

    ensure_ready = AsyncMock(return_value=None)
    execute_mock = AsyncMock()
    monkeypatch.setattr("app.db.engine.get_engine", lambda: engine)
    monkeypatch.setattr(pipeline_routes, "_ensure_llm_ready", ensure_ready)
    monkeypatch.setattr(pipeline_routes, "_execute_batch", execute_mock)

    app.dependency_overrides[get_current_user] = lambda: "operator@example.com"
    try:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            resp = await client.post(
                f"/api/v1/pipeline/batches/{seeded['id']}/retry",
                json={
                    "api_key": "sk-byo-retry",
                    "base_url": "https://api.example.com/v1",
                    "model": "custom-fast-model",
                    "dry_run": False,
                },
            )
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 200
    ensure_ready.assert_awaited_once_with(
        api_key="sk-byo-retry",
        base_url="https://api.example.com/v1",
        model="custom-fast-model",
    )
    execute_mock.assert_awaited_once()
    amd_view = next(item for item in resp.json()["items"] if item["ticker"] == "AMD")
    assert amd_view["status"] == "queued"
    assert amd_view["error"] is None
