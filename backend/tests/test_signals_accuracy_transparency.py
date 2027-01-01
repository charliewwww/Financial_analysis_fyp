"""
Cycle 225 — Track 225B (EXACTLY 5 pytest tests):
Additive verification-transparency metrics & market scoping on
GET /api/v1/signals/accuracy (`scored_rate_pct`, `pending_predictions`,
`directional_share_pct`).
"""

from __future__ import annotations

from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

TEST_USER = "analyst@example.com"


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


async def _insert_prediction(
    engine: AsyncEngine,
    *,
    ticker: str,
    ai_direction: str,
    price_at_report: float = 100.0,
    price_1w_later: float | None = None,
    actual_change_1w: float | None = None,
    prediction_correct: bool | None = None,
    user_email: str = TEST_USER,
) -> None:
    checked_at = (
        datetime.now(timezone.utc).isoformat()
        if price_1w_later is not None or prediction_correct is not None
        else None
    )
    correct_int = (
        None
        if prediction_correct is None
        else (1 if prediction_correct else 0)
    )
    async with engine.begin() as conn:
        await conn.execute(
            text(
                """
                INSERT INTO predictions (
                    ticker, price_at_report, price_1w_later, actual_change_1w,
                    checked_at, prediction_correct, ai_direction, user_email
                )
                VALUES (
                    :ticker, :price_at_report, :price_1w_later, :actual_change_1w,
                    :checked_at, :prediction_correct, :ai_direction, :user_email
                )
                """
            ),
            {
                "ticker": ticker,
                "price_at_report": price_at_report,
                "price_1w_later": price_1w_later,
                "actual_change_1w": actual_change_1w,
                "checked_at": checked_at,
                "prediction_correct": correct_int,
                "ai_direction": ai_direction,
                "user_email": user_email,
            },
        )


