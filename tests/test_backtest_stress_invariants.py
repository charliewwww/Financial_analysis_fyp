"""
Exhaustive Property-Based & Stress Invariant Test Suite for MarketPulse Evaluation Engines.

Verifies mathematical invariants, boundary conditions, and stress resilience across
``evals/backtest_stats.py`` and ``evals/prospective_ledger.py``:
  1. Bit-for-bit row-order permutation invariance across all stats, bootstrap CIs,
     IC/ICIR, portfolio equity curves, friction sensitivity, regimes, multi-horizon,
     and paired McNemar diffs.
  2. Shard-order and inner-entry permutation invariance in ``grade_backtest_outputs``.
  3. Strictly monotonic friction impact: ``net(2x_bps) <= net(1x_bps) <= gross(0x)``
     across hand-calculated US/HKEX cases AND randomized multi-market stress trials.
  4. Exact deterministic reproducibility under fixed ``seed=42``.
  5. Zero-division, empty-cohort, all-abstain, all-HOLD, all-error, constant-signal,
     all-up/all-down outcome, ``NaN``/``Inf``/``bool`` sanitization, and single-date
     (``T=1``) / single-cell (``N=1``) underpowered guards.
  6. Multi-horizon ``5d`` + ``20d`` exact hand-calculated verification & deltas.
  7. Regime-split partition conservation (``sum(subset_n) == total_n``) across Market,
     VIX (exact ``vix == 20.0`` boundary), and Fundamentals (SEC XBRL vs HKEX unavailable).
  8. Conviction threshold frontier monotonic coverage & hand-calculated L/O & L/S returns.
  9. Calibrated quorum gating rules & baseline-vs-quorum ablation accuracy.
 10. Cross-wave comparison report accuracy (including backward compatibility with
     Wave 0 price-only JSONs lacking new keys, plus live read-only validation of the
     real Wave 0 Helium results JSON and Week 1 immutable prospective ledger hash chain).
"""

from __future__ import annotations

import json
import math
import random
from pathlib import Path
from typing import Any

import pytest

from app.core.builtin_agents import BUILTIN_AGENTS
from app.schemas.analysis import ChiefVerdictAnalystView
from app.services import horizon, performance
from evals import backtest_stats as bs
from evals import prospective_ledger as pl


REPO_ROOT = Path(__file__).resolve().parents[1]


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


def _make_cell(
    ticker: str,
    cutoff: str,
    direction: str | None,
    chg5: float,
    bench5: float | None = 0.5,
    *,
    conviction: int | None = 3,
    prob_up: float | None = None,
    exp_move: float | None = None,
    dir20: str | None = None,
    conv20: int | None = None,
    prob20: float | None = None,
    exp20: float | None = None,
    chg20: float | None = None,
    bench20: float | None = None,
    vix: float | None = None,
    has_fundamentals: bool | None = None,
    prior_1w: float | None = None,
    error: str | None = None,
    mode: str = "full-desk",
) -> dict[str, Any]:
    rec: dict[str, Any] = {
        "cell_id": f"{ticker}|{cutoff}|{mode}",
        "ticker": ticker,
        "cutoff": cutoff,
        "market": horizon.market_of(ticker),
        "mode": mode,
        "error": error,
        "predicted_direction": direction,
        "conviction": conviction,
        "probability_up": prob_up,
        "expected_move_pct": exp_move,
        "actual": {
            "change_pct": chg5,
            "benchmark_return_pct": bench5,
            "benchmark_ticker": "2800.HK" if ticker.endswith(".HK") else "SPY",
            "neutral_band_pct": 2.0,
            "prior_1w_change_pct": prior_1w,
        },
    }
    if chg20 is not None:
        rec["forward_return_20d"] = {
            "change_pct": chg20,
            "benchmark_return_pct": bench20,
            "benchmark_ticker": "2800.HK" if ticker.endswith(".HK") else "SPY",
            "neutral_band_pct": 4.0,
            "horizon_days": 20,
        }
    if dir20 is not None:
        rec["predicted_direction_20d"] = dir20
    if conv20 is not None:
        rec["conviction_20d"] = conv20
    if prob20 is not None:
        rec["probability_up_20d"] = prob20
    if exp20 is not None:
        rec["expected_move_pct_20d"] = exp20
    if vix is not None:
        rec["vix"] = vix
    if has_fundamentals is not None:
        rec["has_fundamentals"] = has_fundamentals
    return rec


def _rich_multi_regime_cohort() -> list[dict[str, Any]]:
    dates = [
        "2026-03-06", "2026-04-03", "2026-05-01", "2026-05-29",
        "2026-06-26", "2026-07-24",
    ]
    tickers = ["NVDA", "MSFT", "0700.HK", "9988.HK"]
    cells: list[dict[str, Any]] = []
    for d_idx, dt in enumerate(dates):
        vix = 23.5 if d_idx % 2 == 0 else 16.0
        for t_idx, tk in enumerate(tickers):
            is_us = not tk.endswith(".HK")
            sign5 = 1.0 if (d_idx + t_idx) % 2 == 0 else -1.0
            chg5 = sign5 * (2.5 + 0.6 * t_idx + 0.3 * d_idx)
            bench5 = 0.4 * sign5
            # Make some BUY, some SELL, some HOLD, some NO_EDGE
            if d_idx == 2 and t_idx == 3:
                dir5, conv5 = "NO_EDGE", 1
            elif d_idx == 4 and t_idx == 1:
                dir5, conv5 = "HOLD", 2
            else:
                # Hit most calls, miss one to avoid degenerate 100% hit rate
                if d_idx == 1 and t_idx == 0:
                    dir5 = "SELL" if chg5 > 0 else "BUY"
                    conv5 = 2
                else:
                    dir5 = "BUY" if chg5 > 0 else "SELL"
                    conv5 = 2 + ((d_idx + t_idx) % 4)  # 2, 3, 4, 5

            chg20 = chg5 * 1.9 + (0.8 if is_us else -0.6)
            bench20 = bench5 * 2.2
            dir20 = "BUY" if chg20 > 0 else "AVOID"
            prob5 = 0.72 if dir5 == "BUY" else (0.28 if dir5 == "SELL" else 0.50)
            prob20 = 0.76 if dir20 == "BUY" else 0.24
            exp5 = 2.2 + 0.5 * t_idx if dir5 == "BUY" else -(2.0 + 0.4 * t_idx)
            exp20 = 5.5 + 0.8 * t_idx if dir20 == "BUY" else -(5.0 + 0.7 * t_idx)

            cells.append(
                _make_cell(
                    tk, dt, dir5, chg5, bench5,
                    conviction=conv5, prob_up=prob5, exp_move=exp5,
                    dir20=dir20, conv20=min(5, conv5), prob20=prob20, exp20=exp20,
                    chg20=chg20, bench20=bench20,
                    vix=vix, has_fundamentals=is_us, prior_1w=chg5 * 0.5,
                )
            )
    return cells


# ── 1-3. Row-Order & Shard-Order Permutation Invariance ──────────────────────


