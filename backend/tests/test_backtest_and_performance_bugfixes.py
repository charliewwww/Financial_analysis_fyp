"""
Track B — P1/P2 Scoring, Excess-Return Sign, Portfolio Friction, Forecast MAE
& Backtest Harness unit tests.

Covers:
  1. `horizon.excess_strategy_return` short-side sign fix, flat/abstain exclusion,
     and non-finite/bool guards (plus end-to-end verification in `performance.summarize`).
  2. `horizon.effective_sample_size` & `performance.summarize` pooled-source
     detection vs independent weekly House calls.
  3. Equal-weighted date-bucketed `performance._equity_curve` with separate
     Long/Short vs Long-Only curves, realistic 15 bps (US) / 40 bps (HKEX)
     frictions (including AVOID on L/S and 0 bps cash on Long-Only), honest
     calendar-span Sharpe annualization (no fake sqrt(52) on single-day clusters),
     profit_factor, payoff_ratio, and avg_cost_bps.
  4. `horizon.brier_skill_score`, `p_value_vs_always_up`, `performance.build_performance`
     House momentum baseline inheritance from same-day predictions, and
     `predictions.get_accuracy_stats` true forecast MAE vs legacy fallback.
  5. `evals/run_backtest.py` unified `horizon.is_correct` grading, intent-to-treat
     completion & zero silent error censoring, US/HKEX friction-adjusted net excess
     return, `anonymize_pit_snapshot` scrubbing/rescaling, `compute_prompt_hash`
     determinism, and pretraining knowledge-cutoff caveat + provenance in reports.
"""

from __future__ import annotations

import copy
import json
import math
import sys
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock, patch

import numpy as np
import pandas as pd
import pytest
from sqlalchemy import insert

from app.db.repositories import predictions as pred_repo
from app.db.tables import chief_verdicts, predictions, signal_cards
from app.services import horizon, performance

_REPO_ROOT = Path(__file__).resolve().parents[2]
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))


def _assert_all_floats_finite(obj: Any, path: str = "root") -> None:
    if isinstance(obj, bool) or obj is None:
        return
    if isinstance(obj, float):
        assert math.isfinite(obj), f"Non-finite float at {path}: {obj!r}"
        return
    if isinstance(obj, dict):
        for k, v in obj.items():
            _assert_all_floats_finite(v, f"{path}.{k}")
        return
    if isinstance(obj, (list, tuple)):
        for idx, item in enumerate(obj):
            _assert_all_floats_finite(item, f"{path}[{idx}]")


# ── Test 1: Short-side excess return sign math & guards ───────────


def test_excess_strategy_return_short_side_sign_and_guards() -> None:
    """Short-side excess return is -(delta - bench) = bench - delta; flat/abstain/corrupt -> None."""
    # P1 bug case: stock falls -3% while benchmark falls -4% -> stock outperformed by +1%
    # so short excess alpha MUST be -1.0%, NOT +7.0%!
    assert horizon.excess_strategy_return("SELL", -3.0, -4.0) == -1.0
    assert horizon.excess_strategy_return("BEARISH", -3.0, -4.0) == -1.0
    assert horizon.excess_strategy_return("SHORT", -3.0, -4.0) == -1.0
    assert horizon.excess_strategy_return("AVOID", -3.0, -4.0) == -1.0

    # Stock falls -2% while benchmark rises +0.5% -> short excess alpha = +2.5%
    assert horizon.excess_strategy_return("SELL", -2.0, 0.5) == 2.5
    assert horizon.excess_strategy_return("AVOID", 2.0, 4.0) == 2.0

    # Long calls: +(delta - bench)
    assert horizon.excess_strategy_return("BUY", 4.0, 1.0) == 3.0
    assert horizon.excess_strategy_return("BULLISH", -1.0, -3.0) == 2.0
    assert horizon.excess_strategy_return("LONG", 2.5, 2.5) == 0.0

    # Flat (HOLD/NEUTRAL), abstention (NO_EDGE/ABSTAIN), and unknown must return None
    for passive in ("HOLD", "NEUTRAL", "NO_EDGE", "ABSTAIN", "INSUFFICIENT", "", None, "UNKNOWN"):
        assert horizon.excess_strategy_return(passive, 1.0, 3.0) is None

    # Non-finite and bool inputs guarded safely
    for bad in (float("nan"), float("inf"), float("-inf"), True, False):
        assert horizon.excess_strategy_return("BUY", bad, 1.0) is None  # type: ignore[arg-type]
        assert horizon.excess_strategy_return("SELL", -2.0, bad) is None  # type: ignore[arg-type]

    # End-to-end check inside performance.summarize: HOLD must NOT inject -bench into avg_excess_followed_pct
    calls = [
        {
            "id": 1,
            "source": "house",
            "ticker": "NVDA",
            "direction": "SELL",
            "change_pct": -3.0,
            "benchmark_return": -4.0,
            "correct": True,
            "created_at": "2026-12-01T10:00:00Z",
            "market": "us",
        },
        {
            "id": 2,
            "source": "house",
            "ticker": "MSFT",
            "direction": "HOLD",
            "change_pct": 0.5,
            "benchmark_return": 3.0,
            "correct": True,
            "created_at": "2026-12-08T10:00:00Z",
            "market": "us",
        },
    ]
    report = performance.summarize(calls)
    _assert_all_floats_finite(report)
    # Only the active SELL call contributes (-1.0%), HOLD does not inject -3.0%
    assert report["avg_excess_followed_pct"] == -1.0
    assert report["baselines"]["benchmark_avg_pct"] == -0.5


# ── Test 2: Effective sample size & pooled-source detection ───────


def test_effective_sample_size_and_pooled_source_detection() -> None:
    """6 stocks x 5 pooled rows on same date warns & shrinks effective_n; 35 weekly House calls pass."""
    tickers = ["NVDA", "MSFT", "TSLA", "LLY", "0700.HK", "9988.HK"]
    sources = [
        ("analyst", "Supply Chain Analyst"),
        ("analyst", "Value Analyst"),
        ("analyst", "Momentum Analyst"),
        ("analyst", "Risk Analyst"),
        ("house", "House"),
    ]
    pooled_calls: list[dict[str, Any]] = []
    cid = 1
    for tk in tickers:
        for src, agent_name in sources:
            pooled_calls.append({
                "id": cid,
                "source": src,
                "ticker": tk,
                "agent_name": agent_name,
                "direction": "BUY" if src == "house" else "BULLISH",
                "change_pct": 2.5,
                "correct": True,
                "created_at": "2026-12-01T10:00:00Z",
                "market": horizon.market_of(tk),
            })
            cid += 1

    assert len(pooled_calls) == 30
    eff_pooled = horizon.effective_sample_size(pooled_calls)
    # M_t = 6 on 1 date -> 6 / (1 + 5 * 0.10) = 4.0
    assert eff_pooled["pooled_sources_warning"] is True
    assert eff_pooled["distinct_dates"] == 1
    assert eff_pooled["distinct_tickers"] == 6
    assert eff_pooled["unique_ticker_dates"] == 6
    assert eff_pooled["effective_n"] == 4.0
    assert eff_pooled["effective_n"] < 10.0

    pooled_summary = performance.summarize(pooled_calls)
    _assert_all_floats_finite(pooled_summary)
    assert pooled_summary["counts"]["scored"] == 30
    assert pooled_summary["pooled_sources_warning"] is True
    assert pooled_summary["effective_n"] == 4.0
    assert pooled_summary["distinct_decision_dates"] == 1
    assert pooled_summary["statistically_powered"] is False
    # P1-1: 30/30 hits has p < 1e-8, but pooled duplicates MUST NEVER claim significance!
    assert pooled_summary["p_value_vs_coin"] is not None and pooled_summary["p_value_vs_coin"] < 0.05
    assert pooled_summary["significant"] is False
    assert any(
        "Sample pools multiple analysts/sources on the same ticker and date" in a
        for a in pooled_summary["alerts"]
    )

    # 35 independent weekly House calls (1 per week across 35 distinct dates)
    start = datetime(2026, 1, 5, 10, 0, tzinfo=timezone.utc)
    weekly_calls: list[dict[str, Any]] = []
    for idx in range(35):
        dt = start + timedelta(days=7 * idx)
        tk = tickers[idx % len(tickers)]
        chg = 3.0 if idx % 3 != 0 else -1.5
        weekly_calls.append({
            "id": 1000 + idx,
            "source": "house",
            "ticker": tk,
            "agent_name": "House",
            "direction": "BUY",
            "change_pct": chg,
            "correct": chg > 0,
            "created_at": dt.isoformat(),
            "market": horizon.market_of(tk),
        })

    eff_weekly = horizon.effective_sample_size(weekly_calls)
    assert eff_weekly["pooled_sources_warning"] is False
    assert eff_weekly["distinct_dates"] == 35
    assert eff_weekly["unique_ticker_dates"] == 35
    assert eff_weekly["effective_n"] == 35.0

    weekly_summary = performance.summarize(weekly_calls)
    _assert_all_floats_finite(weekly_summary)
    assert weekly_summary["pooled_sources_warning"] is False
    assert weekly_summary["effective_n"] == 35.0
    assert weekly_summary["distinct_decision_dates"] == 35
    assert weekly_summary["statistically_powered"] is True
    assert not any(
        "Sample pools multiple analysts/sources" in a
        for a in weekly_summary["alerts"]
    )

    # Powered cohort with p < 0.05 (30/35 wins) IS statistically significant
    strong_weekly = [
        {**c, "change_pct": 3.0 if idx < 30 else -1.5, "correct": idx < 30}
        for idx, c in enumerate(weekly_calls)
    ]
    strong_summary = performance.summarize(strong_weekly)
    assert strong_summary["statistically_powered"] is True
    assert strong_summary["p_value_vs_coin"] < 0.05
    assert strong_summary["significant"] is True


