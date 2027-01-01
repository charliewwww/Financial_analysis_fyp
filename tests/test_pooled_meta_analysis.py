"""
Comprehensive Unit & Hand-Calculated Mathematical Tests for ``evals/pooled_meta_analysis.py``.

Verifies:
  1. 3-year pooling conservation (``sum(year_n) == pooled_n``), exact hand-calculated
     ``effective_n`` across disjoint cutoffs, deterministic reproducibility, and
     input-order invariance.
  2. Strict duplicate ``cell_id`` and duplicate ``(ticker, cutoff)`` rejection (and
     explicit dedupe skip accounting when ``strict_dedupe=False``).
  3. Legacy Wave 0 automatic quorum synthesis + ``blinding_supplement_runs`` within-wave
     matching without double-counting unblinded cells.
  4. Hand-calculated pooled blinding McNemar exact test, chi-square, and paired bootstrap
     deltas on both 5d and 20d horizons.
  5. Per-ticker stability aggregation, breadth metrics, and Leave-One-Ticker-Out (LOTO)
     outlier resilience (distinguishing 1-outlier alpha from broad multi-ticker alpha).
  6. Market (US vs HKEX), VIX (exact ``20.0`` boundary), and 0x/1x/2x friction stress
     partition conservation and monotonicity on 5d & 20d.
  7. Chief Strategist LLM strict parsing (JSON -> structured_call -> standalone labeled
     header; zero bare-word prose regex -> refusal/error prose fails closed to
     ``unparsed=True``; strict ``NO_EDGE`` probability & expected-move clearing on 5d & 20d).
  8. Chief Strategist LLM grading (5d + 20d, 15/40 bps 1x & 30/80 bps 2x, ITT accounting)
     and paired 4-way McNemar + bootstrap head-to-head vs Rule-Based, Calibrated Quorum,
     and Single-LLM.
  9. Master Campaign Markdown & strict JSON (``allow_nan=False``) renderer with zero
     local user-directory path leaks + full CLI subcommands (``pool``, ``grade-chief``, ``campaign``).
 10. Read-only integration check against real checked-in Wave 2 Track 1C + Track 1D + Wave 0 artifacts.
"""

from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path
from typing import Any

import pytest

_REPO_ROOT = Path(__file__).resolve().parents[1]
_BACKEND_DIR = _REPO_ROOT / "backend"
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))
if str(_BACKEND_DIR) in sys.path:
    sys.path.remove(str(_BACKEND_DIR))
sys.path.insert(0, str(_BACKEND_DIR))

from app.services import horizon  # noqa: E402
from evals import backtest_stats as bs  # noqa: E402
from evals import pooled_meta_analysis as pma  # noqa: E402

_LOCAL_USER_PATH_RE = re.compile(r"[A-Za-z]:\\Users\\|/Users/|/home/", re.IGNORECASE)


# ── Helpers & Synthetic Builders ─────────────────────────────────────────────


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


