"""
Cycle 245 — Track 245A (EXACTLY 5 pytest tests):
Hardening tests for ``app.pipeline.runner`` prediction row extraction and
auto-verdict HKEX canonicalization:
  1. ``_prediction_rows_from_state()`` canonicalizes HKEX tickers across
     ``primary_ticker="700.hk"``, ``ai_predictions=[{"ticker": "700.HK", ...}]``,
     and ``prices=[{"ticker": "0700.HK", "price": 412.0}]``, matching direction,
     reasoning, and expected move cleanly under ``"0700.HK"``.
  2. ``_prediction_rows_from_state()`` skips snapshots with ``bool`` (``True``/``False``),
     ``NaN``, ``+/-Inf``, ``0``, or negative prices without emitting corrupt rows.
  3. ``_prediction_rows_from_state()`` sanitizes ``NaN``/``Inf``/``bool`` on
     ``change_1w_pct``, ``probability_up``, ``expected_move_pct``, and ``stop_price``
     (clamping ``probability_up`` to ``[0.0, 1.0]`` and dropping ``stop_price <= 0``)
     while preserving valid finite values.
  4. ``_prediction_rows_from_state()`` emits 3 horizon rows (``short=5``,
     ``medium=63``, ``long=252``) for canonicalized primary HKEX ticker when
     ``horizons`` are present.
  5. ``_maybe_autogenerate_verdict()`` queries sibling runs & triggers
     ``generate_verdict`` using canonicalized HKEX symbol ``"0700.HK"`` when
     called with ``"700.hk"``.
"""

from __future__ import annotations

import json
import math
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

from app.db.repositories import chief_verdicts as verdict_repo
from app.db.repositories import signals as signal_repo
from app.pipeline import runner
from app.services import chief_strategist


def test_prediction_rows_canonicalizes_hkex_across_primary_ai_and_prices() -> None:
    """Test 1: Unpadded 700.hk/700.HK matches canonical 0700.HK snapshot without dropping AI call."""
    state = SimpleNamespace(
        analysis_text="",
        model_override="qwen3.5:9b",
        ai_predictions=[
            {
                "ticker": "700.HK",
                "direction": "BULLISH",
                "reasoning": "Cloud and gaming margin expansion.",
                "key_risk": "Domestic ad spend slowdown.",
                "expected_move_pct": 6.25,
                "probability_up": 0.72,
                "invalidation_price": 388.5,
                "predicted_change": "+5% to +7.5%",
            },
            {
                "ticker": "0005.HK",
                "direction": "NEUTRAL",
                "reasoning": "NIM plateauing with steady buybacks.",
                "expected_move_pct": 1.1,
            },
        ],
        prices=[
            {"ticker": "0700.HK", "price": 412, "change_1w_pct": 2.4},
            {"ticker": "5.hk", "price": 71.5, "change_1w_pct": -0.5},
        ],
    )

    rows = runner._prediction_rows_from_state(state, primary_ticker="700.hk")

    assert len(rows) == 2
    by_ticker = {row["ticker"]: row for row in rows}
    assert set(by_ticker.keys()) == {"0700.HK", "0005.HK"}

    hk_700 = by_ticker["0700.HK"]
    assert hk_700["price_at_report"] == 412.0
    assert isinstance(hk_700["price_at_report"], float)
    assert hk_700["change_1w_at_report"] == 2.4
    assert hk_700["ai_direction"] == "BULLISH"
    assert hk_700["ai_reasoning"] == "Cloud and gaming margin expansion."
    assert hk_700["ai_risk"] == "Domestic ad spend slowdown."
    assert hk_700["expected_move_pct"] == 6.25
    assert hk_700["probability_up"] == 0.72
    assert hk_700["stop_price"] == 388.5

    hk_5 = by_ticker["0005.HK"]
    assert hk_5["price_at_report"] == 71.5
    assert hk_5["ai_direction"] == "NEUTRAL"
    assert hk_5["ai_reasoning"] == "NIM plateauing with steady buybacks."
    assert hk_5["expected_move_pct"] == 1.1