def test_permutation_invariance_summarize_cohort_all_metrics() -> None:
    """Arbitrary row permutations produce bit-identical stats across ALL engines."""
    base = _rich_multi_regime_cohort()
    ref = bs.summarize_cohort(base, label="perm_ref", n_resamples=600, block_length=2, seed=42)
    _assert_all_floats_finite(ref)

    rng = random.Random(20270101)
    for trial in range(5):
        shuffled = list(base)
        rng.shuffle(shuffled)
        cand = bs.summarize_cohort(shuffled, label="perm_ref", n_resamples=600, block_length=2, seed=42)
        assert cand == ref, f"Permutation drift on trial {trial}"


def test_permutation_invariance_paired_comparison_and_mcnemar() -> None:
    """Shuffling Cohort A and Cohort B independently produces bit-identical McNemar & paired CIs."""
    cohort_a = _rich_multi_regime_cohort()
    cohort_b = [
        {**c, "predicted_direction": "BUY" if idx % 3 == 0 else "SELL"}
        for idx, c in enumerate(cohort_a)
    ]

    ref = bs.compare_paired_cohorts(
        cohort_a, cohort_b, label_a="A", label_b="B", n_resamples=600, block_length=2, seed=42
    )
    _assert_all_floats_finite(ref)

    rng = random.Random(999)
    for _ in range(4):
        shuf_a = list(cohort_a)
        shuf_b = list(cohort_b)
        rng.shuffle(shuf_a)
        rng.shuffle(shuf_b)
        cand = bs.compare_paired_cohorts(
            shuf_a, shuf_b, label_a="A", label_b="B", n_resamples=600, block_length=2, seed=42
        )
        assert cand == ref


def test_permutation_invariance_grade_backtest_outputs_shard_and_entry_order(
    tmp_path: Path,
) -> None:
    """Reordering shards AND entries inside shards produces bit-identical graded outputs."""
    gt_cells: dict[str, dict[str, Any]] = {}
    entries: list[dict[str, Any]] = []
    for dt in ("2026-03-06", "2026-04-03", "2026-05-01"):
        for tk, spot, chg5, chg20 in (("NVDA", 130.0, 3.5, 8.0), ("0700.HK", 380.0, -3.0, -6.5)):
            cid = f"t1b__{tk}__{dt}"
            gt_cells[cid] = {
                "cell_id": cid,
                "track": "track_1b_unblinded",
                "anonymized": False,
                "ticker": tk,
                "cutoff": dt,
                "forward_return": {"change_pct": chg5, "benchmark_return_pct": 0.5, "neutral_band_pct": 2.0},
                "forward_return_20d": {"change_pct": chg20, "benchmark_return_pct": 1.0, "neutral_band_pct": 4.0},
                "pit_snapshot_raw": {"prices": [{"ticker": tk, "price": spot}], "technicals": []},
            }
            sig = "BULLISH" if chg5 > 0 else "BEARISH"
            st20 = "BUY" if chg20 > 0 else "AVOID"
            resp = (
                f"Signal: {sig}\n```json\n"
                + json.dumps({
                    "signal": sig, "conviction": 4, "probability_up": 0.7 if chg5 > 0 else 0.3,
                    "expected_move_pct": 2.5 if chg5 > 0 else -2.5,
                    "horizons": {"medium": {"stance": st20, "conviction": 4, "probability_up": 0.75 if chg20 > 0 else 0.25, "expected_move_pct": 6.0 if chg20 > 0 else -6.0}},
                })
                + "\n```"
            )
            entries.append({
                "cell_id": cid,
                "track": "track_1b_unblinded",
                "anonymized": False,
                "full_desk": {a.name: resp for a in BUILTIN_AGENTS},
                "single_llm": resp,
            })

    gt = {"cells": gt_cells}
    s1 = {"outputs": entries[:3]}
    s2 = {"outputs": entries[3:]}
    s1_rev = {"outputs": list(reversed(entries[:3]))}
    s2_rev = {"outputs": list(reversed(entries[3:]))}

    r_fwd = bs.grade_backtest_outputs([s1, s2], gt, n_resamples=400, seed=42, verdict_policy="both")
    r_rev = bs.grade_backtest_outputs([s2_rev, s1_rev], gt, n_resamples=400, seed=42, verdict_policy="both")
    assert r_fwd["cohorts"] == r_rev["cohorts"]
    assert r_fwd["paired_analysis"] == r_rev["paired_analysis"]
    assert r_fwd["verdict_policy_ablation"] == r_rev["verdict_policy_ablation"]


# ── 4-5. Strictly Monotonic Friction Impact (Gross >= 1x >= 2x) ──────────────


def test_strictly_monotonic_friction_impact_hand_calculated_us_and_hk() -> None:
    """Verify exact 0x (0 bps) >= 1x (15/40 bps) >= 2x (30/80 bps) drag on US + HKEX."""
    cells = [
        # US BUY +4.0% vs SPY +1.0% -> gross excess +3.00%, 1x +2.85%, 2x +2.70%
        _make_cell("NVDA", "2026-03-06", "BUY", 4.0, 1.0, chg20=8.0, bench20=2.0, dir20="BUY"),
        # HK SELL -5.0% vs 2800.HK -1.0% -> gross excess +4.00%, 1x +3.60%, 2x +3.20%
        _make_cell("0700.HK", "2026-03-06", "SELL", -5.0, -1.0, chg20=-9.0, bench20=-2.0, dir20="AVOID"),
        # US BUY +2.0% vs SPY +0.5% -> gross excess +1.50%, 1x +1.35%, 2x +1.20%
        _make_cell("MSFT", "2026-04-03", "BUY", 2.0, 0.5, chg20=5.0, bench20=1.0, dir20="BUY"),
        # HK BUY +3.0% vs 2800.HK +1.0% -> gross excess +2.00%, 1x +1.60%, 2x +1.20%
        _make_cell("9988.HK", "2026-04-03", "BUY", 3.0, 1.0, chg20=6.0, bench20=1.5, dir20="BUY"),
    ]

    fs = bs.compute_friction_sensitivity(cells)
    _assert_all_floats_finite(fs)

    g0, s1, s2 = fs["gross_0x"], fs["standard_1x"], fs["stressed_2x"]
    # Exact averages: (3.0+4.0+1.5+2.0)/4 = 2.625%; avg friction = (15+40+15+40)/4 = 27.5 bps = 0.275%
    assert g0["avg_net_excess_return_pct"] == pytest.approx(2.625, abs=1e-4)
    assert s1["avg_net_excess_return_pct"] == pytest.approx(2.625 - 0.275, abs=1e-4)
    assert s2["avg_net_excess_return_pct"] == pytest.approx(2.625 - 0.550, abs=1e-4)
    assert fs["drag_2x_vs_1x"]["avg_net_excess_drag_pct"] == pytest.approx(-0.275, abs=1e-4)

    # Strict inequality when directional trades exist
    assert s2["avg_net_strategy_return_pct"] < s1["avg_net_strategy_return_pct"] < g0["avg_net_strategy_return_pct"]
    assert s2["avg_net_excess_return_pct"] < s1["avg_net_excess_return_pct"] < g0["avg_net_excess_return_pct"]
    assert s2["long_only"]["compounded_return_pct"] < s1["long_only"]["compounded_return_pct"] < g0["long_only"]["compounded_return_pct"]
    assert s2["long_short"]["compounded_return_pct"] < s1["long_short"]["compounded_return_pct"] < g0["long_short"]["compounded_return_pct"]
    assert s2["us_friction_bps"] == 30.0 and s2["hk_friction_bps"] == 80.0
    assert s1["us_friction_bps"] == 15.0 and s1["hk_friction_bps"] == 40.0
    assert g0["us_friction_bps"] == 0.0 and g0["hk_friction_bps"] == 0.0


