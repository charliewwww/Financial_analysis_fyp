"""
Comprehensive unit tests for ``evals/backtest_stats.py``.

Verifies:
  1. Date-clustered & moving-block bootstrap determinism, input-order invariance,
     hand-calculated edge/zero-edge behavior, and single-date underpowered guard.
  2. Cross-sectional & pooled Spearman Rank IC + ICIR against hand-calculated values.
  3. Brier Score, Brier Skill Score (BSS), ECE, and exact calibration bins
     (``<0.40``, ``0.40-0.60``, ``>0.60``) against hand-calculated fixtures.
  4. Conviction monotonicity (Low 1-2 / Med 3 / High 4-5) & Spearman trends.
  5. Equal-weighted L/O vs L/S portfolio metrics (compounded return, annualized Sharpe,
     max drawdown, trade count, 15 bps US / 40 bps HKEX round-trip frictions, net alpha
     vs equal-weighted SPY / 2800.HK Buy-and-Hold).
  6. Intent-to-treat completion, unparsed/failed tracking, NO_EDGE abstention rate,
     active coverage, and selective accuracy lift.
  7. Paired ablation & blinding diff engine (full-desk vs single-llm vs Always-Bullish
     vs Prior-1W Momentum, plus Unblinded vs Blinded McNemar + paired bootstrap delta).
  8. Zero-division and non-finite (NaN/Inf/bool) safety across all entry points.
  9. End-to-end deterministic raw shard grader + CLI with Track 1A/1B ground truth
     schema, ``validate_numbers`` (including blinded ``ASSET_01``), ``check_output_quality``,
     Markdown report rendering, and ``allow_nan=False`` JSON sidecar.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import pytest

from evals import backtest_stats as bs
from evals.run_backtest import anonymize_pit_snapshot
from app.services import horizon, performance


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


def _cell(
    ticker: str,
    cutoff: str,
    direction: str | None,
    change_pct: float,
    bench_pct: float | None = 0.0,
    *,
    conviction: int | None = 3,
    prob_up: float | None = None,
    exp_move: float | None = None,
    prior_1w: float | None = None,
    error: str | None = None,
    mode: str = "full-desk",
    anonymize: bool = False,
) -> dict[str, Any]:
    return {
        "ticker": ticker,
        "cutoff": cutoff,
        "market": horizon.market_of(ticker),
        "mode": mode,
        "anonymize": anonymize,
        "model": "test-model",
        "error": error,
        "predicted_direction": direction,
        "conviction": conviction,
        "probability_up": prob_up,
        "expected_move_pct": exp_move,
        "actual": {
            "change_pct": change_pct,
            "benchmark_return_pct": bench_pct,
            "benchmark_ticker": "2800.HK" if ticker.endswith(".HK") else "SPY",
            "neutral_band_pct": 2.0,
            "prior_1w_change_pct": prior_1w,
        },
    }


# ── 1. Deterministic Date-Clustered & Moving-Block Bootstrap ─────────────────


def test_date_clustered_and_moving_block_bootstrap_determinism_and_math() -> None:
    """Bootstrap is bit-identical across runs/orderings, detects real alpha, and guards T < 2."""
    # 8 weekly dates x 2 stocks = 16 active calls; every SELL hits on down weeks (+2.5% net excess)
    dates = [
        "2026-03-06", "2026-04-03", "2026-05-01", "2026-05-29",
        "2026-06-26", "2026-07-24", "2026-08-21", "2026-09-18",
    ]
    cells: list[dict[str, Any]] = []
    for idx, d in enumerate(dates):
        # US BUY hits (+4% vs +1% SPY -> net excess = 3.0 - 0.15 = +2.85%)
        cells.append(_cell("NVDA", d, "BUY", 4.0 + 0.2 * idx, 1.0))
        # HK SELL hits (-3% vs +0.5% 2800.HK -> gross excess = +3.5%, net = 3.5 - 0.40 = +3.10%)
        # Always-Bullish misses on this down stock (lift = 1 - 0 = +1 on HK, 0 on US -> mean lift = +0.5)
        cells.append(_cell("0700.HK", d, "SELL", -3.0 - 0.1 * idx, 0.5))

    b1 = bs.compute_bootstrap_metrics(cells, n_resamples=2000, block_length=2, seed=42)
    b2 = bs.compute_bootstrap_metrics(list(reversed(cells)), n_resamples=2000, block_length=2, seed=42)
    assert b1 == b2  # deterministic & input-order invariant!
    _assert_all_floats_finite(b1)

    lift_cl = b1["active_hit_lift_vs_always_bullish"]["date_clustered"]
    lift_mb = b1["active_hit_lift_vs_always_bullish"]["moving_block"]
    assert lift_cl["observed"] == 0.5
    assert lift_cl["block_length"] == 1
    assert lift_mb["block_length"] == 2
    assert lift_cl["ci_low"] > 0.0
    assert lift_cl["p_value_gt_zero"] < 0.01
    assert lift_mb["p_value_gt_zero"] < 0.01

    # Hand-calculated mean net excess:
    # NVDA net excess = 3.0 + 0.2*idx - 0.15 = 2.85 + 0.2*idx (avg over idx=0..7 is 2.85 + 0.70 = 3.55)
    # 0700.HK net excess = 3.5 + 0.1*idx - 0.40 = 3.10 + 0.1*idx (avg over idx=0..7 is 3.10 + 0.35 = 3.45)
    # Combined mean net excess = (3.55 + 3.45) / 2 = 3.50%
    ex_cl = b1["net_excess_return_pct"]["date_clustered"]
    assert ex_cl["observed"] == pytest.approx(3.50, abs=1e-6)
    assert ex_cl["ci_low"] > 3.0
    assert ex_cl["ci_high"] < 4.0
    assert ex_cl["p_value_gt_zero"] < 0.001

    # Single cutoff date (T=1) MUST NOT emit fake zero-variance p-value!
    one_date_obs = [("2026-03-06", 2.0), ("2026-03-06", 3.0)]
    b_one = bs.bootstrap_date_clustered(one_date_obs, n_resamples=1000, block_length=1, seed=42)
    assert b_one["observed"] == 2.5
    assert b_one["n_dates"] == 1
    assert b_one["underpowered_dates"] is True
    assert b_one["ci_low"] is None
    assert b_one["ci_high"] is None
    assert b_one["p_value_gt_zero"] is None
    assert b_one["p_value_two_sided"] is None


# ── 2. Cross-Sectional & Pooled Rank IC + ICIR ───────────────────────────────


def test_cross_sectional_and_pooled_rank_ic_and_icir_hand_calculated() -> None:
    """Verify exact cross-sectional Spearman IC, mean_ic, std_ic, ICIR, and pooled IC."""
    # Date 1: perfect rank order -> IC = +1.0
    # Date 2: [1,2,3,4] vs [1,3,2,4] -> sum(d^2)=2 -> rho = 1 - 6*2/(4*15) = +0.8
    # Date 3: [1,2,3,4] vs [4,2,3,1] -> sum(d^2)=18 -> rho = 1 - 6*18/(4*15) = -0.8
    tickers = ["NVDA", "MSFT", "LLY", "TSLA"]
    fixtures = [
        ("2026-03-06", [1.0, 2.0, 3.0, 4.0], [1.0, 2.0, 3.0, 4.0]),
        ("2026-04-03", [1.0, 2.0, 3.0, 4.0], [1.0, 3.0, 2.0, 4.0]),
        ("2026-05-01", [1.0, 2.0, 3.0, 4.0], [4.0, 2.0, 3.0, 1.0]),
    ]
    cells = [
        _cell(tk, dt, "BUY", act, 0.0, exp_move=exp, prob_up=0.4 + 0.1 * exp)
        for dt, exps, acts in fixtures
        for tk, exp, act in zip(tickers, exps, acts)
    ]

    res = bs.compute_rank_ic(cells)
    _assert_all_floats_finite(res)

    per_date = {row["cutoff"]: row["ic"] for row in res["per_date_ic"]}
    assert per_date == {"2026-03-06": 1.0, "2026-04-03": 0.8, "2026-05-01": -0.8}
    assert res["n_dates_scored"] == 3
    assert res["n_pooled"] == 12

    ics = [1.0, 0.8, -0.8]
    mean_ic = sum(ics) / 3.0
    std_ic = math.sqrt(sum((x - mean_ic) ** 2 for x in ics) / 2.0)
    expected_icir = mean_ic / std_ic

    assert res["mean_cross_sectional_ic"] == round(mean_ic, 4)
    assert res["std_cross_sectional_ic"] == round(std_ic, 4)
    assert res["icir"] == round(expected_icir, 4)
    assert res["positive_ic_rate"] == round(2.0 / 3.0, 4)
    assert res["pooled_rank_ic"] == horizon.information_coefficient(
        [1.0, 2.0, 3.0, 4.0] * 3,
        [1.0, 2.0, 3.0, 4.0, 1.0, 3.0, 2.0, 4.0, 4.0, 2.0, 3.0, 1.0],
    )
    # Probability_up secondary Rank IC mirrors exact same monotone ordering
    assert res["by_probability_up"]["mean_cross_sectional_ic"] == round(mean_ic, 4)


# ── 3. Brier Score, BSS, ECE & Calibration Bins (<0.40, 0.40-0.60, >0.60) ───


def test_calibration_brier_bss_ece_and_three_bins_hand_calculated() -> None:
    """Verify exact Brier, climatology Brier, BSS, ECE, and exact boundary binning."""
    # 6 cells across the 3 exact bins (testing exact boundary 0.40 and 0.60 inside 0.40-0.60!):
    # Bin <0.40:     (0.20, 0), (0.30, 0) -> avg_p=0.25, actual_up=0.00, err=0.25
    # Bin 0.40-0.60: (0.40, 0), (0.60, 1) -> avg_p=0.50, actual_up=0.50, err=0.00
    # Bin >0.60:     (0.80, 1), (0.90, 1) -> avg_p=0.85, actual_up=1.00, err=0.15
    raw_pairs = [
        (0.20, -2.0), (0.30, -1.0),
        (0.40, -0.5), (0.60, +1.5),
        (0.80, +3.0), (0.90, +4.0),
    ]
    cells = [
        _cell(f"T{i}", "2026-03-06", "BUY" if p >= 0.5 else "SELL", chg, 0.0, prob_up=p)
        for i, (p, chg) in enumerate(raw_pairs)
    ]

    cal = bs.compute_calibration(cells)
    _assert_all_floats_finite(cal)

    # Hand calculations:
    # squared errors = [0.04, 0.09, 0.16, 0.16, 0.04, 0.01] -> sum = 0.50 -> BS = 0.50 / 6 = 0.0833
    # y_bar = 3/6 = 0.5 -> BS_clim = 0.25 -> BSS = 1 - 0.0833/0.25 = 0.6668 (horizon rounds BS to 4dp first)
    expected_pairs = [(p, 1 if c > 0 else 0) for p, c in raw_pairs]
    assert cal["n"] == 6
    assert cal["brier_score"] == horizon.brier_score(expected_pairs)
    assert cal["brier_climatology"] == 0.25
    assert cal["brier_skill_score"] == horizon.brier_skill_score(expected_pairs)
    assert cal["base_rate_up"] == 0.5
    # ECE = (2/6)*0.25 + (2/6)*0.00 + (2/6)*0.15 = 0.40 / 3 = 0.1333
    assert cal["ece"] == round((2 / 6) * 0.25 + (2 / 6) * 0.0 + (2 / 6) * 0.15, 4)

    by_bin = {b["bin"]: b for b in cal["bins"]}
    assert list(by_bin.keys()) == ["<0.40", "0.40-0.60", ">0.60"]
    assert by_bin["<0.40"] == {
        "bin": "<0.40", "n": 2, "avg_predicted_prob": 0.25, "actual_up_rate": 0.0, "calibration_error": 0.25,
    }
    assert by_bin["0.40-0.60"] == {
        "bin": "0.40-0.60", "n": 2, "avg_predicted_prob": 0.5, "actual_up_rate": 0.5, "calibration_error": 0.0,
    }
    assert by_bin[">0.60"] == {
        "bin": ">0.60", "n": 2, "avg_predicted_prob": 0.85, "actual_up_rate": 1.0, "calibration_error": 0.15,
    }


# ── 4. Conviction Monotonicity ───────────────────────────────────────────────


def test_conviction_monotonicity_hand_calculated() -> None:
    """Low (1-2) < Med (3) < High (4-5) yields monotonic True and Spearman == +1.0 across tiers."""
    cells = [
        # Low (1-2): 0/2 hits, net excess = (-2.0 - 0.0 - 0.15) = -2.15, (-1.0 - 0.0 - 0.15) = -1.15 -> avg -1.65%
        _cell("NVDA", "2026-03-06", "BUY", -2.0, 0.0, conviction=1),
        _cell("MSFT", "2026-03-06", "BUY", -1.0, 0.0, conviction=2),
        # Med (3): 1/2 hits (50%), net excess = (+1.0 - 0.15 = +0.85, -0.5 - 0.15 = -0.65) -> avg +0.10%
        _cell("LLY", "2026-04-03", "BUY", 1.0, 0.0, conviction=3),
        _cell("TSLA", "2026-04-03", "BUY", -0.5, 0.0, conviction=3),
        # High (4-5): 2/2 hits (100%), net excess = (+3.0 - 0.15 = +2.85, +5.0 - 0.15 = +4.85) -> avg +3.85%
        _cell("NVDA", "2026-05-01", "BUY", 3.0, 0.0, conviction=4),
        _cell("MSFT", "2026-05-01", "BUY", 5.0, 0.0, conviction=5),
    ]

    cm = bs.compute_conviction_monotonicity(cells)
    _assert_all_floats_finite(cm)

    tiers = {t["tier"]: t for t in cm["tiers"]}
    assert tiers["Low (1-2)"]["hit_rate"] == 0.0
    assert tiers["Low (1-2)"]["avg_net_excess_return_pct"] == -1.65
    assert tiers["Med (3)"]["hit_rate"] == 0.5
    assert tiers["Med (3)"]["avg_net_excess_return_pct"] == 0.1
    assert tiers["High (4-5)"]["hit_rate"] == 1.0
    assert tiers["High (4-5)"]["avg_net_excess_return_pct"] == 3.85
    assert cm["is_monotonic_hit"] is True
    assert cm["is_monotonic_net_excess"] is True
    assert cm["tier_spearman_hit"] == 1.0
    assert cm["tier_spearman_net_excess"] == 1.0
    assert cm["spearman_conviction_vs_hit"] > 0.7
    assert cm["spearman_conviction_vs_net_excess"] > 0.8


# ── 5. Equal-Weighted Portfolio Metrics (L/O vs L/S vs Benchmark B&H) ───────


def test_portfolio_metrics_lo_vs_ls_us_hk_frictions_and_benchmark_bh_hand_calculated() -> None:
    """Verify exact US (15 bps) & HKEX (40 bps) friction-adjusted L/O, L/S, Sharpe, DD, and B&H alpha."""
    # 3 weekly dates (span = 14 days -> ppy = (3-1)*365.25/14 = 52.178 -> capped at 52.0)
    # 2 tickers per date: NVDA (US 15 bps = 0.0015) and 0700.HK (HK 40 bps = 0.0040)
    cells = [
        # Week 1 (2026-03-06):
        #   NVDA BUY +4.0% (SPY +1.0%) -> L/S & L/O slot = +0.0385
        #   0700.HK SELL -5.0% (2800.HK -1.0%) -> L/S slot = +0.0460, L/O slot = 0.0 (cash!)
        #   Bench slot mean = (+0.01 - 0.01) / 2 = 0.0000
        _cell("NVDA", "2026-03-06", "BUY", 4.0, 1.0),
        _cell("0700.HK", "2026-03-06", "SELL", -5.0, -1.0),
        # Week 2 (2026-03-13):
        #   NVDA BUY -2.25% (SPY -1.0%) -> L/S & L/O slot = -0.0240 (exact -1.20% bucket DD)
        #   0700.HK NO_EDGE +3.0% (2800.HK +2.0%) -> cash 0.0 in BOTH L/S and L/O (0 bps!)
        #   Bench slot mean = (-0.01 + 0.02) / 2 = +0.0050
        _cell("NVDA", "2026-03-13", "BUY", -2.25, -1.0),
        _cell("0700.HK", "2026-03-13", "NO_EDGE", 3.0, 2.0),
        # Week 3 (2026-03-20):
        #   NVDA SELL +2.0% (wrong short, SPY +1.0%) -> L/S slot = -0.0215, L/O slot = 0.0
        #   0700.HK BUY +6.0% (2800.HK +1.0%) -> L/S & L/O slot = +0.0560
        #   Bench slot mean = (+0.01 + 0.01) / 2 = +0.0100
        _cell("NVDA", "2026-03-20", "SELL", 2.0, 1.0),
        _cell("0700.HK", "2026-03-20", "BUY", 6.0, 1.0),
    ]

    pf = bs.compute_portfolio_metrics(cells)
    _assert_all_floats_finite(pf)

    # Exact period returns:
    ls_rets = [(0.0385 + 0.0460) / 2, (-0.0240 + 0.0) / 2, (-0.0215 + 0.0560) / 2]
    lo_rets = [(0.0385 + 0.0) / 2, (-0.0240 + 0.0) / 2, (0.0 + 0.0560) / 2]
    bh_rets = [0.0, 0.005, 0.01]

    def _comp_pct(rs: list[float]) -> float:
        eq = 1.0
        for r in rs:
            eq *= (1.0 + r)
        return round((eq - 1.0) * 100.0, 4)

    ls_comp = _comp_pct(ls_rets)
    lo_comp = _comp_pct(lo_rets)
    bh_comp = _comp_pct(bh_rets)

    assert pf["periods"] == 3
    assert pf["periods_per_year"] == 52.0
    assert pf["long_short"]["compounded_return_pct"] == ls_comp
    assert pf["long_only"]["compounded_return_pct"] == lo_comp
    assert pf["benchmark_bh"]["compounded_return_pct"] == bh_comp
    assert pf["benchmark_bh"]["benchmark_tickers_used"] == ["2800.HK", "SPY"]

    # Exact trade counts & average frictions:
    # L/S active trades: W1 NVDA (15), W1 0700.HK (40), W2 NVDA (15), W3 NVDA (15), W3 0700.HK (40) -> 5 trades, avg 25.0 bps
    # L/O active trades: W1 NVDA (15), W2 NVDA (15), W3 0700.HK (40) -> 3 trades, avg 23.33 bps
    assert pf["long_short"]["trade_count"] == 5
    assert pf["long_short"]["avg_cost_bps"] == 25.0
    assert pf["long_only"]["trade_count"] == 3
    assert pf["long_only"]["avg_cost_bps"] == round((15 + 15 + 40) / 3, 2)

    # Exact net alpha vs B&H and annualized Sharpe matching performance._calc_sharpe
    assert pf["long_short"]["net_alpha_compounded_pct"] == round(ls_comp - bh_comp, 4)
    assert pf["long_only"]["net_alpha_compounded_pct"] == round(lo_comp - bh_comp, 4)
    assert pf["long_short"]["annualized_sharpe"] == performance._calc_sharpe(ls_rets, 52.0)
    assert pf["long_only"]["annualized_sharpe"] == performance._calc_sharpe(lo_rets, 52.0)
    # Drawdown occurs in Week 2 (-1.20% exact bucket return from Week 1 peak)
    assert pf["long_short"]["max_drawdown_pct"] == 1.2
    assert pf["long_only"]["max_drawdown_pct"] == 1.2


# ── 6. Intent-to-Treat Completion & Abstention Reliability ───────────────────


def test_itt_completion_abstention_reliability_and_selective_accuracy_lift() -> None:
    """Verify zero silent error censoring, NO_EDGE abstention rate, active coverage, and selective lift."""
    cells = [
        # 2 active directional hits (NVDA BUY +3%, 0700.HK SELL -4%)
        _cell("NVDA", "2026-03-06", "BUY", 3.0, 1.0, prob_up=0.75),
        _cell("0700.HK", "2026-03-06", "SELL", -4.0, 0.5, prob_up=0.25),
        # 1 active directional miss (MSFT BUY -2%)
        _cell("MSFT", "2026-04-03", "BUY", -2.0, 0.0, prob_up=0.65),
        # 1 HOLD flat hit (LLY +0.8% inside 2.0% band)
        _cell("LLY", "2026-04-03", "HOLD", 0.8, 0.2, prob_up=0.52),
        # 2 NO_EDGE abstentions (both counterfactual prob_up would have MISSED!)
        _cell("TSLA", "2026-05-01", "NO_EDGE", -5.0, 0.0, prob_up=0.60),  # cf UP vs -5% -> miss
        _cell("9988.HK", "2026-05-01", "NO_EDGE", 6.0, 0.5, prob_up=0.40),  # cf DOWN vs +6% -> miss
        # 1 unparsed completed cell
        _cell("1299.HK", "2026-05-29", None, 2.0, 0.5),
        # 1 failed/errored cell (must NEVER be silently dropped!)
        _cell("3690.HK", "2026-05-29", None, -1.0, 0.0, error="timeout"),
    ]

    itt = bs.compute_itt_and_abstention(cells)
    _assert_all_floats_finite(itt)

    assert itt["attempted"] == 8
    assert itt["completed"] == 7
    assert itt["failed"] == 1
    assert itt["unparsed"] == 1
    assert itt["completion_rate"] == round(7 / 8, 4)
    assert itt["abstained"] == 2
    assert itt["abstain_rate"] == 0.25
    assert itt["active_coverage"] == round(3 / 8, 4)
    assert itt["directional_graded"] == 3
    assert itt["directional_hits"] == 2
    assert itt["directional_hit_rate"] == round(2 / 3, 4)
    # All graded = 3 directional + 1 HOLD = 4, hits = 3
    assert itt["graded"] == 4
    assert itt["hits"] == 3
    assert itt["intent_to_treat_hit_rate"] == round(3 / 8, 4)
    assert itt["intent_to_treat_directional_hit_rate"] == round(2 / 8, 4)
    # Full-universe Always-Bullish: positive returns = (+3, +0.8, +6, +2) = 4/8 = 0.50
    assert itt["always_bullish_all_rate"] == 0.5
    assert itt["selective_accuracy_lift"] == round(2 / 3 - 0.5, 4)
    # Counterfactual abstained hit rate = 0/2 = 0.0 -> avoidance lift = +0.6667!
    assert itt["counterfactual_abstained_n"] == 2
    assert itt["counterfactual_abstained_hit_rate"] == 0.0
    assert itt["abstention_avoidance_lift"] == round(2 / 3, 4)


# ── 7. Paired Ablation & Blinding Diff Engine (McNemar + Paired Bootstrap) ───


def test_paired_ablation_mcnemar_and_blinding_diff_engine() -> None:
    """Verify exact McNemar counts/p-value, paired bootstrap deltas, baselines, and memorization detection."""
    dates = [
        "2026-03-06", "2026-04-03", "2026-05-01", "2026-05-29",
        "2026-06-26", "2026-07-24", "2026-08-21", "2026-09-18",
    ]
    tickers = ["NVDA", "0700.HK"]

    unblinded_desk: list[dict[str, Any]] = []
    unblinded_single: list[dict[str, Any]] = []
    blinded_desk: list[dict[str, Any]] = []

    # 16 matched cells:
    # - unblinded_desk hits 15/16 (misses only index 0)
    # - unblinded_single hits 8/16 (hits even indices, misses odd indices)
    # - blinded_desk hits 5/16 (simulates severe unblinded memorization advantage: 10 discordant A-only vs 0 B-only!)
    idx = 0
    for d in dates:
        for tk in tickers:
            chg = 4.0 if idx % 2 == 0 else -4.0
            bench = 0.5
            prior_1w = 2.0  # prior 1W momentum always predicts BUY (hits 8/16)

            true_dir = "BUY" if chg > 0 else "SELL"
            wrong_dir = "SELL" if chg > 0 else "BUY"

            desk_dir = wrong_dir if idx == 0 else true_dir
            single_dir = true_dir if idx % 2 == 0 else wrong_dir
            blind_dir = true_dir if idx < 5 else wrong_dir

            unblinded_desk.append(_cell(tk, d, desk_dir, chg, bench, prior_1w=prior_1w, mode="full-desk", anonymize=False))
            unblinded_single.append(_cell(tk, d, single_dir, chg, bench, prior_1w=prior_1w, mode="single-llm", anonymize=False))
            blinded_desk.append(_cell(tk, d, blind_dir, chg, bench, prior_1w=prior_1w, mode="full-desk", anonymize=True))
            idx += 1

    diff = bs.run_ablation_and_blinding_diff(
        {
            "unblinded_full_desk": unblinded_desk,
            "unblinded_single_llm": unblinded_single,
            "blinded_full_desk": blinded_desk,
        },
        n_resamples=2000,
        block_length=2,
        seed=42,
    )
    _assert_all_floats_finite(diff)

    # Full-desk vs Single-LLM ablation:
    # A hits 15/16 (all except idx 0), B hits 8/16 (even idx 0,2,4,6,8,10,12,14)
    # n11=7 (even idx>=2), n10=8 (odd idx), n01=1 (idx 0), n00=0
    ab = diff["ablations"]["full_desk_vs_single_llm"]
    mc = ab["mcnemar_graded"]
    assert ab["matched_cells"] == 16
    assert (mc["n11"], mc["n10_a_only"], mc["n01_b_only"], mc["n00"]) == (7, 8, 1, 0)
    assert mc["exact_p_value"] == round(horizon.binomial_p_value(1, 9, p0=0.5), 4)
    assert mc["exact_p_value"] < 0.05
    assert ab["paired_bootstrap_hit_delta"]["date_clustered"]["ci_low"] > 0.0
    assert ab["paired_bootstrap_net_excess_delta_pct"]["date_clustered"]["ci_low"] > 0.0

    # Baselines auto-synthesized cleanly
    assert "full_desk_vs_always_bullish" in diff["ablations"]
    assert "full_desk_vs_prior_1w_momentum" in diff["ablations"]
    assert diff["ablations"]["full_desk_vs_always_bullish"]["mcnemar_graded"]["hit_rate_b"] == 0.5
    assert diff["ablations"]["full_desk_vs_prior_1w_momentum"]["mcnemar_graded"]["hit_rate_b"] == 0.5

    # Blinding diff detects strong unblinded memorization gap!
    bd = diff["blinding_diff"]["full_desk_unblinded_vs_blinded"]
    # Unblinded hits idx 1..15 (15/16); Blinded hits idx 0..4 (5/16) -> n11=4, n10=11, n01=1, n00=0
    assert bd["mcnemar_graded"]["n10_a_only"] == 11
    assert bd["mcnemar_graded"]["n01_b_only"] == 1
    assert bd["mcnemar_graded"]["exact_p_value"] < 0.01
    assert bd["direction_flip_count"] == 12
    assert bd["direction_flip_rate"] == 0.75
    assert bd["memorization_assessment"] == "SIGNIFICANT_UNBLINDED_ADVANTAGE_MEMORIZATION_RISK"

    # Identical unblinded & blinded cohorts -> NO_MEMORIZATION_ADVANTAGE_DETECTED, McNemar p=1.0
    same_diff = bs.run_ablation_and_blinding_diff(
        {
            "unblinded_full_desk": unblinded_desk,
            "blinded_full_desk": [{**c, "anonymize": True} for c in unblinded_desk],
        },
        n_resamples=500,
        seed=42,
    )
    same_bd = same_diff["blinding_diff"]["full_desk_unblinded_vs_blinded"]
    assert same_bd["mcnemar_graded"]["exact_p_value"] == 1.0
    assert same_bd["signal_agreement_rate"] == 1.0
    assert same_bd["direction_flip_count"] == 0
    assert same_bd["memorization_assessment"] == "NO_MEMORIZATION_ADVANTAGE_DETECTED"


# ── 8. Zero-Division & Non-Finite Safety ─────────────────────────────────────


def test_zero_division_and_non_finite_safety() -> None:
    """Empty, all-error, all-NO_EDGE, constant, and NaN/Inf/bool inputs never crash or emit NaN."""
    edge_cohorts = [
        [],
        [_cell("NVDA", "2026-03-06", None, 2.0, 0.5, error="api error")],
        [
            _cell("NVDA", "2026-03-06", "NO_EDGE", 2.0, 0.5),
            _cell("0700.HK", "2026-04-03", "NO_EDGE", -1.5, -0.5),
        ],
        [
            _cell("NVDA", "2026-03-06", "BUY", 2.0, 1.0, prob_up=0.7, exp_move=2.0),
            _cell("NVDA", "2026-04-03", "BUY", 2.0, 1.0, prob_up=0.7, exp_move=2.0),
        ],
        [
            {
                "ticker": "NVDA",
                "cutoff": "2026-03-06",
                "predicted_direction": "BUY",
                "conviction": True,
                "probability_up": float("nan"),
                "expected_move_pct": float("inf"),
                "actual": {
                    "change_pct": float("nan"),
                    "benchmark_return_pct": float("-inf"),
                },
            }
        ],
    ]

    for idx, cohort in enumerate(edge_cohorts):
        summary = bs.summarize_cohort(cohort, label=f"edge_{idx}", n_resamples=300, seed=42)
        _assert_all_floats_finite(summary)
        # Must serialize cleanly with allow_nan=False
        json.dumps(summary, allow_nan=False)

    assert bs.mcnemar_test([], [])["exact_p_value"] is None


# ── 9. End-to-End Deterministic Grader + Track 1A/1B Schema + CLI ────────────


def test_deterministic_shard_grader_end_to_end_with_pit_dataset_schema_and_cli(
    tmp_path: Path,
) -> None:
    """Grade raw Track 1B + Track 1A shard JSONs against segregated ground truth via function & CLI."""
    # Construct 2 cutoffs x 2 tickers (NVDA + 0700.HK) matching exact Track 1B & Track 1A schema
    raw_specs = [
        ("NVDA", "NVIDIA", "2026-03-06", 130.0, 62.0, 3.5, 4.5, 1.0),
        ("0700.HK", "Tencent", "2026-03-06", 400.0, 44.0, -2.5, -3.5, 0.5),
        ("NVDA", "NVIDIA", "2026-04-03", 135.0, 58.0, 1.8, 2.8, 0.6),
        ("0700.HK", "Tencent", "2026-04-03", 380.0, 41.0, -1.2, -2.2, 0.3),
    ]

    gt_cells: dict[str, dict[str, Any]] = {}
    t1b_outputs: list[dict[str, Any]] = []
    t1a_outputs: list[dict[str, Any]] = []

    for i, (tk, comp, cut, spot, rsi, prior_1w, chg, bench) in enumerate(raw_specs, start=1):
        pit_raw = {
            "prices": [{"ticker": tk, "name": comp, "price": spot, "change_1w_pct": prior_1w}],
            "technicals": [{"ticker": tk, "current_price": spot, "rsi_14": rsi}],
            "news": [],
        }
        pit_blinded = anonymize_pit_snapshot(pit_raw, tk, comp, cut)
        anon_meta = pit_blinded.pop("_anonymization")
        blinded_spot = pit_blinded["prices"][0]["price"]

        t1b_id = f"t1b__{tk}__{cut}"
        t1a_id = f"t1a_{i:03d}"

        fwd = {
            "ticker": tk,
            "as_of": cut,
            "entry_date": cut,
            "settled_on": cut,
            "execution_mode": "next_open",
            "price_at": spot,
            "price_after": round(spot * (1.0 + chg / 100.0), 4),
            "change_pct": chg,
            "benchmark_ticker": "2800.HK" if tk.endswith(".HK") else "SPY",
            "benchmark_return_pct": bench,
            "excess_return_pct": round(chg - bench, 4),
            "actual_direction": "BULLISH" if chg > 2.0 else ("BEARISH" if chg < -2.0 else "NEUTRAL"),
            "horizon_days": 5,
            "neutral_band_pct": 2.0,
        }
        baselines_rec = {
            "always_bullish_direction": "BULLISH",
            "always_bullish_correct": chg > 0,
            "prior_1w_change_pct": prior_1w,
            "prior_1w_momentum_direction": "BULLISH" if prior_1w > 0 else "BEARISH",
            "prior_1w_momentum_correct": (prior_1w > 0) == (chg > 0),
        }

        gt_cells[t1b_id] = {
            "cell_id": t1b_id,
            "track": "track_1b_unblinded",
            "anonymized": False,
            "matched_cell_id": t1a_id,
            "ticker": tk,
            "company": comp,
            "sector": "Tech",
            "market": horizon.market_of(tk),
            "cutoff": cut,
            "round_trip_cost_bps": horizon.round_trip_cost_bps(horizon.market_of(tk)),
            "forward_return": fwd,
            "baselines": baselines_rec,
            "pit_snapshot_raw": pit_raw,
            "pit_snapshot_blinded": None,
            "anonymization": None,
        }
        gt_cells[t1a_id] = {
            "cell_id": t1a_id,
            "track": "track_1a_blinded",
            "anonymized": True,
            "matched_cell_id": t1b_id,
            "ticker": tk,
            "company": comp,
            "sector": "Tech",
            "market": horizon.market_of(tk),
            "cutoff": cut,
            "round_trip_cost_bps": horizon.round_trip_cost_bps(horizon.market_of(tk)),
            "forward_return": fwd,
            "baselines": baselines_rec,
            "pit_snapshot_raw": pit_raw,
            "pit_snapshot_blinded": pit_blinded,
            "anonymization": anon_meta,
        }

        sig = "BULLISH" if chg > 0 else "BEARISH"
        prob = 0.78 if chg > 0 else 0.22
        exp = 3.2 if chg > 0 else -2.8
        currency_sym = "HK$" if tk.endswith(".HK") else "$"

        def _make_resp(label: str, px: float, signal: str, conv: int, *, hallucinate: bool = False, loop: bool = False) -> str:
            cited_px = px * 2.5 if hallucinate else px
            extra_loop = " repeat repeat repeat repeat repeat repeat repeat repeat repeat" if loop else ""
            return (
                f"## Analysis\n{label} trades at {currency_sym if not label.startswith('ASSET') else '$'}{cited_px:.2f} "
                f"with RSI(14) at {rsi:.1f} [SOURCE: Yahoo Finance].{extra_loop}\n"
                f"```json\n"
                + json.dumps({
                    "signal": signal,
                    "conviction": conv,
                    "probability_up": prob,
                    "expected_move_pct": exp,
                    "horizon_days": 5,
                    "catalyst": f"{label} setup",
                    "risk": "Macro volatility",
                    "horizons": {
                        "short": {"stance": "BUY" if signal == "BULLISH" else "AVOID", "conviction": conv, "why": "Near-term tape confirms move."},
                    },
                })
                + "\n```"
            )

        # Inject 1 numerical hallucination + 1 repetition loop on Risk Analyst for cell 1 to verify validators fire!
        t1b_outputs.append({
            "cell_id": t1b_id,
            "track": "track_1b_unblinded",
            "anonymized": False,
            "model": "gemini-helium-medium",
            "full_desk": {
                "Supply Chain Analyst": _make_resp(tk, spot, sig, 4),
                "Value Analyst": _make_resp(tk, spot, sig, 4),
                "Momentum Analyst": _make_resp(tk, spot, sig, 5),
                "Risk Analyst": _make_resp(
                    tk, spot, "NEUTRAL", 2,
                    hallucinate=(i == 1),
                    loop=(i == 1),
                ),
            },
            "single_llm": _make_resp(tk, spot, sig if i != 2 else "BULLISH", 3),
        })

        # Track 1A blinded output uses opaque cell_id + shifted +10y as_of_date ("2036-*") and ASSET_01;
        # grader MUST resolve true ticker & 2026 cutoff from ground truth so Track 1A pairs 100% with Track 1B!
        t1a_outputs.append({
            "cell_id": t1a_id,
            "track": "track_1a_blinded",
            "anonymized": True,
            "asset_label": "ASSET_01",
            "as_of_date": anon_meta["shifted_cutoff"],
            "model": "gemini-helium-medium",
            "full_desk": {
                "Supply Chain Analyst": _make_resp("ASSET_01", blinded_spot, sig, 4),
                "Value Analyst": _make_resp("ASSET_01", blinded_spot, sig, 4),
                "Momentum Analyst": _make_resp("ASSET_01", blinded_spot, sig, 4),
                "Risk Analyst": _make_resp("ASSET_01", blinded_spot, "NO_EDGE", 2),
            },
            "single_llm": _make_resp("ASSET_01", blinded_spot, sig, 3),
        })

    gt_path = tmp_path / "GROUND_TRUTH_DO_NOT_READ_BY_MODEL.json"
    shard_1b = tmp_path / "shard_1b.json"
    shard_1a = tmp_path / "shard_1a.json"
    report_md = tmp_path / "BACKTEST_REPORT.md"
    output_json = tmp_path / "BACKTEST_RESULTS.json"

    gt_path.write_text(json.dumps({"metadata": {"execution": "next_open"}, "cells": gt_cells}), encoding="utf-8")
    shard_1b.write_text(json.dumps({"outputs": t1b_outputs}), encoding="utf-8")
    shard_1a.write_text(json.dumps({"outputs": t1a_outputs}), encoding="utf-8")

    # Run via CLI entry point
    rc = bs.main([
        "--shards", str(shard_1b), str(shard_1a),
        "--ground-truth", str(gt_path),
        "--report-md", str(report_md),
        "--output-json", str(output_json),
        "--model-label", "gemini-helium-medium",
        "--bootstrap-b", "500",
        "--block-length", "2",
        "--seed", "42",
    ])
    assert rc == 0
    assert report_md.exists()
    assert output_json.exists()

    loaded = json.loads(output_json.read_text(encoding="utf-8"))
    _assert_all_floats_finite(loaded)

    # All 6 cohorts computed (unblinded desk/single, blinded desk/single, always-bullish, prior-1w)
    assert set(loaded["cohorts"].keys()) == {
        "unblinded_full_desk",
        "unblinded_single_llm",
        "blinded_full_desk",
        "blinded_single_llm",
        "always_bullish",
        "prior_1w_momentum",
    }

    # Unblinded full-desk got 4/4 directional hits and caught the injected hallucination + repetition loop!
    ub_desk = loaded["cohorts"]["unblinded_full_desk"]
    assert ub_desk["itt"]["directional_hits"] == 4
    assert ub_desk["itt"]["directional_graded"] == 4
    assert ub_desk["validation_and_quality"]["validation_counts"]["FAILED"] == 1
    assert ub_desk["validation_and_quality"]["quality_counts"]["FAILED"] == 1
    assert ub_desk["validation_and_quality"]["quality_issue_breakdown"]["REPETITION_LOOP"] == 1
    assert len(ub_desk["specialists"]) == 4

    # Track 1A blinded outputs validated CLEANLY against rescaled ASSET_01 snapshots!
    bl_desk = loaded["cohorts"]["blinded_full_desk"]
    assert bl_desk["itt"]["directional_hits"] == 4
    assert bl_desk["validation_and_quality"]["validation_counts"]["PASSED"] == 4
    assert bl_desk["validation_and_quality"]["validation_counts"]["FAILED"] == 0

    # Prior-1W momentum baseline picked up baselines.prior_1w_change_pct (all 4 hit!)
    assert loaded["cohorts"]["prior_1w_momentum"]["itt"]["directional_hits"] == 4
    assert loaded["cohorts"]["always_bullish"]["itt"]["directional_hits"] == 2

    # Paired blinding diff matched all 4 (ticker, cutoff) pairs across opaque t1a_001..t1a_004!
    assert loaded["provenance"]["cutoffs"] == ["2026-03-06", "2026-04-03"]
    bd = loaded["paired_analysis"]["blinding_diff"]["full_desk_unblinded_vs_blinded"]
    assert bd["matched_cells"] == 4
    assert bd["signal_agreement_rate"] == 1.0
    assert bd["mcnemar_graded"]["exact_p_value"] == 1.0

    # Markdown report contains all institutional sections
    md_text = report_md.read_text(encoding="utf-8")
    for heading in (
        "LLM Pretraining Knowledge-Cutoff Caveat",
        "## 1. Executive Scorecard",
        "## 2. Date-Clustered & Moving-Block Bootstrap Significance",
        "## 3. Cross-Sectional & Pooled Rank IC",
        "## 4. Probability Calibration & Brier Skill Score",
        "## 5. Conviction Monotonicity",
        "## 6. Equal-Weighted Portfolio Metrics",
        "## 7. Paired Ablation & Blinding Diff",
        "## 8. Specialist Breakdown & Deterministic Validation / Quality Gate Audit",
        "## 9. Market Breakdown",
    ):
        assert heading in md_text, f"Missing report section: {heading}"

    # Direct function call determinism check
    res_a = bs.grade_backtest_outputs([shard_1b, shard_1a], gt_path, n_resamples=500, seed=42)
    res_b = bs.grade_backtest_outputs([shard_1a, shard_1b], gt_path, n_resamples=500, seed=42)
    assert res_a["cohorts"] == res_b["cohorts"]
    assert res_a["paired_analysis"] == res_b["paired_analysis"]
    # Zero missing GT cells when all 4 Track 1B + 4 Track 1A cells are present
    assert res_a["provenance"]["missing_gt_cell_ids"] == {
        "unblinded_full_desk": [],
        "unblinded_single_llm": [],
        "blinded_full_desk": [],
        "blinded_single_llm": [],
    }


# ── 10. Verifier P1 & P2 Regressions (Unparsed vs NO_EDGE, No Bare Prose, Missing GT) ──


def test_grader_distinguishes_unparsed_from_no_edge_rejects_bare_prose_and_tracks_missing_gt() -> None:
    """Verifier P1 fixes:
    1) 4/4 unparseable specialists -> predicted_direction=None (unparsed=1, abstained=0), NOT NO_EDGE;
       whereas intentional JSON NO_EDGE specialists -> predicted_direction='NO_EDGE' (abstained=1, unparsed=0).
    2) Refusal/error prose without JSON or explicit Signal:/Action:/Verdict: header -> None (unparsed=1),
       NEVER bare-word prose matching ('bullish or bearish' must NOT become BULLISH).
    3) Explicit Signal:/Action:/Verdict: header lines still parse cleanly.
    4) Omitted GT cells surface explicitly in provenance.missing_gt_cell_ids.
    """
    gt = {
        "cells": {
            "t1b__NVDA__2026-03-06": {
                "cell_id": "t1b__NVDA__2026-03-06",
                "track": "track_1b_unblinded",
                "anonymized": False,
                "ticker": "NVDA",
                "company": "NVIDIA",
                "cutoff": "2026-03-06",
                "forward_return": {"change_pct": 3.5, "benchmark_return_pct": 1.0, "neutral_band_pct": 2.0},
                "pit_snapshot_raw": {"prices": [{"ticker": "NVDA", "price": 130.0}], "technicals": []},
            },
            "t1b__MSFT__2026-03-06": {
                "cell_id": "t1b__MSFT__2026-03-06",
                "track": "track_1b_unblinded",
                "anonymized": False,
                "ticker": "MSFT",
                "company": "Microsoft",
                "cutoff": "2026-03-06",
                "forward_return": {"change_pct": -2.0, "benchmark_return_pct": 1.0, "neutral_band_pct": 2.0},
                "pit_snapshot_raw": {"prices": [{"ticker": "MSFT", "price": 410.0}], "technicals": []},
            },
            "t1b__LLY__2026-03-06": {
                "cell_id": "t1b__LLY__2026-03-06",
                "track": "track_1b_unblinded",
                "anonymized": False,
                "ticker": "LLY",
                "company": "Eli Lilly",
                "cutoff": "2026-03-06",
                "forward_return": {"change_pct": 1.5, "benchmark_return_pct": 1.0, "neutral_band_pct": 2.0},
                "pit_snapshot_raw": {"prices": [{"ticker": "LLY", "price": 800.0}], "technicals": []},
            },
            # Intentionally omitted from worker shard to test missing_gt_cell_ids!
            "t1b__TSLA__2026-03-06": {
                "cell_id": "t1b__TSLA__2026-03-06",
                "track": "track_1b_unblinded",
                "anonymized": False,
                "ticker": "TSLA",
                "company": "Tesla",
                "cutoff": "2026-03-06",
                "forward_return": {"change_pct": -4.0, "benchmark_return_pct": 1.0, "neutral_band_pct": 2.0},
                "pit_snapshot_raw": {"prices": [{"ticker": "TSLA", "price": 250.0}], "technicals": []},
            },
        }
    }

    refusal_prose = (
        "Error: unable to determine whether the stock is bullish or bearish "
        "because data failed to load. Do not buy or sell on this message."
    )
    garbled = "garbled nonsense output without any structured decision"
    intentional_no_edge = 'Insufficient catalyst clarity.\n```json\n{"signal": "NO_EDGE", "conviction": 1}\n```'
    labeled_header_only = "Thesis: momentum improving on volume.\n**Verdict:** BEARISH\nRisk: macro."
    ambiguous_header = "Verdict: BULLISH or BEARISH — cannot decide without earnings."

    shard = {
        "outputs": [
            # Cell 1 (NVDA): 4/4 garbled specialists + refusal prose single_llm -> BOTH unparsed=1, abstained=0!
            {
                "cell_id": "t1b__NVDA__2026-03-06",
                "track": "track_1b_unblinded",
                "anonymized": False,
                "full_desk": {
                    "Supply Chain Analyst": garbled,
                    "Value Analyst": garbled,
                    "Momentum Analyst": refusal_prose,
                    "Risk Analyst": ambiguous_header,
                },
                "single_llm": refusal_prose,
            },
            # Cell 2 (MSFT): 4/4 intentional NO_EDGE specialists + labeled header BEARISH single_llm
            {
                "cell_id": "t1b__MSFT__2026-03-06",
                "track": "track_1b_unblinded",
                "anonymized": False,
                "full_desk": {
                    "Supply Chain Analyst": intentional_no_edge,
                    "Value Analyst": intentional_no_edge,
                    "Momentum Analyst": intentional_no_edge,
                    "Risk Analyst": intentional_no_edge,
                },
                "single_llm": labeled_header_only,
            },
            # Cell 3 (LLY): labeled header Action: BUY across specialists + ambiguous header single_llm
            {
                "cell_id": "t1b__LLY__2026-03-06",
                "track": "track_1b_unblinded",
                "anonymized": False,
                "full_desk": {
                    "Supply Chain Analyst": "Signal: BULLISH",
                    "Value Analyst": "Action: BUY",
                    "Momentum Analyst": "Verdict: BULLISH",
                    "Risk Analyst": "Signal: NO EDGE",
                },
                "single_llm": ambiguous_header,
            },
        ]
    }

    res = bs.grade_backtest_outputs([shard], gt, n_resamples=300, seed=42)
    _assert_all_floats_finite(res)

    desk_cells = {c["ticker"]: c for c in res["graded_cells"]["unblinded_full_desk"]}
    single_cells = {c["ticker"]: c for c in res["graded_cells"]["unblinded_single_llm"]}

    # 1) NVDA 4/4 unparseable specialists -> predicted_direction=None, conviction=None (NOT NO_EDGE!)
    assert desk_cells["NVDA"]["predicted_direction"] is None
    assert desk_cells["NVDA"]["conviction"] is None
    assert desk_cells["NVDA"]["hit"] is None
    assert all(v["unparsed"] is True and v["direction"] is None for v in desk_cells["NVDA"]["analyst_votes"])

    # 2) MSFT 4/4 intentional NO_EDGE -> predicted_direction='NO_EDGE' (abstained, NOT unparsed!)
    assert desk_cells["MSFT"]["predicted_direction"] == "NO_EDGE"
    assert desk_cells["MSFT"]["hit"] is None

    # 3) LLY explicit labeled headers -> parsed cleanly as BUY (hit on +1.5%)
    assert desk_cells["LLY"]["predicted_direction"] == "BUY"
    assert desk_cells["LLY"]["hit"] is True

    # Desk ITT counts: 3 attempted, 1 unparsed (NVDA), 1 abstained (MSFT), 1 directional hit (LLY)
    desk_itt = res["cohorts"]["unblinded_full_desk"]["itt"]
    assert desk_itt["attempted"] == 3
    assert desk_itt["completed"] == 3
    assert desk_itt["unparsed"] == 1
    assert desk_itt["abstained"] == 1
    assert desk_itt["directional_hits"] == 1

    # Single-LLM: refusal prose (NVDA) & ambiguous header (LLY) -> None (unparsed=2); MSFT labeled header -> BEARISH (hit on -2.0%)
    assert single_cells["NVDA"]["predicted_direction"] is None
    assert single_cells["LLY"]["predicted_direction"] is None
    assert single_cells["MSFT"]["predicted_direction"] == "BEARISH"
    assert single_cells["MSFT"]["hit"] is True
    single_itt = res["cohorts"]["unblinded_single_llm"]["itt"]
    assert single_itt["unparsed"] == 2
    assert single_itt["abstained"] == 0
    assert single_itt["directional_hits"] == 1

    # 4) Omitted TSLA cell surfaced explicitly in provenance.missing_gt_cell_ids AND Markdown warning
    assert res["provenance"]["missing_gt_cell_ids"] == {
        "unblinded_full_desk": ["t1b__TSLA__2026-03-06"],
        "unblinded_single_llm": ["t1b__TSLA__2026-03-06"],
    }
    assert res["provenance"]["missing_gt_cell_counts"] == {
        "unblinded_full_desk": 1,
        "unblinded_single_llm": 1,
    }
    md = bs.render_markdown_report(res)
    assert "Missing Ground-Truth Cells Warning" in md
    assert "t1b__TSLA__2026-03-06" in md


# ── 11. Multi-Horizon (5d + 20d), Verdict Policy, Regimes, Friction & Cross-Wave ──


def test_multi_horizon_verdict_policy_regimes_friction_and_cross_wave_cli(
    tmp_path: Path,
) -> None:
    """End-to-end test of 5d + 20d grading, verdict_policy (baseline/quorum/both),
    pit-enrichment VIXCLS/fundamentals regime splits, 1x vs 2x friction stress,
    conviction frontier, and --compare-runs cross-wave comparison CLI."""
    specs = [
        # (tk, comp, cut, spot, vix, has_fund, chg5, b5, chg20, b20, quorum_strong)
        ("NVDA", "NVIDIA", "2026-03-06", 130.0, 24.5, True, 4.0, 1.0, 9.0, 2.0, True),
        ("0700.HK", "Tencent", "2026-03-06", 400.0, 24.5, False, -3.5, -0.5, -7.0, -1.0, True),
        ("MSFT", "Microsoft", "2026-04-03", 410.0, 15.2, True, -2.0, 0.5, 5.5, 1.5, False),
        ("9988.HK", "Alibaba", "2026-04-03", 100.0, 15.2, False, 1.0, 0.5, -4.0, 0.5, False),
    ]
    gt_cells: dict[str, dict[str, Any]] = {}
    outputs: list[dict[str, Any]] = []

    for tk, comp, cut, spot, vix, has_fund, chg5, b5, chg20, b20, strong in specs:
        cid = f"t1b__{tk}__{cut}"
        fund_list = [
            {
                "ticker": tk,
                "availability": "ok" if has_fund else "unavailable_hkex_pit",
                "ttm_revenue": 120_000_000_000.0 if has_fund else None,
                "gross_margin_pct": 72.5 if has_fund else None,
            }
        ]
        pit_raw = {
            "prices": [{"ticker": tk, "name": comp, "price": spot, "change_1w_pct": 1.0}],
            "technicals": [{"ticker": tk, "current_price": spot, "rsi_14": 55.0}],
            "macro": {
                "VIXCLS": {"value": vix, "spot": vix, "regime": "high" if vix >= 20 else "low"},
                "_regime": {"vix_spot": vix, "vix_high_20": vix >= 20},
            },
            "fundamentals": fund_list,
            "news": [],
        }
        gt_cells[cid] = {
            "cell_id": cid,
            "track": "track_1b_unblinded",
            "anonymized": False,
            "ticker": tk,
            "company": comp,
            "sector": "Tech",
            "market": horizon.market_of(tk),
            "cutoff": cut,
            "forward_return": {
                "change_pct": chg5,
                "benchmark_return_pct": b5,
                "benchmark_ticker": "2800.HK" if tk.endswith(".HK") else "SPY",
                "neutral_band_pct": 2.0,
                "horizon_days": 5,
            },
            "forward_return_20d": {
                "change_pct": chg20,
                "benchmark_return_pct": b20,
                "benchmark_ticker": "2800.HK" if tk.endswith(".HK") else "SPY",
                "neutral_band_pct": 4.0,
                "horizon_days": 20,
            },
            "pit_snapshot_raw": pit_raw,
        }

        sig5 = "BULLISH" if chg5 > 0 else "BEARISH"
        st20 = "BUY" if chg20 > 0 else "AVOID"
        p20 = 0.78 if chg20 > 0 else 0.22
        e20 = 7.5 if chg20 > 0 else -6.0
        ccy = "HK$" if tk.endswith(".HK") else "$"

        def _resp(sig: str, conv: int, med_stance: str, med_conv: int) -> str:
            payload = {
                "signal": sig,
                "conviction": conv,
                "probability_up": 0.75 if sig == "BULLISH" else (0.25 if sig == "BEARISH" else 0.50),
                "expected_move_pct": 3.0 if sig == "BULLISH" else (-3.0 if sig == "BEARISH" else 0.0),
                "horizon_days": 5,
                "horizons": {
                    "short": {"stance": "BUY" if sig == "BULLISH" else ("AVOID" if sig == "BEARISH" else "NO_EDGE"), "conviction": conv},
                    "medium": {
                        "stance": med_stance,
                        "conviction": med_conv,
                        "probability_up": p20,
                        "expected_move_pct": e20,
                        "why": "20d trend and fundamental alignment",
                    },
                },
            }
            return f"{tk} at {ccy}{spot:.2f} RSI 55.0.\n```json\n{json.dumps(payload)}\n```"

        if strong:
            # 3 agreeing strong directional specialists (conv 4) + 1 NO_EDGE -> passes quorum!
            desk = {
                "Supply Chain Analyst": _resp(sig5, 4, st20, 4),
                "Value Analyst": _resp(sig5, 4, st20, 4),
                "Momentum Analyst": _resp(sig5, 4, st20, 4),
                "Risk Analyst": _resp("NO_EDGE", 1, "NO_EDGE", 1),
            }
        else:
            # Lone weak directional specialist (conv 2) + 3 NO_EDGE -> baseline fires, quorum abstains!
            desk = {
                "Supply Chain Analyst": _resp("BULLISH", 2, st20, 2),
                "Value Analyst": _resp("NO_EDGE", 1, "NO_EDGE", 1),
                "Momentum Analyst": _resp("NO_EDGE", 1, "NO_EDGE", 1),
                "Risk Analyst": _resp("NO_EDGE", 1, "NO_EDGE", 1),
            }

        outputs.append({
            "cell_id": cid,
            "track": "track_1b_unblinded",
            "anonymized": False,
            "model": "test-model",
            "full_desk": desk,
            "single_llm": _resp(sig5, 3, st20, 3),
        })

    gt_path = tmp_path / "gt.json"
    shard_path = tmp_path / "shard.json"
    gt_path.write_text(json.dumps({"cells": gt_cells}), encoding="utf-8")
    shard_path.write_text(json.dumps({"outputs": outputs}), encoding="utf-8")

    # 1) Baseline policy keeps standard cohorts and computes automatic verdict_policy_ablation
    res_base = bs.grade_backtest_outputs(
        [shard_path], gt_path, n_resamples=300, seed=42, verdict_policy="baseline"
    )
    _assert_all_floats_finite(res_base)
    assert "unblinded_full_desk_quorum" not in res_base["cohorts"]
    assert res_base["cohorts"]["unblinded_full_desk"]["itt"]["directional_graded"] == 4
    assert res_base["cohorts"]["unblinded_full_desk"]["itt"]["abstained"] == 0

    # 2) Both policy adds quorum cohort explicitly
    base_json = tmp_path / "base.json"
    both_json = tmp_path / "both.json"
    both_md = tmp_path / "both.md"
    rc = bs.main([
        "--shards", str(shard_path),
        "--ground-truth", str(gt_path),
        "--verdict-policy", "both",
        "--bootstrap-b", "300",
        "--seed", "42",
        "--report-md", str(both_md),
        "--output-json", str(both_json),
    ])
    assert rc == 0
    res_both = json.loads(both_json.read_text(encoding="utf-8"))
    assert "unblinded_full_desk_quorum" in res_both["cohorts"]
    q_itt = res_both["cohorts"]["unblinded_full_desk_quorum"]["itt"]
    # Quorum gates out the 2 weak lone-analyst cells -> 2 abstained, 2/2 directional hits!
    assert q_itt["abstained"] == 2
    assert q_itt["directional_graded"] == 2
    assert q_itt["directional_hits"] == 2
    assert q_itt["directional_hit_rate"] == 1.0

    # Multi-horizon 20d scorecard populated cleanly
    ub = res_both["cohorts"]["unblinded_full_desk"]
    assert ub["horizons"]["has_20d_ground_truth"] is True
    assert ub["horizons"]["20d"]["available"] is True
    assert ub["horizons"]["20d"]["itt"]["directional_graded"] == 4
    assert ub["horizons"]["20d"]["itt"]["directional_hits"] == 4

    # Regime partitions conserve total N=4
    reg = ub["regimes"]
    assert reg["market"]["partition_total_n"] == 4
    assert reg["vix"]["partition_total_n"] == 4
    assert reg["vix"]["buckets"]["high_vix"]["n_cells"] == 2
    assert reg["vix"]["buckets"]["calm_vix"]["n_cells"] == 2
    assert reg["fundamentals"]["partition_total_n"] == 4
    assert reg["fundamentals"]["buckets"]["fundamental_enriched"]["n_cells"] == 2
    assert reg["fundamentals"]["buckets"]["technical_only"]["n_cells"] == 2

    # Report renders all new Sections 10-13
    md_text = both_md.read_text(encoding="utf-8")
    for sec in (
        "## 10. Multi-Horizon Scorecard (5d Short vs 20d Medium)",
        "## 11. Verdict Policy Sensitivity (Baseline vs Calibrated Quorum Gating)",
        "## 12. Regime-Stratified Breakdown & Conviction Threshold Frontier",
        "## 13. Transaction-Cost Stress Sensitivity",
    ):
        assert sec in md_text

    # 3) Cross-wave comparison CLI works cleanly across runs
    base_json.write_text(json.dumps(res_base, allow_nan=False), encoding="utf-8")
    cmp_md = tmp_path / "cross_wave.md"
    cmp_json = tmp_path / "cross_wave.json"
    rc_cmp = bs.main([
        "--compare-runs", str(base_json), str(both_json),
        "--compare-labels", "Wave 0 Baseline", "Wave 1 Enriched",
        "--compare-cohort", "unblinded_full_desk",
        "--report-md", str(cmp_md),
        "--output-json", str(cmp_json),
    ])
    assert rc_cmp == 0
    assert cmp_md.exists() and cmp_json.exists()
    cmp_text = cmp_md.read_text(encoding="utf-8")
    assert "Wave 0 Baseline" in cmp_text
    assert "Wave 1 Enriched" in cmp_text
    assert "20-Trading-Day Medium-Horizon Comparison" in cmp_text