# ── Test 3: Equal-weighted date-bucketed equity curve & frictions ─


def test_equity_curve_equal_weighted_date_buckets_frictions_and_honest_sharpe() -> None:
    """Same-day calls equal-weight into 1 bucket, apply 15/40 bps frictions, separate L/S vs L/O, no fake Sharpe."""
    assert horizon.US_ROUND_TRIP_COST_BPS == 15.0
    assert horizon.HKEX_ROUND_TRIP_COST_BPS == 40.0
    assert horizon.round_trip_cost_bps("us") == 15.0
    assert horizon.round_trip_cost_bps("HK") == 40.0
    assert horizon.round_trip_cost_bps(None) == 15.0

    # Part A: Single-day cluster of 20 House calls (10 US BUY +5%, 10 HK AVOID -5%)
    same_day_calls: list[dict[str, Any]] = []
    for i in range(10):
        same_day_calls.append({
            "id": i + 1,
            "source": "house",
            "ticker": f"US{i}",
            "direction": "BUY",
            "change_pct": 5.0,
            "correct": True,
            "created_at": "2026-12-01T09:30:00Z",
            "market": "us",
        })
        same_day_calls.append({
            "id": i + 101,
            "source": "house",
            "ticker": f"070{i}.HK",
            "direction": "AVOID",
            "change_pct": -5.0,
            "correct": True,
            "created_at": "2026-12-01T14:00:00Z",
            "market": "hk",
        })

    single_day = performance.summarize(same_day_calls)
    _assert_all_floats_finite(single_day)
    # 20 trades collapse into ONE equal-weighted rebalance bucket (start + 2026-12-01)
    assert len(single_day["equity_curve"]) == 2
    assert len(single_day["long_only_equity_curve"]) == 2
    assert single_day["sharpe"] is None
    assert single_day["long_only_sharpe"] is None
    assert single_day["turnover"] == 20
    assert single_day["avg_cost_bps"] == 27.5

    # L/S net bucket return = mean(10 * (0.05 - 0.0015), 10 * (0.05 - 0.0040)) = 0.04725
    assert single_day["equity_curve"][-1]["equity"] == round(1.0 + 0.04725, 4)
    # Long-Only net bucket return = mean(10 * (0.05 - 0.0015), 10 * 0.0) = 0.02425 (AVOID sits in 0-bps cash)
    assert single_day["long_only_equity_curve"][-1]["equity"] == round(1.0 + 0.02425, 4)

    # Part B: Multi-week House series with both wins and losses across US & HKEX
    multi_week = [
        # Week 1: US BUY +4.0% -> net +0.0385 (L/S and L/O)
        {
            "id": 1, "source": "house", "ticker": "NVDA", "direction": "BUY",
            "change_pct": 4.0, "correct": True, "created_at": "2026-11-02T10:00:00Z", "market": "us",
        },
        # Week 2: HK AVOID +2.0% (wrong short) -> L/S net -0.02 - 0.0040 = -0.0240; L/O cash = 0.0
        {
            "id": 2, "source": "house", "ticker": "0700.HK", "direction": "AVOID",
            "change_pct": 2.0, "correct": False, "created_at": "2026-11-09T10:00:00Z", "market": "hk",
        },
        # Week 3: US BUY -3.0% -> net -0.0315 (L/S and L/O)
        {
            "id": 3, "source": "house", "ticker": "MSFT", "direction": "BUY",
            "change_pct": -3.0, "correct": False, "created_at": "2026-11-16T10:00:00Z", "market": "us",
        },
        # Week 4: HK SELL -6.0% -> L/S net +0.06 - 0.0040 = +0.0560; L/O cash = 0.0
        {
            "id": 4, "source": "house", "ticker": "9988.HK", "direction": "SELL",
            "change_pct": -6.0, "correct": True, "created_at": "2026-11-23T10:00:00Z", "market": "hk",
        },
    ]
    mw_report = performance.summarize(multi_week)
    _assert_all_floats_finite(mw_report)
    assert len(mw_report["equity_curve"]) == 5
    assert mw_report["sharpe"] is not None and math.isfinite(mw_report["sharpe"])
    assert mw_report["long_only_sharpe"] is not None and math.isfinite(mw_report["long_only_sharpe"])
    # L/O avoided the HK AVOID loss in Week 2 so L/O max drawdown is strictly smaller than L/S drawdown
    assert mw_report["long_only_max_drawdown_pct"] < mw_report["max_drawdown_pct"]
    # Exact profit_factor & payoff_ratio across net L/S trades:
    # wins = [0.0385, 0.0560] -> sum 0.0945; losses = [-0.0240, -0.0315] -> abs sum 0.0555
    expected_pf = round(0.0945 / 0.0555, 4)
    assert mw_report["profit_factor"] == expected_pf
    assert mw_report["payoff_ratio"] == expected_pf  # 2 wins, 2 losses -> same ratio
    assert mw_report["avg_cost_bps"] == 27.5


# ── Test 4: BSS, p_vs_always_up, House momentum, and true MAE ─────