def test_monotonic_friction_property_across_20_randomized_trials() -> None:
    """Property check: net(2x) <= net(1x) <= gross(0x) holds across 20 random multi-market universes."""
    rng = random.Random(4242)
    tickers = ["NVDA", "MSFT", "LLY", "TSLA", "0700.HK", "9988.HK", "1299.HK", "3690.HK"]
    dates = ["2026-03-06", "2026-04-03", "2026-05-01", "2026-05-29", "2026-06-26"]
    dirs = ["BUY", "SELL", "HOLD", "NO_EDGE"]

    for _ in range(20):
        trial_cells = [
            _make_cell(
                tk, dt, rng.choice(dirs),
                rng.uniform(-12.0, 12.0), rng.uniform(-5.0, 5.0),
                conviction=rng.randint(1, 5),
            )
            for dt in dates
            for tk in tickers
        ]
        fs = bs.compute_friction_sensitivity(trial_cells)
        g0, s1, s2 = fs["gross_0x"], fs["standard_1x"], fs["stressed_2x"]
        if g0["avg_net_strategy_return_pct"] is not None:
            assert s2["avg_net_strategy_return_pct"] <= s1["avg_net_strategy_return_pct"] + 1e-9
            assert s1["avg_net_strategy_return_pct"] <= g0["avg_net_strategy_return_pct"] + 1e-9
        if g0["avg_net_excess_return_pct"] is not None:
            assert s2["avg_net_excess_return_pct"] <= s1["avg_net_excess_return_pct"] + 1e-9
            assert s1["avg_net_excess_return_pct"] <= g0["avg_net_excess_return_pct"] + 1e-9
        assert s2["long_only"]["compounded_return_pct"] <= s1["long_only"]["compounded_return_pct"] + 1e-9
        assert s1["long_only"]["compounded_return_pct"] <= g0["long_only"]["compounded_return_pct"] + 1e-9
        assert s2["long_short"]["compounded_return_pct"] <= s1["long_short"]["compounded_return_pct"] + 1e-9
        assert s1["long_short"]["compounded_return_pct"] <= g0["long_short"]["compounded_return_pct"] + 1e-9


# ── 6. Exact Deterministic Reproducibility Under Fixed Seed ──────────────────


def test_exact_deterministic_reproducibility_seed_42() -> None:
    """Repeated calls with seed=42 produce bit-identical JSON outputs across all sub-engines."""
    cells = _rich_multi_regime_cohort()
    r1 = bs.summarize_cohort(cells, label="det", n_resamples=800, block_length=2, seed=42)
    r2 = bs.summarize_cohort(cells, label="det", n_resamples=800, block_length=2, seed=42)
    r3 = bs.summarize_cohort(cells, label="det", n_resamples=800, block_length=2, seed=42)

    s1 = json.dumps(r1, sort_keys=True, allow_nan=False)
    s2 = json.dumps(r2, sort_keys=True, allow_nan=False)
    s3 = json.dumps(r3, sort_keys=True, allow_nan=False)
    assert s1 == s2 == s3

    # Different seed preserves deterministic point estimates while updating RNG seed metadata
    r_alt = bs.summarize_cohort(cells, label="det", n_resamples=800, block_length=2, seed=1337)
    assert r_alt["itt"] == r1["itt"]
    assert r_alt["portfolio"] == r1["portfolio"]
    assert r_alt["rank_ic"] == r1["rank_ic"]
    assert r_alt["bootstrap"]["seed"] == 1337


# ── 7-9. Zero-Division, Degenerate, NaN/Inf/Bool & T=1 Resilience ────────────


@pytest.mark.parametrize(
    "case_name,cohort",
    [
        ("empty", []),
        ("all_error", [_make_cell("NVDA", "2026-03-06", "BUY", 3.0, 0.5, error="timeout")]),
        ("all_abstain", [
            _make_cell("NVDA", "2026-03-06", "NO_EDGE", 3.0, 0.5, chg20=5.0, bench20=1.0, dir20="NO_EDGE"),
            _make_cell("0700.HK", "2026-04-03", "NO_EDGE", -2.0, -0.5, chg20=-4.0, bench20=-1.0, dir20="NO_EDGE"),
        ]),
        ("all_hold", [
            _make_cell("NVDA", "2026-03-06", "HOLD", 0.5, 0.2),
            _make_cell("MSFT", "2026-04-03", "HOLD", -0.8, 0.1),
        ]),
        ("all_unparsed", [
            _make_cell("NVDA", "2026-03-06", None, 2.0, 0.5),
            _make_cell("MSFT", "2026-04-03", None, -1.5, 0.0),
        ]),
        ("all_up_zero_clim_var", [
            _make_cell("NVDA", "2026-03-06", "BUY", 2.0, 0.5, prob_up=0.7, exp_move=2.0),
            _make_cell("MSFT", "2026-04-03", "BUY", 3.0, 0.5, prob_up=0.8, exp_move=2.0),
            _make_cell("LLY", "2026-05-01", "BUY", 1.5, 0.5, prob_up=0.6, exp_move=2.0),
        ]),
        ("all_down_zero_clim_var", [
            _make_cell("NVDA", "2026-03-06", "SELL", -2.0, 0.5, prob_up=0.3, exp_move=-2.0),
            _make_cell("MSFT", "2026-04-03", "SELL", -3.0, 0.5, prob_up=0.2, exp_move=-3.0),
            _make_cell("LLY", "2026-05-01", "SELL", -1.5, 0.5, prob_up=0.4, exp_move=-1.5),
        ]),
    ],
)
def test_degenerate_cohorts_zero_division_and_allow_nan_false(
    case_name: str, cohort: list[dict[str, Any]]
) -> None:
    """Every degenerate cohort produces finite JSON (allow_nan=False) with zero crashes."""
    summary = bs.summarize_cohort(cohort, label=case_name, n_resamples=250, seed=42)
    _assert_all_floats_finite(summary)
    serialized = json.dumps(summary, allow_nan=False)
    assert "NaN" not in serialized and "Infinity" not in serialized
    assert summary["regimes"]["market"]["partition_total_n"] == len(cohort)
    assert summary["regimes"]["vix"]["partition_total_n"] == len(cohort)
    assert summary["regimes"]["fundamentals"]["partition_total_n"] == len(cohort)