def test_prediction_rows_skips_bool_non_finite_and_non_positive_prices() -> None:
    """Test 2: Snapshots with bool, NaN, +/-Inf, 0, or negative prices are skipped cleanly."""
    state = SimpleNamespace(
        analysis_text="",
        model_override="qwen3.5:9b",
        ai_predictions=[
            {"ticker": "700.HK", "direction": "BULLISH", "reasoning": "Valid snapshot"},
        ],
        prices=[
            {"ticker": "NVDA", "price": True},
            {"ticker": "AMD", "price": False},
            {"ticker": "AAPL", "price": float("nan")},
            {"ticker": "MSFT", "price": float("inf")},
            {"ticker": "META", "price": float("-inf")},
            {"ticker": "GOOGL", "price": 0},
            {"ticker": "AMZN", "price": 0.0},
            {"ticker": "TSLA", "price": -24.5},
            {"ticker": "9988.HK", "price": 95.0, "error": "quote timeout"},
            {"ticker": "700.hk", "price": 412.5, "change_1w_pct": 1.2},
        ],
    )

    rows = runner._prediction_rows_from_state(state, primary_ticker="700.hk")

    assert len(rows) == 1
    assert rows[0]["ticker"] == "0700.HK"
    assert rows[0]["price_at_report"] == 412.5
    assert rows[0]["ai_direction"] == "BULLISH"


def test_prediction_rows_sanitizes_corrupt_metrics_and_preserves_valid_values() -> None:
    """Test 3: Sanitizes NaN/Inf/bool metrics, clamps probability_up, and drops stop_price <= 0."""
    # Direct unit checks on _finite_real_or_none
    for bad in (True, False, float("nan"), float("inf"), float("-inf"), None, "3.14"):
        assert runner._finite_real_or_none(bad) is None
    assert runner._finite_real_or_none(0) == 0.0
    assert runner._finite_real_or_none(-3.75) == -3.75
    assert runner._finite_real_or_none(4.5) == 4.5

    state = SimpleNamespace(
        analysis_text="",
        model_override="qwen3.5:9b",
        ai_predictions=[
            {
                "ticker": "NVDA",
                "direction": "BULLISH",
                "probability_up": float("nan"),
                "expected_move_pct": float("inf"),
                "invalidation_price": True,
            },
            {
                "ticker": "AMD",
                "direction": "BEARISH",
                "probability_up": True,
                "expected_move_pct": False,
                "invalidation_price": -15.0,
            },
            {
                "ticker": "MSFT",
                "direction": "BULLISH",
                "probability_up": 1.45,
                "expected_move_pct": float("-inf"),
                "invalidation_price": 0,
            },
            {
                "ticker": "AAPL",
                "direction": "BEARISH",
                "probability_up": -0.25,
                "expected_move_pct": float("nan"),
                "invalidation_price": float("inf"),
            },
            {
                "ticker": "700.hk",
                "direction": "BULLISH",
                "probability_up": 0.68,
                "expected_move_pct": 5.5,
                "invalidation_price": 384,
            },
        ],
        prices=[
            {"ticker": "NVDA", "price": 135.0, "change_1w_pct": float("nan")},
            {"ticker": "AMD", "price": 162.0, "change_1w_pct": True},
            {"ticker": "MSFT", "price": 430.0, "change_1w_pct": float("inf")},
            {"ticker": "AAPL", "price": 225.0, "change_1w_pct": float("-inf")},
            {"ticker": "0700.HK", "price": 412.0, "change_1w_pct": -1.75},
        ],
    )

    rows = runner._prediction_rows_from_state(state, primary_ticker="700.hk")
    by_ticker = {row["ticker"]: row for row in rows}

    nvda = by_ticker["NVDA"]
    assert nvda["change_1w_at_report"] is None
    assert nvda["probability_up"] is None
    assert nvda["expected_move_pct"] is None
    assert nvda["stop_price"] is None

    amd = by_ticker["AMD"]
    assert amd["change_1w_at_report"] is None
    assert amd["probability_up"] is None
    assert amd["expected_move_pct"] is None
    assert amd["stop_price"] is None

    msft = by_ticker["MSFT"]
    assert msft["change_1w_at_report"] is None
    assert msft["probability_up"] == 1.0
    assert msft["expected_move_pct"] is None
    assert msft["stop_price"] is None

    aapl = by_ticker["AAPL"]
    assert aapl["change_1w_at_report"] is None
    assert aapl["probability_up"] == 0.0
    assert aapl["expected_move_pct"] is None
    assert aapl["stop_price"] is None

    hk_700 = by_ticker["0700.HK"]
    assert hk_700["change_1w_at_report"] == -1.75
    assert hk_700["probability_up"] == 0.68
    assert hk_700["expected_move_pct"] == 5.5
    assert hk_700["stop_price"] == 384.0
    assert isinstance(hk_700["stop_price"], float)
    assert all(
        math.isfinite(hk_700[k])
        for k in ("price_at_report", "change_1w_at_report", "probability_up", "expected_move_pct", "stop_price")
    )