@pytest.mark.asyncio
async def test_brier_skill_score_p_vs_always_up_house_momentum_and_true_forecast_mae(db) -> None:
    """Verify BSS, p_value_vs_always_up, build_performance House momentum inheritance, and true forecast MAE."""
    # 1. Brier Skill Score
    assert horizon.brier_skill_score([]) is None
    assert horizon.brier_skill_score([(0.9, 1), (0.8, 1)]) is None  # zero outcome variance
    assert horizon.brier_skill_score([(1.0, 1), (0.0, 0)]) == 1.0
    assert horizon.brier_skill_score([(0.5, 1), (0.5, 0)]) == 0.0
    assert horizon.brier_skill_score([(0.8, 1), (0.2, 0)]) == 0.84

    # 2. p_value_vs_always_up in summarize()
    mixed_calls = [
        {
            "id": 1, "source": "house", "ticker": "NVDA", "direction": "BUY",
            "change_pct": 3.0, "probability_up": 0.8, "correct": True,
            "created_at": "2026-12-01T10:00:00Z", "market": "us",
        },
        {
            "id": 2, "source": "house", "ticker": "MSFT", "direction": "SELL",
            "change_pct": -2.0, "probability_up": 0.2, "correct": True,
            "created_at": "2026-12-08T10:00:00Z", "market": "us",
        },
    ]
    mixed_summary = performance.summarize(mixed_calls)
    assert mixed_summary["brier_skill_score"] == 0.84
    assert mixed_summary["baselines"]["always_up"] == 0.5
    assert mixed_summary["p_value_vs_always_up"] == round(horizon.binomial_p_value(2, 2, p0=0.5), 4)

    # 3. build_performance House momentum baseline inheritance from same-day predictions
    day1 = datetime(2026, 12, 1, 10, 0, tzinfo=timezone.utc)
    day2 = datetime(2026, 12, 8, 10, 0, tzinfo=timezone.utc)

    card1 = (
        await db.execute(
            insert(signal_cards)
            .values(
                ticker="NVDA", signal="BULLISH", conviction=4,
                created_at=day1, status="active", user_email="desk@example.com",
            )
            .returning(signal_cards.c.id)
        )
    ).scalar_one()
    card2 = (
        await db.execute(
            insert(signal_cards)
            .values(
                ticker="0700.HK", signal="BEARISH", conviction=4,
                created_at=day2, status="active", user_email="desk@example.com",
            )
            .returning(signal_cards.c.id)
        )
    ).scalar_one()

    # Predictions with change_1w_at_report + numeric expected_move_pct
    await db.execute(
        insert(predictions).values([
            {
                "signal_card_id": card1,
                "ticker": "NVDA",
                "price_at_report": 100.0,
                "change_1w_at_report": 3.5,  # positive prior momentum -> actual +6.0% -> momentum HIT
                "price_1w_later": 106.0,
                "actual_change_1w": 6.0,
                "expected_move_pct": 4.0,  # |6.0 - 4.0| = 2.0
                "prediction_correct": True,
                "ai_direction": "BULLISH",
                "horizon_days": 5,
                "user_email": "desk@example.com",
            },
            {
                "signal_card_id": card2,
                "ticker": "0700.HK",
                "price_at_report": 400.0,
                "change_1w_at_report": 2.0,  # positive prior momentum -> actual -3.0% -> momentum MISS
                "price_1w_later": 388.0,
                "actual_change_1w": -3.0,
                "expected_move_pct": -1.0,  # |-3.0 - (-1.0)| = 2.0
                "prediction_correct": True,
                "ai_direction": "BEARISH",
                "horizon_days": 5,
                "user_email": "desk@example.com",
            },
        ])
    )
    await db.execute(
        insert(chief_verdicts).values([
            {
                "ticker": "NVDA",
                "user_email": "desk@example.com",
                "action": "BUY",
                "conviction": 4,
                "actual_change_1w": 6.0,
                "verdict_correct": True,
                "horizon_days": 5,
                "created_at": datetime(2026, 12, 1, 14, 0, tzinfo=timezone.utc),
            },
            {
                "ticker": "0700.HK",
                "user_email": "desk@example.com",
                "action": "SELL",
                "conviction": 4,
                "actual_change_1w": -3.0,
                "verdict_correct": True,
                "horizon_days": 5,
                "created_at": datetime(2026, 12, 8, 14, 0, tzinfo=timezone.utc),
            },
        ])
    )

    house_perf = await performance.build_performance(
        db, user_email="desk@example.com", source="house"
    )
    _assert_all_floats_finite(house_perf)
    assert house_perf["counts"]["scored"] == 2
    # 1 momentum hit (NVDA +3.5 -> +6.0), 1 momentum miss (0700.HK +2.0 -> -3.0) => 0.5
    assert house_perf["baselines"]["momentum"] == 0.5

    # 4. predictions.get_accuracy_stats true forecast MAE vs legacy fallback
    mae_stats = await pred_repo.get_accuracy_stats(db, user_email="desk@example.com")
    # True MAE = avg(|6.0 - 4.0|, |-3.0 - (-1.0)|) = 2.0 (NOT legacy avg(6.0, 3.0) = 4.5!)
    assert mae_stats.avg_absolute_error_pct == 2.0

    # Separate user with legacy rows (expected_move_pct IS NULL) falls back cleanly to AVG(|actual_change_1w|)
    legacy_card = (
        await db.execute(
            insert(signal_cards)
            .values(
                ticker="AAPL", signal="BULLISH", conviction=3,
                created_at=day1, status="active", user_email="legacy@example.com",
            )
            .returning(signal_cards.c.id)
        )
    ).scalar_one()
    await db.execute(
        insert(predictions).values([
            {
                "signal_card_id": legacy_card,
                "ticker": "AAPL",
                "price_at_report": 200.0,
                "price_1w_later": 210.0,
                "actual_change_1w": 5.0,
                "expected_move_pct": None,
                "prediction_correct": True,
                "ai_direction": "BULLISH",
                "user_email": "legacy@example.com",
            },
            {
                "signal_card_id": legacy_card,
                "ticker": "AAPL",
                "price_at_report": 200.0,
                "price_1w_later": 194.0,
                "actual_change_1w": -3.0,
                "expected_move_pct": None,
                "prediction_correct": False,
                "ai_direction": "BULLISH",
                "user_email": "legacy@example.com",
            },
        ])
    )
    legacy_stats = await pred_repo.get_accuracy_stats(db, user_email="legacy@example.com")
    assert legacy_stats.avg_absolute_error_pct == 4.0


# ── Test 5: Backtest harness grading, ITT rigor, blinding & hash ──