def test_nan_inf_bool_and_malformed_inputs_sanitization() -> None:
    """Non-finite floats (NaN/Inf/-Inf), booleans, and out-of-range probs are cleanly sanitized."""
    toxic_cells = [
        {
            "ticker": "NVDA",
            "cutoff": "2026-03-06",
            "predicted_direction": "BUY",
            "conviction": True,
            "probability_up": float("nan"),
            "expected_move_pct": float("inf"),
            "vix": float("nan"),
            "has_fundamentals": "not-a-bool",
            "actual": {"change_pct": float("nan"), "benchmark_return_pct": float("-inf")},
            "forward_return_20d": {"change_pct": float("inf"), "benchmark_return_pct": float("nan")},
        },
        {
            "ticker": "0700.HK",
            "cutoff": "2026-04-03",
            "predicted_direction": "SELL",
            "conviction": False,
            "probability_up": 150.0,  # out of range even after /100
            "expected_move_pct": float("-inf"),
            "vix": -5.0,  # negative VIX invalid
            "actual": {"change_pct": -3.0, "benchmark_return_pct": False},
            "forward_return_20d": {"change_pct": -6.0, "benchmark_return_pct": True},
            "predicted_direction_20d": "AVOID",
            "probability_up_20d": float("inf"),
            "expected_move_pct_20d": float("nan"),
        },
    ]
    summary = bs.summarize_cohort(toxic_cells, label="toxic", n_resamples=200, seed=42)
    _assert_all_floats_finite(summary)
    json.dumps(summary, allow_nan=False)
    assert summary["regimes"]["vix"]["buckets"]["unknown_vix"]["n_cells"] == 2
    assert summary["calibration"]["n"] == 0
    assert summary["horizons"]["20d"]["available"] is True
    assert summary["horizons"]["20d"]["itt"]["directional_hits"] == 1


def test_single_date_t1_and_single_cell_underpowered_guards() -> None:
    """Single cutoff date (T=1) and single cell (N=1) never emit fake bootstrap p-values or Sharpe."""
    t1_cells = [
        _make_cell("NVDA", "2026-03-06", "BUY", 4.0, 1.0, prob_up=0.75, exp_move=3.0, chg20=9.0, bench20=2.0, dir20="BUY"),
        _make_cell("MSFT", "2026-03-06", "BUY", 2.0, 1.0, prob_up=0.65, exp_move=2.0, chg20=5.0, bench20=2.0, dir20="BUY"),
        _make_cell("0700.HK", "2026-03-06", "SELL", -3.0, -0.5, prob_up=0.30, exp_move=-2.5, chg20=-7.0, bench20=-1.0, dir20="AVOID"),
    ]
    for cohort in (t1_cells, t1_cells[:1]):
        res = bs.summarize_cohort(cohort, label="t1", n_resamples=300, seed=42)
        _assert_all_floats_finite(res)
        for hkey in ("5d", "20d"):
            h = res["horizons"][hkey]
            b_cl = h["bootstrap"]["net_excess_return_pct"]["date_clustered"]
            b_mb = h["bootstrap"]["net_excess_return_pct"]["moving_block"]
            assert b_cl["underpowered_dates"] is True
            assert b_cl["ci_low"] is None and b_cl["p_value_gt_zero"] is None
            assert b_mb["underpowered_dates"] is True
            assert h["portfolio"]["periods"] == 1
            assert h["portfolio"]["long_only"]["annualized_sharpe"] is None
            assert h["portfolio"]["long_short"]["annualized_sharpe"] is None


# ── 10. Multi-Horizon 5d + 20d Exact Hand-Calculated Verification ────────────


def test_multi_horizon_5d_and_20d_hand_calculated_verification() -> None:
    """Exact hand-verified 5d vs 20d hit rates, net excess, Rank IC, Brier/BSS, L/O & L/S Sharpe."""
    # 3 monthly dates (28d spacing -> ppy = 2*365.25/56 = 13.0446) x 2 US tickers (15 bps = 0.0015)
    # 5d calls: 3/6 hits (50.0%); 20d calls: 6/6 hits (100.0%)!
    specs = [
        # (dt, tk, d5, c5, b5, p5, e5, d20, c20, b20, p20, e20)
        ("2026-03-06", "NVDA", "BUY",  4.0, 1.0, 0.80,  3.0, "BUY",   10.0, 2.0, 0.80,  8.0),
        ("2026-03-06", "MSFT", "BUY", -2.0, 1.0, 0.70,  1.0, "AVOID", -6.0, 2.0, 0.20, -5.0),
        ("2026-04-03", "NVDA", "BUY",  3.0, 0.5, 0.75,  2.5, "BUY",    8.0, 1.0, 0.85,  7.0),
        ("2026-04-03", "MSFT", "SELL", 2.0, 0.5, 0.30, -1.5, "AVOID", -4.0, 1.0, 0.25, -4.0),
        ("2026-05-01", "NVDA", "SELL",-4.0, 0.0, 0.20, -3.0, "AVOID", -8.0, 0.0, 0.15, -7.0),
        ("2026-05-01", "MSFT", "BUY", -1.0, 0.0, 0.60,  1.0, "BUY",    6.0, 0.0, 0.75,  5.0),
    ]
    cells = [
        _make_cell(
            tk, dt, d5, c5, b5, prob_up=p5, exp_move=e5,
            dir20=d20, conv20=4, prob20=p20, exp20=e20, chg20=c20, bench20=b20,
        )
        for dt, tk, d5, c5, b5, p5, e5, d20, c20, b20, p20, e20 in specs
    ]

    mh = bs.compute_multi_horizon_summary(cells, n_resamples=500, block_length=2, seed=42)
    _assert_all_floats_finite(mh)
    assert mh["has_20d_ground_truth"] is True

    h5 = mh["5d"]
    h20 = mh["20d"]
    assert h5["itt"]["directional_hits"] == 3 and h5["itt"]["directional_graded"] == 6
    assert h5["itt"]["directional_hit_rate"] == 0.5
    assert h20["itt"]["directional_hits"] == 6 and h20["itt"]["directional_graded"] == 6
    assert h20["itt"]["directional_hit_rate"] == 1.0
    assert mh["comparison_20d_minus_5d"]["directional_hit_rate_20d_minus_5d"] == 0.5

    # Hand-calculated 20d net excess (all US 15 bps = 0.15%):
    # W1 NVDA BUY: (10-2) - 0.15 = +7.85; MSFT AVOID: -(-6-2) - 0.15 = +7.85
    # W2 NVDA BUY: (8-1) - 0.15 = +6.85; MSFT AVOID: -(-4-1) - 0.15 = +4.85
    # W3 NVDA AVOID: -(-8-0) - 0.15 = +7.85; MSFT BUY: (6-0) - 0.15 = +5.85
    # Mean 20d net excess = (7.85 + 7.85 + 6.85 + 4.85 + 7.85 + 5.85) / 6 = 41.10 / 6 = 6.85%
    assert h20["itt"]["avg_net_excess_return_pct"] == pytest.approx(6.85, abs=1e-4)

    # Hand-calculated 20d Brier & BSS:
    # (0.80,1)->0.04, (0.20,0)->0.04, (0.85,1)->0.0225, (0.25,0)->0.0625, (0.15,0)->0.0225, (0.75,1)->0.0625
    # sum = 0.25 -> BS = 0.25/6 = 0.0417; y_bar = 3/6 = 0.5 -> BS_clim = 0.25 -> BSS = 1 - 0.0417/0.25 = 0.8332
    expected_20d_pairs = [(p20, 1 if c20 > 0 else 0) for *_, c20, _, p20, _ in specs]
    assert h20["calibration"]["brier_score"] == horizon.brier_score(expected_20d_pairs)
    assert h20["calibration"]["brier_skill_score"] == horizon.brier_skill_score(expected_20d_pairs)

    # Hand-calculated 20d L/S period returns:
    # W1: ((0.10-0.0015) + (0.06-0.0015))/2 = 0.0785
    # W2: ((0.08-0.0015) + (0.04-0.0015))/2 = 0.0585
    # W3: ((0.08-0.0015) + (0.06-0.0015))/2 = 0.0685
    ls20_rets = [0.0785, 0.0585, 0.0685]
    ppy = 2 * 365.25 / 56.0
    assert h20["portfolio"]["long_short"]["annualized_sharpe"] == performance._calc_sharpe(ls20_rets, ppy)
    assert h20["rank_ic"]["pooled_rank_ic"] == 1.0