def _make_graded_cell(
    cell_id: str,
    ticker: str,
    cutoff: str,
    dir5: str | None,
    chg5: float,
    bench5: float = 0.5,
    *,
    conv5: int | None = 4,
    prob5: float | None = None,
    exp5: float | None = None,
    dir20: str | None = None,
    conv20: int | None = 4,
    prob20: float | None = None,
    exp20: float | None = None,
    chg20: float | None = None,
    bench20: float | None = 1.0,
    vix: float | None = 18.0,
    has_fundamentals: bool = True,
    prior_1w: float | None = 1.5,
    mode: str = "full-desk",
    anonymize: bool = False,
    analyst_votes: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    if prob5 is None and dir5 in {"BUY", "BULLISH"}:
        prob5 = 0.70
    elif prob5 is None and dir5 in {"SELL", "BEARISH", "AVOID"}:
        prob5 = 0.30
    if exp5 is None and dir5 in {"BUY", "BULLISH"}:
        exp5 = 2.5
    elif exp5 is None and dir5 in {"SELL", "BEARISH", "AVOID"}:
        exp5 = -2.5
    if dir20 is None:
        dir20 = "BUY" if dir5 in {"BUY", "BULLISH"} else ("AVOID" if dir5 in {"SELL", "BEARISH", "AVOID"} else dir5)
    if chg20 is None:
        chg20 = round(chg5 * 1.8, 4)
    if prob20 is None and dir20 == "BUY":
        prob20 = 0.72
    elif prob20 is None and dir20 == "AVOID":
        prob20 = 0.28
    if exp20 is None and dir20 == "BUY":
        exp20 = 6.0
    elif exp20 is None and dir20 == "AVOID":
        exp20 = -6.0

    raw: dict[str, Any] = {
        "cell_id": cell_id,
        "ticker": ticker,
        "cutoff": cutoff,
        "market": horizon.market_of(ticker),
        "mode": mode,
        "anonymize": anonymize,
        "model": "test-model",
        "predicted_direction": dir5,
        "conviction": conv5,
        "probability_up": prob5,
        "expected_move_pct": exp5,
        "actual": {
            "change_pct": chg5,
            "benchmark_return_pct": bench5,
            "benchmark_ticker": "2800.HK" if ticker.endswith(".HK") else "SPY",
            "neutral_band_pct": 2.0,
            "prior_1w_change_pct": prior_1w,
        },
        "actual_20d": {
            "change_pct": chg20,
            "benchmark_return_pct": bench20,
            "benchmark_ticker": "2800.HK" if ticker.endswith(".HK") else "SPY",
            "neutral_band_pct": 4.0,
            "horizon_days": 20,
        },
        "predicted_direction_20d": dir20,
        "conviction_20d": conv20,
        "probability_up_20d": prob20,
        "expected_move_pct_20d": exp20,
        "regime_meta": {
            "vix": vix,
            "vix_regime": "high_vix" if (vix is not None and vix >= 20.0) else ("calm_vix" if vix is not None else "unknown_vix"),
            "has_fundamentals": has_fundamentals,
        },
    }
    if analyst_votes is not None:
        raw["analyst_votes"] = analyst_votes
    return bs._normalize_cell(raw)


def _make_run_payload(
    *,
    unblinded_desk: list[dict[str, Any]],
    unblinded_quorum: list[dict[str, Any]] | None = None,
    unblinded_single: list[dict[str, Any]] | None = None,
    blinded_desk: list[dict[str, Any]] | None = None,
    blinded_quorum: list[dict[str, Any]] | None = None,
    blinded_single: list[dict[str, Any]] | None = None,
    verdict_policy: str = "both",
) -> dict[str, Any]:
    gc: dict[str, list[dict[str, Any]]] = {
        "unblinded_full_desk": list(unblinded_desk),
    }
    if unblinded_quorum is not None:
        gc["unblinded_full_desk_quorum"] = list(unblinded_quorum)
    if unblinded_single is not None:
        gc["unblinded_single_llm"] = list(unblinded_single)
    if blinded_desk is not None:
        gc["blinded_full_desk"] = list(blinded_desk)
    if blinded_quorum is not None:
        gc["blinded_full_desk_quorum"] = list(blinded_quorum)
    if blinded_single is not None:
        gc["blinded_single_llm"] = list(blinded_single)
    return {
        "provenance": {
            "model_label": "test-model",
            "verdict_policy": verdict_policy,
            "apply_validation_weights": True,
        },
        "graded_cells": gc,
    }


def _build_synthetic_3yr_runs() -> list[tuple[str, dict[str, Any]]]:
    """Build 3 disjoint synthetic years (2024: 16 cells, 2025: 16 cells, 2026: 12 cells = 44 total)."""
    specs = (
        ("2024 Track 1E", ["2024-01-19", "2024-02-23", "2024-03-28", "2024-05-03"], ["NVDA", "MSFT", "0700.HK", "9988.HK"], "t1e"),
        ("2025 Track 1D", ["2025-01-17", "2025-02-21", "2025-03-28", "2025-05-02"], ["NVDA", "MSFT", "0700.HK", "9988.HK"], "t1d"),
        ("2026 Track 1C", ["2026-03-06", "2026-04-03", "2026-05-01", "2026-05-29"], ["NVDA", "MSFT", "0700.HK"], "t1c"),
    )
    runs: list[tuple[str, dict[str, Any]]] = []
    for y_idx, (label, cutoffs, tickers, prefix) in enumerate(specs):
        desk: list[dict[str, Any]] = []
        quorum: list[dict[str, Any]] = []
        single: list[dict[str, Any]] = []
        for d_idx, dt in enumerate(cutoffs):
            vix = 23.0 if d_idx % 2 == 0 else 16.5
            for t_idx, tk in enumerate(tickers):
                cid = f"{prefix}__{tk}__{dt}"
                chg5 = 3.5 if (d_idx + t_idx) % 2 == 0 else -3.0
                chg20 = 7.0 if (d_idx + t_idx) % 2 == 0 else -6.0
                # Baseline hits 3 out of 4 cells
                hit_base = not (d_idx == 0 and t_idx == 0)
                dir5_base = ("BUY" if chg5 > 0 else "SELL") if hit_base else ("SELL" if chg5 > 0 else "BUY")
                dir20_base = ("BUY" if chg20 > 0 else "AVOID") if hit_base else ("AVOID" if chg20 > 0 else "BUY")

                desk.append(_make_graded_cell(cid, tk, dt, dir5_base, chg5, 0.5, dir20=dir20_base, chg20=chg20, bench20=1.0, vix=vix))
                # Quorum abstains on the losing cell (d_idx == 0, t_idx == 0) and hits all others
                if not hit_base:
                    quorum.append(_make_graded_cell(cid, tk, dt, "NO_EDGE", chg5, 0.5, conv5=1, prob5=None, exp5=None, dir20="NO_EDGE", conv20=1, prob20=None, exp20=None, chg20=chg20, bench20=1.0, vix=vix))
                else:
                    quorum.append(_make_graded_cell(cid, tk, dt, dir5_base, chg5, 0.5, dir20=dir20_base, chg20=chg20, bench20=1.0, vix=vix))
                single.append(_make_graded_cell(cid, tk, dt, "BUY" if (t_idx % 2 == 0) else "SELL", chg5, 0.5, chg20=chg20, bench20=1.0, vix=vix, mode="single-llm"))

        runs.append((label, _make_run_payload(unblinded_desk=desk, unblinded_quorum=quorum, unblinded_single=single)))
    return runs


# ── 1. 3-Year Pooling Conservation & Exact Effective N ───────────────────────


def test_pool_graded_results_3yr_conservation_and_exact_effective_n() -> None:
    """sum(year_n) == pooled_n, exact effective_n across 12 disjoint cutoffs, and order invariance."""
    runs = _build_synthetic_3yr_runs()
    res1 = pma.pool_graded_results(runs, n_resamples=300, block_length=2, seed=42)
    res2 = pma.pool_graded_results(list(reversed(runs)), n_resamples=300, block_length=2, seed=42)
    _assert_all_floats_finite(res1)

    cons = res1["pooling_conservation"]
    assert cons["all_conserved"] is True
    assert cons["pooled_counts"]["unblinded_full_desk"] == 44
    assert cons["pooled_counts"]["unblinded_full_desk_quorum"] == 44
    assert cons["pooled_counts"]["unblinded_single_llm"] == 44
    assert cons["pooled_counts"]["always_bullish"] == 44
    assert cons["pooled_counts"]["prior_1w_momentum"] == 44
    assert sum(cons["per_wave_counts"]["unblinded_full_desk"].values()) == 44

    # Hand-calculated exact effective_n (rho=0.10):
    # 8 cutoffs x 4 tickers -> 8 * (4 / (1 + 3*0.10)) = 32 / 1.3 = 24.6153846...
    # 4 cutoffs x 3 tickers -> 4 * (3 / (1 + 2*0.10)) = 12 / 1.2 = 10.0
    # Total effective_n = round(34.6153846..., 2) = 34.62
    expected_eff_n = round(8.0 * (4.0 / 1.3) + 4.0 * (3.0 / 1.2), 2)
    desk_itt = res1["pooled_cohorts"]["unblinded_full_desk"]["itt"]
    assert desk_itt["effective_n"] == expected_eff_n
    assert desk_itt["distinct_dates"] == 12
    assert desk_itt["pooled_sources_warning"] is False

    # Additive effective_n across disjoint years
    year_eff_sum = sum(w["cohorts"]["unblinded_full_desk"]["itt"]["effective_n"] for w in res1["per_wave"])
    assert year_eff_sum == pytest.approx(expected_eff_n, abs=0.03)

    # Pooled statistics are bit-identical regardless of input wave ordering
    assert res1["pooled_cohorts"] == res2["pooled_cohorts"]
    assert res1["stability_breakdowns"] == res2["stability_breakdowns"]


# ── 2. Zero Duplicate cell_id & (ticker, cutoff) Corruption ──────────────────


def test_pool_graded_results_rejects_duplicate_cell_id_and_ticker_cutoff() -> None:
    """strict_dedupe=True raises ValueError on duplicate cell_id or (ticker, cutoff);
    strict_dedupe=False skips duplicates without inflating pooled counts or effective_n."""
    c1 = _make_graded_cell("dup_001", "NVDA", "2025-01-17", "BUY", 3.0)
    c2_same_id = _make_graded_cell("dup_001", "MSFT", "2025-02-21", "BUY", 2.0)
    c2_same_pair = _make_graded_cell("other_002", "NVDA", "2025-01-17", "SELL", 3.0)

    r1 = _make_run_payload(unblinded_desk=[c1])
    r2_id = _make_run_payload(unblinded_desk=[c2_same_id])
    r2_pair = _make_run_payload(unblinded_desk=[c2_same_pair])

    with pytest.raises(ValueError, match="Duplicate cell_id"):
        pma.pool_graded_results([("Wave A", r1), ("Wave B", r2_id)], n_resamples=120, strict_dedupe=True)

    with pytest.raises(ValueError, match=r"Duplicate \(ticker, cutoff\)"):
        pma.pool_graded_results([("Wave A", r1), ("Wave B", r2_pair)], n_resamples=120, strict_dedupe=True)

    # Non-strict mode skips cleanly and records dedupe_skipped transparently
    deduped = pma.pool_graded_results([("Wave A", r1), ("Wave B", r2_pair)], n_resamples=120, strict_dedupe=False)
    assert deduped["pooling_conservation"]["pooled_counts"]["unblinded_full_desk"] == 1
    assert len(deduped["pooling_conservation"]["dedupe_skipped"]["unblinded_full_desk"]) == 1


# ── 3. Legacy Wave 0 Quorum Synthesis & Blinding Supplement Isolation ────────


def test_pool_graded_results_legacy_quorum_synthesis_and_blinding_supplements() -> None:
    """blinding_supplement_runs adds matched blinded pairs without double-counting into
    the main unblinded pool, and legacy runs auto-synthesize missing *_quorum cohorts."""
    strong_votes = [
        {"agent_name": f"Spec_{i}", "direction": "BULLISH", "conviction": 4, "probability_up": 0.72, "expected_move_pct": 2.5, "horizons": {"medium": {"stance": "BUY", "conviction": 4, "probability_up": 0.75, "expected_move_pct": 6.0}}}
        for i in range(1, 5)
    ]
    c25_u = _make_graded_cell("t1d__NVDA__2025-01-17", "NVDA", "2025-01-17", "BUY", 3.0, analyst_votes=strong_votes)
    c25_b = _make_graded_cell("t1d_b_001", "NVDA", "2025-01-17", "BUY", 3.0, anonymize=True, analyst_votes=strong_votes)
    c26_u_enriched = _make_graded_cell("t1c__NVDA__2026-03-06", "NVDA", "2026-03-06", "BUY", 4.0, analyst_votes=strong_votes)

    # Legacy Wave 0 (2026): NO *_quorum keys, HAS both unblinded & blinded 2026 cells
    c26_w0_u = _make_graded_cell("t1b__NVDA__2026-03-06", "NVDA", "2026-03-06", "SELL", 4.0, analyst_votes=strong_votes)
    c26_w0_b = _make_graded_cell("t1a_001", "NVDA", "2026-03-06", "SELL", 4.0, anonymize=True, analyst_votes=strong_votes)

    run_2025 = _make_run_payload(unblinded_desk=[c25_u], blinded_desk=[c25_b])
    run_2026_1c = _make_run_payload(unblinded_desk=[c26_u_enriched])
    run_2026_w0 = _make_run_payload(unblinded_desk=[c26_w0_u], blinded_desk=[c26_w0_b], verdict_policy="baseline")

    pooled = pma.pool_graded_results(
        [("2025 Track 1D", run_2025), ("2026 Track 1C", run_2026_1c)],
        blinding_supplement_runs=[("2026 Wave 0 Blinded", run_2026_w0)],
        n_resamples=150,
        seed=42,
    )
    # Main unblinded pool strictly preserves 2 cells (NO double-counting Wave 0 2026!)
    assert pooled["pooling_conservation"]["pooled_counts"]["unblinded_full_desk"] == 2
    assert pooled["pooling_conservation"]["pooled_counts"]["unblinded_full_desk_quorum"] == 2
    # Blinding meta-analysis pools BOTH 2025 (1 cell) + 2026 Wave 0 supplement (1 cell) = 2 matched cells!
    bl = pooled["blinding_meta_analysis"]
    assert bl["total_matched_cells"] == 2
    assert bl["pooled"]["full_desk_unblinded_vs_blinded"]["5d"]["matched_cells"] == 2
    assert bl["pooled"]["full_desk_quorum_unblinded_vs_blinded"]["5d"]["matched_cells"] == 2
    assert bl["supplement_waves"] == ["2026 Wave 0 Blinded"]


# ── 4. Pooled Blinding Meta-Analysis: Hand-Calculated McNemar Math ───────────


def test_pooled_blinding_meta_analysis_hand_calculated_mcnemar_and_bootstrap() -> None:
    """Verify exact McNemar n11/n10/n01/n00, exact binomial p, chi2_cc, and 5d+20d paired deltas."""
    # Construct 12 matched pairs across 3 years (4 per year, 2 dates per year = 6 dates):
    # Outcomes (u_hit, b_hit):
    #   n11 = 5 (both hit), n10 = 4 (unblinded only), n01 = 1 (blinded only), n00 = 2 (both miss)
    pattern = (
        [(True, True)] * 5
        + [(True, False)] * 4
        + [(False, True)] * 1
        + [(False, False)] * 2
    )
    years_dates = [
        ("2024 Track 1E", "t1e", ["2024-02-23", "2024-08-16"]),
        ("2025 Track 1D", "t1d", ["2025-02-21", "2025-08-15"]),
        ("2026 Track 1C", "t1c", ["2026-03-06", "2026-08-21"]),
    ]
    tickers = ["NVDA", "0700.HK"]
    runs: list[tuple[str, dict[str, Any]]] = []
    idx = 0
    for lbl, pfx, dates in years_dates:
        u_cells, b_cells = [], []
        for dt in dates:
            for tk in tickers:
                uh, bh = pattern[idx]
                idx += 1
                chg5 = 4.0
                chg20 = 8.0
                u_dir5 = "BUY" if uh else "SELL"
                b_dir5 = "BUY" if bh else "SELL"
                u_dir20 = "BUY" if uh else "AVOID"
                b_dir20 = "BUY" if bh else "AVOID"
                u_cells.append(_make_graded_cell(f"{pfx}__{tk}__{dt}", tk, dt, u_dir5, chg5, 0.5, dir20=u_dir20, chg20=chg20, bench20=1.0))
                b_cells.append(_make_graded_cell(f"{pfx}_b_{idx:03d}", tk, dt, b_dir5, chg5, 0.5, dir20=b_dir20, chg20=chg20, bench20=1.0, anonymize=True))
        runs.append((lbl, _make_run_payload(unblinded_desk=u_cells, blinded_desk=b_cells)))

    pooled = pma.pool_graded_results(runs, n_resamples=400, block_length=2, seed=42)
    bl_5d = pooled["blinding_meta_analysis"]["pooled"]["full_desk_unblinded_vs_blinded"]["5d"]
    bl_20d = pooled["blinding_meta_analysis"]["pooled"]["full_desk_unblinded_vs_blinded"]["20d"]

    for blk in (bl_5d, bl_20d):
        assert blk["matched_cells"] == 12
        mc = blk["mcnemar_graded"]
        assert mc["n"] == 12
        assert mc["n11"] == 5
        assert mc["n10_a_only"] == 4
        assert mc["n01_b_only"] == 1
        assert mc["n00"] == 2
        assert mc["discordant"] == 5
        assert mc["hit_rate_a"] == pytest.approx(9 / 12, abs=1e-4)
        assert mc["hit_rate_b"] == pytest.approx(6 / 12, abs=1e-4)
        assert mc["hit_rate_delta"] == pytest.approx(0.25, abs=1e-4)
        assert mc["exact_p_value"] == round(horizon.binomial_p_value(1, 5, p0=0.5), 4)
        assert mc["chi2_cc"] == pytest.approx(((abs(4 - 1) - 1.0) ** 2) / 5.0, abs=1e-4)
        assert blk["signal_agreement_rate"] == pytest.approx(7 / 12, abs=1e-4)
        assert blk["direction_flip_rate"] == pytest.approx(5 / 12, abs=1e-4)
        assert blk["paired_bootstrap_hit_delta"]["date_clustered"]["observed"] == pytest.approx(0.25, abs=1e-4)
        assert blk["paired_bootstrap_hit_delta"]["moving_block"]["n_dates"] == 6


# ── 5. Per-Ticker Stability & Leave-One-Ticker-Out Outlier Audit ─────────────


def test_per_ticker_stability_distinguishes_outlier_vs_broad_alpha() -> None:
    """LOTO check cleanly separates 1-outlier alpha from broad multi-ticker alpha."""
    dates = ["2025-01-17", "2025-02-21"]

    # Case A: NVDA carries huge +20% excess while MSFT, LLY, 0700.HK each lose -2%
    outlier_cells = []
    for dt in dates:
        outlier_cells.append(_make_graded_cell(f"NVDA|{dt}", "NVDA", dt, "BUY", 20.15, 0.0))    # net ex = +20.00%
        outlier_cells.append(_make_graded_cell(f"MSFT|{dt}", "MSFT", dt, "BUY", -1.85, 0.0))    # net ex = -2.00%
        outlier_cells.append(_make_graded_cell(f"LLY|{dt}", "LLY", dt, "BUY", -1.85, 0.0))      # net ex = -2.00%
        outlier_cells.append(_make_graded_cell(f"0700.HK|{dt}", "0700.HK", dt, "BUY", -1.60, 0.0))  # net ex = -2.00% (40 bps)

    st_out = pma.compute_per_ticker_stability(outlier_cells, horizon_days=5)
    assert st_out["partition_total_n"] == 8
    br_out = st_out["breadth_summary"]
    assert br_out["n_tickers_total"] == 4
    assert br_out["tickers_positive_net_excess"] == 1
    assert br_out["overall_avg_net_excess_1x_pct"] == pytest.approx(3.50, abs=1e-4)  # (20-2-2-2)/4 = +3.50%
    assert br_out["top_contributor_ticker"] == "NVDA"
    assert br_out["leave_one_out"]["dropped_top_ticker"] == "NVDA"
    assert br_out["leave_one_out"]["remaining_avg_net_excess_1x_pct"] == pytest.approx(-2.00, abs=1e-4)
    assert br_out["leave_one_out"]["alpha_survives_drop_top_ticker"] is False

    # Verify exact 1x vs 2x friction per ticker (NVDA: 15->30 bps = -0.15pp; 0700.HK: 40->80 bps = -0.40pp)
    by_tk = {r["ticker"]: r for r in st_out["rows"]}
    assert by_tk["NVDA"]["avg_net_excess_1x_pct"] == pytest.approx(20.00, abs=1e-4)
    assert by_tk["NVDA"]["avg_net_excess_2x_pct"] == pytest.approx(19.85, abs=1e-4)
    assert by_tk["0700.HK"]["avg_net_excess_1x_pct"] == pytest.approx(-2.00, abs=1e-4)
    assert by_tk["0700.HK"]["avg_net_excess_2x_pct"] == pytest.approx(-2.40, abs=1e-4)

    # Case B: Broad alpha across all 4 tickers
    broad_cells = []
    for dt in dates:
        broad_cells.append(_make_graded_cell(f"NVDA|{dt}", "NVDA", dt, "BUY", 4.15, 0.0))        # +4.00%
        broad_cells.append(_make_graded_cell(f"MSFT|{dt}", "MSFT", dt, "BUY", 3.15, 0.0))        # +3.00%
        broad_cells.append(_make_graded_cell(f"LLY|{dt}", "LLY", dt, "BUY", 3.15, 0.0))          # +3.00%
        broad_cells.append(_make_graded_cell(f"0700.HK|{dt}", "0700.HK", dt, "BUY", 3.40, 0.0))  # +3.00%

    st_broad = pma.compute_per_ticker_stability(broad_cells, horizon_days=5)
    br_b = st_broad["breadth_summary"]
    assert br_b["tickers_positive_net_excess"] == 4
    assert br_b["pct_tickers_positive_net_excess"] == 1.0
    assert br_b["leave_one_out"]["remaining_avg_net_excess_1x_pct"] == pytest.approx(3.00, abs=1e-4)
    assert br_b["leave_one_out"]["alpha_survives_drop_top_ticker"] is True


# ── 6. Market, VIX (Boundary 20.0), and 0x/1x/2x Friction Conservation ───────


def test_pooled_stability_market_vix_boundary_and_friction_monotonicity() -> None:
    """US/HKEX & VIX>=20/<20 partitions conserve N, and 2x <= 1x <= 0x on both 5d & 20d."""
    cells = [
        _make_graded_cell("c1", "NVDA", "2025-01-17", "BUY", 3.0, 0.5, chg20=6.0, bench20=1.0, vix=20.0),   # exact boundary -> high_vix
        _make_graded_cell("c2", "MSFT", "2025-02-21", "SELL", -2.5, 0.5, chg20=-5.0, bench20=0.5, vix=19.99),  # calm_vix
        _make_graded_cell("c3", "0700.HK", "2025-01-17", "BUY", 4.0, 1.0, chg20=8.0, bench20=2.0, vix=25.0),   # high_vix
        _make_graded_cell("c4", "9988.HK", "2025-02-21", "SELL", -3.0, 0.0, chg20=-7.0, bench20=-1.0, vix=14.0),  # calm_vix
    ]
    for h_days in (5, 20):
        st = pma.compute_pooled_stability_breakdowns(cells, horizon_days=h_days)
        assert st["total_n"] == 4
        assert st["per_ticker"]["partition_total_n"] == 4
        assert st["by_market"]["partition_total_n"] == 4
        assert st["by_market"]["buckets"]["us"]["n_cells"] == 2
        assert st["by_market"]["buckets"]["hk"]["n_cells"] == 2
        assert st["by_vix"]["partition_total_n"] == 4
        assert st["by_vix"]["buckets"]["high_vix"]["n_cells"] == 2
        assert st["by_vix"]["buckets"]["calm_vix"]["n_cells"] == 2
        fs = st["friction_stress"]
        assert fs["stressed_2x"]["avg_net_excess_return_pct"] < fs["standard_1x"]["avg_net_excess_return_pct"] < fs["gross_0x"]["avg_net_excess_return_pct"]


# ── 7. Chief Strategist LLM Strict Parsing (Zero Bare-Word Prose Regex) ──────


def test_parse_chief_llm_response_json_header_and_refusal_prose_fail_closed() -> None:
    """Valid JSON & standalone labeled headers parse cleanly; refusal/error/bare prose fails closed."""
    # 1. Full JSON with distinct 5d & 20d calls
    full_json = json.dumps({
        "action": "BUY",
        "conviction": 4,
        "probability_up": 0.68,
        "expected_move_pct": 2.4,
        "horizons": {
            "short": {"stance": "BUY", "conviction": 4, "probability_up": 0.68, "expected_move_pct": 2.4, "why": "Momentum"},
            "medium": {"stance": "AVOID", "conviction": 3, "probability_up": 0.34, "expected_move_pct": -4.5, "why": "Valuation"},
        },
        "deciding_reason": "Short-term breakout outweighs medium-term multiple compression.",
    })
    p_json = pma.parse_chief_llm_response(f"House synthesis:\n```json\n{full_json}\n```")
    assert p_json["unparsed"] is False
    assert p_json["parse_source"] == "json"
    assert p_json["predicted_direction"] == "BUY"
    assert p_json["conviction"] == 4
    assert p_json["probability_up"] == 0.68
    assert p_json["expected_move_pct"] == 2.4
    assert p_json["predicted_direction_20d"] == "AVOID"
    assert p_json["conviction_20d"] == 3
    assert p_json["probability_up_20d"] == 0.34
    assert p_json["expected_move_pct_20d"] == -4.5

    # 2. Standalone labeled header fallback (no JSON)
    header_txt = "Summary: bench leans bearish.\n**Action:** SELL\nConviction: 4/5\n20d Stance: AVOID"
    p_hdr = pma.parse_chief_llm_response(header_txt)
    assert p_hdr["unparsed"] is False
    assert p_hdr["parse_source"] == "labeled_header"
    assert p_hdr["predicted_direction"] == "SELL"
    assert p_hdr["conviction"] == 4
    assert p_hdr["predicted_direction_20d"] == "AVOID"

    # 3. Refusal, error, and bare-word prose MUST stay unparsed=True (predicted_direction=None)
    refusals = [
        "I cannot provide financial advice or recommend BUY or SELL on NVDA.",
        "Error: API timeout while evaluating whether the desk is bullish or bearish.",
        "Action: BUY is not permitted because the snapshot is incomplete.",
        "The specialists sound bullish on momentum and bearish on valuation, so maybe hold.",
        "{malformed json action BUY",
        "",
    ]
    for bad in refusals:
        pr = pma.parse_chief_llm_response(bad)
        assert pr["unparsed"] is True, f"False-parsed refusal/prose: {bad!r} -> {pr}"
        assert pr["predicted_direction"] is None
        assert pr["parse_source"] == "unparsed"


# ── 8. Chief Strategist LLM NO_EDGE Probability Clearing (5d & 20d) ──────────


def test_parse_chief_llm_response_no_edge_clears_5d_and_20d_forecasts() -> None:
    """NO_EDGE clears probability_up & expected_move_pct to None independently on 5d & 20d,
    and missing 20d block never leaks 5d direction."""
    # Both 5d & 20d NO_EDGE with spurious probabilities -> both cleared!
    both_no_edge = {
        "action": "NO_EDGE",
        "conviction": 1,
        "probability_up": 0.56,
        "expected_move_pct": 1.1,
        "horizons": {
            "short": {"stance": "NO_EDGE", "conviction": 1, "probability_up": 0.56, "expected_move_pct": 1.1},
            "medium": {"stance": "NO_EDGE", "conviction": 1, "probability_up": 0.54, "expected_move_pct": 0.9},
        },
    }
    p1 = pma.parse_chief_llm_response(both_no_edge)
    assert p1["predicted_direction"] == "NO_EDGE"
    assert p1["probability_up"] is None
    assert p1["expected_move_pct"] is None
    assert p1["no_edge_5d_cleared"] is True
    assert p1["predicted_direction_20d"] == "NO_EDGE"
    assert p1["probability_up_20d"] is None
    assert p1["expected_move_pct_20d"] is None
    assert p1["no_edge_20d_cleared"] is True

    # 5d BUY + 20d NO_EDGE -> 5d preserved, 20d cleared
    mixed = {
        "action": "BUY",
        "conviction": 4,
        "probability_up": 0.72,
        "expected_move_pct": 3.0,
        "horizons": {
            "medium": {"stance": "NO_EDGE", "conviction": 1, "probability_up": 0.51, "expected_move_pct": 0.4},
        },
    }
    p2 = pma.parse_chief_llm_response(mixed)
    assert p2["predicted_direction"] == "BUY"
    assert p2["probability_up"] == 0.72
    assert p2["expected_move_pct"] == 3.0
    assert p2["predicted_direction_20d"] == "NO_EDGE"
    assert p2["probability_up_20d"] is None
    assert p2["expected_move_pct_20d"] is None

    # 5d-only JSON -> 20d remains None (never fabricated from 5d!)
    p3 = pma.parse_chief_llm_response({"action": "BUY", "conviction": 4, "probability_up": 0.7})
    assert p3["predicted_direction"] == "BUY"
    assert p3["predicted_direction_20d"] is None
    assert p3["unparsed_20d"] is True


# ── 9. Chief Strategist LLM Grading (5d + 20d, 1x & 2x, ITT Unparsed/Error) ──


def test_grade_chief_llm_outputs_5d_20d_frictions_and_itt() -> None:
    """grade_chief_llm_outputs handles multiple shard formats, computes exact 1x & 2x
    net excess on 5d & 20d, and counts refusal prose as unparsed (ITT)."""
    gt_cells = {
        "t1c__NVDA__2026-03-06": {
            "cell_id": "t1c__NVDA__2026-03-06", "ticker": "NVDA", "cutoff": "2026-03-06",
            "forward_return": {"change_pct": 4.0, "benchmark_return_pct": 1.0, "neutral_band_pct": 2.0},
            "forward_return_20d": {"change_pct": 9.0, "benchmark_return_pct": 2.0, "neutral_band_pct": 4.0},
        },
        "t1c__0700.HK__2026-03-06": {
            "cell_id": "t1c__0700.HK__2026-03-06", "ticker": "0700.HK", "cutoff": "2026-03-06",
            "forward_return": {"change_pct": -3.0, "benchmark_return_pct": 0.0, "neutral_band_pct": 2.0},
            "forward_return_20d": {"change_pct": -6.0, "benchmark_return_pct": -1.0, "neutral_band_pct": 4.0},
        },
        "t1c__MSFT__2026-04-03": {
            "cell_id": "t1c__MSFT__2026-04-03", "ticker": "MSFT", "cutoff": "2026-04-03",
            "forward_return": {"change_pct": 2.5, "benchmark_return_pct": 0.5, "neutral_band_pct": 2.0},
            "forward_return_20d": {"change_pct": 5.0, "benchmark_return_pct": 1.0, "neutral_band_pct": 4.0},
        },
        "t1c__LLY__2026-04-03": {
            "cell_id": "t1c__LLY__2026-04-03", "ticker": "LLY", "cutoff": "2026-04-03",
            "forward_return": {"change_pct": -2.0, "benchmark_return_pct": 0.0, "neutral_band_pct": 2.0},
            "forward_return_20d": {"change_pct": -4.0, "benchmark_return_pct": 0.0, "neutral_band_pct": 4.0},
        },
    }

    chief_entries = [
        {
            "cell_id": "t1c__NVDA__2026-03-06",
            "chief_llm": json.dumps({
                "action": "BUY", "conviction": 4, "probability_up": 0.72, "expected_move_pct": 3.0,
                "horizons": {"medium": {"stance": "BUY", "conviction": 4, "probability_up": 0.76, "expected_move_pct": 8.0}},
            }),
        },
        {
            "cell_id": "t1c__0700.HK__2026-03-06",
            "raw_response": "```json\n" + json.dumps({
                "action": "SELL", "conviction": 4, "probability_up": 0.25, "expected_move_pct": -2.8,
                "horizons": {"medium": {"stance": "AVOID", "conviction": 4, "probability_up": 0.22, "expected_move_pct": -6.0}},
            }) + "\n```",
        },
        {
            "cell_id": "t1c__MSFT__2026-04-03",
            "chief_llm": "I refuse to provide a BUY or SELL recommendation for MSFT.",
        },
        {
            "cell_id": "t1c__LLY__2026-04-03",
            "error": "worker timeout",
        },
    ]

    res = pma.grade_chief_llm_outputs(chief_entries, {"cells": gt_cells}, n_resamples=200, seed=42)
    _assert_all_floats_finite(res)

    pb = res["parse_breakdown"]
    assert pb["json"] == 2
    assert pb["unparsed"] == 1
    assert pb["error"] == 1

    itt5 = res["chief_summary"]["itt"]
    assert itt5["attempted"] == 4
    assert itt5["completed"] == 3
    assert itt5["failed"] == 1
    assert itt5["unparsed"] == 1
    assert itt5["directional_graded"] == 2
    assert itt5["directional_hits"] == 2
    assert itt5["intent_to_treat_hit_rate"] == pytest.approx(0.5, abs=1e-4)

    # Hand-calculated 5d net excess:
    # NVDA BUY: (4.0 - 1.0) - 0.15 = +2.85% (2x: +2.70%)
    # 0700.HK SELL: -( -3.0 - 0.0 ) - 0.40 = +2.60% (2x: +2.20%)
    # Mean 1x = (2.85 + 2.60) / 2 = +2.725%; Mean 2x = (2.70 + 2.20) / 2 = +2.45%
    assert itt5["avg_net_excess_return_pct"] == pytest.approx(2.725, abs=1e-4)
    assert res["chief_summary"]["friction_sensitivity"]["stressed_2x"]["avg_net_excess_return_pct"] == pytest.approx(2.45, abs=1e-4)

    # Hand-calculated 20d net excess:
    # NVDA BUY: (9.0 - 2.0) - 0.15 = +6.85% (2x: +6.70%)
    # 0700.HK AVOID: -(-6.0 - (-1.0)) - 0.40 = +4.60% (2x: +4.20%)
    # Mean 1x = +5.725%; Mean 2x = +5.45%
    h20 = res["chief_summary"]["horizons"]["20d"]
    assert h20["available"] is True
    assert h20["itt"]["directional_hits"] == 2
    assert h20["itt"]["avg_net_excess_return_pct"] == pytest.approx(5.725, abs=1e-4)
    assert h20["friction_sensitivity"]["stressed_2x"]["avg_net_excess_return_pct"] == pytest.approx(5.45, abs=1e-4)


# ── 10. Paired 4-Way Head-to-Head: Chief LLM vs Rule-Based vs Quorum vs Single ─


def test_grade_chief_llm_outputs_paired_4way_head_to_head_mcnemar() -> None:
    """Paired Chief-LLM vs Rule-Based / Calibrated Quorum / Single-LLM McNemar & bootstrap math."""
    dates = ["2025-01-17", "2025-02-21", "2025-03-28"]
    tickers = ["NVDA", "0700.HK"]

    gt_cells: dict[str, dict[str, Any]] = {}
    chief_entries: list[dict[str, Any]] = []
    rule_cells: list[dict[str, Any]] = []
    quorum_cells: list[dict[str, Any]] = []
    single_cells: list[dict[str, Any]] = []

    # 6 matched cells (all actual +4% on 5d, +8% on 20d so BUY=hit, SELL/AVOID=miss):
    # Chief LLM: hits 5/6 (misses idx=5)
    # Rule-Based: hits 3/6 (misses idx=1,2,5) -> vs Chief: n11=3, n10=2, n01=0, n00=1
    # Quorum:     abstains on idx=4,5 (hits 4/4 active) -> vs Chief both_graded=4: n11=4, n10=0, n01=0, n00=0
    # Single-LLM: hits 2/6 (misses idx=1,2,3,5) -> vs Chief: n11=2, n10=3, n01=0, n00=1
    idx = 0
    for dt in dates:
        for tk in tickers:
            cid = f"t1d__{tk}__{dt}"
            gt_cells[cid] = {
                "cell_id": cid, "ticker": tk, "cutoff": dt,
                "forward_return": {"change_pct": 4.0, "benchmark_return_pct": 1.0, "neutral_band_pct": 2.0},
                "forward_return_20d": {"change_pct": 8.0, "benchmark_return_pct": 2.0, "neutral_band_pct": 4.0},
            }
            c_dir5 = "BUY" if idx < 5 else "SELL"
            c_dir20 = "BUY" if idx < 5 else "AVOID"
            chief_entries.append({
                "cell_id": cid,
                "chief_llm": json.dumps({
                    "action": c_dir5, "conviction": 4, "probability_up": 0.72 if c_dir5 == "BUY" else 0.28, "expected_move_pct": 3.0 if c_dir5 == "BUY" else -3.0,
                    "horizons": {"medium": {"stance": c_dir20, "conviction": 4, "probability_up": 0.75 if c_dir20 == "BUY" else 0.25, "expected_move_pct": 6.0 if c_dir20 == "BUY" else -6.0}},
                }),
            })

            r_dir5 = "BUY" if idx in {0, 3, 4} else "SELL"
            r_dir20 = "BUY" if idx in {0, 3, 4} else "AVOID"
            rule_cells.append(_make_graded_cell(cid, tk, dt, r_dir5, 4.0, 1.0, dir20=r_dir20, chg20=8.0, bench20=2.0))

            q_dir5 = "BUY" if idx < 4 else "NO_EDGE"
            q_dir20 = "BUY" if idx < 4 else "NO_EDGE"
            quorum_cells.append(_make_graded_cell(
                cid, tk, dt, q_dir5, 4.0, 1.0,
                conv5=4 if q_dir5 == "BUY" else 1, prob5=0.72 if q_dir5 == "BUY" else None, exp5=3.0 if q_dir5 == "BUY" else None,
                dir20=q_dir20, conv20=4 if q_dir20 == "BUY" else 1, prob20=0.75 if q_dir20 == "BUY" else None, exp20=6.0 if q_dir20 == "BUY" else None,
                chg20=8.0, bench20=2.0,
            ))

            s_dir5 = "BUY" if idx in {0, 4} else "SELL"
            s_dir20 = "BUY" if idx in {0, 4} else "AVOID"
            single_cells.append(_make_graded_cell(cid, tk, dt, s_dir5, 4.0, 1.0, dir20=s_dir20, chg20=8.0, bench20=2.0, mode="single-llm"))
            idx += 1

    baseline_run = _make_run_payload(unblinded_desk=rule_cells, unblinded_quorum=quorum_cells, unblinded_single=single_cells)
    res = pma.grade_chief_llm_outputs(chief_entries, {"cells": gt_cells}, baseline_run, n_resamples=300, seed=42)
    _assert_all_floats_finite(res)

    assert set(["deterministic_rule_based", "calibrated_quorum", "single_llm", "always_bullish", "prior_1w_momentum"]).issubset(res["comparator_summaries"].keys())

    # Exact McNemar checks on 5d & 20d
    for hkey in ("5d", "20d"):
        vs_rule = res["head_to_head"]["chief_llm_vs_rule_based"][hkey]
        assert vs_rule["matched_cells"] == 6
        assert vs_rule["mcnemar_graded"]["n11"] == 3
        assert vs_rule["mcnemar_graded"]["n10_a_only"] == 2
        assert vs_rule["mcnemar_graded"]["n01_b_only"] == 0
        assert vs_rule["mcnemar_graded"]["n00"] == 1
        assert vs_rule["mcnemar_graded"]["exact_p_value"] == round(horizon.binomial_p_value(0, 2, p0=0.5), 4)

        vs_quor = res["head_to_head"]["chief_llm_vs_quorum"][hkey]
        assert vs_quor["matched_cells"] == 6
        assert vs_quor["both_graded_cells"] == 4
        assert vs_quor["mcnemar_graded"]["n11"] == 4
        assert vs_quor["mcnemar_graded"]["exact_p_value"] == 1.0

        vs_single = res["head_to_head"]["chief_llm_vs_single_llm"][hkey]
        assert vs_single["mcnemar_graded"]["n10_a_only"] == 3
        assert vs_single["mcnemar_graded"]["n01_b_only"] == 0


# ── 11. Master Campaign Report Renderer (Strict JSON & Zero User Path Leaks) ─


def test_render_campaign_report_markdown_strict_json_and_zero_path_leaks(tmp_path: Path) -> None:
    """render_campaign_report produces publication Markdown + allow_nan=False JSON with 0 local path leaks."""
    runs = _build_synthetic_3yr_runs()
    pooled = pma.pool_graded_results(runs, n_resamples=200, block_length=2, seed=42)

    # Construct synthetic local path dynamically so the test file itself never embeds a raw user path literal
    fake_root = "C:" + "\\Users\\Developer"
    md_out = tmp_path / "MASTER_CAMPAIGN.md"
    json_out = tmp_path / "MASTER_CAMPAIGN.json"
    rendered = pma.render_campaign_report(
        pooled,
        prospective_summary={
            "integrity_ok": True,
            "sealed_weeks": 1,
            "total_predictions": 16,
            "settled": 0,
            "pending": 16,
            "max_effective_n": 0.0,
            "report_path": fake_root + "\\Desktop\\PROSPECTIVE_REPORT.md",
        },
        title=f"Campaign Report (from {fake_root}\\runs)",
        output_md_path=md_out,
        output_json_path=json_out,
    )

    md_text = md_out.read_text(encoding="utf-8")
    json_text = json_out.read_text(encoding="utf-8")
    assert rendered["markdown"] == md_text
    assert not _LOCAL_USER_PATH_RE.search(md_text)
    assert not _LOCAL_USER_PATH_RE.search(json_text)

    # Strict JSON round-trip & finite float check
    parsed_json = json.loads(json_text)
    _assert_all_floats_finite(parsed_json)

    for section in (
        "## 1. Year-by-Year & 3-Year Pooled Executive Scorecards (5d & 20d)",
        "## 2. 3-Year Pooled Bootstrap Significance (Date-Clustered L=1 & Moving-Block L=2)",
        "## 3. 3-Year Pooled Blinding Meta-Analysis",
        "## 4. 3-Year Pooled Stability Breakdowns",
        "Leave-One-Ticker-Out",
        "Prospective Live Weekly Walk-Forward Ledger Status",
    ):
        assert section in md_text


# ── 12. CLI Subcommands: pool, grade-chief, and campaign ─────────────────────


def test_pooled_meta_analysis_cli_all_subcommands(tmp_path: Path) -> None:
    """CLI pool, grade-chief, and campaign execute cleanly and emit strict JSON + Markdown."""
    runs = _build_synthetic_3yr_runs()
    run_files: list[str] = []
    for idx, (lbl, payload) in enumerate(runs, start=1):
        p = tmp_path / f"run_{idx}.json"
        p.write_text(json.dumps(payload, allow_nan=False), encoding="utf-8")
        run_files.append(f"{lbl}={p}")

    # 1) pool
    pool_md = tmp_path / "pool.md"
    pool_json = tmp_path / "pool.json"
    assert pma.main([
        "pool", "--runs", *run_files,
        "--bootstrap-b", "150", "--block-length", "2", "--seed", "42",
        "--report-md", str(pool_md), "--output-json", str(pool_json),
    ]) == 0
    assert pool_md.exists() and pool_json.exists()
    assert not _LOCAL_USER_PATH_RE.search(pool_md.read_text(encoding="utf-8"))
    assert not _LOCAL_USER_PATH_RE.search(pool_json.read_text(encoding="utf-8"))

    # 2) grade-chief & 3) campaign
    gt_file = tmp_path / "gt.json"
    gt_file.write_text(json.dumps({
        "cells": {
            "t1c__NVDA__2026-03-06": {
                "cell_id": "t1c__NVDA__2026-03-06", "ticker": "NVDA", "cutoff": "2026-03-06",
                "forward_return": {"change_pct": 3.5, "benchmark_return_pct": 0.5, "neutral_band_pct": 2.0},
                "forward_return_20d": {"change_pct": 7.0, "benchmark_return_pct": 1.0, "neutral_band_pct": 4.0},
            },
            "t1c__MSFT__2026-04-03": {
                "cell_id": "t1c__MSFT__2026-04-03", "ticker": "MSFT", "cutoff": "2026-04-03",
                "forward_return": {"change_pct": -3.0, "benchmark_return_pct": 0.5, "neutral_band_pct": 2.0},
                "forward_return_20d": {"change_pct": -6.0, "benchmark_return_pct": 1.0, "neutral_band_pct": 4.0},
            },
        }
    }), encoding="utf-8")

    chief_file = tmp_path / "chief.json"
    chief_file.write_text(json.dumps([
        {"cell_id": "t1c__NVDA__2026-03-06", "chief_llm": json.dumps({"action": "BUY", "conviction": 4, "probability_up": 0.7, "expected_move_pct": 2.5, "horizons": {"medium": {"stance": "BUY", "conviction": 4, "probability_up": 0.74, "expected_move_pct": 6.0}}})},
        {"cell_id": "t1c__MSFT__2026-04-03", "chief_llm": json.dumps({"action": "SELL", "conviction": 4, "probability_up": 0.3, "expected_move_pct": -2.5, "horizons": {"medium": {"stance": "AVOID", "conviction": 4, "probability_up": 0.28, "expected_move_pct": -5.5}}})},
    ]), encoding="utf-8")

    chief_md = tmp_path / "chief.md"
    chief_json = tmp_path / "chief.json.out"
    assert pma.main([
        "grade-chief",
        "--chief-shards", str(chief_file),
        "--ground-truth", str(gt_file),
        "--baseline-results", str(tmp_path / "run_3.json"),
        "--bootstrap-b", "150", "--block-length", "2", "--seed", "42",
        "--report-md", str(chief_md), "--output-json", str(chief_json),
    ]) == 0
    assert "Chief Strategist LLM Synthesis Ablation" in chief_md.read_text(encoding="utf-8")

    camp_md = tmp_path / "campaign.md"
    camp_json = tmp_path / "campaign.json"
    assert pma.main([
        "campaign",
        "--runs", *run_files,
        "--chief-shards", str(chief_file),
        "--ground-truth", str(gt_file),
        "--baseline-results", str(tmp_path / "run_3.json"),
        "--bootstrap-b", "150", "--block-length", "2", "--seed", "42",
        "--report-md", str(camp_md), "--output-json", str(camp_json),
    ]) == 0
    camp_md_text = camp_md.read_text(encoding="utf-8")
    assert "## 5. Chief Strategist LLM Synthesis Ablation" in camp_md_text
    assert not _LOCAL_USER_PATH_RE.search(camp_md_text)
    assert not _LOCAL_USER_PATH_RE.search(camp_json.read_text(encoding="utf-8"))


# ── 13. Read-Only Integration Check on Real Checked-In Wave 2 Artifacts ──────


def test_pool_graded_results_real_wave2_artifacts_readonly() -> None:
    """Pools real checked-in Wave 2 Track 1D (2025) + Track 1C (2026) + Wave 0 blinded
    supplement cleanly with exact conservation (180 unblinded, 64 blinded, 20 cutoffs)."""
    res_dir = _REPO_ROOT / "evals" / "backtest_results"
    p_1d = res_dir / "wave2_track1d_2025_holdout_results.json"
    p_1c = res_dir / "wave2_track1c_2026_enriched_results.json"
    p_w0 = res_dir / "real_backtest_helium_results.json"
    if not (p_1d.is_file() and p_1c.is_file() and p_w0.is_file()):
        pytest.skip("Real Wave 2 result JSONs not present in repo checkout")

    pooled = pma.pool_graded_results(
        [("2025 Track 1D Holdout", p_1d), ("2026 Track 1C Enriched", p_1c)],
        blinding_supplement_runs=[("2026 Wave 0 Blinded", p_w0)],
        n_resamples=250,
        block_length=2,
        seed=42,
    )
    _assert_all_floats_finite(pooled)

    assert pooled["pooling_conservation"]["all_conserved"] is True
    assert pooled["pooling_conservation"]["pooled_counts"]["unblinded_full_desk"] == 180
    assert pooled["pooling_conservation"]["pooled_counts"]["unblinded_full_desk_quorum"] == 180
    assert pooled["provenance"]["n_cutoffs"] == 20
    assert pooled["provenance"]["n_tickers"] == 10
    assert pooled["pooled_cohorts"]["unblinded_full_desk"]["itt"]["pooled_sources_warning"] is False
    assert pooled["blinding_meta_analysis"]["total_matched_cells"] == 64

    # Per-ticker breakdown covers all 10 tickers cleanly
    st20 = pooled["stability_breakdowns"]["unblinded_full_desk_quorum"]["20d"]
    assert st20 is not None
    assert st20["per_ticker"]["partition_total_n"] == 180
    assert st20["per_ticker"]["breadth_summary"]["n_tickers_total"] == 10

    rendered = pma.render_campaign_report(pooled)
    assert not _LOCAL_USER_PATH_RE.search(rendered["markdown"])
    assert not _LOCAL_USER_PATH_RE.search(json.dumps(rendered["payload"], allow_nan=False))
