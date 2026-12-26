"""
Cycle 233 — Track 233A (EXACTLY 5 pytest tests -> 553 / 553):
Backend Pipeline HKEX 4-Digit Canonicalization:
  1. `_canonicalize_pipeline_ticker` handles `700.hk -> 0700.HK`, `5.hk -> 0005.HK`,
     `9988.hk -> 9988.HK`, `nvda -> NVDA`, `brk-b -> BRK-B`.
  2. `POST /api/v1/pipeline/batches/preview` with `tickers=["700.hk", "0700.HK", "5.hk", "nvda"]`
     deduplicates to `stocks == 3` (`0700.HK`, `0005.HK`, `NVDA`), and `POST /batches`
     persists canonical deduplicated tickers in order.
  3. `GET /api/v1/pipeline/runs?ticker=700.hk` returns persisted runs stored under
     canonical `"0700.HK"`.
  4. `POST /api/v1/pipeline/runs` with `ticker="700.hk"` (mocking `_ensure_llm_ready`
     and background runner) persists and returns canonical `ticker == "0700.HK"`.
  5. `POST /api/v1/pipeline/runs/fanout` with `ticker="5.hk"` (mocking `_ensure_llm_ready`
     and background runner) persists and returns canonical `ticker == "0005.HK"`.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, patch

import httpx
import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine

from app.api.routes import pipeline as pipeline_routes
from app.api.routes.pipeline import _canonicalize_pipeline_ticker
from app.core.auth import get_current_user
from app.db.engine import get_db
from app.db.repositories import agents as agent_repo
from app.db.repositories import signals as signal_repo

TEST_USER = "hkex-pipeline@example.com"


def _make_app_client(
    db: AsyncConnection,
    *,
    user_email: str = TEST_USER,
) -> httpx.AsyncClient:
    from app.main import app

    async def _override_db():
        yield db

    async def _override_user():
        return user_email

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_current_user] = _override_user
    transport = httpx.ASGITransport(app=app)
    return httpx.AsyncClient(transport=transport, base_url="http://test")


def test_canonicalize_pipeline_ticker_pads_hkex_and_preserves_us_symbols() -> None:
    assert _canonicalize_pipeline_ticker("700.hk") == "0700.HK"
    assert _canonicalize_pipeline_ticker("5.hk") == "0005.HK"
    assert _canonicalize_pipeline_ticker("9988.hk") == "9988.HK"
    assert _canonicalize_pipeline_ticker(" 700.hk ") == "0700.HK"
    assert _canonicalize_pipeline_ticker("nvda") == "NVDA"
    assert _canonicalize_pipeline_ticker("brk-b") == "BRK-B"
    assert _canonicalize_pipeline_ticker(" 0700.HK ") == "0700.HK"


@pytest.mark.asyncio
async def test_batches_preview_and_create_deduplicate_after_hkex_canonicalization(
    engine: AsyncEngine,
    db: AsyncConnection,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.main import app

    monkeypatch.setattr("app.db.engine.get_engine", lambda: engine)
    ensure_ready = AsyncMock(return_value=None)
    execute_mock = AsyncMock(return_value=None)
    monkeypatch.setattr(pipeline_routes, "_ensure_llm_ready", ensure_ready)
    monkeypatch.setattr(pipeline_routes, "_execute_batch", execute_mock)

    try:
        async with _make_app_client(db) as client:
            preview_resp = await client.post(
                "/api/v1/pipeline/batches/preview",
                json={"tickers": ["700.hk", "0700.HK", "5.hk", "nvda"]},
            )
            hk_only_preview = await client.post(
                "/api/v1/pipeline/batches/preview",
                json={"tickers": ["700.hk", "0700.HK", "5.hk"]},
            )
            create_resp = await client.post(
                "/api/v1/pipeline/batches",
                json={
                    "tickers": ["700.hk", "0700.HK", "5.hk", "nvda"],
                    "skip_if_recent_hours": 0,
                },
            )
    finally:
        app.dependency_overrides.clear()

    assert preview_resp.status_code == 200
    preview_data = preview_resp.json()
    assert preview_data["stocks"] == 3
    assert preview_data["runs"] == 12

    assert hk_only_preview.status_code == 200
    assert hk_only_preview.json()["stocks"] == 2

    assert create_resp.status_code == 202
    batch_data = create_resp.json()
    assert batch_data["stock_count"] == 3
    assert [item["ticker"] for item in batch_data["items"]] == [
        "0700.HK",
        "0005.HK",
        "NVDA",
    ]
    ensure_ready.assert_awaited_once()
    execute_mock.assert_awaited_once()
    assert execute_mock.await_args.args[2]["tickers"] == [
        "0700.HK",
        "0005.HK",
        "NVDA",
    ]


@pytest.mark.asyncio
async def test_list_runs_query_canonicalizes_short_lowercase_hkex_ticker(
    db: AsyncConnection,
) -> None:
    from app.main import app

    await signal_repo.create_run(
        db,
        "run-hk-0700",
        "0700.HK",
        "hk_tech",
        agent_id=1,
        agent_name="Supply Chain Analyst",
        user_email=TEST_USER,
    )
    await signal_repo.create_run(
        db,
        "run-us-nvda",
        "NVDA",
        "ai_semiconductors",
        agent_id=1,
        agent_name="Supply Chain Analyst",
        user_email=TEST_USER,
    )

    try:
        async with _make_app_client(db) as client:
            resp = await client.get("/api/v1/pipeline/runs?ticker=700.hk")
            missing_resp = await client.get("/api/v1/pipeline/runs?ticker=5.hk")
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 200
    payload = resp.json()
    assert payload["total"] == 1
    assert len(payload["items"]) == 1
    assert payload["items"][0]["run_id"] == "run-hk-0700"
    assert payload["items"][0]["ticker"] == "0700.HK"

    assert missing_resp.status_code == 200
    assert missing_resp.json()["total"] == 0


@pytest.mark.asyncio
async def test_trigger_run_persists_and_returns_canonical_hkex_ticker(
    db: AsyncConnection,
) -> None:
    from app.main import app

    await agent_repo.ensure_builtin_agents(db)

    try:
        async with _make_app_client(db) as client:
            with (
                patch.object(
                    pipeline_routes,
                    "_ensure_llm_ready",
                    new_callable=AsyncMock,
                ) as mock_llm_ready,
                patch.object(
                    pipeline_routes.runner,
                    "launch_run",
                    new_callable=AsyncMock,
                ) as mock_launch_run,
            ):
                resp = await client.post(
                    "/api/v1/pipeline/runs",
                    json={"ticker": "700.hk", "sector_id": "hk_tech"},
                )
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 202
    body = resp.json()
    assert body["ticker"] == "0700.HK"
    assert body["status"] == "pending"
    mock_llm_ready.assert_awaited_once()
    mock_launch_run.assert_awaited_once()
    assert mock_launch_run.await_args.kwargs["ticker"] == "0700.HK"

    persisted_ticker = (
        await db.execute(
            text("SELECT ticker FROM pipeline_runs WHERE run_id = :run_id"),
            {"run_id": body["run_id"]},
        )
    ).scalar_one()
    assert persisted_ticker == "0700.HK"


@pytest.mark.asyncio
async def test_trigger_run_fanout_persists_and_returns_canonical_hkex_ticker(
    db: AsyncConnection,
) -> None:
    from app.main import app

    await agent_repo.ensure_builtin_agents(db)
    agents = await agent_repo.list_agents(db, user_email=TEST_USER)
    first_agent_id = agents[0].id

    try:
        async with _make_app_client(db) as client:
            with (
                patch.object(
                    pipeline_routes,
                    "_ensure_llm_ready",
                    new_callable=AsyncMock,
                ) as mock_llm_ready,
                patch.object(
                    pipeline_routes.runner,
                    "launch_run",
                    new_callable=AsyncMock,
                ) as mock_launch_run,
            ):
                resp = await client.post(
                    "/api/v1/pipeline/runs/fanout",
                    json={"ticker": "5.hk", "agent_ids": [first_agent_id]},
                )
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 202
    body = resp.json()
    assert body["ticker"] == "0005.HK"
    assert len(body["runs"]) == 1
    mock_llm_ready.assert_awaited_once()
    mock_launch_run.assert_awaited_once()
    assert mock_launch_run.await_args.kwargs["ticker"] == "0005.HK"

    persisted_ticker = (
        await db.execute(
            text("SELECT ticker FROM pipeline_runs WHERE run_id = :run_id"),
            {"run_id": body["runs"][0]["run_id"]},
        )
    ).scalar_one()
    assert persisted_ticker == "0005.HK"