# ── 11-12. Regime Partition Conservation & Exact Boundaries ──────────────────


def test_regime_partition_conservation_partial_and_full_metadata() -> None:
    """sum(subset_n) == total_n holds across Market, VIX, and Fundamentals under both full & partial metadata."""
    full_cells = _rich_multi_regime_cohort()
    reg_full = bs.compute_regime_breakdowns(full_cells)
    n_full = len(full_cells)
    assert reg_full["total_n"] == n_full
    assert reg_full["market"]["partition_total_n"] == n_full
    assert reg_full["vix"]["partition_total_n"] == n_full
    assert reg_full["vix"]["buckets"]["unknown_vix"]["n_cells"] == 0
    assert (
        reg_full["vix"]["buckets"]["high_vix"]["n_cells"]
        + reg_full["vix"]["buckets"]["calm_vix"]["n_cells"]
        == n_full
    )
    assert reg_full["fundamentals"]["partition_total_n"] == n_full
    assert (
        reg_full["fundamentals"]["buckets"]["fundamental_enriched"]["n_cells"]
        + reg_full["fundamentals"]["buckets"]["technical_only"]["n_cells"]
        == n_full
    )

    # Partial VIX missingness (half have VIX, half do not) -> partition STILL sums to total_n!
    partial_cells = [
        {k: v for k, v in c.items() if not (idx % 3 == 0 and k == "vix")}
        for idx, c in enumerate(full_cells)
    ]
    reg_part = bs.compute_regime_breakdowns(partial_cells)
    assert reg_part["vix"]["partition_total_n"] == len(partial_cells)
    assert reg_part["vix"]["buckets"]["unknown_vix"]["n_cells"] == sum(
        1 for idx in range(len(partial_cells)) if idx % 3 == 0
    )


def test_vix_exact_boundary_20_and_hkex_unavailable_fundamentals_classification() -> None:
    """Verify exact VIX >= 20.0 boundary and SEC XBRL vs HKEX unavailable_hkex_pit classification."""
    cells = [
        # Exact VIX == 20.0 -> High-VIX! Multi-ticker fundamentals list with NVDA ok & 0700.HK unavailable!
        {
            **_make_cell("NVDA", "2026-03-06", "BUY", 3.0, 0.5),
            "pit_snapshot_raw": {
                "macro": {"VIXCLS": {"spot": 20.0, "value": 20.0}},
                "fundamentals": [
                    {"ticker": "NVDA", "availability": "ok", "ttm_revenue": 1.3e11},
                    {"ticker": "0700.HK", "availability": "unavailable_hkex_pit"},
                ],
            },
        },
        # VIX == 19.99 -> Calm-VIX! HKEX unavailable_hkex_pit -> Technical-Only (NOT polluted by NVDA in list!)
        {
            **_make_cell("0700.HK", "2026-03-06", "SELL", -2.5, -0.5),
            "pit_snapshot_raw": {
                "macro": {"_regime": {"vix_spot": 19.99}},
                "fundamentals": [
                    {"ticker": "NVDA", "availability": "ok", "ttm_revenue": 1.3e11},
                    {"ticker": "0700.HK", "availability": "unavailable_hkex_pit"},
                ],
            },
        },
        # No macro, no fundamentals -> unknown_vix + technical_only
        _make_cell("MSFT", "2026-04-03", "BUY", 2.0, 0.5),
    ]
    reg = bs.compute_regime_breakdowns(cells)
    assert reg["vix"]["buckets"]["high_vix"]["n_cells"] == 1
    assert reg["vix"]["buckets"]["calm_vix"]["n_cells"] == 1
    assert reg["vix"]["buckets"]["unknown_vix"]["n_cells"] == 1
    assert reg["vix"]["partition_total_n"] == 3
    assert reg["fundamentals"]["buckets"]["fundamental_enriched"]["n_cells"] == 1
    assert reg["fundamentals"]["buckets"]["technical_only"]["n_cells"] == 2
    assert reg["fundamentals"]["partition_total_n"] == 3


# ── 13. Conviction Threshold Frontier Monotonicity & Hand-Calculated Returns ─


def test_conviction_threshold_frontier_monotonic_coverage_and_hand_calc_returns() -> None:
    """Coverage & trade counts are monotonically non-increasing across conv >=2, >=3, >=4;
    gated-out calls earn 0% cash (0 bps) in equal-weighted buckets."""
    # 2 dates x 2 US stocks (15 bps = 0.0015):
    # W1: NVDA BUY conv=4 (+4.0% -> +0.0385), MSFT BUY conv=2 (-2.0% -> -0.0215)
    # W2: NVDA SELL conv=3 (-6.0% -> +0.0585 L/S, 0.0 L/O), MSFT BUY conv=4 (+2.0% -> +0.0185)
    cells = [
        _make_cell("NVDA", "2026-03-06", "BUY", 4.0, 0.5, conviction=4),
        _make_cell("MSFT", "2026-03-06", "BUY", -2.0, 0.5, conviction=2),
        _make_cell("NVDA", "2026-04-03", "SELL", -6.0, -0.5, conviction=3),
        _make_cell("MSFT", "2026-04-03", "BUY", 2.0, -0.5, conviction=4),
    ]
    frontier = bs.compute_conviction_frontier(cells, thresholds=(2, 3, 4))
    _assert_all_floats_finite(frontier)
    by_t = {r["threshold"]: r for r in frontier}

    # Monotonic coverage & trade counts
    assert by_t[4]["coverage_pct"] <= by_t[3]["coverage_pct"] <= by_t[2]["coverage_pct"]
    assert by_t[4]["long_short_trades"] <= by_t[3]["long_short_trades"] <= by_t[2]["long_short_trades"]
    assert by_t[4]["long_only_trades"] <= by_t[3]["long_only_trades"] <= by_t[2]["long_only_trades"]

    # Exact counts & hit rates:
    # conv >= 2: 4/4 cov=1.0, 3/4 hits = 0.75
    # conv >= 3: 3/4 cov=0.75, 3/3 hits = 1.0
    # conv >= 4: 2/4 cov=0.50, 2/2 hits = 1.0
    assert by_t[2]["coverage_pct"] == 1.0 and by_t[2]["active_hit_rate"] == 0.75
    assert by_t[3]["coverage_pct"] == 0.75 and by_t[3]["active_hit_rate"] == 1.0
    assert by_t[4]["coverage_pct"] == 0.50 and by_t[4]["active_hit_rate"] == 1.0

    # Hand-calculated L/O compounded for conv >= 4 (W1: (0.0385+0)/2 = +0.01925, W2: (0+0.0185)/2 = +0.00925)
    lo_c4 = round(((1.0 + 0.01925) * (1.0 + 0.00925) - 1.0) * 100.0, 4)
    assert by_t[4]["long_only_compounded_return_pct"] == lo_c4
    assert by_t[4]["long_short_compounded_return_pct"] == lo_c4
    # 2x friction must be strictly below 1x friction when trades > 0
    assert by_t[4]["long_only_compounded_2x_pct"] < by_t[4]["long_only_compounded_return_pct"]


