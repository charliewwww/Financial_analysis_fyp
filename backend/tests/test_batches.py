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