def test_prediction_rows_emits_three_horizon_rows_for_canonicalized_primary_hkex() -> None:
    """Test 4: Emits short=5, medium=63, long=252 rows for canonicalized 0700.HK primary ticker."""
    structured_payload = {
        "signal": "BULLISH",
        "conviction": 4,
        "probability_up": 0.74,
        "expected_move_pct": 5.5,
        "catalyst": "AI cloud monetization",
        "risk": "Macro softness",
        "invalidation_price": 390.0,
        "horizons": {
            "short": {
                "stance": "BUY",
                "conviction": 4,
                "why": "Near-term earnings momentum",
                "invalidated_if": "Close below HK$390",
            },
            "medium": {
                "stance": "HOLD",
                "conviction": 3,
                "why": "Range-bound multiple over 1-3 months",
                "invalidated_if": "Margin contraction",
            },
            "long": {
                "stance": "BUY",
                "conviction": 5,
                "why": "Durable ecosystem compounding",
                "invalidated_if": "Core market share erosion",
            },
        },
    }
    state = SimpleNamespace(
        analysis_text=f"```json\n{json.dumps(structured_payload)}\n```",
        model_override="qwen3.5:9b",
        ai_predictions=[{"ticker": "700.HK", "predicted_change": "+4% to +7%"}],
        prices=[{"ticker": "700.hk", "price": 412, "change_1w_pct": 1.35}],
    )

    rows = runner._prediction_rows_from_state(state, primary_ticker="700.hk")

    assert len(rows) == 3
    assert [row["ticker"] for row in rows] == ["0700.HK", "0700.HK", "0700.HK"]
    assert [row["horizon_days"] for row in rows] == [5, 63, 252]
    assert [row["ai_direction"] for row in rows] == ["BUY", "HOLD", "BUY"]
    assert all(row["price_at_report"] == 412.0 for row in rows)
    assert all(row["change_1w_at_report"] == 1.35 for row in rows)

    short_row, medium_row, long_row = rows
    assert short_row["probability_up"] == 0.74
    assert short_row["expected_move_pct"] == 5.5
    assert short_row["stop_price"] == 390.0
    assert short_row["ai_predicted_change"] == "+4% to +7%"
    assert medium_row["probability_up"] is None
    assert medium_row["expected_move_pct"] is None
    assert medium_row["stop_price"] is None
    assert long_row["probability_up"] is None
    assert long_row["expected_move_pct"] is None
    assert long_row["stop_price"] is None


@pytest.mark.asyncio
async def test_maybe_autogenerate_verdict_canonicalizes_hkex_symbol(
    engine: AsyncEngine,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Test 5: Sibling run check & generate_verdict align on canonical 0700.HK for 700.hk input."""
    user_email = "runner-hkex@example.com"
    monkeypatch.setattr("app.db.engine.get_engine", lambda: engine)

    # Seed two canonical 0700.HK runs: run-1 completed, run-2 still running
    async with engine.begin() as conn:
        await signal_repo.create_run(
            conn,
            "run-hk-1",
            "0700.HK",
            "hk_tech",
            agent_id=1,
            agent_name="Supply Chain Analyst",
            user_email=user_email,
        )
        await signal_repo.create_run(
            conn,
            "run-hk-2",
            "0700.HK",
            "hk_tech",
            agent_id=2,
            agent_name="Value Analyst",
            user_email=user_email,
        )
        await conn.execute(
            text("UPDATE pipeline_runs SET status = 'completed' WHERE run_id = 'run-hk-1'")
        )
        await conn.execute(
            text("UPDATE pipeline_runs SET status = 'running' WHERE run_id = 'run-hk-2'")
        )

    latest_spy = AsyncMock(return_value=None)
    generate_spy = AsyncMock(return_value=None)
    monkeypatch.setattr(verdict_repo, "latest_for_ticker", latest_spy)
    monkeypatch.setattr(chief_strategist, "generate_verdict", generate_spy)

    # While canonical 0700.HK sibling run-hk-2 is still active, calling with 700.hk must wait.
    await runner._maybe_autogenerate_verdict("run-hk-1", "700.hk", user_email)
    assert generate_spy.await_count == 0
    assert latest_spy.await_count == 0

    # Once sibling run-hk-2 finishes, calling with 700.hk queries & generates for canonical 0700.HK.
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE pipeline_runs SET status = 'completed' WHERE run_id = 'run-hk-2'")
        )

    await runner._maybe_autogenerate_verdict("run-hk-1", "700.hk", user_email)

    latest_spy.assert_awaited_once()
    assert latest_spy.await_args.args[1] == "0700.HK"
    assert latest_spy.await_args.args[2] == user_email

    generate_spy.assert_awaited_once()
    assert generate_spy.await_args.args[1] == "0700.HK"
    assert generate_spy.await_args.args[2] == user_email
    assert generate_spy.await_args.kwargs == {"run_id": "run-hk-1", "persist": True}