# ── 14. Calibrated Quorum Gating Rules & Baseline vs Quorum Ablation ─────────


def test_quorum_gating_decision_boundary_matrix() -> None:
    """Exhaustive boundary verification of calibrated quorum gating rules."""
    ts = "2026-03-06T00:00:00+00:00"

    def _views(spec: list[tuple[str, int]]) -> list[ChiefVerdictAnalystView]:
        return [
            ChiefVerdictAnalystView(
                agent_id=i, agent_name=f"A{i}", signal=sig, conviction=conv, one_line="note"
            )
            for i, (sig, conv) in enumerate(spec, start=1)
        ]

    # 1) 1 lone analyst (conv 5) + 3 abstain -> NO_EDGE
    v1 = bs.quorum_rule_based_verdict("NVDA", _views([("BULLISH", 5)]), ts, total_specialists=4)
    assert v1.action == "NO_EDGE"

    # 2) 2v2 deadlocked split -> NO_EDGE
    v2 = bs.quorum_rule_based_verdict(
        "NVDA", _views([("BULLISH", 4), ("BULLISH", 4), ("BEARISH", 4), ("BEARISH", 4)]), ts, total_specialists=4
    )
    assert v2.action == "NO_EDGE"

    # 3) 2v1 net=1 < 2 -> NO_EDGE
    v3 = bs.quorum_rule_based_verdict(
        "NVDA", _views([("BULLISH", 4), ("BULLISH", 4), ("BEARISH", 3)]), ts, total_specialists=4
    )
    assert v3.action == "NO_EDGE"

    # 4) 2v0 low conviction (2, 2 -> avg 2.0 < 3.0) -> NO_EDGE
    v4 = bs.quorum_rule_based_verdict(
        "NVDA", _views([("BULLISH", 2), ("BULLISH", 2)]), ts, total_specialists=4
    )
    assert v4.action == "NO_EDGE"

    # 5) 2v0 boundary conviction (3, 3 -> avg 3.0 >= 3.0, net=2 >= 2) -> BUY
    v5 = bs.quorum_rule_based_verdict(
        "NVDA", _views([("BULLISH", 3), ("BULLISH", 3)]), ts, total_specialists=4
    )
    assert v5.action == "BUY"

    # 6) 3v1 with strong conviction (4, 4, 3 vs 2 -> net=2, opp_ratio=2/11=0.18 < 0.65) -> SELL
    v6 = bs.quorum_rule_based_verdict(
        "0700.HK",
        _views([("BEARISH", 4), ("BEARISH", 4), ("BEARISH", 3), ("BULLISH", 2)]),
        ts,
        total_specialists=4,
    )
    assert v6.action == "SELL"

    # 7) 3v1 where opposition weight >= 65% of winning weight (3,3,3 vs 5 -> 5/9=0.556 passes;
    #    with validation downweighting 0.5x on 2 bears: 1.5+1.5+3=6 vs 5 -> 5/6=0.833 >= 0.65 -> NO_EDGE!)
    v7 = bs.quorum_rule_based_verdict(
        "0700.HK",
        _views([("BEARISH", 3), ("BEARISH", 3), ("BEARISH", 3), ("BULLISH", 5)]),
        ts,
        weights={1: 0.5, 2: 0.5, 3: 1.0, 4: 1.0},
        total_specialists=4,
    )
    assert v7.action == "NO_EDGE"

    # 8) Clear neutral consensus (3 neutral, 1 abstain) -> HOLD
    v8 = bs.quorum_rule_based_verdict(
        "MSFT",
        _views([("NEUTRAL", 2), ("NEUTRAL", 2), ("NEUTRAL", 2)]),
        ts,
        total_specialists=4,
    )
    assert v8.action == "HOLD"

    # 9) Exact parity with production chief_strategist.calibrated_rule_based_verdict
    from app.services import chief_strategist as cs

    sample_views = _views([("BULLISH", 4), ("BULLISH", 3), ("BULLISH", 4), ("BEARISH", 2)])
    assert (
        bs.quorum_rule_based_verdict("NVDA", sample_views, ts, total_specialists=4).model_dump()
        == cs.calibrated_rule_based_verdict("NVDA", sample_views, ts, total_bench_size=4).model_dump()
    )