def test_run_backtest_unified_grading_itt_rigor_anonymization_and_provenance(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Verify unified horizon.is_correct grading, ITT completion/censoring, net excess, anonymize, and report banner."""
    from evals import run_backtest as rb

    # 1. Unified grading fixes the P1 contradiction (+0.8% inside 2.0% band is HIT for BULLISH, not miss!)
    assert rb.grade_prediction(
        "BULLISH", {"change_pct": 0.8, "neutral_band_pct": 2.0, "actual_direction": "NEUTRAL"}
    ) is True
    assert rb.grade_prediction(
        "NEUTRAL", {"change_pct": 1.5, "neutral_band_pct": 2.0, "actual_direction": "NEUTRAL"}
    ) is True
    assert rb.grade_prediction(
        "NO_EDGE", {"change_pct": 4.2, "neutral_band_pct": 2.0, "actual_direction": "BULLISH"}
    ) is None

    # 2. Intent-to-treat rigor & zero silent error censoring + US/HKEX frictions
    test_models = [{"id": "test-model", "label": "Test Model"}]
    cells = [
        # US BUY: +4.0% vs SPY +1.0% -> gross excess +3.0%, net = 3.0 - 0.15 = +2.85% (HIT)
        {
            "model": "test-model", "model_label": "Test Model",
            "ticker": "NVDA", "company": "NVIDIA", "sector": "AI",
            "market": "us", "cutoff": "2026-06-11",
            "predicted_direction": "BUY", "probability_up": 0.80, "expected_move_pct": 3.5,
            "validation_status": "PASSED",
            "actual": {"change_pct": 4.0, "neutral_band_pct": 2.0, "actual_direction": "BULLISH", "benchmark_return_pct": 1.0},
            "hit": True,
        },
        # HK SELL: -2.0% vs ^HSI +0.5% -> gross excess +2.5%, net = 2.5 - 0.40 = +2.10% (HIT)
        {
            "model": "test-model", "model_label": "Test Model",
            "ticker": "0700.HK", "company": "Tencent", "sector": "Internet",
            "market": "hk", "cutoff": "2026-06-18",
            "predicted_direction": "SELL", "probability_up": 0.20, "expected_move_pct": -2.5,
            "validation_status": "PASSED",
            "actual": {"change_pct": -2.0, "neutral_band_pct": 2.0, "actual_direction": "BEARISH", "benchmark_return_pct": 0.5},
            "hit": True,
        },
        # Unparsed completed cell (missing predicted_direction)
        {
            "model": "test-model", "model_label": "Test Model",
            "ticker": "MSFT", "company": "Microsoft", "sector": "Cloud",
            "market": "us", "cutoff": "2026-06-25",
            "predicted_direction": None,
            "validation_status": "FAILED",
            "actual": {"change_pct": 1.0, "neutral_band_pct": 2.0, "actual_direction": "NEUTRAL", "benchmark_return_pct": 0.2},
            "hit": None,
        },
        # Failed/errored cell (must NOT be silently censored!)
        {
            "model": "test-model", "model_label": "Test Model",
            "ticker": "TSLA", "company": "Tesla", "sector": "EV",
            "market": "us", "cutoff": "2026-06-25",
            "error": "pipeline: timeout",
        },
    ]

    rigor = rb.summarize_statistical_rigor(cells, models=test_models)
    overall = rigor["overall"]
    assert overall["attempted"] == 4
    assert overall["completed"] == 3
    assert overall["failed"] == 1
    assert overall["unparsed"] == 1
    assert overall["completion_rate"] == 0.75
    assert overall["graded"] == 2
    assert overall["hits"] == 2
    assert overall["hit_rate"] == 1.0
    # Intent-to-treat penalizes failed & unparsed cells: 2 / 4 = 0.5
    assert overall["intent_to_treat_hit_rate"] == 0.5
    assert overall["effective_n"] == 2.0
    assert overall["p_value_vs_always_up"] == round(horizon.binomial_p_value(2, 2, p0=0.5), 4)
    assert overall["brier_skill_score"] == 0.84
    # Net excess = avg(2.85, 2.10) = 2.475
    assert overall["net_avg_excess_return_pct"] == 2.475

    # 3. anonymize_pit_snapshot scrubbing, determinism, date shift, price rescale, % preservation
    original_snapshot = {
        "prices": [
            {
                "ticker": "NVDA",
                "name": "NVIDIA Corporation",
                "price": 141.20,
                "prev_close": 135.64,
                "change_1d_pct": 4.10,
                "change_1w_pct": 6.25,
                "week_52_high": 152.89,
                "as_of": "2026-06-18",
            }
        ],
        "technicals": [
            {
                "ticker": "NVDA",
                "close": 141.20,
                "sma_20": 134.50,
                "rsi_14": 63.4,
                "volume_ratio": 1.28,
                "distance_from_sma20_pct": 4.98,
            }
        ],
        "news": [
            {
                "title": "NVIDIA (NVDA) surges +4.1% after Jensen Huang commentary on 2026-06-18",
                "source": "Reuters",
                "link": "https://reuters.com/nvidia-2026-06-18",
                "published": "2026-06-18",
                "summary": "NVIDIA traded at $141.20 on 2026-06-18 with Q2 2026 growth of +12.5%.",
            }
        ],
        "filings": [],
        "macro": {},
    }
    snapshot_before = copy.deepcopy(original_snapshot)

    anon_1 = rb.anonymize_pit_snapshot(original_snapshot, "NVDA", "NVIDIA", "2026-06-18")
    anon_2 = rb.anonymize_pit_snapshot(original_snapshot, "NVDA", "NVIDIA", "2026-06-18")
    assert original_snapshot == snapshot_before  # pure, zero mutation
    assert anon_1 == anon_2  # deterministic

    serialized = json.dumps(anon_1)
    assert "NVDA" not in serialized
    assert "NVIDIA" not in serialized
    assert "2026-06-18" not in serialized
    assert "2026" not in serialized
    assert "reuters.com" not in serialized
    assert "Jensen Huang" not in serialized
    assert "ASSET_01" in serialized
    assert "2036-06-18" in serialized

    scale = anon_1["_anonymization"]["price_scale"]
    assert scale != 1.0 and 1.35 <= scale <= 3.80
    assert anon_1["prices"][0]["ticker"] == "ASSET_01"
    assert anon_1["prices"][0]["price"] == round(141.20 * scale, 4)
    assert anon_1["technicals"][0]["sma_20"] == round(134.50 * scale, 4)
    # Percentage changes & dimensionless oscillators MUST remain untouched
    assert anon_1["prices"][0]["change_1d_pct"] == 4.10
    assert anon_1["prices"][0]["change_1w_pct"] == 6.25
    assert anon_1["technicals"][0]["rsi_14"] == 63.4
    assert anon_1["technicals"][0]["volume_ratio"] == 1.28
    assert anon_1["technicals"][0]["distance_from_sma20_pct"] == 4.98
    assert "+4.1%" in anon_1["news"][0]["title"]
    assert "+12.5%" in anon_1["news"][0]["summary"]
    assert anon_1["news"][0]["link"] == ""

    # 4. compute_prompt_hash determinism
    h1 = horizon.compute_prompt_hash(["sys-v1", "user-v1"])
    h2 = horizon.compute_prompt_hash(["sys-v1", "user-v1"])
    h3 = horizon.compute_prompt_hash(["sys-v1", "user-v2"])
    assert len(h1) == 16
    assert h1 == h2
    assert h1 != h3

    # 5. write_report emits LLM Pretraining Knowledge-Cutoff Caveat Banner & full provenance
    monkeypatch.setattr(rb, "OUT_DIR", tmp_path)
    prov = {
        "git_sha": "abc123def456",
        "prompt_sha256": h1,
        "temperature": 0.0,
        "mode": "full-desk",
        "execution": "next_open",
        "anonymize": True,
    }
    report_path = rb.write_report(cells, [], "unit_test", models=test_models, provenance=prov)
    report_md = report_path.read_text(encoding="utf-8")
    assert "LLM Pretraining Knowledge-Cutoff Caveat" in report_md
    assert "git_sha=abc123def456" in report_md
    assert f"prompt_sha256={h1}" in report_md
    assert "mode=full-desk" in report_md
    assert "execution=next_open" in report_md
    assert "temperature=0.0" in report_md
    assert "anonymize=True" in report_md
    assert "Grading legend:" in report_md
    assert "horizon.is_correct" in report_md
    assert "Actual next-wk" in report_md


# ── Test 6: P2 fixes — _equity_curve undated buckets & PIT intraday/precision ─


def test_equity_curve_undated_buckets_do_not_inflate_periods_per_year() -> None:
    """Undated buckets mixed into a dated span must not inflate Sharpe annualization."""
    # 2 dated buckets spanning 28 days -> (2 - 1) * 365.25 / 28 = 13.0446 periods/yr
    # plus 8 undated buckets (if naively counted against 28d span, would cap at 52.0!)
    calls = [
        {
            "id": 1, "source": "house", "ticker": "NVDA", "direction": "BUY",
            "change_pct": 4.0, "correct": True, "created_at": "2026-11-01T10:00:00Z", "market": "us",
        },
        {
            "id": 2, "source": "house", "ticker": "MSFT", "direction": "BUY",
            "change_pct": 2.0, "correct": True, "created_at": "2026-11-29T10:00:00Z", "market": "us",
        },
    ]
    for i in range(8):
        calls.append({
            "id": 10 + i, "source": "house", "ticker": "AAPL", "direction": "BUY",
            "change_pct": 3.0 if i % 2 == 0 else 1.0,
            "correct": True, "created_at": "", "market": "us",
        })

    curve = performance._equity_curve(calls)
    expected_returns = [
        0.04 - 0.0015,
        0.02 - 0.0015,
        *[(0.03 if i % 2 == 0 else 0.01) - 0.0015 for i in range(8)],
    ]
    expected_ppy = (2 - 1) * 365.25 / 28.0
    expected_sharpe = performance._calc_sharpe(expected_returns, expected_ppy)
    inflated_sharpe = performance._calc_sharpe(expected_returns, 52.0)

    assert curve["sharpe"] == expected_sharpe
    assert curve["sharpe"] < inflated_sharpe


def test_pit_intraday_cutoff_rejects_same_day_date_only_and_forward_return_4dp() -> None:
    """Intraday cutoff fails closed on same-day date-only news; forward_return keeps 4dp precision."""
    from evals.point_in_time import forward_return, news_as_of
    from evals import run_backtest as rb

    docs = [
        "PRIOR_DAY_DATE_ONLY\nSafe prior day headline",
        "SAME_DAY_BEFORE_CUTOFF\nSafe intraday morning headline",
        "SAME_DAY_DATE_ONLY_CANARY\nUnknown intraday time — could be post-close!",
        "SAME_DAY_AFTER_CUTOFF\nPost-cutoff intraday headline",
    ]
    metas = [
        {"published": "2026-06-10", "source": "Reuters", "link": "https://ex/1"},
        {"published": "2026-06-11T11:30:00Z", "source": "Bloomberg", "link": "https://ex/2"},
        {"published": "2026-06-11", "source": "FT", "link": "https://ex/3"},
        {"published": "2026-06-11T16:30:00Z", "source": "WSJ", "link": "https://ex/4"},
    ]
    fake_col = MagicMock()
    fake_col.count.return_value = 4
    fake_col.query.return_value = {"documents": [docs], "metadatas": [metas]}
    sector = {"name": "AI", "tickers": ["NVDA"], "keywords": ["NVDA"]}

    with patch("vectordb.chroma_store._get_collection", return_value=fake_col):
        intraday = news_as_of(sector, "2026-06-11T14:00:00Z", lookback_days=14)
        date_only = news_as_of(sector, "2026-06-11", lookback_days=14)

    intraday_titles = {a["title"] for a in intraday}
    assert intraday_titles == {"PRIOR_DAY_DATE_ONLY", "SAME_DAY_BEFORE_CUTOFF"}
    assert "SAME_DAY_DATE_ONLY_CANARY" not in intraday_titles
    assert "SAME_DAY_AFTER_CUTOFF" not in intraday_titles

    # Date-only cutoff still includes date-only same-day articles
    assert "SAME_DAY_DATE_ONLY_CANARY" in {a["title"] for a in date_only}

    # forward_return preserves 4dp precision so +0.004% does NOT round to 0.0 and fail BULLISH
    pre_dates = pd.bdate_range(end="2026-06-12", periods=25)
    post_dates = pd.bdate_range(start="2026-06-15", periods=6)
    all_dates = pre_dates.append(post_dates)
    opens = np.full(len(all_dates), 100.0)
    opens[25] = 100.0
    opens[30] = 100.004  # +0.004% move -> round(..., 2) would wrongly yield 0.0!
    stock_df = pd.DataFrame(
        {"Open": opens, "Close": opens, "High": opens + 0.5, "Low": opens - 0.5},
        index=all_dates,
    )
    spy_opens = np.full(len(all_dates), 500.0)
    spy_df = pd.DataFrame(
        {"Open": spy_opens, "Close": spy_opens, "High": spy_opens + 1, "Low": spy_opens - 1},
        index=all_dates,
    )

    def _fake_yf(symbol: str):
        m = MagicMock()
        m.history.return_value = spy_df.copy() if symbol == "SPY" else stock_df.copy()
        return m

    with patch("yfinance.Ticker", side_effect=_fake_yf):
        fwd = forward_return("NVDA", "2026-06-12", trading_days=5)

    assert fwd is not None
    assert fwd["change_pct"] == 0.004
    assert rb.grade_prediction("BULLISH", fwd) is True
    assert rb.grade_prediction("BEARISH", fwd) is False


# ── Test 7: P0-2 Airtight HKEX anonymization with real technical_analysis keys ─


def test_anonymize_pit_snapshot_real_technicals_keys_and_hkex_cjk_blinding() -> None:
    """Real compute_technicals() keys all scale consistently; HKEX CJK, HKD, and ^HSI vanish."""
    from evals import run_backtest as rb

    assert rb._resolve_company_name("0700.HK") == "Tencent"
    assert rb._resolve_company_name("NVDA") == "NVIDIA"

    real_snapshot = {
        "prices": [
            {
                "ticker": "0700.HK",
                "name": "Tencent (騰訊)",
                "price": 400.0,
                "change_1w_pct": 3.25,
                "change_1m_pct": 7.50,
                "52w_high": 450.0,
                "52w_low": 295.0,
                "currency": "HKD",
                "summary": "Tencent (騰訊) 0700.HK traded in HKD on HKEX.",
                "error": None,
            }
        ],
        "technicals": [
            {
                "ticker": "0700.HK",
                "error": None,
                "period": "1y",
                "data_points": 250,
                "current_price": 400.0,
                "sma_20": 390.0,
                "sma_50": 375.0,
                "ema_12": 395.0,
                "ema_26": 385.0,
                "above_sma_20": True,
                "above_sma_50": True,
                "rsi_14": 62.4,
                "macd_line": 10.0,
                "macd_signal": 7.5,
                "macd_histogram": 2.5,
                "macd_bullish": True,
                "bb_upper": 420.0,
                "bb_middle": 390.0,
                "bb_lower": 360.0,
                "bb_position": 0.67,
                "volume_latest": 22_000_000,
                "volume_avg_20d": 18_000_000,
                "volume_ratio": 1.22,
                "volume_zscore": 1.15,
                "support_level": 372.0,
                "resistance_level": 418.0,
                "52w_high": 450.0,
                "52w_low": 295.0,
                "pct_from_52w_high": -11.1,
                "change_5d_pct": 3.25,
                "change_10d_pct": 4.80,
                "change_20d_pct": 7.50,
                "volatility_20d": 1.92,
                "atr_14": 11.4,
                "up_week_rate": 0.56,
                "typical_week_move_pct": 3.1,
                "benchmark": "^HSI",
                "excess_5d_pct": 1.45,
                "excess_21d_pct": 2.90,
                "excess_63d_pct": 5.40,
                "summary": "Tencent (騰訊) RSI=62.4 | MACD: BULLISH crossover | Outperformed ^HSI in HKD",
            }
        ],
        "news": [
            {
                "title": "Tencent (騰訊) 0700.HK rallies +3.25% in HKD vs ^HSI on 2026-06-11",
                "source": "AAStocks",
                "link": "https://aastocks.com/0700-hk-2026-06-11",
                "published": "2026-06-11",
                "summary": "騰訊 (700.HK) closed at HK$400.00 against ^HSI benchmark on 2026-06-11.",
            }
        ],
        "filings": [],
        "macro": {},
        "context": [],
    }

    # Even when CLI passes company="0700.HK", company_names_for("0700.HK") MUST scrub Tencent & 騰訊!
    blinded = rb.anonymize_pit_snapshot(real_snapshot, "0700.HK", "0700.HK", "2026-06-11")
    scale = blinded["_anonymization"]["price_scale"]
    assert 1.35 <= scale <= 3.80

    ta = blinded["technicals"][0]
    px = blinded["prices"][0]

    # ALL real price-level technical keys scale by the exact same factor
    scaled_keys = (
        ("current_price", 400.0),
        ("sma_20", 390.0),
        ("sma_50", 375.0),
        ("ema_12", 395.0),
        ("ema_26", 385.0),
        ("macd_line", 10.0),
        ("macd_signal", 7.5),
        ("macd_histogram", 2.5),
        ("bb_upper", 420.0),
        ("bb_middle", 390.0),
        ("bb_lower", 360.0),
        ("support_level", 372.0),
        ("resistance_level", 418.0),
        ("52w_high", 450.0),
        ("52w_low", 295.0),
        ("atr_14", 11.4),
    )
    for key, orig_val in scaled_keys:
        assert ta[key] == round(orig_val * scale, 4), f"{key} was not scaled consistently"

    # Relative ordering invariants preserved identically
    assert ta["support_level"] <= ta["current_price"] <= ta["resistance_level"]
    assert ta["macd_line"] > ta["macd_signal"]
    assert px["price"] == round(400.0 * scale, 4)

    # Dimensionless ratios & percent metrics stay completely unscaled
    assert ta["rsi_14"] == 62.4
    assert ta["bb_position"] == 0.67
    assert ta["volume_ratio"] == 1.22
    assert ta["volume_zscore"] == 1.15
    assert ta["pct_from_52w_high"] == -11.1
    assert ta["change_5d_pct"] == 3.25
    assert ta["volatility_20d"] == 1.92
    assert ta["up_week_rate"] == 0.56
    assert ta["typical_week_move_pct"] == 3.1
    assert ta["excess_5d_pct"] == 1.45

    # Market / currency identifiers neutralized
    assert ta["benchmark"] == "BENCH_01"
    assert px["currency"] == "CCY"

    # Zero identity leakage anywhere in the blinded payload
    payload_str = json.dumps(blinded, ensure_ascii=False)
    for forbidden in ("0700.HK", "700.HK", "Tencent", "騰訊", "HKD", "^HSI", "2026-06-11", "HK$"):
        assert forbidden not in payload_str, f"Leaked {forbidden!r} in blinded payload!"
    assert "ASSET_01" in payload_str
    assert "2036-06-11" in payload_str


# ── Test 8: P0-1, P0-2, P0-6 End-to-end mocked single-llm blinded + NO_EDGE ──


def test_run_single_llm_cell_anonymized_no_metadata_leak_and_no_edge_json(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """single-llm strips _anonymization metadata, honors temperature_override, and parses JSON NO_EDGE."""
    from evals import run_backtest as rb

    captured_prompts: list[dict[str, Any]] = []
    temp_calls: list[float | None] = []
    fwd_calls: list[tuple[str, str]] = []

    @contextmanager
    def _track_temp(t: float | None):
        temp_calls.append(t)
        yield

    fake_snapshot = {
        "prices": [{"ticker": "0700.HK", "name": "Tencent (騰訊)", "price": 400.0, "currency": "HKD"}],
        "technicals": [{"ticker": "0700.HK", "current_price": 400.0, "support_level": 370.0, "resistance_level": 415.0, "benchmark": "^HSI"}],
        "news": [{"title": "Tencent (騰訊) 0700.HK on 2026-06-11", "published": "2026-06-11", "summary": "HK$400.00 in HKD vs ^HSI", "link": "https://example.com/1"}],
        "filings": [],
        "macro": {},
        "context": [],
    }

    def _fake_call_llm(*, prompt: str, system_prompt: str = "", temperature: float = 0.3, **kwargs: Any) -> str:
        captured_prompts.append({"prompt": prompt, "system_prompt": system_prompt, "temperature": temperature})
        return (
            "Although there are some bullish technicals, mixed signals yield no clear edge.\n"
            '```json\n{"signal": "NO_EDGE", "probability_up": 0.5}\n```'
        )

    def _fake_forward_return(ticker: str, cutoff: str, **kwargs: Any) -> dict[str, Any]:
        fwd_calls.append((ticker, cutoff))
        return {
            "ticker": ticker,
            "as_of": cutoff,
            "entry_date": "2026-06-12",
            "settled_on": "2026-06-19",
            "change_pct": 4.25,
            "benchmark_ticker": "2800.HK",
            "benchmark_return_pct": 1.0,
            "excess_return_pct": 3.25,
            "actual_direction": "BULLISH",
            "neutral_band_pct": 2.0,
        }

    monkeypatch.setattr(rb, "temperature_override", _track_temp)
    monkeypatch.setattr(rb, "fetch_point_in_time", lambda tickers, sector, cutoff: copy.deepcopy(fake_snapshot))
    monkeypatch.setattr(rb, "call_llm", _fake_call_llm)
    monkeypatch.setattr(rb, "forward_return", _fake_forward_return)

    model = {"id": "mock-llm", "label": "Mock LLM", "key_env": "OLLAMA_API_KEY", "base": "http://localhost:11434/v1", "in": 0.0, "out": 0.0, "extra_body": None}
    rec = rb.run_single_llm_cell(
        model, "0700.HK", "Tencent (騰訊)", "Internet", "2026-06-11",
        temperature=0.0, anonymize=True,
    )

    assert "error" not in rec
    assert temp_calls == [0.0]
    assert len(captured_prompts) == 1
    sent_prompt = captured_prompts[0]["prompt"]
    assert captured_prompts[0]["temperature"] == 0.0

    # Zero metadata or real-identity leakage in the serialized prompt!
    for forbidden in (
        "_anonymization", "price_scale", "date_shift_years",
        "0700.HK", "Tencent", "騰訊", "2026-06-11", "HKD", "^HSI",
    ):
        assert forbidden not in sent_prompt, f"Leaked {forbidden!r} into single-llm prompt!"
    assert "ASSET_01" in sent_prompt
    assert "2036-06-11" in sent_prompt

    # P0-6: explicit JSON NO_EDGE MUST NOT be overridden by prose word "bullish"
    assert rec["predicted_direction"] == "NO_EDGE"
    assert rec["probability_up"] == 0.5
    assert rec["hit"] is None

    # Realized outcome graded against the REAL ticker & cutoff
    assert fwd_calls == [("0700.HK", "2026-06-11")]


# ── Test 9: P0-1, P0-2, P0-5, P1-5, P2 full-desk & single-analyst E2E ────────


def test_run_full_desk_and_single_analyst_anonymized_isolation_unparsed_and_bench_alignment(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verify full-desk + single-analyst anonymized args, chief_user blinding, unparsed votes, and benchmark alignment."""
    from evals import run_backtest as rb
    from models.state import PipelineState

    graph_calls: list[dict[str, Any]] = []
    chief_prompts: list[str] = []
    temp_calls: list[float | None] = []
    fwd_calls: list[tuple[str, str]] = []

    @contextmanager
    def _track_temp(t: float | None):
        temp_calls.append(t)
        yield

    def _fake_sector_graph(sector_id: str, sector: dict, **kwargs: Any) -> PipelineState:
        graph_calls.append({"sector_id": sector_id, "sector": copy.deepcopy(sector), **kwargs})
        st = PipelineState.from_sector(sector_id, sector)
        st.as_of_date = kwargs.get("as_of_date", "")
        st.analysis_text = (
            "ASSET_01 shows improving momentum as of 2036-06-11.\n"
            '```json\n{"signal": "BULLISH", "conviction": 4, "probability_up": 0.72, "expected_move_pct": 3.5}\n```'
        )
        st.ai_predictions = [{"ticker": "ASSET_01", "direction": "BULLISH", "reasoning": "ASSET_01 momentum"}]
        st.validation_status = "PASSED"
        st.confidence_score = 8
        return st

    def _fake_chief_llm(*, prompt: str, system_prompt: str = "", temperature: float = 0.3, **kwargs: Any) -> str:
        chief_prompts.append(prompt)
        return json.dumps({
            "action": "BUY",
            "conviction": 4,
            "probability_up": 0.74,
            "expected_move_pct": 3.2,
            "summary": "Desk consensus is bullish on ASSET_01.",
            "deciding_reason": "All four blinded specialists aligned.",
        })

    def _fake_forward_return(ticker: str, cutoff: str, **kwargs: Any) -> dict[str, Any]:
        fwd_calls.append((ticker, cutoff))
        return {
            "ticker": ticker,
            "as_of": cutoff,
            "entry_date": "2026-06-12",
            "settled_on": "2026-06-19",
            "change_pct": 3.1,
            "benchmark_ticker": "2800.HK",
            "benchmark_return_pct": 0.8,
            "excess_return_pct": 2.3,
            "actual_direction": "BULLISH",
            "neutral_band_pct": 2.0,
        }

    monkeypatch.setattr(rb, "JUDGE", None)
    monkeypatch.setattr(rb, "temperature_override", _track_temp)
    monkeypatch.setattr(rb, "_run_sector_graph", _fake_sector_graph)
    monkeypatch.setattr(rb, "call_llm", _fake_chief_llm)
    monkeypatch.setattr(rb, "forward_return", _fake_forward_return)

    model = {"id": "mock-llm", "label": "Mock LLM", "key_env": "OLLAMA_API_KEY", "base": "http://localhost:11434/v1", "in": 0.0, "out": 0.0, "extra_body": None}

    # 1) Full-desk anonymized with Chief Strategist LLM enabled
    desk_rec = rb.run_full_desk_cell(
        model, "0700.HK", "Tencent (騰訊)", "Internet", "2026-06-11",
        temperature=0.0, anonymize=True, chief_llm=True,
    )
    assert "error" not in desk_rec
    assert len(graph_calls) == 4
    for idx, call in enumerate(graph_calls, start=1):
        assert call["as_of_date"] == "2036-06-11"
        assert call["sector_id"] == f"asset_01_desk_{idx}"
        assert "0700" not in call["sector_id"].lower()
        assert call["sector"]["tickers"] == ["ASSET_01"]
        assert call["run_evals"] is False
        assert call["use_lessons"] is False
        assert call["temperature"] == 0.0

    assert len(chief_prompts) == 1
    assert "ASSET_01" in chief_prompts[0]
    assert "2036-06-11" in chief_prompts[0]
    for forbidden in ("0700.HK", "Tencent", "騰訊", "2026-06-11"):
        assert forbidden not in chief_prompts[0]
    assert desk_rec["predicted_direction"] == "BUY"
    assert desk_rec["hit"] is True
    assert fwd_calls == [("0700.HK", "2026-06-11")]

    # 2) Single-analyst anonymized
    graph_calls.clear()
    fwd_calls.clear()
    sa_rec = rb.run_single_analyst_cell(
        model, "0700.HK", "Tencent (騰訊)", "Internet", "2026-06-11",
        temperature=0.0, anonymize=True,
    )
    assert "error" not in sa_rec
    assert len(graph_calls) == 1
    sa_call = graph_calls[0]
    assert sa_call["as_of_date"] == "2036-06-11"
    assert sa_call["sector_id"] == "asset_01_bt"
    assert "0700" not in sa_call["sector_id"].lower()
    assert sa_call["run_evals"] is False
    assert sa_call["use_lessons"] is False
    assert sa_call["temperature"] == 0.0
    assert sa_rec["predicted_direction"] == "BULLISH"
    assert sa_rec["hit"] is True
    assert fwd_calls == [("0700.HK", "2026-06-11")]
    assert temp_calls == [0.0, 0.0]

    # 3) Full-desk with 0 parseable analyst votes records direction=None & returns NO_EDGE (not NEUTRAL)
    def _unparsed_graph(sector_id: str, sector: dict, **kwargs: Any) -> PipelineState:
        st = PipelineState.from_sector(sector_id, sector)
        st.analysis_text = "Malformed output without any decision block."
        st.ai_predictions = []
        return st

    monkeypatch.setattr(rb, "_run_sector_graph", _unparsed_graph)
    unparsed_rec = rb.run_full_desk_cell(
        model, "NVDA", "NVIDIA", "AI", "2026-06-11",
        temperature=0.0, anonymize=False, use_chief_llm=True,
    )
    assert unparsed_rec["unparsed_analyst_votes"] == 4
    assert all(v["direction"] is None and v["unparsed"] is True for v in unparsed_rec["analyst_votes"])
    assert unparsed_rec["predicted_direction"] == "NO_EDGE"
    assert unparsed_rec["hit"] is None

    # 4) P1-5: _fetch_realized_outcome rejects misaligned benchmark dates & recomputes excess when aligned
    rb._BENCH_FWD_CACHE.clear()

    def _aligned_fwd(ticker: str, cutoff: str, **kwargs: Any) -> dict[str, Any]:
        if ticker == "SPY":
            return {"entry_date": "2026-06-12", "settled_on": "2026-06-19", "change_pct": 1.1234}
        return {
            "ticker": ticker, "entry_date": "2026-06-12", "settled_on": "2026-06-19",
            "change_pct": 3.5000, "benchmark_return_pct": None, "excess_return_pct": None,
        }

    monkeypatch.setattr(rb, "forward_return", _aligned_fwd)
    aligned = rb._fetch_realized_outcome("NVDA", "2026-06-11")
    assert aligned is not None
    assert aligned["benchmark_ticker"] == "SPY"
    assert aligned["benchmark_return_pct"] == 1.1234
    assert aligned["excess_return_pct"] == round(3.5 - 1.1234, 4)

    rb._BENCH_FWD_CACHE.clear()

    def _misaligned_fwd(ticker: str, cutoff: str, **kwargs: Any) -> dict[str, Any]:
        if ticker == "SPY":
            return {"entry_date": "2026-06-12", "settled_on": "2026-06-22", "change_pct": 1.5}
        return {
            "ticker": ticker, "entry_date": "2026-06-12", "settled_on": "2026-06-19",
            "change_pct": 3.5, "benchmark_return_pct": None, "excess_return_pct": None,
        }

    monkeypatch.setattr(rb, "forward_return", _misaligned_fwd)
    misaligned = rb._fetch_realized_outcome("NVDA", "2026-06-11")
    assert misaligned is not None
    assert misaligned["benchmark_return_pct"] is None
    assert misaligned["excess_return_pct"] is None

    # 5) _anonymized_pit_context calls real fetch_point_in_time with REAL cutoff & ticker,
    #    and returns blinded news with shifted dates <= shifted_cutoff (passing hybrid_retriever)
    import evals.point_in_time as pit_mod
    from vectordb.hybrid_retriever import _violates_as_of, parse_date

    pit_calls: list[tuple[list[str], dict, str]] = []

    def _real_pit_stub(tickers: list[str], sector_dict: dict, as_of_date: str) -> dict[str, Any]:
        pit_calls.append((list(tickers), dict(sector_dict), as_of_date))
        return {
            "prices": [{"ticker": "0700.HK", "price": 400.0, "currency": "HKD"}],
            "technicals": [{"ticker": "0700.HK", "current_price": 400.0, "benchmark": "^HSI"}],
            "news": [
                {
                    "title": "Tencent (騰訊) 0700.HK update",
                    "published": "2026-06-10",
                    "summary": "0700.HK closed at HK$400.00",
                    "link": "https://example.com/news",
                }
            ],
            "filings": [],
            "macro": {},
            "context": [],
        }

    monkeypatch.setattr(pit_mod, "fetch_point_in_time", _real_pit_stub)
    with rb._anonymized_pit_context(
        "0700.HK", "Tencent (騰訊)", "2026-06-11", sector_name="Internet", enabled=True
    ):
        blinded_pit = pit_mod.fetch_point_in_time(
            ["ASSET_01"], rb.make_sector("ASSET_01", "ASSET_01", "Blinded Equity"), "2036-06-11"
        )

    assert len(pit_calls) == 1
    assert pit_calls[0][0] == ["0700.HK"]
    assert pit_calls[0][2] == "2026-06-11"
    assert "_anonymization" not in blinded_pit
    assert blinded_pit["news"][0]["published"] == "2036-06-10"
    assert _violates_as_of(blinded_pit["news"][0], parse_date("2036-06-11")) is False


# ── Test 10: Round 2 P1-1, P1-3 & P2-3 regressions ──────────────────────────


def test_single_llm_preserves_prices_and_technicals_with_15_long_articles(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Round 2 P1-1: news-first 15-article snapshot MUST NOT truncate prices or technicals in single-llm."""
    from evals import run_backtest as rb

    long_articles = [
        {
            "title": f"NVDA headline #{i}: strong hyperscaler capex demand and packaging update",
            "source": "Reuters",
            "link": f"https://example.com/news/{i}",
            "published": "2026-06-10T14:00:00+00:00",
            "summary": ("A" * 780) + f" detail_{i}",
        }
        for i in range(15)
    ]
    # Exact key order returned by fetch_point_in_time(): "news" FIRST!
    news_first_snapshot = {
        "news": long_articles,
        "prices": [{"ticker": "NVDA", "name": "NVIDIA", "price": 141.20, "change_1w_pct": 4.1}],
        "technicals": [{"ticker": "NVDA", "current_price": 141.20, "rsi_14": 63.4, "sma_20": 134.5}],
        "filings": [],
        "macro": {"fed_funds": 4.25},
        "context": [],
    }
    assert len(json.dumps(news_first_snapshot, indent=2)) > 15000

    captured: list[str] = []

    def _fake_llm(*, prompt: str, system_prompt: str = "", temperature: float = 0.0, **kwargs: Any) -> str:
        captured.append(prompt)
        return '```json\n{"signal": "ABSTAIN", "probability_up": 0.5}\n```'

    monkeypatch.setattr(rb, "fetch_point_in_time", lambda tickers, sector, cutoff: copy.deepcopy(news_first_snapshot))
    monkeypatch.setattr(rb, "call_llm", _fake_llm)
    monkeypatch.setattr(
        rb,
        "forward_return",
        lambda ticker, cutoff, **kw: {
            "ticker": ticker, "change_pct": 2.0, "benchmark_return_pct": 0.5,
            "excess_return_pct": 1.5, "actual_direction": "BULLISH", "neutral_band_pct": 2.0,
        },
    )

    model = {"id": "mock-llm", "label": "Mock", "key_env": "OLLAMA_API_KEY", "base": "http://localhost:11434/v1", "in": 0.0, "out": 0.0, "extra_body": None}
    rec = rb.run_single_llm_cell(model, "NVDA", "NVIDIA", "AI", "2026-06-11", temperature=0.0, anonymize=False)

    assert "error" not in rec
    assert len(captured) == 1
    sent = captured[0]
    assert '"prices"' in sent
    assert '"technicals"' in sent
    assert "141.2" in sent
    assert "63.4" in sent
    assert '"news"' in sent
    # P2-3: ABSTAIN normalized cleanly to NO_EDGE
    assert rec["predicted_direction"] == "NO_EDGE"
    assert rec["hit"] is None


def test_anonymize_iso_timestamps_financial_years_hkex_cjk_and_unpadded_ticker() -> None:
    """Round 2 P1-3: ISO timestamps, FY2026/2026Q2/2026年, HKEXnews/AAStocks/港元/恒生指數, and 700.HK all blind cleanly."""
    from evals import run_backtest as rb
    from vectordb.hybrid_retriever import parse_date

    assert rb._resolve_company_name("700.HK") == "Tencent"

    snap = {
        "prices": [{"ticker": "700.HK", "price": 400.0, "currency": "HKD"}],
        "technicals": [{"ticker": "700.HK", "current_price": 400.0, "benchmark": "^HSI"}],
        "news": [
            {
                "title": "Tencent (騰訊) 0700.HK FY2026 2026Q2 outlook on 2026年6月11日 via HKEXnews",
                "source": "AAStocks",
                "published": "2024-02-29T14:00:00+00:00",
                "summary": "騰訊於恒生指數表現亮眼，報400港元 (HKD 400)，早前於2023-06-10T10:00:00+00:00公佈業績，AAStocks引述港交所消息。",
                "link": "https://www.hkexnews.hk/0700",
            }
        ],
    }

    blinded = rb.anonymize_pit_snapshot(snap, "700.HK", "700.HK", "2026-06-11")
    scale = blinded["_anonymization"]["price_scale"]
    stripped = rb._strip_anonymization_metadata(blinded)
    blob = json.dumps(stripped, ensure_ascii=False)

    # Zero identity, date, year, exchange, outlet, CJK currency, or unscaled price leakage!
    for forbidden in (
        "700.HK", "0700.HK", "Tencent", "騰訊",
        "FY2026", "2026Q2", "2026年", "2026", "2024-02-29", "2023-06-10",
        "HKEXnews", "HKEX", "AAStocks", "港元", "恒生指數", "港交所",
        "HKD 400", "400港元", "CCY 400",
    ):
        assert forbidden not in blob, f"Leaked {forbidden!r} in blinded payload: {blob}"

    # Valid leap-clamped shifted ISO-8601 timestamp (parses cleanly in hybrid_retriever!)
    shifted_pub = stripped["news"][0]["published"]
    assert shifted_pub == "2034-02-28T14:00:00+00:00"
    assert parse_date(shifted_pub) is not None
    assert "2033-06-10T10:00:00+00:00" in stripped["news"][0]["summary"]
    assert "FY2036" in stripped["news"][0]["title"]
    assert "2036Q2" in stripped["news"][0]["title"]
    assert "2036年6月11日" in stripped["news"][0]["title"]
    assert stripped["news"][0]["source"] == "SOURCE_ARCHIVE"
    assert f"{400.0 * scale:.2f}" in stripped["news"][0]["summary"]
    assert "BENCH_01" in stripped["news"][0]["summary"]


def test_judge_extra_body_reset_on_exception(monkeypatch: pytest.MonkeyPatch) -> None:
    """Round 2 P2-3: judge extra_body must be cleared in finally even if run_llm_judge raises."""
    from agents import llm_client
    from evals import run_backtest as rb

    monkeypatch.setattr(
        rb,
        "JUDGE",
        {"id": "judge-model", "label": "Judge", "key_env": "OLLAMA_API_KEY", "base": "http://localhost:11434/v1", "extra_body": {"think": True}},
    )
    monkeypatch.setattr(rb, "call_llm", lambda **kw: "**NVDA**: BULLISH | Expected move: +3%")

    def _boom(_state):
        raise RuntimeError("judge crashed")

    monkeypatch.setattr(rb, "run_part_b_judge", _boom)
    model = {"id": "mock-llm", "label": "Mock", "key_env": "OLLAMA_API_KEY", "base": "http://localhost:11434/v1", "in": 0.0, "out": 0.0, "extra_body": None}

    rec = rb.run_part_b(model, temperature=0.0)
    assert "error" in rec
    assert llm_client.get_call_extra_body() is None


# ── Test 11: Round 3 P2-A & P2-C regressions ────────────────────────────────


def test_serialize_single_llm_snapshot_enforces_max_chars_and_valid_json_on_huge_filings_and_non_dict() -> None:
    """Round 3 P2-A: _serialize_single_llm_snapshot always enforces <= max_chars AND valid JSON."""
    from evals import run_backtest as rb

    # Case 1: Dict with huge non-PIT filings (>35 KB via long text)
    huge_text_filings = {
        "prices": [{"ticker": "NVDA", "price": 141.20, "change_1w_pct": 4.1}],
        "technicals": [{"ticker": "NVDA", "current_price": 141.20, "rsi_14": 63.4}],
        "filings": [
            {"form": "10-K", "date": "2026-03-01", "summary": ("F" * 8000) + f"_{i}"}
            for i in range(5)
        ],
        "news": [{"title": "NVDA earnings note", "summary": "Demand remains robust."}],
    }
    before_copy = copy.deepcopy(huge_text_filings)
    out_1 = rb._serialize_single_llm_snapshot(huge_text_filings, max_chars=12000)
    assert huge_text_filings == before_copy  # must not mutate caller snapshot
    assert len(out_1) <= 12000
    parsed_1 = json.loads(out_1)
    assert parsed_1["prices"] == before_copy["prices"]
    assert parsed_1["technicals"] == before_copy["technicals"]

    # Case 2: Dict with 600 compact filing entries (>30 KB by count)
    many_filings = {
        "prices": [{"ticker": "NVDA", "price": 141.20}],
        "technicals": [{"ticker": "NVDA", "rsi_14": 63.4}],
        "filings": [{"id": i, "form": "8-K", "note": f"item_{i:04d}_details_here"} for i in range(600)],
        "news": [],
    }
    out_2 = rb._serialize_single_llm_snapshot(many_filings, max_chars=4000)
    assert len(out_2) <= 4000
    parsed_2 = json.loads(out_2)
    assert parsed_2["prices"] == many_filings["prices"]
    assert parsed_2["technicals"] == many_filings["technicals"]
    assert isinstance(parsed_2["filings"], list)

    # Case 3: Tight budget (even when prices/technicals themselves are oversized)
    out_tight = rb._serialize_single_llm_snapshot(
        {"prices": [{"ticker": "NVDA", "note": "P" * 5000}], "technicals": [{"rsi": 55}]},
        max_chars=150,
    )
    assert len(out_tight) <= 150
    assert isinstance(json.loads(out_tight), dict)

    # Case 4: Huge non-dict inputs (list, str, tuple, custom object) — NEVER mid-JSON sliced!
    for non_dict in (
        ["X" * 5000 for _ in range(8)],
        "Y" * 20000,
        tuple({"k": "Z" * 1000} for _ in range(25)),
        object(),
    ):
        for budget in (2000, 120):
            res = rb._serialize_single_llm_snapshot(non_dict, max_chars=budget)
            assert len(res) <= budget, f"Exceeded budget {budget}: len={len(res)}"
            # Must parse cleanly as valid JSON
            json.loads(res)


def test_anonymize_pit_snapshot_skips_digit_tokens_and_protects_iso_dates_for_numeric_hkex_stems() -> None:
    """Round 3 P2-C: skip pure-digit name tokens & keep ISO dates intact for 2020.HK / 2030.HK while scrubbing 0700.HK."""
    from evals import run_backtest as rb
    from vectordb.hybrid_retriever import parse_date

    # Case 1: 2020.HK (ANTA Sports) with 2020-06-11 ISO dates + bare 2020 mention + company containing "2020"
    snap_2020 = {
        "prices": [{"ticker": "2020.HK", "name": "ANTA Sports 2020", "price": 85.0, "currency": "HKD"}],
        "technicals": [{"ticker": "2020.HK", "current_price": 85.0, "benchmark": "^HSI"}],
        "news": [
            {
                "title": "ANTA Sports 2020 (2020.HK) review since 2020-06-11 through 2026-06-11",
                "published": "2020-06-11T14:00:00Z",
                "summary": "SEHK: 2020 traded at HK$85.00 on 2026-06-11 after its 2020-06-11 launch.",
                "source": "AAStocks",
                "link": "https://example.com/2020",
            }
        ],
    }
    b_2020 = rb._strip_anonymization_metadata(
        rb.anonymize_pit_snapshot(snap_2020, "2020.HK", "ANTA Sports 2020", "2026-06-11")
    )
    news_2020 = b_2020["news"][0]
    assert "ASSET_01-06-11" not in json.dumps(b_2020)
    assert news_2020["published"] == "2030-06-11T14:00:00Z"
    assert parse_date(news_2020["published"]) is not None
    assert "2030-06-11" in news_2020["title"]
    assert "2036-06-11" in news_2020["title"]
    assert "2030-06-11" in news_2020["summary"]
    assert "2036-06-11" in news_2020["summary"]
    assert "2020.HK" not in json.dumps(b_2020)
    assert "SEHK: 2020" not in news_2020["summary"]
    assert "[EXCHANGE]: ASSET_01" in news_2020["summary"]

    # Case 2: 2030.HK where shifting 2020-06-11 produces 2030-06-11 — bare stem guard MUST protect 2030-06-11!
    snap_2030 = {
        "prices": [{"ticker": "2030.HK", "price": 50.0, "currency": "HKD"}],
        "news": [
            {
                "title": "Ticker 2030.HK compared to 2020-06-11 baseline; code 2030 update",
                "published": "2020-06-11",
                "summary": "Filed on 2020-06-11T09:30:00Z; bare 2030 ref.",
            }
        ],
    }
    b_2030 = rb._strip_anonymization_metadata(
        rb.anonymize_pit_snapshot(snap_2030, "2030.HK", "2030.HK", "2026-06-11")
    )
    assert b_2030["news"][0]["published"] == "2030-06-11"
    assert "2030-06-11T09:30:00Z" in b_2030["news"][0]["summary"]
    assert "ASSET_01-06-11" not in json.dumps(b_2030)
    assert "code ASSET_01" in b_2030["news"][0]["title"]
    assert "bare ASSET_01" in b_2030["news"][0]["summary"]

    # Case 3: Pure-digit token in company name ("NVIDIA 2026 Holdings") must not corrupt 2026-06-11
    snap_nvda = {
        "prices": [{"ticker": "NVDA", "price": 140.0}],
        "news": [{"title": "NVIDIA 2026 Holdings report on 2026-06-11", "published": "2026-06-11"}],
    }
    b_nvda = rb._strip_anonymization_metadata(
        rb.anonymize_pit_snapshot(snap_nvda, "NVDA", "NVIDIA 2026 Holdings", "2026-06-11")
    )
    assert b_nvda["news"][0]["published"] == "2036-06-11"
    assert "2036-06-11" in b_nvda["news"][0]["title"]
    assert "ASSET_01-06-11" not in json.dumps(b_nvda)
    assert "NVIDIA" not in json.dumps(b_nvda)

    # Case 4: 0700.HK / 700.HK / bare 0700 / Tencent / 騰訊 still scrubbed 100% completely
    snap_0700 = {
        "prices": [{"ticker": "0700.HK", "price": 400.0, "currency": "HKD"}],
        "news": [
            {
                "title": "Tencent (騰訊) 0700.HK / 700.HK / SEHK: 0700 on 2026-06-11",
                "published": "2026-06-11",
                "summary": "騰訊 (0700) rallied on 2026-06-11.",
            }
        ],
    }
    b_0700 = rb._strip_anonymization_metadata(
        rb.anonymize_pit_snapshot(snap_0700, "0700.HK", "0700.HK", "2026-06-11")
    )
    blob_0700 = json.dumps(b_0700, ensure_ascii=False)
    for forbidden in ("0700.HK", "700.HK", "0700", "Tencent", "騰訊", "2026-06-11"):
        assert forbidden not in blob_0700, f"Leaked {forbidden!r} in {blob_0700}"
    assert b_0700["news"][0]["published"] == "2036-06-11"
    assert "ASSET_01" in blob_0700