class TestSignalsAccuracyTransparency:
    def test_empty_db_returns_null_rates_zero_pending_and_legacy_keys(
        self, api_client: TestClient
    ) -> None:
        resp = api_client.get("/api/v1/signals/accuracy")
        assert resp.status_code == 200
        body = resp.json()

        # Preserve all legacy AccuracyStats keys untouched
        assert body["total"] == 0
        assert body["checked"] == 0
        assert body["unchecked"] == 0
        assert body["direction_correct"] == 0
        assert body["direction_incorrect"] == 0
        assert body["direction_accuracy_pct"] is None
        assert body["avg_absolute_error_pct"] is None
        assert body["by_signal_type"] == {}

        # Additive transparency fields
        assert body["scored_rate_pct"] is None
        assert body["pending_predictions"] == 0
        assert body["directional_share_pct"] is None

    @pytest.mark.asyncio
    async def test_mixed_scored_and_pending_returns_exact_transparency_metrics(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        # 3 scored (2 directional: 1 BULLISH correct, 1 BEARISH missed; 1 NEUTRAL correct)
        await _insert_prediction(
            engine,
            ticker="NVDA",
            ai_direction="BULLISH",
            price_1w_later=108.0,
            actual_change_1w=8.0,
            prediction_correct=True,
        )
        await _insert_prediction(
            engine,
            ticker="NVDA",
            ai_direction="BEARISH",
            price_1w_later=104.0,
            actual_change_1w=4.0,
            prediction_correct=False,
        )
        await _insert_prediction(
            engine,
            ticker="AAPL",
            ai_direction="NEUTRAL",
            price_1w_later=100.4,
            actual_change_1w=0.4,
            prediction_correct=True,
        )
        # 2 pending
        await _insert_prediction(engine, ticker="NVDA", ai_direction="BULLISH")
        await _insert_prediction(engine, ticker="MSFT", ai_direction="BEARISH")

        resp = api_client.get("/api/v1/signals/accuracy")
        assert resp.status_code == 200
        body = resp.json()

        assert body["total"] == 5
        assert body["checked"] == 3
        assert body["unchecked"] == 2
        assert body["direction_correct"] == 2
        assert body["direction_incorrect"] == 1
        assert body["direction_accuracy_pct"] == 66.7
        assert body["scored_rate_pct"] == 60.0
        assert body["pending_predictions"] == 2
        assert body["directional_share_pct"] == 66.7

    @pytest.mark.asyncio
    async def test_all_pending_predictions_return_zero_scored_rate_and_null_directional_share(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        for ticker, direction in (
            ("NVDA", "BULLISH"),
            ("AMD", "BEARISH"),
            ("0700.HK", "NEUTRAL"),
        ):
            await _insert_prediction(engine, ticker=ticker, ai_direction=direction)

        resp = api_client.get("/api/v1/signals/accuracy")
        assert resp.status_code == 200
        body = resp.json()

        assert body["total"] == 3
        assert body["checked"] == 0
        assert body["unchecked"] == 3
        assert body["direction_accuracy_pct"] is None
        assert body["scored_rate_pct"] == 0.0
        assert body["pending_predictions"] == body["total"] == 3
        assert body["directional_share_pct"] is None

    @pytest.mark.asyncio
    async def test_all_scored_directional_predictions_return_full_scored_rate_and_directional_share(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        await _insert_prediction(
            engine,
            ticker="NVDA",
            ai_direction="BULLISH",
            price_1w_later=112.0,
            actual_change_1w=12.0,
            prediction_correct=True,
        )
        await _insert_prediction(
            engine,
            ticker="NVDA",
            ai_direction="BEARISH",
            price_1w_later=94.0,
            actual_change_1w=-6.0,
            prediction_correct=True,
        )
        await _insert_prediction(
            engine,
            ticker="TSM",
            ai_direction="BULLISH",
            price_1w_later=97.0,
            actual_change_1w=-3.0,
            prediction_correct=False,
        )
        await _insert_prediction(
            engine,
            ticker="AVGO",
            ai_direction="BEARISH",
            price_1w_later=95.0,
            actual_change_1w=-5.0,
            prediction_correct=True,
        )

        resp = api_client.get("/api/v1/signals/accuracy")
        assert resp.status_code == 200
        body = resp.json()

        assert body["total"] == 4
        assert body["checked"] == 4
        assert body["unchecked"] == 0
        assert body["direction_correct"] == 3
        assert body["direction_incorrect"] == 1
        assert body["direction_accuracy_pct"] == 75.0
        assert body["scored_rate_pct"] == 100.0
        assert body["pending_predictions"] == 0
        assert body["directional_share_pct"] == 100.0

    @pytest.mark.asyncio
    async def test_market_filter_scopes_hk_and_us_accuracy_transparency_accurately(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        # HKEX (0700.HK): 4 total -> 2 scored (1 BULLISH correct, 1 NEUTRAL correct) + 2 pending
        await _insert_prediction(
            engine,
            ticker="0700.HK",
            ai_direction="BULLISH",
            price_at_report=400.0,
            price_1w_later=420.0,
            actual_change_1w=5.0,
            prediction_correct=True,
        )
        await _insert_prediction(
            engine,
            ticker="0700.HK",
            ai_direction="NEUTRAL",
            price_at_report=400.0,
            price_1w_later=402.0,
            actual_change_1w=0.5,
            prediction_correct=True,
        )
        await _insert_prediction(
            engine, ticker="0700.HK", ai_direction="BULLISH", price_at_report=410.0
        )
        await _insert_prediction(
            engine, ticker="0700.HK", ai_direction="BEARISH", price_at_report=415.0
        )

        # US (NVDA): 3 total -> 3 scored (2 BULLISH: 1 correct + 1 missed; 1 BEARISH correct), 0 pending
        await _insert_prediction(
            engine,
            ticker="NVDA",
            ai_direction="BULLISH",
            price_1w_later=109.0,
            actual_change_1w=9.0,
            prediction_correct=True,
        )
        await _insert_prediction(
            engine,
            ticker="NVDA",
            ai_direction="BULLISH",
            price_1w_later=96.0,
            actual_change_1w=-4.0,
            prediction_correct=False,
        )
        await _insert_prediction(
            engine,
            ticker="NVDA",
            ai_direction="BEARISH",
            price_1w_later=93.0,
            actual_change_1w=-7.0,
            prediction_correct=True,
        )

        hk_resp = api_client.get("/api/v1/signals/accuracy?market=hk")
        assert hk_resp.status_code == 200
        hk = hk_resp.json()
        assert hk["total"] == 4
        assert hk["checked"] == 2
        assert hk["unchecked"] == 2
        assert hk["direction_correct"] == 2
        assert hk["direction_incorrect"] == 0
        assert hk["direction_accuracy_pct"] == 100.0
        assert hk["scored_rate_pct"] == 50.0
        assert hk["pending_predictions"] == 2
        assert hk["directional_share_pct"] == 50.0

        us_resp = api_client.get("/api/v1/signals/accuracy?market=us")
        assert us_resp.status_code == 200
        us = us_resp.json()
        assert us["total"] == 3
        assert us["checked"] == 3
        assert us["unchecked"] == 0
        assert us["direction_correct"] == 2
        assert us["direction_incorrect"] == 1
        assert us["direction_accuracy_pct"] == 66.7
        assert us["scored_rate_pct"] == 100.0
        assert us["pending_predictions"] == 0
        assert us["directional_share_pct"] == 100.0