def test_quorum_clears_5d_prob_and_exp_on_no_edge_and_blinded_cutoff_count() -> None:
    """Regression (#107 P1 + P2):
    1) Quorum NO_EDGE downgrades MUST clear 5d probability_up & expected_move_pct so
       5d Quorum Rank IC / Brier / BSS never leak stale ungated Baseline forecasts.
    2) Cross-wave comparison derives blinded cohort cutoff counts from the cohort's
       own graded cells (e.g. 4 cutoffs) rather than top-level provenance (10 cutoffs).
    """
    strong_votes = [
        {"agent_name": "A1", "direction": "BULLISH", "conviction": 4, "weight": 1.0, "probability_up": 0.78, "expected_move_pct": 3.5},
        {"agent_name": "A2", "direction": "BULLISH", "conviction": 4, "weight": 1.0, "probability_up": 0.72, "expected_move_pct": 2.5},
        {"agent_name": "A3", "direction": "NO_EDGE", "conviction": 1, "weight": 1.0, "probability_up": 0.50, "expected_move_pct": 0.0},
        {"agent_name": "A4", "direction": "NO_EDGE", "conviction": 1, "weight": 1.0, "probability_up": 0.50, "expected_move_pct": 0.0},
    ]
    weak_lone_votes = [
        {"agent_name": "A1", "direction": "BULLISH", "conviction": 2, "weight": 1.0, "probability_up": 0.85, "expected_move_pct": 5.0},
        {"agent_name": "A2", "direction": "NO_EDGE", "conviction": 1, "weight": 1.0, "probability_up": 0.50, "expected_move_pct": 0.0},
        {"agent_name": "A3", "direction": "NO_EDGE", "conviction": 1, "weight": 1.0, "probability_up": 0.50, "expected_move_pct": 0.0},
        {"agent_name": "A4", "direction": "NO_EDGE", "conviction": 1, "weight": 1.0, "probability_up": 0.50, "expected_move_pct": 0.0},
    ]
    base_cells = [
        {**_make_cell("NVDA", "2025-01-17", "BUY", 4.0, 1.0, prob_up=0.625, exp_move=1.5), "analyst_votes": strong_votes},
        {**_make_cell("MSFT", "2025-02-21", "BUY", -3.0, 0.5, prob_up=0.5875, exp_move=1.25), "analyst_votes": weak_lone_votes},
    ]
    q_cells = bs.reapply_verdict_policy(base_cells, policy="quorum")
    by_tk = {c["ticker"]: c for c in q_cells}
    assert by_tk["NVDA"]["predicted_direction"] == "BUY"
    assert by_tk["NVDA"]["probability_up"] == 0.625
    assert by_tk["NVDA"]["expected_move_pct"] == 1.5
    # Weak lone-analyst cell downgraded to NO_EDGE -> prob & expected_move cleared to None!
    assert by_tk["MSFT"]["predicted_direction"] == "NO_EDGE"
    assert by_tk["MSFT"]["probability_up"] is None
    assert by_tk["MSFT"]["expected_move_pct"] is None

    # Calibration & Rank IC on quorum cohort only count the 1 non-NO_EDGE cell (NOT 2!)
    q_sum = bs.summarize_cohort(q_cells, label="q", n_resamples=200, seed=42)
    assert q_sum["calibration"]["n"] == 1
    assert q_sum["rank_ic"]["n_pooled"] == 1

    # Round-trip quorum -> baseline restores 5d probability_up & expected_move_pct cleanly
    restored = {c["ticker"]: c for c in bs.reapply_verdict_policy(q_cells, policy="baseline")}
    assert restored["MSFT"]["predicted_direction"] == "BUY"
    assert restored["MSFT"]["probability_up"] == 0.5875
    assert restored["MSFT"]["expected_move_pct"] == 1.25

    # P2: Blinded cohort cutoff count comes from its own 2 cutoffs, not top-level 10 cutoffs!
    mock_doc = {
        "provenance": {
            "model_label": "test",
            "verdict_policy": "both",
            "tickers": ["NVDA", "MSFT", "LLY", "TSLA"],
            "cutoffs": [f"2025-{m:02d}-01" for m in range(1, 11)],
        },
        "cohorts": {"blinded_full_desk": bs.summarize_cohort(base_cells, label="bl", n_resamples=200, seed=42)},
        "graded_cells": {"blinded_full_desk": base_cells},
    }
    cmp = bs.summarize_cross_wave_comparison(mock_doc, cohort_key="blinded_full_desk")
    assert cmp["rows"][0]["n_cutoffs"] == 2
    assert cmp["rows"][0]["cutoffs"] == ["2025-01-17", "2025-02-21"]


# ── 15-16. Cross-Wave Comparison Table Accuracy & Wave 0 Backward Compat ────


def test_cross_wave_comparison_report_accuracy_and_wave0_schema_compat(
    tmp_path: Path,
) -> None:
    """Verify exact cross-wave deltas vs Wave 0 baseline, even when Wave 0 JSON lacks new keys."""
    base_cells = [
        _make_cell("NVDA", "2026-03-06", "BUY", -2.0, 1.0, prob_up=0.65, exp_move=2.0),
        _make_cell("0700.HK", "2026-03-06", "SELL", -3.0, -0.5, prob_up=0.35, exp_move=-2.0),
        _make_cell("NVDA", "2026-04-03", "BUY", 4.0, 1.0, prob_up=0.70, exp_move=3.0),
        _make_cell("0700.HK", "2026-04-03", "BUY", -2.0, 0.5, prob_up=0.60, exp_move=1.5),
    ]
    enriched_cells = [
        _make_cell("NVDA", "2026-03-06", "SELL", -2.0, 1.0, prob_up=0.30, exp_move=-2.0, chg20=-5.0, bench20=1.0, dir20="AVOID", vix=22.0, has_fundamentals=True),
        _make_cell("0700.HK", "2026-03-06", "SELL", -3.0, -0.5, prob_up=0.25, exp_move=-3.0, chg20=-6.0, bench20=-1.0, dir20="AVOID", vix=22.0, has_fundamentals=False),
        _make_cell("NVDA", "2026-04-03", "BUY", 4.0, 1.0, prob_up=0.80, exp_move=4.0, chg20=9.0, bench20=2.0, dir20="BUY", vix=15.0, has_fundamentals=True),
        _make_cell("0700.HK", "2026-04-03", "NO_EDGE", -2.0, 0.5, prob_up=0.50, exp_move=0.0, chg20=-4.0, bench20=1.0, dir20="NO_EDGE", vix=15.0, has_fundamentals=False),
    ]
    holdout_cells = [
        _make_cell("NVDA", "2025-03-07", "BUY", 5.0, 1.0, prob_up=0.78, exp_move=3.5, chg20=11.0, bench20=2.0, dir20="BUY", vix=21.0, has_fundamentals=True),
        _make_cell("0700.HK", "2025-03-07", "BUY", 4.0, 0.5, prob_up=0.72, exp_move=3.0, chg20=8.0, bench20=1.0, dir20="BUY", vix=21.0, has_fundamentals=False),
        _make_cell("NVDA", "2025-04-04", "SELL", -4.0, -1.0, prob_up=0.22, exp_move=-3.0, chg20=-7.0, bench20=-1.0, dir20="AVOID", vix=25.0, has_fundamentals=True),
        _make_cell("0700.HK", "2025-04-04", "BUY", -1.0, 0.5, prob_up=0.60, exp_move=1.0, chg20=3.0, bench20=0.5, dir20="BUY", vix=25.0, has_fundamentals=False),
    ]

    # Simulate legacy Wave 0 JSON by explicitly stripping new Wave 1 keys!
    base_sum = bs.summarize_cohort(base_cells, label="Wave 0", n_resamples=200, seed=42)
    for new_key in ("friction_sensitivity", "regimes", "horizons"):
        base_sum.pop(new_key, None)

    wave0_doc = {
        "provenance": {"model_label": "gemini-helium-medium", "tickers": ["0700.HK", "NVDA"], "cutoffs": ["2026-03-06", "2026-04-03"]},
        "cohorts": {"unblinded_full_desk": base_sum},
        "graded_cells": {"unblinded_full_desk": [bs._normalize_cell(c) for c in base_cells]},
    }
    wave1c_doc = {
        "provenance": {"model_label": "gemini-helium-medium", "verdict_policy": "quorum", "tickers": ["0700.HK", "NVDA"], "cutoffs": ["2026-03-06", "2026-04-03"]},
        "cohorts": {"unblinded_full_desk": bs.summarize_cohort(enriched_cells, label="Track 1C", n_resamples=200, seed=42)},
    }
    wave1d_doc = {
        "provenance": {"model_label": "gemini-helium-medium", "verdict_policy": "quorum", "tickers": ["0700.HK", "NVDA"], "cutoffs": ["2025-03-07", "2025-04-04"]},
        "cohorts": {"unblinded_full_desk": bs.summarize_cohort(holdout_cells, label="Track 1D", n_resamples=200, seed=42)},
    }

    summary = bs.summarize_cross_wave_comparison(wave0_doc, wave1c_doc, wave1d_doc)
    _assert_all_floats_finite(summary)
    assert len(summary["rows"]) == 3
    r0, r1c, r1d = summary["rows"]
    d0, d1c, d1d = summary["deltas_vs_baseline"]

    # Wave 0 hit rate = 2/4 = 0.50; Track 1C = 3/3 = 1.00 (+0.50); Track 1D = 3/4 = 0.75 (+0.25)
    assert r0["directional_hit_rate"] == 0.5
    assert r1c["directional_hit_rate"] == 1.0
    assert r1d["directional_hit_rate"] == 0.75
    assert d1c["directional_hit_rate_delta"] == 0.5
    assert d1d["directional_hit_rate_delta"] == 0.25
    # Wave 0 2x friction was reconstructed dynamically from graded_cells!
    assert r0["avg_net_excess_2x_pct"] is not None
    assert r0["avg_net_excess_2x_pct"] < r0["avg_net_excess_1x_pct"]
    # 20d present on Track 1C & 1D
    assert r0["horizon_20d"] is None
    assert r1c["horizon_20d"]["directional_hit_rate"] == 1.0
    assert r1d["horizon_20d"]["directional_hit_rate"] == 1.0

    md_out = tmp_path / "comparison.md"
    md = bs.compare_backtest_runs(wave0_doc, wave1c_doc, wave1d_doc, output_md_path=md_out)
    assert md_out.exists()
    for token in (
        "Wave 0 Price-Only Baseline",
        "Enriched Track 1C",
        "Unseen 2025 Holdout Track 1D",
        "+50.0%",
        "+25.0%",
    ):
        assert token in md


def test_cross_wave_comparison_reads_real_wave0_helium_results_json() -> None:
    """Read-only compatibility smoke test against real Wave 0 Helium results JSON."""
    wave0_path = REPO_ROOT / "evals" / "backtest_results" / "real_backtest_helium_results.json"
    if not wave0_path.exists():
        pytest.skip("Wave 0 real_backtest_helium_results.json not present")
    summary = bs.summarize_cross_wave_comparison(wave0_path)
    _assert_all_floats_finite(summary)
    row = summary["rows"][0]
    assert row["attempted"] == 80
    assert row["n_cutoffs"] == 10
    assert row["avg_net_excess_2x_pct"] is not None
    assert row["avg_net_excess_2x_pct"] < row["avg_net_excess_1x_pct"]
    assert "Wave 0 Price-Only Baseline" in summary["markdown"]


# ── 17-18. Prospective Ledger Multi-Horizon Invariants & Week 1 Immutability ─


def test_prospective_ledger_multi_horizon_invariants_and_anti_lookahead(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Multi-horizon prospective settlement preserves ledger immutability and enforces strict anti-lookahead."""
    def _fake_pit(tickers: list[str], sector_dict: dict, as_of_date: str) -> dict:
        tk = tickers[0]
        return {
            "prices": [{"ticker": tk, "price": 150.0, "currency": "USD", "error": None}],
            "technicals": [{"ticker": tk, "current_price": 150.0, "rsi_14": 55.0, "error": None}],
            "news": [], "filings": [], "macro": {}, "context": [],
        }

    monkeypatch.setattr(pl, "fetch_point_in_time", _fake_pit)
    ledger_dir = tmp_path / "ledger"
    frozen = pl.freeze_week(as_of_date="2026-11-20", tickers=["NVDA"], ledger_dir=ledger_dir)

    resp = (
        "Signal: BULLISH\n```json\n"
        + json.dumps({
            "signal": "BULLISH", "conviction": 4, "probability_up": 0.72, "expected_move_pct": 2.5,
            "horizons": {
                "short": {"stance": "BUY", "conviction": 4, "why": "5d breakout"},
                "medium": {"stance": "HOLD", "conviction": 2, "why": "20d range"},
            },
        })
        + "\n```"
    )
    pl.record_predictions(
        {
            "as_of_date": "2026-11-20",
            "inputs_sha256": frozen["inputs_sha256"],
            "model_id": "test-model",
            "predictions": [{"ticker": "NVDA", "full_desk": {a.name: resp for a in BUILTIN_AGENTS}}],
        },
        ledger_dir=ledger_dir,
    )
    ledger_bytes = (ledger_dir / "ledger.jsonl").read_bytes()

    monkeypatch.setattr(
        pl,
        "close_at_horizon",
        lambda ticker, as_of, trading_days=5, execution="next_open", use_hk_total_return_bench=True: {
            "price_at": 150.0,
            "price": 154.5 if trading_days == 5 else 151.5,
            "change_pct": 3.0 if trading_days == 5 else 1.0,
            "benchmark_ticker": "SPY",
            "benchmark_return_pct": 1.0,
            "excess_return_pct": 2.0 if trading_days == 5 else 0.0,
            "realized_vol_pct": 4.0,
            "resolution_status": "resolved",
            "entry_date": "2026-11-23",
            "settled_on": "2026-11-30" if trading_days == 5 else "2026-12-21",
        },
    )

    # Settle both 5d and 20d in one call
    res = pl.settle(ledger_dir=ledger_dir, horizons=(5, 20))
    assert res["newly_settled"] == 2
    assert res["still_pending"] == 0
    assert (ledger_dir / "ledger.jsonl").read_bytes() == ledger_bytes
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True

    # Both 5d (BUY on +3% -> HIT) and 20d (HOLD on +1% inside band -> HIT) are accurate!
    rows = [json.loads(line) for line in (ledger_dir / "settlements.jsonl").read_text(encoding="utf-8").splitlines()]
    assert len(rows) == 2
    by_h = {r["horizon_days"]: r for r in rows}
    assert by_h[5]["predicted_direction"] == "BUY" and by_h[5]["correct"] is True
    assert by_h[20]["predicted_direction"] == "HOLD" and by_h[20]["correct"] is True

    # Mutually exclusive args guard
    with pytest.raises(ValueError, match="not both"):
        pl.settle(ledger_dir=ledger_dir, horizon_days=5, horizons=(5, 20))


def test_week1_immutable_prospective_ledger_verify_integrity_passes() -> None:
    """Read-only verification that actual repo Week 1 (2026-12-31) hash chain remains untouched and ok=true."""
    week1_dir = REPO_ROOT / "evals" / "prospective_ledger"
    if not (week1_dir / "ledger.jsonl").exists():
        pytest.skip("Week 1 prospective ledger not present")
    ver = pl.verify_integrity(ledger_dir=week1_dir)
    assert ver["ok"] is True, f"Week 1 integrity failed: {ver['errors']}"
    assert ver["snapshots_checked"] >= 1
    assert ver["predictions_checked"] >= 16
    assert ver["errors"] == []
