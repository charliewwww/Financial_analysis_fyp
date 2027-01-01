"""
Institutional Backtest Statistics, Ablation/Blinding Diff Engine & Deterministic Grader.

Reuses core scoring and portfolio primitives from:
  - ``backend/app/services/horizon.py`` (unified ``is_correct``, Wilson CI, binomial p,
    Brier & BSS, Spearman IC, effective_sample_size, 15/40 bps frictions, excess_strategy_return)
  - ``backend/app/services/performance.py`` (honest calendar-span ``_calc_sharpe`` & date-bucketed
    L/O vs L/S conventions)
  - ``backend/app/services/chief_strategist.py`` (deterministic ``_rule_based_verdict``)
  - ``utils/structured_call.py``, ``utils/numerical_validator.py``, ``utils/output_quality.py``

All stochastic routines (date-clustered and moving-block bootstrap) use an explicit
fixed RNG seed (default ``42``) over deterministically sorted cutoff dates so repeated
runs produce bit-identical confidence intervals and p-values.

CLI usage:
    python -m evals.backtest_stats \\
        --shards path/to/shard_outputs_dir_or_files \\
        --ground-truth path/to/GROUND_TRUTH_DO_NOT_READ_BY_MODEL.json \\
        --report-md path/to/REPORT.md \\
        --output-json path/to/RESULTS.json \\
        --bootstrap-b 5000 --seed 42 --block-length 2
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Sequence

import numpy as np

# ── Repo-root & backend importable (backend BEFORE root so `app` resolves to backend/app, not root app.py) ──
ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT / "backend"
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(BACKEND_DIR) in sys.path:
    sys.path.remove(str(BACKEND_DIR))
sys.path.insert(0, str(BACKEND_DIR))

from app.schemas.analysis import ChiefVerdictAnalystView  # noqa: E402
from app.services.chief_strategist import _normalize_action, _rule_based_verdict  # noqa: E402
from app.services.horizon import (  # noqa: E402
    DEFAULT_NEUTRAL_BAND_PCT,
    HKEX_ROUND_TRIP_COST_BPS,
    MIN_MEANINGFUL_SAMPLES,
    US_ROUND_TRIP_COST_BPS,
    _DOWN,
    _UP,
    _is_finite_real,
    benchmark_for,
    binomial_p_value,
    brier_score,
    brier_skill_score,
    combine_horizon_stances,
    directional_breakdown,
    effective_sample_size,
    excess_strategy_return,
    information_coefficient,
    is_abstain,
    is_correct,
    is_directional,
    is_flat,
    market_of,
    median,
    round_trip_cost_bps,
    strategy_return,
    wilson_interval,
)
from app.services.performance import _calc_sharpe  # noqa: E402
from evals.run_backtest import (  # noqa: E402
    _extract_json_signal,
    _resolve_company_name,
    anonymize_pit_snapshot,
    get_git_sha,
    grade_prediction,
)
from utils.numerical_validator import validate_numbers  # noqa: E402
from utils.output_quality import check_output_quality  # noqa: E402
from utils.structured_call import (  # noqa: E402
    extract_horizons,
    extract_structured_call,
    midpoint_pct,
)

DEFAULT_BOOTSTRAP_RESAMPLES = 5000
DEFAULT_RNG_SEED = 42
DEFAULT_BLOCK_LENGTH = 2

_VALID_SIGNALS = frozenset({
    "BULLISH", "BEARISH", "NEUTRAL",
    "BUY", "SELL", "HOLD", "AVOID", "LONG", "SHORT",
    "NO_EDGE",
})

_SIGNAL_ALIASES = {
    "ABSTAIN": "NO_EDGE",
    "INSUFFICIENT": "NO_EDGE",
    "NO EDGE": "NO_EDGE",
    "NO-EDGE": "NO_EDGE",
    "PASS": "NO_EDGE",
}

_CONVICTION_TIERS: tuple[tuple[str, tuple[int, ...]], ...] = (
    ("Low (1-2)", (1, 2)),
    ("Med (3)", (3,)),
    ("High (4-5)", (4, 5)),
)


# ── Low-level numeric & cell normalization helpers ───────────────────────────


def _safe_float(value: Any) -> float | None:
    if isinstance(value, bool) or value is None:
        return None
    try:
        num = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    return num if math.isfinite(num) else None


def _safe_round(value: float | None, digits: int = 4) -> float | None:
    if value is None or not _is_finite_real(value):
        return None
    out = round(float(value), digits)
    return 0.0 if out == 0.0 else out


def _clean_direction(raw: Any) -> str | None:
    if raw is None:
        return None
    text = str(raw).strip().upper()
    if not text:
        return None
    text = _SIGNAL_ALIASES.get(text, text)
    return text if text in _VALID_SIGNALS else None


def _direction_bucket(direction: str | None) -> str:
    clean = _clean_direction(direction)
    if clean is None:
        return "UNPARSED"
    if clean in _UP:
        return "UP"
    if clean in _DOWN:
        return "DOWN"
    if is_flat(clean):
        return "FLAT"
    if is_abstain(clean):
        return "ABSTAIN"
    return "UNPARSED"


def _clean_conviction(raw: Any) -> int | None:
    num = _safe_float(raw)
    if num is None:
        return None
    val = int(round(num))
    return max(1, min(5, val))


def _cell_cutoff(cell: dict[str, Any]) -> str:
    for key in ("cutoff", "as_of_date", "as_of", "decision_date", "created_at"):
        raw = cell.get(key)
        if raw:
            text = str(raw).strip()
            if len(text) >= 10:
                return text[:10]
            return text
    return ""


def _cell_actual(cell: dict[str, Any]) -> dict[str, Any]:
    raw_actual = (
        cell.get("actual")
        or cell.get("forward_return")
        or cell.get("realized")
        or {}
    )
    if not isinstance(raw_actual, dict):
        raw_actual = {}

    change_pct = _safe_float(
        raw_actual.get("change_pct")
        if raw_actual.get("change_pct") is not None
        else cell.get("change_pct")
    )
    bench_ret = _safe_float(
        raw_actual.get("benchmark_return_pct")
        if raw_actual.get("benchmark_return_pct") is not None
        else raw_actual.get("benchmark_return")
        if raw_actual.get("benchmark_return") is not None
        else cell.get("benchmark_return_pct")
        if cell.get("benchmark_return_pct") is not None
        else cell.get("benchmark_return")
    )
    excess_ret = _safe_float(
        raw_actual.get("excess_return_pct")
        if raw_actual.get("excess_return_pct") is not None
        else raw_actual.get("excess_return")
        if raw_actual.get("excess_return") is not None
        else cell.get("excess_return_pct")
    )
    if excess_ret is None and change_pct is not None and bench_ret is not None:
        excess_ret = round(change_pct - bench_ret, 6)

    band = _safe_float(
        raw_actual.get("neutral_band_pct")
        if raw_actual.get("neutral_band_pct") is not None
        else cell.get("neutral_band_pct")
    )
    prior_1w = _safe_float(
        raw_actual.get("prior_1w_change_pct")
        if raw_actual.get("prior_1w_change_pct") is not None
        else (cell.get("baselines") or {}).get("prior_1w_change_pct")
        if isinstance(cell.get("baselines"), dict)
        and (cell.get("baselines") or {}).get("prior_1w_change_pct") is not None
        else cell.get("prior_1w_change_pct")
        if cell.get("prior_1w_change_pct") is not None
        else cell.get("change_1w_at_report")
    )
    if prior_1w is None:
        # Check nested PIT price snapshot if present
        pit = cell.get("pit_snapshot_raw") or cell.get("pit_snapshot") or {}
        prices = pit.get("prices") if isinstance(pit, dict) else cell.get("prices")
        if isinstance(prices, list) and prices and isinstance(prices[0], dict):
            prior_1w = _safe_float(prices[0].get("change_1w_pct"))

    ticker = str(cell.get("ticker") or "").strip().upper()
    bench_ticker = (
        raw_actual.get("benchmark_ticker")
        or cell.get("benchmark_ticker")
        or (benchmark_for(ticker) if ticker else None)
    )

    out: dict[str, Any] = {
        "change_pct": change_pct,
        "benchmark_return_pct": bench_ret,
        "excess_return_pct": excess_ret,
        "benchmark_ticker": bench_ticker,
        "neutral_band_pct": band if (band is not None and band > 0) else DEFAULT_NEUTRAL_BAND_PCT,
        "actual_direction": raw_actual.get("actual_direction"),
        "entry_date": raw_actual.get("entry_date"),
        "settled_on": raw_actual.get("settled_on"),
        "prior_1w_change_pct": prior_1w,
    }
    return out


def _normalize_cell(cell: dict[str, Any]) -> dict[str, Any]:
    """Normalize a cell dict without mutating the caller's object."""
    ticker = str(cell.get("ticker") or "").strip().upper()
    cutoff = _cell_cutoff(cell)
    market = str(cell.get("market") or "").strip().lower() or (market_of(ticker) if ticker else "us")
    error = cell.get("error")
    has_error = bool(error)

    raw_dir = cell.get("predicted_direction")
    if raw_dir is None:
        raw_dir = cell.get("direction")
    direction = None if has_error else _clean_direction(raw_dir)

    actual = _cell_actual(cell)
    change_pct = actual["change_pct"]
    bench_ret = actual["benchmark_return_pct"]

    hit: bool | None = None
    if not has_error and direction is not None and change_pct is not None:
        hit = grade_prediction(direction, actual)

    cost_bps = round_trip_cost_bps(market)
    cost_pct = cost_bps / 100.0

    gross_strat: float | None = None
    net_strat: float | None = None
    gross_excess: float | None = None
    net_excess: float | None = None
    if not has_error and direction is not None and change_pct is not None:
        gross_strat = strategy_return(direction, change_pct)
        if gross_strat is not None:
            net_strat = gross_strat - cost_pct if is_directional(direction) else gross_strat
        if bench_ret is not None:
            gross_excess = excess_strategy_return(direction, change_pct, bench_ret)
            if gross_excess is not None:
                net_excess = gross_excess - cost_pct

    conviction = _clean_conviction(cell.get("conviction"))
    if conviction is None and isinstance(cell.get("house_verdict"), dict):
        conviction = _clean_conviction(cell["house_verdict"].get("conviction"))
    if conviction is None:
        conf = _safe_float(cell.get("confidence_score"))
        if conf is not None and 1.0 <= conf <= 10.0:
            conviction = _clean_conviction(conf / 2.0)

    prob_up = _safe_float(cell.get("probability_up"))
    if prob_up is not None:
        if 1.0 < prob_up <= 100.0:
            prob_up = prob_up / 100.0
        if not (0.0 <= prob_up <= 1.0):
            prob_up = None

    exp_move = _safe_float(cell.get("expected_move_pct"))
    if exp_move is None:
        exp_move = _safe_float(midpoint_pct(cell.get("predicted_change")))

    return {
        "cell_id": str(cell.get("cell_id") or f"{ticker}|{cutoff}"),
        "ticker": ticker,
        "company": str(cell.get("company") or (_resolve_company_name(ticker) if ticker else "")),
        "sector": str(cell.get("sector") or ""),
        "cutoff": cutoff,
        "market": market,
        "mode": str(cell.get("mode") or "full-desk"),
        "anonymize": bool(cell.get("anonymize", False)),
        "model": str(cell.get("model") or ""),
        "error": str(error) if has_error else None,
        "predicted_direction": direction,
        "conviction": conviction,
        "probability_up": prob_up,
        "expected_move_pct": exp_move,
        "actual": actual,
        "hit": hit,
        "cost_bps": cost_bps,
        "gross_strategy_return_pct": _safe_round(gross_strat, 6),
        "net_strategy_return_pct": _safe_round(net_strat, 6),
        "gross_excess_return_pct": _safe_round(gross_excess, 6),
        "net_excess_return_pct": _safe_round(net_excess, 6),
        "validation_status": str(cell.get("validation_status") or ""),
        "validation_discrepancies": int(cell.get("validation_discrepancies") or 0),
        "validation_hard_discrepancies": int(cell.get("validation_hard_discrepancies") or 0),
        "quality_status": str(cell.get("quality_status") or ""),
        "quality_issues": list(cell.get("quality_issues") or []),
        "analyst_votes": list(cell.get("analyst_votes") or []),
        "house_verdict": cell.get("house_verdict"),
        "house_horizons": cell.get("house_horizons"),
    }


def _spearman_with_pvalue(xs: list[float], ys: list[float]) -> tuple[float | None, float | None]:
    """Spearman rank correlation via ``horizon.information_coefficient`` + two-sided p-value."""
    rho = information_coefficient(xs, ys)
    if rho is None:
        return None, None
    n = min(len(xs), len(ys))
    if n < 3:
        return rho, None
    try:
        from scipy.stats import spearmanr

        res = spearmanr(xs[:n], ys[:n])
        pval = _safe_float(getattr(res, "pvalue", res[1]))
        return rho, _safe_round(pval, 4)
    except Exception:
        if abs(rho) >= 1.0:
            return rho, 0.0
        # Normal / t approximation fallback when scipy is unavailable
        t_stat = abs(rho) * math.sqrt((n - 2.0) / max(1e-12, 1.0 - rho * rho))
        pval = math.erfc(t_stat / math.sqrt(2.0))
        return rho, _safe_round(min(1.0, max(0.0, pval)), 4)


def _periods_per_year_from_dates(date_labels: list[str]) -> float | None:
    """Honest calendar-span annualization factor matching ``performance._equity_curve``."""
    if len(date_labels) < 2:
        return None
    parsed: list[date] = []
    for lbl in date_labels:
        try:
            parsed.append(date.fromisoformat(lbl[:10]))
        except (TypeError, ValueError):
            continue
    if len(parsed) >= 2:
        span_days = (parsed[-1] - parsed[0]).days
        if span_days >= 7:
            return min(52.0, max(1.0, (len(parsed) - 1) * 365.25 / span_days))
        return min(52.0, float(len(parsed)))
    return min(52.0, float(len(date_labels)))


# ── 1. Date-Clustered & Moving-Block Bootstrap ───────────────────────────────


def bootstrap_date_clustered(
    observations: Sequence[tuple[str, float]],
    *,
    n_resamples: int = DEFAULT_BOOTSTRAP_RESAMPLES,
    block_length: int = 1,
    seed: int = DEFAULT_RNG_SEED,
    alpha: float = 0.05,
) -> dict[str, Any]:
    """Deterministic date-clustered (``block_length=1``) or moving-block
    (``block_length>=2``) bootstrap over cutoff-date clusters.

    Resamples contiguous blocks of sorted cutoff dates with replacement (so all
    cross-sectional equities on the same cutoff date move together), then
    computes the ratio estimator ``sum(values) / count(values)`` per resample.
    """
    clean_clusters: dict[str, list[float]] = {}
    for cutoff, val in observations:
        fval = _safe_float(val)
        cdate = str(cutoff or "").strip()[:10]
        if fval is None or not cdate:
            continue
        clean_clusters.setdefault(cdate, []).append(fval)

    ordered_dates = sorted(clean_clusters.keys())
    n_dates = len(ordered_dates)
    n_obs = sum(len(v) for v in clean_clusters.values())
    b_count = max(100, int(n_resamples))
    eff_block = max(1, min(int(block_length), max(1, n_dates)))

    if n_obs == 0:
        return {
            "observed": None,
            "ci_low": None,
            "ci_high": None,
            "p_value_gt_zero": None,
            "p_value_two_sided": None,
            "std_error": None,
            "n_obs": 0,
            "n_dates": 0,
            "n_resamples": b_count,
            "block_length": eff_block,
            "seed": int(seed),
            "underpowered_dates": True,
        }

    sums = np.array([sum(clean_clusters[d]) for d in ordered_dates], dtype=np.float64)
    counts = np.array([len(clean_clusters[d]) for d in ordered_dates], dtype=np.float64)
    observed = float(sums.sum() / counts.sum())

    if n_dates < 2 or n_obs < 2:
        return {
            "observed": _safe_round(observed, 6),
            "ci_low": None,
            "ci_high": None,
            "p_value_gt_zero": None,
            "p_value_two_sided": None,
            "std_error": None,
            "n_obs": n_obs,
            "n_dates": n_dates,
            "n_resamples": b_count,
            "block_length": eff_block,
            "seed": int(seed),
            "underpowered_dates": True,
        }

    rng = np.random.default_rng(int(seed))
    n_blocks = n_dates - eff_block + 1
    k_blocks = int(math.ceil(n_dates / float(eff_block)))
    starts = rng.integers(0, n_blocks, size=(b_count, k_blocks))
    offsets = np.arange(eff_block, dtype=np.int64)
    date_indices = (starts[:, :, None] + offsets[None, None, :]).reshape(
        b_count, k_blocks * eff_block
    )[:, :n_dates]

    boot_sums = sums[date_indices].sum(axis=1)
    boot_counts = counts[date_indices].sum(axis=1)
    boot_means = boot_sums / boot_counts

    lo_pct = 100.0 * (alpha / 2.0)
    hi_pct = 100.0 * (1.0 - alpha / 2.0)
    ci_low = float(np.percentile(boot_means, lo_pct))
    ci_high = float(np.percentile(boot_means, hi_pct))
    std_err = float(np.std(boot_means, ddof=1))

    # Add-one smoothing avoids spurious 0.0000 p-values at finite B
    le_zero = int(np.sum(boot_means <= 0.0))
    ge_zero = int(np.sum(boot_means >= 0.0))
    p_gt_zero = (1.0 + le_zero) / (b_count + 1.0)
    p_two_sided = min(
        1.0,
        2.0 * min((1.0 + le_zero) / (b_count + 1.0), (1.0 + ge_zero) / (b_count + 1.0)),
    )

    return {
        "observed": _safe_round(observed, 6),
        "ci_low": _safe_round(ci_low, 6),
        "ci_high": _safe_round(ci_high, 6),
        "p_value_gt_zero": _safe_round(p_gt_zero, 4),
        "p_value_two_sided": _safe_round(p_two_sided, 4),
        "std_error": _safe_round(std_err, 6),
        "n_obs": n_obs,
        "n_dates": n_dates,
        "n_resamples": b_count,
        "block_length": eff_block,
        "seed": int(seed),
        "underpowered_dates": False,
    }


def compute_bootstrap_metrics(
    cells: Sequence[dict[str, Any]],
    *,
    n_resamples: int = DEFAULT_BOOTSTRAP_RESAMPLES,
    block_length: int = DEFAULT_BLOCK_LENGTH,
    seed: int = DEFAULT_RNG_SEED,
) -> dict[str, Any]:
    """Compute both date-clustered (L=1) and moving-block (L=block_length)
    bootstraps for:
      1. Active directional hit-rate lift over empirical Always-Bullish.
      2. Friction-adjusted net excess return (percentage points, > 0).
      3. Active directional hit-rate lift over 50% coin flip.
    """
    norm = sorted(
        (_normalize_cell(c) for c in cells),
        key=lambda r: (r["cutoff"], r["ticker"]),
    )

    hit_lift_obs: list[tuple[str, float]] = []
    coin_lift_obs: list[tuple[str, float]] = []
    net_excess_obs: list[tuple[str, float]] = []

    for c in norm:
        if c["error"] or not is_directional(c["predicted_direction"]):
            continue
        chg = c["actual"]["change_pct"]
        if chg is None or c["hit"] is None:
            continue
        hit_val = 1.0 if c["hit"] else 0.0
        always_bull_val = 1.0 if chg > 0.0 else 0.0
        hit_lift_obs.append((c["cutoff"], hit_val - always_bull_val))
        coin_lift_obs.append((c["cutoff"], hit_val - 0.5))
        if c["net_excess_return_pct"] is not None:
            net_excess_obs.append((c["cutoff"], float(c["net_excess_return_pct"])))

    eff_moving_block = max(1, int(block_length))

    return {
        "n_resamples": int(n_resamples),
        "seed": int(seed),
        "moving_block_length": eff_moving_block,
        "active_hit_lift_vs_always_bullish": {
            "date_clustered": bootstrap_date_clustered(
                hit_lift_obs, n_resamples=n_resamples, block_length=1, seed=seed
            ),
            "moving_block": bootstrap_date_clustered(
                hit_lift_obs,
                n_resamples=n_resamples,
                block_length=eff_moving_block,
                seed=seed + 1,
            ),
        },
        "net_excess_return_pct": {
            "date_clustered": bootstrap_date_clustered(
                net_excess_obs, n_resamples=n_resamples, block_length=1, seed=seed + 2
            ),
            "moving_block": bootstrap_date_clustered(
                net_excess_obs,
                n_resamples=n_resamples,
                block_length=eff_moving_block,
                seed=seed + 3,
            ),
        },
        "active_hit_lift_vs_coin": {
            "date_clustered": bootstrap_date_clustered(
                coin_lift_obs, n_resamples=n_resamples, block_length=1, seed=seed + 4
            ),
            "moving_block": bootstrap_date_clustered(
                coin_lift_obs,
                n_resamples=n_resamples,
                block_length=eff_moving_block,
                seed=seed + 5,
            ),
        },
    }


# ── 2. Cross-Sectional & Pooled Rank IC + ICIR ───────────────────────────────


def _rank_ic_from_pairs(
    date_pairs: dict[str, list[tuple[float, float]]],
) -> dict[str, Any]:
    pooled_x: list[float] = []
    pooled_y: list[float] = []
    per_date: list[dict[str, Any]] = []
    date_ics: list[float] = []
    scored_dates: list[str] = []

    for cutoff in sorted(date_pairs.keys()):
        pairs = date_pairs[cutoff]
        xs = [p[0] for p in pairs]
        ys = [p[1] for p in pairs]
        pooled_x.extend(xs)
        pooled_y.extend(ys)
        ic_d = information_coefficient(xs, ys)
        per_date.append({"cutoff": cutoff, "n": len(pairs), "ic": ic_d})
        if ic_d is not None:
            date_ics.append(ic_d)
            scored_dates.append(cutoff)

    pooled_ic, pooled_p = _spearman_with_pvalue(pooled_x, pooled_y)
    k = len(date_ics)
    mean_ic = (sum(date_ics) / k) if k > 0 else None
    std_ic: float | None = None
    icir: float | None = None
    ann_icir: float | None = None
    if k >= 2 and mean_ic is not None:
        var = sum((x - mean_ic) ** 2 for x in date_ics) / (k - 1)
        if var > 1e-18 and math.isfinite(var):
            std_ic = math.sqrt(var)
            icir = mean_ic / std_ic
            ppy = _periods_per_year_from_dates(scored_dates)
            if ppy is not None and ppy > 0:
                ann_icir = icir * math.sqrt(ppy)

    pos_rate = (sum(1 for x in date_ics if x > 0) / k) if k > 0 else None

    return {
        "n_pooled": len(pooled_x),
        "pooled_rank_ic": pooled_ic,
        "pooled_p_value": pooled_p,
        "n_dates_scored": k,
        "mean_cross_sectional_ic": _safe_round(mean_ic, 4),
        "std_cross_sectional_ic": _safe_round(std_ic, 4),
        "icir": _safe_round(icir, 4),
        "annualized_icir": _safe_round(ann_icir, 4),
        "positive_ic_rate": _safe_round(pos_rate, 4),
        "per_date_ic": per_date,
    }


def compute_rank_ic(cells: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """Cross-sectional & pooled Spearman Rank IC + ICIR (``mean_ic / std_ic``)
    for ``expected_move_pct`` (primary) and ``probability_up`` (secondary)."""
    exp_by_date: dict[str, list[tuple[float, float]]] = {}
    prob_by_date: dict[str, list[tuple[float, float]]] = {}

    for raw in cells:
        c = _normalize_cell(raw)
        if c["error"]:
            continue
        chg = c["actual"]["change_pct"]
        if chg is None or not c["cutoff"]:
            continue
        if c["expected_move_pct"] is not None:
            exp_by_date.setdefault(c["cutoff"], []).append(
                (float(c["expected_move_pct"]), float(chg))
            )
        if c["probability_up"] is not None:
            prob_by_date.setdefault(c["cutoff"], []).append(
                (float(c["probability_up"]), float(chg))
            )

    primary = _rank_ic_from_pairs(exp_by_date)
    secondary = _rank_ic_from_pairs(prob_by_date)
    return {
        **primary,
        "by_probability_up": secondary,
    }


# ── 3. Brier Score, Brier Skill Score & Calibration Bins ─────────────────────


def compute_calibration(cells: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """Brier Score, Brier Skill Score (BSS), ECE, and exact calibration bins
    (``<0.40``, ``0.40-0.60``, ``>0.60``)."""
    pairs: list[tuple[float, int]] = []
    for raw in cells:
        c = _normalize_cell(raw)
        if c["error"]:
            continue
        chg = c["actual"]["change_pct"]
        prob = c["probability_up"]
        if chg is None or prob is None:
            continue
        p_clamped = min(1.0, max(0.0, float(prob)))
        pairs.append((p_clamped, 1 if chg > 0.0 else 0))

    n = len(pairs)
    bs = brier_score(pairs)
    bss = brier_skill_score(pairs)
    base_rate = (sum(y for _, y in pairs) / n) if n > 0 else None
    bs_clim = (base_rate * (1.0 - base_rate)) if base_rate is not None else None

    bin_specs = (
        ("<0.40", lambda p: p < 0.40),
        ("0.40-0.60", lambda p: 0.40 <= p <= 0.60),
        (">0.60", lambda p: p > 0.60),
    )
    bins: list[dict[str, Any]] = []
    ece_acc = 0.0
    for label, pred in bin_specs:
        bucket = [(p, y) for p, y in pairs if pred(p)]
        bn = len(bucket)
        if bn == 0:
            bins.append({
                "bin": label,
                "n": 0,
                "avg_predicted_prob": None,
                "actual_up_rate": None,
                "calibration_error": None,
            })
            continue
        avg_p = sum(p for p, _ in bucket) / bn
        avg_y = sum(y for _, y in bucket) / bn
        err = abs(avg_p - avg_y)
        ece_acc += (bn / float(n)) * err
        bins.append({
            "bin": label,
            "n": bn,
            "avg_predicted_prob": _safe_round(avg_p, 4),
            "actual_up_rate": _safe_round(avg_y, 4),
            "calibration_error": _safe_round(err, 4),
        })

    return {
        "n": n,
        "brier_score": bs,
        "brier_climatology": _safe_round(bs_clim, 4),
        "brier_skill_score": bss,
        "base_rate_up": _safe_round(base_rate, 4),
        "ece": _safe_round(ece_acc, 4) if n > 0 else None,
        "bins": bins,
    }


# ── 4. Conviction Monotonicity ───────────────────────────────────────────────


def compute_conviction_monotonicity(cells: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """Low (1-2) / Med (3) / High (4-5) conviction hit rate & net excess return
    plus Spearman trend across individual calls and populated tiers."""
    norm = [_normalize_cell(c) for c in cells]
    tiers_out: list[dict[str, Any]] = []

    conv_hit_x: list[float] = []
    conv_hit_y: list[float] = []
    conv_ex_x: list[float] = []
    conv_ex_y: list[float] = []

    for c in norm:
        if c["error"] or c["conviction"] is None:
            continue
        if c["hit"] is not None:
            conv_hit_x.append(float(c["conviction"]))
            conv_hit_y.append(1.0 if c["hit"] else 0.0)
        if c["net_excess_return_pct"] is not None and is_directional(c["predicted_direction"]):
            conv_ex_x.append(float(c["conviction"]))
            conv_ex_y.append(float(c["net_excess_return_pct"]))

    populated_hit_rates: list[tuple[int, float]] = []
    populated_net_excess: list[tuple[int, float]] = []

    for tier_idx, (tier_label, levels) in enumerate(_CONVICTION_TIERS, start=1):
        in_tier = [
            c for c in norm
            if not c["error"] and c["conviction"] in levels
        ]
        graded = [c for c in in_tier if c["hit"] is not None]
        hits = sum(1 for c in graded if c["hit"])
        hit_rate = (hits / len(graded)) if graded else None

        directional = [c for c in graded if is_directional(c["predicted_direction"])]
        dir_hits = sum(1 for c in directional if c["hit"])
        dir_hit_rate = (dir_hits / len(directional)) if directional else None

        net_exs = [
            float(c["net_excess_return_pct"])
            for c in directional
            if c["net_excess_return_pct"] is not None
        ]
        gross_rets = [
            float(c["gross_strategy_return_pct"])
            for c in directional
            if c["gross_strategy_return_pct"] is not None
        ]
        avg_net_ex = (sum(net_exs) / len(net_exs)) if net_exs else None
        avg_gross = (sum(gross_rets) / len(gross_rets)) if gross_rets else None

        if hit_rate is not None:
            populated_hit_rates.append((tier_idx, hit_rate))
        if avg_net_ex is not None:
            populated_net_excess.append((tier_idx, avg_net_ex))

        tiers_out.append({
            "tier": tier_label,
            "conviction_levels": list(levels),
            "n_graded": len(graded),
            "hits": hits,
            "hit_rate": _safe_round(hit_rate, 4),
            "n_directional": len(directional),
            "directional_hits": dir_hits,
            "directional_hit_rate": _safe_round(dir_hit_rate, 4),
            "n_net_excess": len(net_exs),
            "avg_net_excess_return_pct": _safe_round(avg_net_ex, 4),
            "avg_gross_return_pct": _safe_round(avg_gross, 4),
        })

    sp_hit, sp_hit_p = _spearman_with_pvalue(conv_hit_x, conv_hit_y)
    sp_ex, sp_ex_p = _spearman_with_pvalue(conv_ex_x, conv_ex_y)

    tier_sp_hit = (
        information_coefficient(
            [float(i) for i, _ in populated_hit_rates],
            [v for _, v in populated_hit_rates],
        )
        if len(populated_hit_rates) >= 3
        else None
    )
    tier_sp_ex = (
        information_coefficient(
            [float(i) for i, _ in populated_net_excess],
            [v for _, v in populated_net_excess],
        )
        if len(populated_net_excess) >= 3
        else None
    )

    def _is_non_decreasing(series: list[tuple[int, float]]) -> bool | None:
        if len(series) < 2:
            return None
        vals = [v for _, v in series]
        return all(vals[i] <= vals[i + 1] + 1e-12 for i in range(len(vals) - 1)) and (
            vals[-1] > vals[0] + 1e-12
        )

    return {
        "tiers": tiers_out,
        "spearman_conviction_vs_hit": sp_hit,
        "spearman_conviction_vs_hit_p": sp_hit_p,
        "spearman_conviction_vs_net_excess": sp_ex,
        "spearman_conviction_vs_net_excess_p": sp_ex_p,
        "tier_spearman_hit": tier_sp_hit,
        "tier_spearman_net_excess": tier_sp_ex,
        "is_monotonic_hit": _is_non_decreasing(populated_hit_rates),
        "is_monotonic_net_excess": _is_non_decreasing(populated_net_excess),
    }


# ── 5. Equal-Weighted Long-Only vs Long/Short Portfolio vs Benchmark B&H ─────


def _summarize_equity_series(
    date_labels: list[str],
    period_returns: list[float],
    periods_per_year: float | None,
    *,
    trade_count: int = 0,
    trade_net_returns: list[float] | None = None,
    trade_costs_bps: list[float] | None = None,
    bench_period_returns: list[float | None] | None = None,
    bench_compounded_pct: float | None = None,
) -> dict[str, Any]:
    equity = 1.0
    peak = 1.0
    max_dd = 0.0
    curve: list[dict[str, Any]] = [{"date": None, "equity": 1.0}]

    for d_label, r in zip(date_labels, period_returns):
        equity = max(0.0, equity * (1.0 + r))
        peak = max(peak, equity)
        if peak > 0:
            max_dd = max(max_dd, (peak - equity) / peak)
        curve.append({"date": d_label, "equity": round(equity, 4)})

    compounded_pct = (equity - 1.0) * 100.0 if period_returns else None
    avg_period_pct = (
        (sum(period_returns) / len(period_returns)) * 100.0 if period_returns else None
    )
    sharpe = _calc_sharpe(period_returns, periods_per_year)

    net_alpha_compounded_pct: float | None = None
    net_alpha_per_period_pct: float | None = None
    info_ratio: float | None = None
    if bench_period_returns is not None:
        matched_pairs = [
            (s, b)
            for s, b in zip(period_returns, bench_period_returns)
            if b is not None and _is_finite_real(b)
        ]
        if matched_pairs:
            active_diffs = [s - b for s, b in matched_pairs]
            net_alpha_per_period_pct = (sum(active_diffs) / len(active_diffs)) * 100.0
            info_ratio = _calc_sharpe(active_diffs, periods_per_year)
            if len(matched_pairs) == len(period_returns) and bench_compounded_pct is not None and compounded_pct is not None:
                net_alpha_compounded_pct = compounded_pct - bench_compounded_pct
            else:
                s_eq = 1.0
                b_eq = 1.0
                for s, b in matched_pairs:
                    s_eq = max(0.0, s_eq * (1.0 + s))
                    b_eq = max(0.0, b_eq * (1.0 + b))
                net_alpha_compounded_pct = (s_eq - 1.0) * 100.0 - (b_eq - 1.0) * 100.0

    profit_factor: float | None = None
    payoff_ratio: float | None = None
    if trade_net_returns:
        wins = [r for r in trade_net_returns if r > 0]
        losses = [r for r in trade_net_returns if r < 0]
        gross_win = sum(wins)
        gross_loss = abs(sum(losses))
        if gross_loss > 0 and math.isfinite(gross_win / gross_loss):
            profit_factor = round(gross_win / gross_loss, 4)
        if wins and losses:
            avg_win = gross_win / len(wins)
            avg_loss = gross_loss / len(losses)
            if avg_loss > 0 and math.isfinite(avg_win / avg_loss):
                payoff_ratio = round(avg_win / avg_loss, 4)

    avg_cost_bps = (
        round(sum(trade_costs_bps) / len(trade_costs_bps), 2)
        if trade_costs_bps
        else None
    )

    return {
        "periods": len(period_returns),
        "compounded_return_pct": _safe_round(compounded_pct, 4),
        "avg_period_return_pct": _safe_round(avg_period_pct, 4),
        "annualized_sharpe": sharpe,
        "max_drawdown_pct": _safe_round(max_dd * 100.0, 2) if period_returns else 0.0,
        "trade_count": trade_count,
        "avg_cost_bps": avg_cost_bps,
        "profit_factor": profit_factor,
        "payoff_ratio": payoff_ratio,
        "net_alpha_compounded_pct": _safe_round(net_alpha_compounded_pct, 4),
        "net_alpha_per_period_pct": _safe_round(net_alpha_per_period_pct, 4),
        "information_ratio": info_ratio,
        "equity_curve": curve,
    }


def compute_portfolio_metrics(cells: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """Equal-weighted date-bucketed Long-Only (L/O) vs Long/Short (L/S) portfolios
    vs equal-weighted ``SPY`` / ``2800.HK`` (``^HSI``) Buy-and-Hold.

    Each cutoff date forms one equal-weighted rebalance bucket across the
    universe tickers on that date (1/M_d per slot):
      - US active trades deduct ``15 bps`` round-trip friction.
      - HKEX active trades deduct ``40 bps`` round-trip friction.
      - ``HOLD`` / ``NEUTRAL`` / ``NO_EDGE`` / unparsed / errored slots sit in
        0% cash with 0 bps friction (zero silent error censoring).
      - Long-Only additionally sits in 0% cash on bearish/short/AVOID calls.
    """
    buckets: dict[str, list[dict[str, Any]]] = {}
    for raw in cells:
        c = _normalize_cell(raw)
        if not c["cutoff"]:
            continue
        if c["actual"]["change_pct"] is None:
            continue
        buckets.setdefault(c["cutoff"], []).append(c)

    ordered_dates = sorted(buckets.keys())
    if not ordered_dates:
        empty = _summarize_equity_series([], [], None)
        return {
            "periods": 0,
            "periods_per_year": None,
            "us_friction_bps": US_ROUND_TRIP_COST_BPS,
            "hk_friction_bps": HKEX_ROUND_TRIP_COST_BPS,
            "long_only": empty,
            "long_short": empty,
            "benchmark_bh": {
                **empty,
                "benchmark_tickers_used": [],
            },
            "universe_stock_bh": empty,
        }

    ls_period_returns: list[float] = []
    lo_period_returns: list[float] = []
    bench_period_returns: list[float | None] = []
    bench_complete_dates: list[str] = []
    bench_complete_returns: list[float] = []
    stock_bh_period_returns: list[float] = []

    ls_trades = 0
    ls_trade_rets: list[float] = []
    ls_trade_costs: list[float] = []

    lo_trades = 0
    lo_trade_rets: list[float] = []
    lo_trade_costs: list[float] = []

    bench_tickers: set[str] = set()

    for d_label in ordered_dates:
        day_cells = sorted(buckets[d_label], key=lambda r: r["ticker"])
        ls_slot_rets: list[float] = []
        lo_slot_rets: list[float] = []
        bench_slot_rets: list[float] = []
        stock_slot_rets: list[float] = []

        for c in day_cells:
            chg = float(c["actual"]["change_pct"])
            stock_slot_rets.append(chg / 100.0)

            b_ret = c["actual"]["benchmark_return_pct"]
            if b_ret is not None:
                bench_slot_rets.append(float(b_ret) / 100.0)
                btk = c["actual"].get("benchmark_ticker")
                if btk:
                    bench_tickers.add(str(btk))

            cost_bps = float(c["cost_bps"])
            cost_dec = cost_bps / 10_000.0
            direction = c["predicted_direction"]

            if c["error"] or direction is None:
                ls_slot_rets.append(0.0)
                lo_slot_rets.append(0.0)
                continue

            if direction in _UP:
                net_r = chg / 100.0 - cost_dec
                ls_slot_rets.append(net_r)
                ls_trades += 1
                ls_trade_rets.append(net_r)
                ls_trade_costs.append(cost_bps)

                lo_slot_rets.append(net_r)
                lo_trades += 1
                lo_trade_rets.append(net_r)
                lo_trade_costs.append(cost_bps)
            elif direction in _DOWN:
                net_r = -chg / 100.0 - cost_dec
                ls_slot_rets.append(net_r)
                ls_trades += 1
                ls_trade_rets.append(net_r)
                ls_trade_costs.append(cost_bps)

                lo_slot_rets.append(0.0)
            else:
                # HOLD / NEUTRAL / NO_EDGE -> cash, 0 bps friction
                ls_slot_rets.append(0.0)
                lo_slot_rets.append(0.0)

        ls_period_returns.append(sum(ls_slot_rets) / len(ls_slot_rets))
        lo_period_returns.append(sum(lo_slot_rets) / len(lo_slot_rets))
        stock_bh_period_returns.append(sum(stock_slot_rets) / len(stock_slot_rets))

        if bench_slot_rets:
            b_mean = sum(bench_slot_rets) / len(bench_slot_rets)
            bench_period_returns.append(b_mean)
            bench_complete_dates.append(d_label)
            bench_complete_returns.append(b_mean)
        else:
            bench_period_returns.append(None)

    ppy = _periods_per_year_from_dates(ordered_dates)
    bench_ppy = _periods_per_year_from_dates(bench_complete_dates)

    bench_summary = _summarize_equity_series(
        bench_complete_dates,
        bench_complete_returns,
        bench_ppy,
    )
    bench_summary["benchmark_tickers_used"] = sorted(bench_tickers)
    bench_comp_pct = bench_summary["compounded_return_pct"]

    lo_summary = _summarize_equity_series(
        ordered_dates,
        lo_period_returns,
        ppy,
        trade_count=lo_trades,
        trade_net_returns=lo_trade_rets,
        trade_costs_bps=lo_trade_costs,
        bench_period_returns=bench_period_returns,
        bench_compounded_pct=bench_comp_pct,
    )
    ls_summary = _summarize_equity_series(
        ordered_dates,
        ls_period_returns,
        ppy,
        trade_count=ls_trades,
        trade_net_returns=ls_trade_rets,
        trade_costs_bps=ls_trade_costs,
        bench_period_returns=bench_period_returns,
        bench_compounded_pct=bench_comp_pct,
    )
    stock_bh_summary = _summarize_equity_series(
        ordered_dates,
        stock_bh_period_returns,
        ppy,
        bench_period_returns=bench_period_returns,
        bench_compounded_pct=bench_comp_pct,
    )

    return {
        "periods": len(ordered_dates),
        "periods_per_year": _safe_round(ppy, 4),
        "us_friction_bps": US_ROUND_TRIP_COST_BPS,
        "hk_friction_bps": HKEX_ROUND_TRIP_COST_BPS,
        "long_only": lo_summary,
        "long_short": ls_summary,
        "benchmark_bh": bench_summary,
        "universe_stock_bh": stock_bh_summary,
    }


# ── 6. Intent-to-Treat Completion & Abstention Reliability ───────────────────


def compute_itt_and_abstention(cells: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """Intent-to-treat completion, unparsed/error tracking, ``NO_EDGE`` abstention
    reliability, active coverage, Wilson CI, binomial p-values, effective N, and
    selective accuracy lift."""
    norm = [_normalize_cell(c) for c in cells]
    attempted = len(norm)
    completed_cells = [c for c in norm if not c["error"]]
    completed = len(completed_cells)
    failed = attempted - completed
    unparsed = sum(1 for c in completed_cells if c["predicted_direction"] is None)

    abstained_cells = [
        c for c in completed_cells if is_abstain(c["predicted_direction"])
    ]
    flat_cells = [c for c in completed_cells if is_flat(c["predicted_direction"])]
    directional_cells = [
        c for c in completed_cells if is_directional(c["predicted_direction"])
    ]

    dir_calls_payload = [
        {
            "ticker": c["ticker"],
            "created_at": c["cutoff"],
            "direction": c["predicted_direction"],
            "change_pct": c["actual"]["change_pct"],
            "correct": c["hit"],
        }
        for c in completed_cells
        if c["predicted_direction"] is not None and c["actual"]["change_pct"] is not None
    ]
    dir_bd = directional_breakdown(dir_calls_payload)

    graded_cells = [
        c
        for c in completed_cells
        if c["hit"] is not None and c["actual"]["change_pct"] is not None
    ]
    eff_payload = [
        {
            "ticker": c["ticker"],
            "created_at": c["cutoff"],
            "direction": c["predicted_direction"],
            "change_pct": c["actual"]["change_pct"],
            "correct": c["hit"],
        }
        for c in graded_cells
    ]
    eff = effective_sample_size(eff_payload)

    n_graded = len(graded_cells)
    hits = sum(1 for c in graded_cells if c["hit"])
    hit_rate = (hits / n_graded) if n_graded else None

    dir_n = dir_bd["directional_scored"]
    dir_hits = dir_bd["directional_correct"]
    dir_hr = dir_bd["directional_hit_rate"]

    w_lo, w_hi = wilson_interval(dir_hits, dir_n) if dir_n else (None, None)
    p_vs_coin = binomial_p_value(dir_hits, dir_n, p0=0.5) if dir_n else None

    # Empirical Always-Bullish across ALL attempted cells with finite actual return
    all_with_outcome = [c for c in norm if c["actual"]["change_pct"] is not None]
    always_bull_all_hits = sum(
        1 for c in all_with_outcome if float(c["actual"]["change_pct"]) > 0.0
    )
    always_bull_all_rate = (
        (always_bull_all_hits / len(all_with_outcome)) if all_with_outcome else None
    )

    # Empirical Always-Bullish on the active directional subset (paired baseline)
    dir_with_outcome = [
        c
        for c in directional_cells
        if c["actual"]["change_pct"] is not None and c["hit"] is not None
    ]
    always_bull_active_hits = sum(
        1 for c in dir_with_outcome if float(c["actual"]["change_pct"]) > 0.0
    )
    always_bull_active_rate = (
        (always_bull_active_hits / len(dir_with_outcome))
        if dir_with_outcome
        else None
    )

    p_vs_always_bull = (
        binomial_p_value(dir_hits, dir_n, p0=always_bull_active_rate)
        if dir_n > 0
        and always_bull_active_rate is not None
        and 0.0 < always_bull_active_rate < 1.0
        else None
    )

    # Selective accuracy lift:
    # 1) Active directional hit rate minus full-universe empirical Always-Bullish rate
    selective_accuracy_lift = (
        (dir_hr - always_bull_all_rate)
        if dir_hr is not None and always_bull_all_rate is not None
        else None
    )
    # 2) Active directional hit rate minus all-graded (incl. HOLD/NEUTRAL) hit rate
    selective_lift_vs_all_graded = (
        (dir_hr - hit_rate) if dir_hr is not None and hit_rate is not None else None
    )

    # Counterfactual accuracy on NO_EDGE abstained cells (if probability_up was emitted)
    cf_hits = 0
    cf_n = 0
    abstained_abs_moves: list[float] = []
    for c in abstained_cells:
        chg = c["actual"]["change_pct"]
        if chg is None:
            continue
        abstained_abs_moves.append(abs(float(chg)))
        prob = c["probability_up"]
        if prob is not None and abs(prob - 0.5) > 1e-9:
            cf_n += 1
            pred_up = prob > 0.5
            if (pred_up and chg > 0.0) or ((not pred_up) and chg < 0.0):
                cf_hits += 1
    cf_abstained_hr = (cf_hits / cf_n) if cf_n > 0 else None
    abstention_avoidance_lift = (
        (dir_hr - cf_abstained_hr)
        if dir_hr is not None and cf_abstained_hr is not None
        else None
    )
    active_abs_moves = [
        abs(float(c["actual"]["change_pct"]))
        for c in dir_with_outcome
        if c["actual"]["change_pct"] is not None
    ]

    net_excesses = [
        float(c["net_excess_return_pct"])
        for c in dir_with_outcome
        if c["net_excess_return_pct"] is not None
    ]
    gross_excesses = [
        float(c["gross_excess_return_pct"])
        for c in dir_with_outcome
        if c["gross_excess_return_pct"] is not None
    ]

    return {
        "attempted": attempted,
        "completed": completed,
        "failed": failed,
        "unparsed": unparsed,
        "completion_rate": _safe_round(completed / attempted, 4) if attempted else None,
        "parse_rate": _safe_round((completed - unparsed) / completed, 4) if completed else None,
        "abstained": len(abstained_cells),
        "abstain_rate": _safe_round(len(abstained_cells) / attempted, 4) if attempted else None,
        "abstain_rate_of_completed": (
            _safe_round(len(abstained_cells) / completed, 4) if completed else None
        ),
        "flat_count": len(flat_cells),
        "directional_count": len(directional_cells),
        "active_coverage": _safe_round(len(directional_cells) / attempted, 4) if attempted else None,
        "active_coverage_of_completed": (
            _safe_round(len(directional_cells) / completed, 4) if completed else None
        ),
        "directional_coverage_of_parsed": dir_bd["coverage_rate"],
        "graded": n_graded,
        "hits": hits,
        "graded_hit_rate": _safe_round(hit_rate, 4),
        "directional_graded": dir_n,
        "directional_hits": dir_hits,
        "directional_hit_rate": dir_hr,
        "neutral_graded": dir_bd["neutral_scored"],
        "neutral_hits": dir_bd["neutral_correct"],
        "neutral_hit_rate": dir_bd["neutral_hit_rate"],
        "intent_to_treat_hit_rate": _safe_round(hits / attempted, 4) if attempted else None,
        "intent_to_treat_directional_hit_rate": (
            _safe_round(dir_hits / attempted, 4) if attempted else None
        ),
        "effective_n": eff["effective_n"],
        "distinct_dates": eff["distinct_dates"],
        "distinct_tickers": eff["distinct_tickers"],
        "pooled_sources_warning": eff["pooled_sources_warning"],
        "statistically_powered": bool(
            not eff["pooled_sources_warning"]
            and eff["effective_n"] >= MIN_MEANINGFUL_SAMPLES
        ),
        "wilson_low": _safe_round(w_lo, 4),
        "wilson_high": _safe_round(w_hi, 4),
        "p_value_vs_coin": _safe_round(p_vs_coin, 4),
        "p_value_vs_always_bullish": _safe_round(p_vs_always_bull, 4),
        "always_bullish_all_rate": _safe_round(always_bull_all_rate, 4),
        "always_bullish_active_rate": _safe_round(always_bull_active_rate, 4),
        "selective_accuracy_lift": _safe_round(selective_accuracy_lift, 4),
        "selective_lift_vs_all_graded": _safe_round(selective_lift_vs_all_graded, 4),
        "counterfactual_abstained_n": cf_n,
        "counterfactual_abstained_hit_rate": _safe_round(cf_abstained_hr, 4),
        "abstention_avoidance_lift": _safe_round(abstention_avoidance_lift, 4),
        "avg_abs_move_active_pct": (
            _safe_round(sum(active_abs_moves) / len(active_abs_moves), 4)
            if active_abs_moves
            else None
        ),
        "avg_abs_move_abstained_pct": (
            _safe_round(sum(abstained_abs_moves) / len(abstained_abs_moves), 4)
            if abstained_abs_moves
            else None
        ),
        "avg_gross_excess_return_pct": (
            _safe_round(sum(gross_excesses) / len(gross_excesses), 4)
            if gross_excesses
            else None
        ),
        "avg_net_excess_return_pct": (
            _safe_round(sum(net_excesses) / len(net_excesses), 4)
            if net_excesses
            else None
        ),
        "median_net_excess_return_pct": median(net_excesses),
    }


def _summarize_validation_and_quality(cells: Sequence[dict[str, Any]]) -> dict[str, Any]:
    norm = [_normalize_cell(c) for c in cells]
    completed = [c for c in norm if not c["error"]]
    val_counts = {"PASSED": 0, "PASSED WITH WARNINGS": 0, "FAILED": 0, "OTHER": 0}
    qual_counts = {"PASSED": 0, "PASSED WITH WARNINGS": 0, "FAILED": 0, "OTHER": 0}
    issue_code_counts: dict[str, int] = {}
    total_disc = 0
    total_hard_disc = 0

    for c in completed:
        vs = c["validation_status"].strip().upper()
        if vs in val_counts:
            val_counts[vs] += 1
        elif vs:
            val_counts["OTHER"] += 1
        qs = c["quality_status"].strip().upper()
        if qs in qual_counts:
            qual_counts[qs] += 1
        elif qs:
            qual_counts["OTHER"] += 1
        total_disc += c["validation_discrepancies"]
        total_hard_disc += c["validation_hard_discrepancies"]
        for code in c["quality_issues"]:
            issue_code_counts[str(code)] = issue_code_counts.get(str(code), 0) + 1

    checked_val = val_counts["PASSED"] + val_counts["PASSED WITH WARNINGS"] + val_counts["FAILED"]
    checked_qual = qual_counts["PASSED"] + qual_counts["PASSED WITH WARNINGS"] + qual_counts["FAILED"]

    return {
        "validation_counts": val_counts,
        "validation_clean_pass_rate": (
            _safe_round(val_counts["PASSED"] / checked_val, 4) if checked_val else None
        ),
        "validation_hard_fail_rate": (
            _safe_round(val_counts["FAILED"] / checked_val, 4) if checked_val else None
        ),
        "total_numerical_discrepancies": total_disc,
        "total_hard_numerical_discrepancies": total_hard_disc,
        "quality_counts": qual_counts,
        "quality_clean_pass_rate": (
            _safe_round(qual_counts["PASSED"] / checked_qual, 4) if checked_qual else None
        ),
        "quality_hard_fail_rate": (
            _safe_round(qual_counts["FAILED"] / checked_qual, 4) if checked_qual else None
        ),
        "quality_issue_breakdown": dict(sorted(issue_code_counts.items())),
    }


def _summarize_specialists(cells: Sequence[dict[str, Any]]) -> list[dict[str, Any]]:
    by_agent: dict[str, list[dict[str, Any]]] = {}
    for raw in cells:
        c = _normalize_cell(raw)
        for v in c.get("analyst_votes") or []:
            if not isinstance(v, dict):
                continue
            name = str(v.get("agent_name") or v.get("specialist") or "Analyst").strip()
            by_agent.setdefault(name, []).append({**v, "_actual": c["actual"], "_market": c["market"]})

    rows: list[dict[str, Any]] = []
    for name in sorted(by_agent.keys()):
        votes = by_agent[name]
        n_total = len(votes)
        n_unparsed = sum(1 for v in votes if _clean_direction(v.get("direction")) is None)
        n_abstain = sum(1 for v in votes if is_abstain(v.get("direction")))
        n_dir = 0
        n_dir_hits = 0
        net_exs: list[float] = []
        val_pass = 0
        val_checked = 0
        qual_hard_fail = 0
        for v in votes:
            d = _clean_direction(v.get("direction"))
            actual = v["_actual"]
            chg = actual.get("change_pct")
            bench = actual.get("benchmark_return_pct")
            if d and is_directional(d) and chg is not None:
                h = grade_prediction(d, actual)
                if h is not None:
                    n_dir += 1
                    if h:
                        n_dir_hits += 1
                if bench is not None:
                    ex = excess_strategy_return(d, float(chg), float(bench))
                    if ex is not None:
                        net_exs.append(ex - round_trip_cost_bps(v["_market"]) / 100.0)
            vs = str(v.get("validation_status") or "").strip().upper()
            if vs in {"PASSED", "PASSED WITH WARNINGS", "FAILED"}:
                val_checked += 1
                if vs == "PASSED":
                    val_pass += 1
            if str(v.get("quality_status") or "").strip().upper() == "FAILED":
                qual_hard_fail += 1
        rows.append({
            "agent_name": name,
            "total": n_total,
            "unparsed": n_unparsed,
            "abstained": n_abstain,
            "abstain_rate": _safe_round(n_abstain / n_total, 4) if n_total else None,
            "directional_graded": n_dir,
            "directional_hits": n_dir_hits,
            "directional_hit_rate": _safe_round(n_dir_hits / n_dir, 4) if n_dir else None,
            "avg_net_excess_return_pct": (
                _safe_round(sum(net_exs) / len(net_exs), 4) if net_exs else None
            ),
            "validation_clean_pass_rate": (
                _safe_round(val_pass / val_checked, 4) if val_checked else None
            ),
            "quality_hard_failures": qual_hard_fail,
        })
    return rows


def summarize_cohort(
    cells: Sequence[dict[str, Any]],
    *,
    label: str = "",
    n_resamples: int = DEFAULT_BOOTSTRAP_RESAMPLES,
    block_length: int = DEFAULT_BLOCK_LENGTH,
    seed: int = DEFAULT_RNG_SEED,
) -> dict[str, Any]:
    """Run the complete institutional statistics battery on one cohort of cells."""
    norm = sorted(
        (_normalize_cell(c) for c in cells),
        key=lambda r: (r["cutoff"], r["ticker"]),
    )

    by_market: dict[str, Any] = {}
    for mkt in ("us", "hk"):
        m_cells = [c for c in norm if c["market"] == mkt]
        if m_cells:
            by_market[mkt] = {
                "friction_bps": round_trip_cost_bps(mkt),
                "itt": compute_itt_and_abstention(m_cells),
                "portfolio": compute_portfolio_metrics(m_cells),
            }

    return {
        "label": label,
        "itt": compute_itt_and_abstention(norm),
        "bootstrap": compute_bootstrap_metrics(
            norm, n_resamples=n_resamples, block_length=block_length, seed=seed
        ),
        "rank_ic": compute_rank_ic(norm),
        "calibration": compute_calibration(norm),
        "conviction_monotonicity": compute_conviction_monotonicity(norm),
        "portfolio": compute_portfolio_metrics(norm),
        "validation_and_quality": _summarize_validation_and_quality(norm),
        "specialists": _summarize_specialists(norm),
        "by_market": by_market,
    }


# ── 7. Deterministic Baselines + Paired Ablation & Blinding Diff Engine ──────


def _unique_universe_cells(cells: Sequence[dict[str, Any]]) -> list[dict[str, Any]]:
    seen: dict[tuple[str, str], dict[str, Any]] = {}
    for raw in cells:
        c = _normalize_cell(raw)
        key = (c["ticker"], c["cutoff"])
        if key not in seen or (seen[key]["actual"]["change_pct"] is None and c["actual"]["change_pct"] is not None):
            seen[key] = c
    return [seen[k] for k in sorted(seen.keys(), key=lambda x: (x[1], x[0]))]


def build_always_bullish_baseline(cells: Sequence[dict[str, Any]]) -> list[dict[str, Any]]:
    """Synthesize deterministic Always-Bullish baseline on the exact same (ticker, cutoff) universe."""
    out: list[dict[str, Any]] = []
    for base in _unique_universe_cells(cells):
        chg = base["actual"]["change_pct"]
        out.append(_normalize_cell({
            "cell_id": f"always-bullish|{base['ticker']}|{base['cutoff']}",
            "ticker": base["ticker"],
            "company": base["company"],
            "sector": base["sector"],
            "cutoff": base["cutoff"],
            "market": base["market"],
            "mode": "always-bullish",
            "anonymize": base["anonymize"],
            "model": "baseline:always-bullish",
            "predicted_direction": "BUY",
            "conviction": 3,
            "probability_up": None,
            "expected_move_pct": None,
            "actual": base["actual"],
            "hit": is_correct("BUY", chg) if chg is not None else None,
        }))
    return out


def build_prior_1w_momentum_baseline(cells: Sequence[dict[str, Any]]) -> list[dict[str, Any]]:
    """Synthesize deterministic Prior-1W Momentum baseline (sign of trailing 1W return at cutoff)."""
    out: list[dict[str, Any]] = []
    for base in _unique_universe_cells(cells):
        prior_1w = base["actual"].get("prior_1w_change_pct")
        chg = base["actual"]["change_pct"]
        if prior_1w is None:
            direction: str | None = None
        elif prior_1w > 0.0:
            direction = "BUY"
        elif prior_1w < 0.0:
            direction = "SELL"
        else:
            direction = "NO_EDGE"
        out.append(_normalize_cell({
            "cell_id": f"prior-1w-momentum|{base['ticker']}|{base['cutoff']}",
            "ticker": base["ticker"],
            "company": base["company"],
            "sector": base["sector"],
            "cutoff": base["cutoff"],
            "market": base["market"],
            "mode": "prior-1w-momentum",
            "anonymize": base["anonymize"],
            "model": "baseline:prior-1w-momentum",
            "predicted_direction": direction,
            "conviction": 3 if direction in {"BUY", "SELL"} else 1,
            "probability_up": None,
            "expected_move_pct": prior_1w,
            "actual": base["actual"],
            "hit": is_correct(direction, chg) if (direction and chg is not None) else None,
        }))
    return out


def mcnemar_test(hits_a: Sequence[bool], hits_b: Sequence[bool]) -> dict[str, Any]:
    """Exact binomial McNemar test + continuity-corrected chi-square on paired boolean outcomes."""
    n = min(len(hits_a), len(hits_b))
    if n == 0:
        return {
            "n": 0,
            "n11": 0,
            "n10_a_only": 0,
            "n01_b_only": 0,
            "n00": 0,
            "discordant": 0,
            "hit_rate_a": None,
            "hit_rate_b": None,
            "hit_rate_delta": None,
            "chi2_cc": None,
            "exact_p_value": None,
        }

    n11 = n10 = n01 = n00 = 0
    for a, b in zip(hits_a[:n], hits_b[:n]):
        ba, bb = bool(a), bool(b)
        if ba and bb:
            n11 += 1
        elif ba and not bb:
            n10 += 1
        elif not ba and bb:
            n01 += 1
        else:
            n00 += 1

    discordant = n10 + n01
    hr_a = (n11 + n10) / float(n)
    hr_b = (n11 + n01) / float(n)
    if discordant > 0:
        exact_p = binomial_p_value(min(n10, n01), discordant, p0=0.5)
        chi2_cc = (max(0.0, abs(n10 - n01) - 1.0) ** 2) / float(discordant)
    else:
        exact_p = 1.0
        chi2_cc = 0.0

    return {
        "n": n,
        "n11": n11,
        "n10_a_only": n10,
        "n01_b_only": n01,
        "n00": n00,
        "discordant": discordant,
        "hit_rate_a": _safe_round(hr_a, 4),
        "hit_rate_b": _safe_round(hr_b, 4),
        "hit_rate_delta": _safe_round(hr_a - hr_b, 4),
        "chi2_cc": _safe_round(chi2_cc, 4),
        "exact_p_value": _safe_round(exact_p, 4),
    }


def compare_paired_cohorts(
    cells_a: Sequence[dict[str, Any]],
    cells_b: Sequence[dict[str, Any]],
    *,
    label_a: str = "A",
    label_b: str = "B",
    n_resamples: int = DEFAULT_BOOTSTRAP_RESAMPLES,
    block_length: int = DEFAULT_BLOCK_LENGTH,
    seed: int = DEFAULT_RNG_SEED,
) -> dict[str, Any]:
    """Paired statistical comparison (A minus B) on matched ``(ticker, cutoff)`` cells:
    exact McNemar test, paired date-clustered & moving-block bootstrap deltas on hit rate
    and net excess return, plus signal agreement and direction-flip diagnostics."""
    map_a = {(c["ticker"], c["cutoff"]): c for c in (_normalize_cell(x) for x in cells_a)}
    map_b = {(c["ticker"], c["cutoff"]): c for c in (_normalize_cell(x) for x in cells_b)}
    common_keys = sorted(
        set(map_a.keys()) & set(map_b.keys()),
        key=lambda k: (k[1], k[0]),
    )

    graded_a: list[bool] = []
    graded_b: list[bool] = []
    graded_boot_obs: list[tuple[str, float]] = []

    dir_a: list[bool] = []
    dir_b: list[bool] = []

    itt_a: list[bool] = []
    itt_b: list[bool] = []
    itt_boot_obs: list[tuple[str, float]] = []

    net_ex_both_obs: list[tuple[str, float]] = []
    net_ex_itt_obs: list[tuple[str, float]] = []

    both_completed = 0
    exact_bucket_matches = 0
    dir_flips = 0
    both_dir_calls = 0

    for key in common_keys:
        ca = map_a[key]
        cb = map_b[key]
        cutoff = ca["cutoff"]

        if not ca["error"] and not cb["error"]:
            both_completed += 1
            ba = _direction_bucket(ca["predicted_direction"])
            bb = _direction_bucket(cb["predicted_direction"])
            if ba == bb:
                exact_bucket_matches += 1
            if ba in {"UP", "DOWN"} and bb in {"UP", "DOWN"}:
                both_dir_calls += 1
                if ba != bb:
                    dir_flips += 1

        if ca["hit"] is not None and cb["hit"] is not None:
            ha = bool(ca["hit"])
            hb = bool(cb["hit"])
            graded_a.append(ha)
            graded_b.append(hb)
            graded_boot_obs.append((cutoff, (1.0 if ha else 0.0) - (1.0 if hb else 0.0)))
            if is_directional(ca["predicted_direction"]) and is_directional(cb["predicted_direction"]):
                dir_a.append(ha)
                dir_b.append(hb)

        # Intent-to-treat matched pairs (every matched cell with finite actual outcome)
        if ca["actual"]["change_pct"] is not None and cb["actual"]["change_pct"] is not None:
            ha_itt = bool(ca["hit"] is True)
            hb_itt = bool(cb["hit"] is True)
            itt_a.append(ha_itt)
            itt_b.append(hb_itt)
            itt_boot_obs.append((cutoff, (1.0 if ha_itt else 0.0) - (1.0 if hb_itt else 0.0)))

            ex_a = ca["net_excess_return_pct"]
            ex_b = cb["net_excess_return_pct"]
            if ex_a is not None and ex_b is not None:
                net_ex_both_obs.append((cutoff, float(ex_a) - float(ex_b)))
            if ca["actual"]["benchmark_return_pct"] is not None:
                val_a = float(ex_a) if ex_a is not None else 0.0
                val_b = float(ex_b) if ex_b is not None else 0.0
                net_ex_itt_obs.append((cutoff, val_a - val_b))

    mc_graded = mcnemar_test(graded_a, graded_b)
    mc_dir = mcnemar_test(dir_a, dir_b)
    mc_itt = mcnemar_test(itt_a, itt_b)

    hit_boot_cluster = bootstrap_date_clustered(
        graded_boot_obs, n_resamples=n_resamples, block_length=1, seed=seed
    )
    hit_boot_block = bootstrap_date_clustered(
        graded_boot_obs, n_resamples=n_resamples, block_length=block_length, seed=seed + 1
    )
    itt_hit_boot_cluster = bootstrap_date_clustered(
        itt_boot_obs, n_resamples=n_resamples, block_length=1, seed=seed + 2
    )
    net_ex_boot_cluster = bootstrap_date_clustered(
        net_ex_both_obs, n_resamples=n_resamples, block_length=1, seed=seed + 3
    )
    net_ex_boot_block = bootstrap_date_clustered(
        net_ex_both_obs, n_resamples=n_resamples, block_length=block_length, seed=seed + 4
    )
    net_ex_itt_boot_cluster = bootstrap_date_clustered(
        net_ex_itt_obs, n_resamples=n_resamples, block_length=1, seed=seed + 5
    )

    return {
        "label_a": label_a,
        "label_b": label_b,
        "matched_cells": len(common_keys),
        "both_completed_cells": both_completed,
        "both_graded_cells": len(graded_a),
        "both_directional_cells": len(dir_a),
        "signal_agreement_rate": (
            _safe_round(exact_bucket_matches / both_completed, 4)
            if both_completed
            else None
        ),
        "direction_flip_count": dir_flips,
        "direction_flip_rate": (
            _safe_round(dir_flips / both_dir_calls, 4) if both_dir_calls else None
        ),
        "mcnemar_graded": mc_graded,
        "mcnemar_directional": mc_dir,
        "mcnemar_itt": mc_itt,
        "paired_bootstrap_hit_delta": {
            "date_clustered": hit_boot_cluster,
            "moving_block": hit_boot_block,
        },
        "paired_bootstrap_itt_hit_delta": {
            "date_clustered": itt_hit_boot_cluster,
        },
        "paired_bootstrap_net_excess_delta_pct": {
            "date_clustered": net_ex_boot_cluster,
            "moving_block": net_ex_boot_block,
            "itt_date_clustered": net_ex_itt_boot_cluster,
        },
    }


def _memorization_verdict(diff: dict[str, Any]) -> str:
    """Interpret Unblinded minus Blinded diff conservatively."""
    if diff["matched_cells"] < 8:
        return "UNDERPOWERED_MATCHED_SAMPLE"
    mc_p = (diff.get("mcnemar_graded") or {}).get("exact_p_value")
    hit_delta = (diff.get("mcnemar_graded") or {}).get("hit_rate_delta")
    boot_hit = (diff.get("paired_bootstrap_hit_delta") or {}).get("date_clustered") or {}
    boot_ex = (diff.get("paired_bootstrap_net_excess_delta_pct") or {}).get("date_clustered") or {}
    ex_delta = boot_ex.get("observed")
    ex_lo = boot_ex.get("ci_low")
    hit_lo = boot_hit.get("ci_low")

    sig_unblinded_edge = (
        (hit_delta is not None and hit_delta > 0 and mc_p is not None and mc_p < 0.05)
        or (hit_lo is not None and hit_lo > 0)
        or (ex_lo is not None and ex_lo > 0)
    )
    if sig_unblinded_edge:
        return "SIGNIFICANT_UNBLINDED_ADVANTAGE_MEMORIZATION_RISK"
    if (hit_delta is not None and hit_delta > 0.05) or (ex_delta is not None and ex_delta > 0.5):
        return "POSITIVE_UNBLINDED_DELTA_NOT_STATISTICALLY_SIGNIFICANT"
    return "NO_MEMORIZATION_ADVANTAGE_DETECTED"


def run_ablation_and_blinding_diff(
    cohorts: dict[str, Sequence[dict[str, Any]]],
    *,
    n_resamples: int = DEFAULT_BOOTSTRAP_RESAMPLES,
    block_length: int = DEFAULT_BLOCK_LENGTH,
    seed: int = DEFAULT_RNG_SEED,
) -> dict[str, Any]:
    """Run all institutional paired ablations and blinding diffs over named cohorts.

    Recognized cohort keys:
      - ``unblinded_full_desk``, ``unblinded_single_llm``
      - ``blinded_full_desk``, ``blinded_single_llm``
      - ``always_bullish``, ``prior_1w_momentum`` (auto-synthesized if omitted)
    """
    norm_cohorts = {k: [_normalize_cell(c) for c in v] for k, v in cohorts.items() if v}

    # Auto-synthesize deterministic baselines on unblinded universe (or first non-empty cohort)
    ref_cells = (
        norm_cohorts.get("unblinded_full_desk")
        or norm_cohorts.get("unblinded_single_llm")
        or next(iter(norm_cohorts.values()), [])
    )
    if "always_bullish" not in norm_cohorts and ref_cells:
        norm_cohorts["always_bullish"] = build_always_bullish_baseline(ref_cells)
    if "prior_1w_momentum" not in norm_cohorts and ref_cells:
        norm_cohorts["prior_1w_momentum"] = build_prior_1w_momentum_baseline(ref_cells)

    ablations: dict[str, Any] = {}
    pairs_to_run = (
        ("full_desk_vs_single_llm", "unblinded_full_desk", "unblinded_single_llm", "Full-Desk (Unblinded)", "Single-LLM (Unblinded)"),
        ("full_desk_vs_always_bullish", "unblinded_full_desk", "always_bullish", "Full-Desk (Unblinded)", "Always-Bullish"),
        ("full_desk_vs_prior_1w_momentum", "unblinded_full_desk", "prior_1w_momentum", "Full-Desk (Unblinded)", "Prior-1W Momentum"),
        ("single_llm_vs_always_bullish", "unblinded_single_llm", "always_bullish", "Single-LLM (Unblinded)", "Always-Bullish"),
        ("single_llm_vs_prior_1w_momentum", "unblinded_single_llm", "prior_1w_momentum", "Single-LLM (Unblinded)", "Prior-1W Momentum"),
        ("blinded_full_desk_vs_blinded_single_llm", "blinded_full_desk", "blinded_single_llm", "Full-Desk (Blinded)", "Single-LLM (Blinded)"),
    )
    for idx, (name, ka, kb, la, lb) in enumerate(pairs_to_run):
        if ka in norm_cohorts and kb in norm_cohorts:
            ablations[name] = compare_paired_cohorts(
                norm_cohorts[ka],
                norm_cohorts[kb],
                label_a=la,
                label_b=lb,
                n_resamples=n_resamples,
                block_length=block_length,
                seed=seed + idx * 10,
            )

    blinding_diff: dict[str, Any] = {}
    for idx, (name, ka, kb, la, lb) in enumerate((
        ("full_desk_unblinded_vs_blinded", "unblinded_full_desk", "blinded_full_desk", "Full-Desk (Unblinded)", "Full-Desk (Blinded)"),
        ("single_llm_unblinded_vs_blinded", "unblinded_single_llm", "blinded_single_llm", "Single-LLM (Unblinded)", "Single-LLM (Blinded)"),
    )):
        if ka in norm_cohorts and kb in norm_cohorts:
            diff = compare_paired_cohorts(
                norm_cohorts[ka],
                norm_cohorts[kb],
                label_a=la,
                label_b=lb,
                n_resamples=n_resamples,
                block_length=block_length,
                seed=seed + 100 + idx * 10,
            )
            diff["memorization_assessment"] = _memorization_verdict(diff)
            blinding_diff[name] = diff

    return {
        "ablations": ablations,
        "blinding_diff": blinding_diff,
    }


# ── 8. Deterministic Raw-Shard Grader ────────────────────────────────────────


def _load_json_input(source: str | Path | dict | list) -> Any:
    if isinstance(source, (dict, list)):
        return source
    path = Path(source)
    return json.loads(path.read_text(encoding="utf-8"))


def _expand_shard_sources(
    shard_inputs: Sequence[str | Path | dict | list] | str | Path | dict | list,
) -> list[Any]:
    if isinstance(shard_inputs, (str, Path, dict)):
        items: Sequence[Any] = [shard_inputs]
    else:
        items = list(shard_inputs)

    loaded: list[Any] = []
    for item in items:
        if isinstance(item, (dict, list)):
            loaded.append(item)
            continue
        p = Path(item)
        if p.is_dir():
            for fpath in sorted(p.glob("*.json")):
                if "GROUND_TRUTH" in fpath.name.upper():
                    continue
                loaded.append(json.loads(fpath.read_text(encoding="utf-8")))
        else:
            loaded.append(json.loads(p.read_text(encoding="utf-8")))
    return loaded


def _index_ground_truth(
    gt_payload: Any,
) -> tuple[
    dict[tuple[str, str, bool], dict[str, Any]],
    dict[tuple[str, str], dict[str, Any]],
    dict[str, dict[str, Any]],
    dict[str, Any],
]:
    """Index ground-truth records by ``(TICKER, CUTOFF, anonymize)``,
    ``(TICKER, CUTOFF)``, and ``cell_id``."""
    meta: dict[str, Any] = {}
    records: list[dict[str, Any]] = []

    if isinstance(gt_payload, list):
        records = [r for r in gt_payload if isinstance(r, dict)]
    elif isinstance(gt_payload, dict):
        for mk in ("metadata", "provenance", "dataset_metadata", "universe", "cutoffs"):
            if mk in gt_payload:
                meta[mk] = gt_payload[mk]
        container = None
        for key in ("cells", "ground_truth", "records", "items"):
            if key in gt_payload:
                container = gt_payload[key]
                break
        if isinstance(container, list):
            records = [r for r in container if isinstance(r, dict)]
        elif isinstance(container, dict):
            for cid, entry in container.items():
                if isinstance(entry, dict):
                    rec = dict(entry)
                    rec.setdefault("cell_id", str(cid))
                    records.append(rec)
        else:
            # Top-level dict keyed by cell_id or ticker|cutoff
            for cid, entry in gt_payload.items():
                if isinstance(entry, dict) and (
                    "ticker" in entry or "forward_return" in entry or "actual" in entry
                ):
                    rec = dict(entry)
                    rec.setdefault("cell_id", str(cid))
                    records.append(rec)

    by_pair_anon: dict[tuple[str, str, bool], dict[str, Any]] = {}
    by_pair: dict[tuple[str, str], dict[str, Any]] = {}
    by_id: dict[str, dict[str, Any]] = {}
    for rec in records:
        ticker = str(rec.get("ticker") or "").strip().upper()
        cutoff = _cell_cutoff(rec)
        cid = str(rec.get("cell_id") or "").strip()
        if not ticker and "|" in cid:
            parts = cid.split("|")
            if len(parts) >= 2:
                ticker = parts[0].strip().upper()
                cutoff = cutoff or parts[1].strip()[:10]
        rec_anon = _infer_anonymize(rec)
        enriched = dict(rec)
        enriched["ticker"] = ticker
        enriched["cutoff"] = cutoff
        if ticker and cutoff:
            by_pair_anon[(ticker, cutoff, rec_anon)] = enriched
            # Prefer unblinded record as default fallback for (ticker, cutoff)
            if (ticker, cutoff) not in by_pair or not rec_anon:
                by_pair[(ticker, cutoff)] = enriched
        if cid:
            by_id[cid] = enriched
    return by_pair_anon, by_pair, by_id, meta


def _extract_raw_entries(shard_payload: Any) -> list[dict[str, Any]]:
    if isinstance(shard_payload, list):
        return [x for x in shard_payload if isinstance(x, dict)]
    if isinstance(shard_payload, dict):
        for key in ("outputs", "results", "responses", "cells", "records", "items", "part_a"):
            val = shard_payload.get(key)
            if isinstance(val, list):
                return [x for x in val if isinstance(x, dict)]
            if isinstance(val, dict):
                out = []
                for cid, item in val.items():
                    if isinstance(item, dict):
                        rec = dict(item)
                        rec.setdefault("cell_id", str(cid))
                        out.append(rec)
                if out:
                    return out
        if "ticker" in shard_payload or "cell_id" in shard_payload:
            return [shard_payload]
    return []


def _infer_anonymize(entry: dict[str, Any], gt_rec: dict[str, Any] | None = None) -> bool:
    for key in ("anonymized", "anonymize", "blinded"):
        if key in entry and entry[key] is not None:
            return bool(entry[key])
    track = str(entry.get("track") or "").strip().lower()
    if "1a" in track or "blind" in track or "anon" in track:
        return True
    if "1b" in track or "unblind" in track:
        return False
    if gt_rec:
        for key in ("anonymized", "anonymize", "blinded"):
            if key in gt_rec and gt_rec[key] is not None:
                return bool(gt_rec[key])
        gt_track = str(gt_rec.get("track") or "").strip().lower()
        if "1a" in gt_track or "blind" in gt_track or "anon" in gt_track:
            return True
    return False


def _extract_response_text(entry: dict[str, Any]) -> str:
    for key in ("raw_response", "response", "output", "analysis_text", "analysis_full", "text", "content"):
        val = entry.get(key)
        if isinstance(val, str) and val.strip():
            return val
    return ""


def _resolve_gt_for_entry(
    entry: dict[str, Any],
    gt_by_pair_anon: dict[tuple[str, str, bool], dict[str, Any]],
    gt_by_pair: dict[tuple[str, str], dict[str, Any]],
    gt_by_id: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    cid = str(entry.get("cell_id") or "").strip()
    if cid and cid in gt_by_id:
        return gt_by_id[cid]
    for candidate_key in (
        entry.get("base_cell_id"),
        entry.get("ground_truth_id"),
    ):
        ck = str(candidate_key or "").strip()
        if ck and ck in gt_by_id:
            return gt_by_id[ck]
    ticker = str(entry.get("ticker") or "").strip().upper()
    cutoff = _cell_cutoff(entry)
    anon = _infer_anonymize(entry)
    if ticker and cutoff and (ticker, cutoff, anon) in gt_by_pair_anon:
        return gt_by_pair_anon[(ticker, cutoff, anon)]
    if ticker and cutoff and (ticker, cutoff) in gt_by_pair:
        return gt_by_pair[(ticker, cutoff)]
    return {}


def _pit_prices_and_technicals(
    gt_rec: dict[str, Any],
    *,
    anonymize: bool,
    ticker: str,
    company: str,
    cutoff: str,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], float | None]:
    """Return ``(prices, technicals, spot_entry_price)`` aligned with what the model saw."""
    if anonymize:
        blinded_snap = (
            gt_rec.get("pit_snapshot_blinded")
            or gt_rec.get("blinded_pit_snapshot")
            or gt_rec.get("blinded_snapshot")
        )
        if isinstance(blinded_snap, dict):
            prices = list(blinded_snap.get("prices") or [])
            technicals = list(blinded_snap.get("technicals") or [])
            spot = _first_spot_price(prices, technicals)
            return prices, technicals, spot

    pit_snap = gt_rec.get("pit_snapshot_raw") or gt_rec.get("pit_snapshot")
    if isinstance(pit_snap, dict):
        raw_prices = list(pit_snap.get("prices") or [])
        raw_technicals = list(pit_snap.get("technicals") or [])
    else:
        raw_prices = list(gt_rec.get("prices") or [])
        raw_technicals = list(gt_rec.get("technicals") or [])

    if anonymize and (raw_prices or raw_technicals):
        blinded = anonymize_pit_snapshot(
            {"prices": raw_prices, "technicals": raw_technicals},
            ticker,
            company or _resolve_company_name(ticker),
            cutoff,
        )
        prices = list(blinded.get("prices") or [])
        technicals = list(blinded.get("technicals") or [])
        return prices, technicals, _first_spot_price(prices, technicals)

    return raw_prices, raw_technicals, _first_spot_price(raw_prices, raw_technicals)


def _first_spot_price(
    prices: Sequence[dict[str, Any]],
    technicals: Sequence[dict[str, Any]],
) -> float | None:
    for p in prices:
        if isinstance(p, dict) and not p.get("error"):
            val = _safe_float(p.get("price") or p.get("current_price"))
            if val is not None and val > 0:
                return val
    for t in technicals:
        if isinstance(t, dict) and not t.get("error"):
            val = _safe_float(t.get("current_price") or t.get("close"))
            if val is not None and val > 0:
                return val
    return None


_LABELED_SIGNAL_LINE_RE = re.compile(
    r"(?im)^[\s>#*\-•0-9.)]*"
    r"(?:\*{1,2}|__)?\s*(?:signal|action|verdict)\s*(?:\*{1,2}|__)?"
    r"\s*[:=]\s*(?:\*{1,2}|__)?\s*"
    r"(NO[\s_-]?EDGE|ABSTAIN|INSUFFICIENT|BULLISH|BEARISH|NEUTRAL|BUY|SELL|HOLD|AVOID)"
    r"(?![A-Za-z0-9_])"
    r"(?!\s*(?:\*{1,2}|__)?\s*(?:or|/|vs\.?|versus)\s*(?:\*{1,2}|__)?\s*"
    r"(?:NO[\s_-]?EDGE|ABSTAIN|INSUFFICIENT|BULLISH|BEARISH|NEUTRAL|BUY|SELL|HOLD|AVOID)\b)"
)


def _extract_labeled_header_signal(text: str) -> str | None:
    """Parse an explicit labeled header line (``Signal:``, ``Action:``, ``Verdict:``)
    without ever scanning bare prose words."""
    if not text:
        return None
    matches = list(_LABELED_SIGNAL_LINE_RE.finditer(text))
    if not matches:
        return None
    return _clean_direction(matches[-1].group(1))


def _grade_single_text(
    raw_text: str,
    prices: list[dict[str, Any]],
    technicals: list[dict[str, Any]],
    spot_price: float | None,
) -> dict[str, Any]:
    """Parse structured call (JSON block -> ``extract_structured_call`` -> explicit
    ``Signal:``/``Action:``/``Verdict:`` header line; NEVER bare prose words) and
    run deterministic ``validate_numbers`` + ``check_output_quality``."""
    json_signal = _extract_json_signal(raw_text)
    structured = extract_structured_call(raw_text)
    horizons = structured.get("horizons") or extract_horizons(raw_text)
    direction = _clean_direction(
        json_signal
        or structured.get("signal")
        or _extract_labeled_header_signal(raw_text)
    )
    conviction = _clean_conviction(structured.get("conviction"))
    prob_up = _safe_float(structured.get("probability_up"))
    exp_move = _safe_float(structured.get("expected_move_pct"))

    if prices or technicals:
        val_res = validate_numbers(raw_text, prices, technicals)
        val_status = val_res.status
        val_disc = val_res.discrepancy_count
        val_hard = val_res.hard_discrepancy_count
        val_verified = val_res.verified_count
    else:
        val_status = "UNVALIDATED_NO_SNAPSHOT"
        val_disc = 0
        val_hard = 0
        val_verified = 0

    qual_rep = check_output_quality(raw_text, structured_decision=structured, entry_price=spot_price)
    return {
        "direction": direction,
        "conviction": conviction,
        "probability_up": prob_up,
        "expected_move_pct": exp_move,
        "horizons": horizons,
        "catalyst": str(structured.get("catalyst") or ""),
        "risk": str(structured.get("risk") or ""),
        "validation_status": val_status,
        "validation_verified": val_verified,
        "validation_discrepancies": val_disc,
        "validation_hard_discrepancies": val_hard,
        "quality_status": qual_rep.status,
        "quality_issues": [issue.code for issue in qual_rep.issues],
        "quality_has_hard_failure": qual_rep.has_hard_failure,
    }


def _to_analyst_signal(direction: str | None) -> str | None:
    clean = _clean_direction(direction)
    if clean in _UP:
        return "BULLISH"
    if clean in _DOWN:
        return "BEARISH"
    if clean in {"NEUTRAL", "HOLD"}:
        return "NEUTRAL"
    if clean == "NO_EDGE":
        return "NO_EDGE"
    return None


def _grade_full_desk_group(
    *,
    ticker: str,
    cutoff: str,
    anonymize: bool,
    model: str,
    specialist_entries: list[dict[str, Any]],
    gt_rec: dict[str, Any],
    apply_validation_weights: bool,
) -> dict[str, Any]:
    company = str(gt_rec.get("company") or _resolve_company_name(ticker))
    sector = str(gt_rec.get("sector") or "")
    actual = _cell_actual(gt_rec)
    prices, technicals, spot_price = _pit_prices_and_technicals(
        gt_rec, anonymize=anonymize, ticker=ticker, company=company, cutoff=cutoff
    )

    analyst_votes: list[dict[str, Any]] = []
    analyst_views: list[ChiefVerdictAnalystView] = []
    weights: dict[Any, float] = {}
    horizon_inputs: list[dict[str, Any]] = []
    probs: list[tuple[float, float]] = []
    exps: list[tuple[float, float]] = []
    val_statuses: list[str] = []
    qual_statuses: list[str] = []
    all_qual_issues: list[str] = []
    total_disc = 0
    total_hard_disc = 0
    errors: list[str] = []

    ordered_specs = sorted(
        specialist_entries,
        key=lambda e: str(e.get("agent_name") or e.get("specialist") or ""),
    )

    for idx, entry in enumerate(ordered_specs, start=1):
        spec_name = str(
            entry.get("agent_name")
            or entry.get("specialist")
            or f"Specialist_{idx}"
        ).strip()
        if entry.get("error"):
            errors.append(f"{spec_name}: {entry['error']}")
            analyst_votes.append({
                "agent_name": spec_name,
                "direction": None,
                "unparsed": True,
                "error": str(entry["error"]),
                "conviction": None,
                "probability_up": None,
                "expected_move_pct": None,
                "validation_status": "ERROR",
                "quality_status": "ERROR",
                "quality_issues": [],
                "hit": None,
            })
            continue

        raw_text = _extract_response_text(entry)
        parsed = _grade_single_text(raw_text, prices, technicals, spot_price)
        vote_dir = _to_analyst_signal(parsed["direction"])
        conv = (
            parsed["conviction"]
            if parsed["conviction"] is not None
            else (3 if vote_dir is not None else None)
        )

        v_status = parsed["validation_status"]
        q_status = parsed["quality_status"]
        val_statuses.append(v_status)
        qual_statuses.append(q_status)
        all_qual_issues.extend(parsed["quality_issues"])
        total_disc += parsed["validation_discrepancies"]
        total_hard_disc += parsed["validation_hard_discrepancies"]

        weight = 1.0
        if apply_validation_weights:
            if "FAIL" in v_status.upper() or "WARN" in v_status.upper():
                weight *= 0.5
            if parsed["quality_has_hard_failure"]:
                weight *= 0.5
        weights[idx] = weight

        if parsed["probability_up"] is not None:
            probs.append((float(parsed["probability_up"]), weight))
        if parsed["expected_move_pct"] is not None:
            exps.append((float(parsed["expected_move_pct"]), weight))

        one_line = (parsed["catalyst"] or raw_text[:280]).strip()
        vote_hit = (
            grade_prediction(vote_dir, actual)
            if vote_dir and actual["change_pct"] is not None
            else None
        )
        analyst_votes.append({
            "agent_name": spec_name,
            "direction": vote_dir,
            "unparsed": vote_dir is None,
            "conviction": conv,
            "weight": weight,
            "probability_up": parsed["probability_up"],
            "expected_move_pct": parsed["expected_move_pct"],
            "horizons": parsed["horizons"],
            "validation_status": v_status,
            "validation_discrepancies": parsed["validation_discrepancies"],
            "validation_hard_discrepancies": parsed["validation_hard_discrepancies"],
            "quality_status": q_status,
            "quality_issues": parsed["quality_issues"],
            "hit": vote_hit,
        })

        if vote_dir in {"BULLISH", "BEARISH", "NEUTRAL"}:
            analyst_views.append(
                ChiefVerdictAnalystView(
                    agent_id=idx,
                    agent_name=spec_name,
                    signal=vote_dir,  # type: ignore[arg-type]
                    conviction=conv,
                    one_line=one_line[:400],
                )
            )
        horizon_inputs.append({
            "name": spec_name,
            "horizons": parsed["horizons"],
            "hit_rate": None,
            "hit_rates": {},
        })

    if not ordered_specs:
        return _normalize_cell({
            "cell_id": str(gt_rec.get("cell_id") or f"{ticker}|{cutoff}"),
            "ticker": ticker,
            "company": company,
            "sector": sector,
            "cutoff": cutoff,
            "market": market_of(ticker),
            "mode": "full-desk",
            "anonymize": anonymize,
            "model": model,
            "predicted_direction": None,
            "actual": actual,
            "analyst_votes": [],
        })

    if errors and len(errors) == len(ordered_specs):
        return _normalize_cell({
            "cell_id": str(gt_rec.get("cell_id") or f"{ticker}|{cutoff}"),
            "ticker": ticker,
            "company": company,
            "sector": sector,
            "cutoff": cutoff,
            "market": market_of(ticker),
            "mode": "full-desk",
            "anonymize": anonymize,
            "model": model,
            "error": "; ".join(errors),
            "actual": actual,
            "analyst_votes": analyst_votes,
        })

    if any(s.upper() == "FAILED" for s in val_statuses):
        agg_val = "FAILED"
    elif any("WARN" in s.upper() for s in val_statuses):
        agg_val = "PASSED WITH WARNINGS"
    elif val_statuses and all(s.upper() == "PASSED" for s in val_statuses):
        agg_val = "PASSED"
    else:
        agg_val = val_statuses[0] if val_statuses else ""

    if any(s.upper() == "FAILED" for s in qual_statuses):
        agg_qual = "FAILED"
    elif any("WARN" in s.upper() for s in qual_statuses):
        agg_qual = "PASSED WITH WARNINGS"
    elif qual_statuses:
        agg_qual = "PASSED"
    else:
        agg_qual = ""

    house_horizons = combine_horizon_stances(horizon_inputs)

    # Distinguish total parse failure (0 parsed votes across all specialists) from
    # intentional NO_EDGE abstention: emit predicted_direction=None (unparsed=1).
    parsed_votes = [v for v in analyst_votes if v.get("direction") is not None]
    if not parsed_votes:
        return _normalize_cell({
            "cell_id": str(gt_rec.get("cell_id") or f"{ticker}|{cutoff}"),
            "ticker": ticker,
            "company": company,
            "sector": sector,
            "cutoff": cutoff,
            "market": market_of(ticker),
            "mode": "full-desk",
            "anonymize": anonymize,
            "model": model,
            "predicted_direction": None,
            "conviction": None,
            "probability_up": None,
            "expected_move_pct": None,
            "actual": actual,
            "validation_status": agg_val,
            "validation_discrepancies": total_disc,
            "validation_hard_discrepancies": total_hard_disc,
            "quality_status": agg_qual,
            "quality_issues": sorted(set(all_qual_issues)),
            "analyst_votes": analyst_votes,
            "house_verdict": None,
            "house_horizons": house_horizons,
        })

    rule_verdict = _rule_based_verdict(
        ticker,
        analyst_views,
        generated_at=f"{cutoff}T00:00:00+00:00",
        weights=weights if apply_validation_weights else None,
    )

    house_prob: float | None = None
    if probs:
        wsum = sum(w for _, w in probs)
        house_prob = round(sum(v * w for v, w in probs) / wsum, 4) if wsum > 0 else None
    house_exp: float | None = None
    if exps:
        wsum = sum(w for _, w in exps)
        house_exp = round(sum(v * w for v, w in exps) / wsum, 4) if wsum > 0 else None

    house_action = _normalize_action(rule_verdict.action)
    return _normalize_cell({
        "cell_id": str(gt_rec.get("cell_id") or f"{ticker}|{cutoff}"),
        "ticker": ticker,
        "company": company,
        "sector": sector,
        "cutoff": cutoff,
        "market": market_of(ticker),
        "mode": "full-desk",
        "anonymize": anonymize,
        "model": model,
        "predicted_direction": house_action,
        "conviction": rule_verdict.conviction,
        "probability_up": house_prob,
        "expected_move_pct": house_exp,
        "actual": actual,
        "validation_status": agg_val,
        "validation_discrepancies": total_disc,
        "validation_hard_discrepancies": total_hard_disc,
        "quality_status": agg_qual,
        "quality_issues": sorted(set(all_qual_issues)),
        "analyst_votes": analyst_votes,
        "house_verdict": {
            "action": house_action,
            "conviction": rule_verdict.conviction,
            "agreement": rule_verdict.agreement,
            "deciding_reason": rule_verdict.deciding_reason,
            "summary": rule_verdict.summary,
            "synthesizer": "rule_based",
            "short_horizon_stance": (house_horizons.get("short") or {}).get("stance"),
        },
        "house_horizons": house_horizons,
    })


def _grade_single_llm_entry(
    *,
    ticker: str,
    cutoff: str,
    anonymize: bool,
    model: str,
    entry: dict[str, Any],
    gt_rec: dict[str, Any],
) -> dict[str, Any]:
    company = str(gt_rec.get("company") or _resolve_company_name(ticker))
    sector = str(gt_rec.get("sector") or "")
    actual = _cell_actual(gt_rec)

    if entry.get("error"):
        return _normalize_cell({
            "cell_id": str(gt_rec.get("cell_id") or entry.get("cell_id") or f"{ticker}|{cutoff}"),
            "ticker": ticker,
            "company": company,
            "sector": sector,
            "cutoff": cutoff,
            "market": market_of(ticker),
            "mode": "single-llm",
            "anonymize": anonymize,
            "model": model,
            "error": str(entry["error"]),
            "actual": actual,
        })

    prices, technicals, spot_price = _pit_prices_and_technicals(
        gt_rec, anonymize=anonymize, ticker=ticker, company=company, cutoff=cutoff
    )
    raw_text = _extract_response_text(entry)
    parsed = _grade_single_text(raw_text, prices, technicals, spot_price)

    return _normalize_cell({
        "cell_id": str(gt_rec.get("cell_id") or entry.get("cell_id") or f"{ticker}|{cutoff}"),
        "ticker": ticker,
        "company": company,
        "sector": sector,
        "cutoff": cutoff,
        "market": market_of(ticker),
        "mode": "single-llm",
        "anonymize": anonymize,
        "model": model,
        "predicted_direction": parsed["direction"],
        "conviction": parsed["conviction"],
        "probability_up": parsed["probability_up"],
        "expected_move_pct": parsed["expected_move_pct"],
        "actual": actual,
        "validation_status": parsed["validation_status"],
        "validation_discrepancies": parsed["validation_discrepancies"],
        "validation_hard_discrepancies": parsed["validation_hard_discrepancies"],
        "quality_status": parsed["quality_status"],
        "quality_issues": parsed["quality_issues"],
    })


def grade_backtest_outputs(
    shard_inputs: Sequence[str | Path | dict | list] | str | Path | dict | list,
    ground_truth_input: str | Path | dict | list,
    *,
    report_md_path: str | Path | None = None,
    output_json_path: str | Path | None = None,
    model_label: str | None = None,
    n_resamples: int = DEFAULT_BOOTSTRAP_RESAMPLES,
    block_length: int = DEFAULT_BLOCK_LENGTH,
    seed: int = DEFAULT_RNG_SEED,
    apply_validation_weights: bool = True,
) -> dict[str, Any]:
    """Deterministically grade raw LLM shard outputs against a segregated ground-truth
    JSON file, compute all institutional tables, and optionally write the Markdown report
    and raw JSON sidecar.

    Supports three raw shard layouts seamlessly:
      1. Flat per-prompt entries (one entry per specialist or ``single-llm`` prompt).
      2. Cell-grouped entries (``mode="full-desk"`` with ``specialists`` dict/list,
         ``mode="single-llm"`` with ``raw_response``).
      3. Combined cell entries containing both ``full_desk`` and ``single_llm`` blocks.
    """
    gt_payload = _load_json_input(ground_truth_input)
    gt_by_pair_anon, gt_by_pair, gt_by_id, gt_meta = _index_ground_truth(gt_payload)

    shard_payloads = _expand_shard_sources(shard_inputs)
    raw_entries: list[dict[str, Any]] = []
    for sp in shard_payloads:
        raw_entries.extend(_extract_raw_entries(sp))

    # Normalize into (full-desk specialist groups) and (single-llm entries)
    desk_groups: dict[tuple[str, str, bool, str], list[dict[str, Any]]] = {}
    desk_gt_map: dict[tuple[str, str, bool, str], dict[str, Any]] = {}
    single_entries: dict[tuple[str, str, bool, str], dict[str, Any]] = {}
    single_gt_map: dict[tuple[str, str, bool, str], dict[str, Any]] = {}
    seen_models: set[str] = set()

    for entry in raw_entries:
        gt_rec = _resolve_gt_for_entry(entry, gt_by_pair_anon, gt_by_pair, gt_by_id)
        # Ground-truth record (resolved by cell_id) is authoritative for true ticker/cutoff,
        # especially for Track 1A blinded outputs whose entry may carry ASSET_01 / shifted +10y as_of_date.
        ticker = str(gt_rec.get("ticker") or entry.get("ticker") or "").strip().upper()
        cutoff = str(gt_rec.get("cutoff") or "") or _cell_cutoff(entry)
        if not ticker or not cutoff:
            continue
        anonymize = _infer_anonymize(entry, gt_rec)
        model = str(entry.get("model") or model_label or "unknown-model").strip()
        seen_models.add(model)
        key = (ticker, cutoff, anonymize, model)

        # Layout 3: combined cell with both full_desk and single_llm (or cell-level error)
        if "full_desk" in entry or "single_llm" in entry:
            fd = entry.get("full_desk")
            if fd is not None:
                specs = _unpack_specialists(fd, base_entry=entry)
                desk_groups.setdefault(key, []).extend(specs)
                desk_gt_map[key] = gt_rec
            elif entry.get("error") or entry.get("full_desk_error"):
                desk_groups.setdefault(key, []).append(
                    {"agent_name": "Desk", "error": entry.get("full_desk_error") or entry.get("error")}
                )
                desk_gt_map[key] = gt_rec

            sl = entry.get("single_llm")
            if sl is not None:
                sl_entry = (
                    dict(sl)
                    if isinstance(sl, dict)
                    else {"raw_response": str(sl)}
                )
                if entry.get("error") and not sl_entry.get("raw_response"):
                    sl_entry.setdefault("error", entry["error"])
                single_entries[key] = sl_entry
                single_gt_map[key] = gt_rec
            elif entry.get("error") or entry.get("single_llm_error"):
                single_entries[key] = {"error": entry.get("single_llm_error") or entry.get("error")}
                single_gt_map[key] = gt_rec
            continue

        mode_raw = str(entry.get("mode") or "").strip().lower()
        # Combined cell-level error without mode/specialist fields -> record in both tracks (ITT)
        if (
            entry.get("error")
            and not mode_raw
            and not entry.get("agent_name")
            and not entry.get("specialist")
            and "specialists" not in entry
            and "analyst_outputs" not in entry
        ):
            desk_groups.setdefault(key, []).append({"agent_name": "Desk", "error": entry["error"]})
            desk_gt_map[key] = gt_rec
            single_entries[key] = {"error": entry["error"]}
            single_gt_map[key] = gt_rec
            continue

        # Layout 2: grouped full-desk cell with specialists list/dict
        if "specialists" in entry or "analyst_outputs" in entry:
            specs = _unpack_specialists(
                entry.get("specialists") or entry.get("analyst_outputs"),
                base_entry=entry,
            )
            desk_groups.setdefault(key, []).extend(specs)
            desk_gt_map[key] = gt_rec
            continue

        # Layout 1: flat per-prompt record
        if mode_raw in {"single-llm", "single_llm", "zero-debate"} or (
            mode_raw == "" and not entry.get("agent_name") and not entry.get("specialist")
        ):
            single_entries[key] = entry
            single_gt_map[key] = gt_rec
        else:
            desk_groups.setdefault(key, []).append(entry)
            desk_gt_map[key] = gt_rec

    graded_cohorts: dict[str, list[dict[str, Any]]] = {
        "unblinded_full_desk": [],
        "unblinded_single_llm": [],
        "blinded_full_desk": [],
        "blinded_single_llm": [],
    }

    for key in sorted(
        desk_groups.keys(), key=lambda k: (k[2], k[1], k[0], k[3])
    ):
        ticker, cutoff, anonymize, model = key
        gt_rec = (
            desk_gt_map.get(key)
            or gt_by_pair_anon.get((ticker, cutoff, anonymize))
            or gt_by_pair.get((ticker, cutoff), {})
        )
        graded = _grade_full_desk_group(
            ticker=ticker,
            cutoff=cutoff,
            anonymize=anonymize,
            model=model,
            specialist_entries=desk_groups[key],
            gt_rec=gt_rec,
            apply_validation_weights=apply_validation_weights,
        )
        cohort_key = "blinded_full_desk" if anonymize else "unblinded_full_desk"
        graded_cohorts[cohort_key].append(graded)

    for key in sorted(
        single_entries.keys(), key=lambda k: (k[2], k[1], k[0], k[3])
    ):
        ticker, cutoff, anonymize, model = key
        gt_rec = (
            single_gt_map.get(key)
            or gt_by_pair_anon.get((ticker, cutoff, anonymize))
            or gt_by_pair.get((ticker, cutoff), {})
        )
        graded = _grade_single_llm_entry(
            ticker=ticker,
            cutoff=cutoff,
            anonymize=anonymize,
            model=model,
            entry=single_entries[key],
            gt_rec=gt_rec,
        )
        cohort_key = "blinded_single_llm" if anonymize else "unblinded_single_llm"
        graded_cohorts[cohort_key].append(graded)

    # Synthesize deterministic baselines on the unblinded universe (or blinded if only blinded ran)
    ref_universe = (
        graded_cohorts["unblinded_full_desk"]
        or graded_cohorts["unblinded_single_llm"]
        or graded_cohorts["blinded_full_desk"]
        or graded_cohorts["blinded_single_llm"]
    )
    if ref_universe:
        graded_cohorts["always_bullish"] = build_always_bullish_baseline(ref_universe)
        graded_cohorts["prior_1w_momentum"] = build_prior_1w_momentum_baseline(ref_universe)

    cohort_labels = {
        "unblinded_full_desk": "Full-Desk (Track 1B Unblinded)",
        "unblinded_single_llm": "Single-LLM (Track 1B Unblinded)",
        "blinded_full_desk": "Full-Desk (Track 1A Blinded --anonymize)",
        "blinded_single_llm": "Single-LLM (Track 1A Blinded --anonymize)",
        "always_bullish": "Always-Bullish Baseline",
        "prior_1w_momentum": "Prior-1W Momentum Baseline",
    }

    cohort_summaries: dict[str, Any] = {}
    for idx, (ckey, clabel) in enumerate(cohort_labels.items()):
        c_cells = graded_cohorts.get(ckey) or []
        if c_cells:
            cohort_summaries[ckey] = summarize_cohort(
                c_cells,
                label=clabel,
                n_resamples=n_resamples,
                block_length=block_length,
                seed=seed + idx * 100,
            )

    paired_analysis = run_ablation_and_blinding_diff(
        graded_cohorts,
        n_resamples=n_resamples,
        block_length=block_length,
        seed=seed + 1000,
    )

    all_tickers = sorted({c["ticker"] for clist in graded_cohorts.values() for c in clist if c["ticker"]})
    all_cutoffs = sorted({c["cutoff"] for clist in graded_cohorts.values() for c in clist if c["cutoff"]})

    # Surface any omitted ground-truth cells per active track/mode so silent drops cannot hide
    gt_records_all = list(gt_by_id.values()) if gt_by_id else list(gt_by_pair_anon.values())
    missing_gt_cell_ids: dict[str, list[str]] = {}
    for ckey, is_blind in (
        ("unblinded_full_desk", False),
        ("unblinded_single_llm", False),
        ("blinded_full_desk", True),
        ("blinded_single_llm", True),
    ):
        present_cells = graded_cohorts[ckey]
        expected_gt = [
            rec
            for rec in gt_records_all
            if _infer_anonymize(rec) == is_blind and rec.get("ticker") and rec.get("cutoff")
        ]
        if not expected_gt or not present_cells:
            continue
        covered_pairs = {(c["ticker"], c["cutoff"]) for c in present_cells}
        covered_ids = {c["cell_id"] for c in present_cells}
        missing_gt_cell_ids[ckey] = sorted(
            str(rec.get("cell_id") or f"{rec['ticker']}|{rec['cutoff']}")
            for rec in expected_gt
            if (rec["ticker"], rec["cutoff"]) not in covered_pairs
            and str(rec.get("cell_id") or "") not in covered_ids
        )

    result: dict[str, Any] = {
        "provenance": {
            "generated_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "git_sha": get_git_sha(),
            "model_label": model_label or (", ".join(sorted(seen_models)) if seen_models else "unknown"),
            "execution": "next_open",
            "us_friction_bps": US_ROUND_TRIP_COST_BPS,
            "hk_friction_bps": HKEX_ROUND_TRIP_COST_BPS,
            "bootstrap_resamples": int(n_resamples),
            "moving_block_length": int(block_length),
            "rng_seed": int(seed),
            "apply_validation_weights": bool(apply_validation_weights),
            "tickers": all_tickers,
            "cutoffs": all_cutoffs,
            "missing_gt_cell_ids": missing_gt_cell_ids,
            "missing_gt_cell_counts": {k: len(v) for k, v in missing_gt_cell_ids.items()},
            "ground_truth_meta": gt_meta,
        },
        "cohorts": cohort_summaries,
        "paired_analysis": paired_analysis,
        "graded_cells": {k: v for k, v in graded_cohorts.items() if v},
    }

    md_text = render_markdown_report(result)
    if report_md_path is not None:
        mp = Path(report_md_path)
        mp.parent.mkdir(parents=True, exist_ok=True)
        mp.write_text(md_text, encoding="utf-8")
    if output_json_path is not None:
        jp = Path(output_json_path)
        jp.parent.mkdir(parents=True, exist_ok=True)
        jp.write_text(
            json.dumps(result, indent=2, ensure_ascii=False, allow_nan=False, default=str),
            encoding="utf-8",
        )
    return result


def _unpack_specialists(obj: Any, *, base_entry: dict[str, Any]) -> list[dict[str, Any]]:
    specs: list[dict[str, Any]] = []
    if isinstance(obj, dict):
        if not obj and base_entry.get("error"):
            return [{"agent_name": "Desk", "error": base_entry["error"]}]
        for name, val in obj.items():
            if isinstance(val, dict):
                item = dict(val)
                item.setdefault("agent_name", str(name))
                specs.append(item)
            else:
                specs.append({"agent_name": str(name), "raw_response": str(val or "")})
    elif isinstance(obj, list):
        if not obj and base_entry.get("error"):
            return [{"agent_name": "Desk", "error": base_entry["error"]}]
        for idx, val in enumerate(obj, start=1):
            if isinstance(val, dict):
                item = dict(val)
                item.setdefault("agent_name", str(item.get("specialist") or f"Specialist_{idx}"))
                specs.append(item)
            else:
                specs.append({"agent_name": f"Specialist_{idx}", "raw_response": str(val or "")})
    elif base_entry.get("error"):
        specs.append({"agent_name": "Desk", "error": base_entry["error"]})
    return specs


# ── 9. Institutional Markdown Report Renderer ────────────────────────────────


def _fmt_pct(val: float | None, *, signed: bool = False, digits: int = 1) -> str:
    if val is None or not _is_finite_real(val):
        return "n/a"
    fmt = f"{{:{'+' if signed else ''}.{digits}%}}"
    return fmt.format(val)


def _fmt_pp(val: float | None, *, signed: bool = True, digits: int = 2) -> str:
    if val is None or not _is_finite_real(val):
        return "n/a"
    fmt = f"{{:{'+' if signed else ''}.{digits}f}}%"
    return fmt.format(val)


def _fmt_num(val: float | None, *, signed: bool = False, digits: int = 3) -> str:
    if val is None or not _is_finite_real(val):
        return "n/a"
    fmt = f"{{:{'+' if signed else ''}.{digits}f}}"
    return fmt.format(val)


def _fmt_ci(boot: dict[str, Any] | None, *, as_percent: bool = False, as_pp: bool = False) -> str:
    if not boot or boot.get("ci_low") is None or boot.get("ci_high") is None:
        return "n/a"
    lo, hi = boot["ci_low"], boot["ci_high"]
    if as_percent:
        return f"[{lo:+.1%}, {hi:+.1%}]"
    if as_pp:
        return f"[{lo:+.2f}%, {hi:+.2f}%]"
    return f"[{lo:+.4f}, {hi:+.4f}]"


def render_markdown_report(result: dict[str, Any]) -> str:
    """Render an institutional backtest report from ``grade_backtest_outputs`` output."""
    prov = result.get("provenance") or {}
    cohorts = result.get("cohorts") or {}
    paired = result.get("paired_analysis") or {}

    lines: list[str] = []
    A = lines.append

    A(f"# MarketPulse Institutional Backtest Report — {prov.get('model_label', 'Model')}\n")
    A(
        "> **LLM Pretraining Knowledge-Cutoff Caveat:** Unblinded historical cutoffs that precede "
        "a model's pretraining cutoff may reflect parametric memory rather than pure out-of-sample "
        "alpha. Compare Track 1B (Unblinded) against Track 1A (Blinded `--anonymize`) in Section 7 "
        "and track strictly prospective live weekly calls in the Track 2 Frozen Ledger.\n"
    )
    A(
        f"> Generated: `{prov.get('generated_at_utc', '')}` · "
        f"`git_sha={prov.get('git_sha', 'unknown')}` · "
        f"`execution={prov.get('execution', 'next_open')}` · "
        f"`frictions={prov.get('us_friction_bps', US_ROUND_TRIP_COST_BPS):.0f} bps US / "
        f"{prov.get('hk_friction_bps', HKEX_ROUND_TRIP_COST_BPS):.0f} bps HKEX` · "
        f"`bootstrap B={prov.get('bootstrap_resamples', DEFAULT_BOOTSTRAP_RESAMPLES)}` "
        f"(`block_L={prov.get('moving_block_length', DEFAULT_BLOCK_LENGTH)}`, "
        f"`seed={prov.get('rng_seed', DEFAULT_RNG_SEED)}`)\n"
    )
    if prov.get("tickers") or prov.get("cutoffs"):
        A(
            f"> Universe ({len(prov.get('tickers', []))}): `{', '.join(prov.get('tickers', []))}` · "
            f"Cutoffs ({len(prov.get('cutoffs', []))}): `{', '.join(prov.get('cutoffs', []))}`\n"
        )
    missing_map = prov.get("missing_gt_cell_ids") or {}
    non_empty_missing = {k: v for k, v in missing_map.items() if v}
    if non_empty_missing:
        summary_parts = [f"`{k}`: {len(v)} omitted ({', '.join(v[:5])}{'...' if len(v) > 5 else ''})" for k, v in sorted(non_empty_missing.items())]
        A(f"> **Missing Ground-Truth Cells Warning:** {'; '.join(summary_parts)}\n")

    # ── Section 1: Executive Scorecard & ITT Reliability ──
    A("## 1. Executive Scorecard — Intent-to-Treat & Abstention Reliability\n")
    A(
        "| Cohort | Att | Comp | Fail | Unp | NO_EDGE % | Active Cov | Eff N | "
        "Dir. Hit Rate | ITT Hit | Always-Bull | Sel. Lift | 95% Wilson CI | p vs Coin | p vs Bull | Net Excess |"
    )
    A("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for cdata in cohorts.values():
        itt = cdata["itt"]
        ci = (
            f"[{itt['wilson_low']:.1%}, {itt['wilson_high']:.1%}]"
            if itt["wilson_low"] is not None
            else "n/a"
        )
        dhr = (
            f"{itt['directional_hit_rate']:.1%} ({itt['directional_hits']}/{itt['directional_graded']})"
            if itt["directional_hit_rate"] is not None
            else "n/a"
        )
        A(
            f"| {cdata['label']} | {itt['attempted']} | {itt['completed']} | {itt['failed']} | "
            f"{itt['unparsed']} | {_fmt_pct(itt['abstain_rate'])} | {_fmt_pct(itt['active_coverage'])} | "
            f"{itt['effective_n']} | {dhr} | {_fmt_pct(itt['intent_to_treat_hit_rate'])} | "
            f"{_fmt_pct(itt['always_bullish_all_rate'])} | {_fmt_pct(itt['selective_accuracy_lift'], signed=True)} | "
            f"{ci} | {_fmt_num(itt['p_value_vs_coin'])} | {_fmt_num(itt['p_value_vs_always_bullish'])} | "
            f"{_fmt_pp(itt['avg_net_excess_return_pct'])} |"
        )

    # ── Section 2: Date-Clustered & Moving-Block Bootstrap ──
    A("\n## 2. Date-Clustered & Moving-Block Bootstrap Significance\n")
    A(
        "| Cohort | Metric | Scheme | Observed | 95% Bootstrap CI | One-sided p (>0) | Two-sided p | Dates (N obs) |"
    )
    A("|---|---|---|---|---|---|---|---|")
    for cdata in cohorts.values():
        bs = cdata["bootstrap"]
        for metric_key, metric_label, as_pct, as_pp in (
            ("active_hit_lift_vs_always_bullish", "Hit Lift vs Always-Bull", True, False),
            ("net_excess_return_pct", "Net Excess Return", False, True),
        ):
            for scheme_key, scheme_label in (("date_clustered", "Cluster (L=1)"), ("moving_block", f"Block (L={bs['moving_block_length']})")):
                b = bs[metric_key][scheme_key]
                obs_s = _fmt_pct(b["observed"], signed=True) if as_pct else _fmt_pp(b["observed"])
                ci_s = _fmt_ci(b, as_percent=as_pct, as_pp=as_pp)
                A(
                    f"| {cdata['label']} | {metric_label} | {scheme_label} | {obs_s} | {ci_s} | "
                    f"{_fmt_num(b['p_value_gt_zero'], digits=4)} | {_fmt_num(b['p_value_two_sided'], digits=4)} | "
                    f"{b['n_dates']} ({b['n_obs']}) |"
                )

    # ── Section 3: Cross-Sectional & Pooled Rank IC + ICIR ──
    A("\n## 3. Cross-Sectional & Pooled Rank IC (Spearman) + ICIR\n")
    A("| Cohort | N Pooled | Pooled Rank IC | Pooled p | Dates Scored | Mean X-Sec IC | Std X-Sec IC | ICIR | % Pos IC Dates |")
    A("|---|---|---|---|---|---|---|---|---|")
    for cdata in cohorts.values():
        ic = cdata["rank_ic"]
        A(
            f"| {cdata['label']} | {ic['n_pooled']} | {_fmt_num(ic['pooled_rank_ic'], signed=True, digits=4)} | "
            f"{_fmt_num(ic['pooled_p_value'], digits=4)} | {ic['n_dates_scored']} | "
            f"{_fmt_num(ic['mean_cross_sectional_ic'], signed=True, digits=4)} | "
            f"{_fmt_num(ic['std_cross_sectional_ic'], digits=4)} | "
            f"{_fmt_num(ic['icir'], signed=True, digits=3)} | {_fmt_pct(ic['positive_ic_rate'])} |"
        )

    # ── Section 4: Brier Score, BSS & Probability Calibration ──
    A("\n## 4. Probability Calibration & Brier Skill Score\n")
    A("| Cohort | N | Brier | Clim. Brier | BSS | ECE | Bin `<0.40` (Pred / Actual, n) | Bin `0.40-0.60` (Pred / Actual, n) | Bin `>0.60` (Pred / Actual, n) |")
    A("|---|---|---|---|---|---|---|---|---|")
    for cdata in cohorts.values():
        cal = cdata["calibration"]
        bin_txts = []
        for b in cal["bins"]:
            if b["n"] == 0:
                bin_txts.append("n/a (0)")
            else:
                bin_txts.append(f"{b['avg_predicted_prob']:.2f} / {b['actual_up_rate']:.2f} ({b['n']})")
        A(
            f"| {cdata['label']} | {cal['n']} | {_fmt_num(cal['brier_score'], digits=4)} | "
            f"{_fmt_num(cal['brier_climatology'], digits=4)} | {_fmt_num(cal['brier_skill_score'], signed=True, digits=4)} | "
            f"{_fmt_num(cal['ece'], digits=4)} | {bin_txts[0]} | {bin_txts[1]} | {bin_txts[2]} |"
        )

    # ── Section 5: Conviction Monotonicity ──
    A("\n## 5. Conviction Monotonicity (Low 1–2 / Med 3 / High 4–5)\n")
    A("| Cohort | Low (1–2) Hit / Net Ex (n) | Med (3) Hit / Net Ex (n) | High (4–5) Hit / Net Ex (n) | Spearman (Conv vs Hit) | Spearman (Conv vs Net Ex) | Monotonic Hit |")
    A("|---|---|---|---|---|---|---|")
    for cdata in cohorts.values():
        cm = cdata["conviction_monotonicity"]
        t_txts = []
        for t in cm["tiers"]:
            if t["n_graded"] == 0:
                t_txts.append("n/a (0)")
            else:
                t_txts.append(f"{_fmt_pct(t['hit_rate'])} / {_fmt_pp(t['avg_net_excess_return_pct'])} ({t['n_graded']})")
        A(
            f"| {cdata['label']} | {t_txts[0]} | {t_txts[1]} | {t_txts[2]} | "
            f"{_fmt_num(cm['spearman_conviction_vs_hit'], signed=True, digits=3)} | "
            f"{_fmt_num(cm['spearman_conviction_vs_net_excess'], signed=True, digits=3)} | "
            f"{cm['is_monotonic_hit']} |"
        )

    # ── Section 6: Equal-Weighted Portfolio Metrics (L/O vs L/S vs B&H) ──
    A("\n## 6. Equal-Weighted Portfolio Metrics (After 15 bps US / 40 bps HKEX Frictions)\n")
    A("| Cohort | Strategy | Periods | Compounded Ret | Ann. Sharpe | Max DD | Trades | Avg Friction | Net Alpha vs Bench | Info Ratio |")
    A("|---|---|---|---|---|---|---|---|---|---|")
    bench_printed = False
    for cdata in cohorts.values():
        pf = cdata["portfolio"]
        for strat_key, strat_label in (("long_only", "Long-Only (L/O)"), ("long_short", "Long/Short (L/S)")):
            s = pf[strat_key]
            cost_txt = f"{s['avg_cost_bps']:.1f} bps" if s["avg_cost_bps"] is not None else "n/a"
            A(
                f"| {cdata['label']} | {strat_label} | {s['periods']} | {_fmt_pp(s['compounded_return_pct'])} | "
                f"{_fmt_num(s['annualized_sharpe'], signed=True, digits=3)} | {_fmt_pp(s['max_drawdown_pct'], signed=False)} | "
                f"{s['trade_count']} | {cost_txt} | "
                f"{_fmt_pp(s['net_alpha_compounded_pct'])} | {_fmt_num(s['information_ratio'], signed=True, digits=3)} |"
            )
        if not bench_printed and pf["benchmark_bh"]["periods"] > 0:
            b = pf["benchmark_bh"]
            btks = "/".join(b.get("benchmark_tickers_used") or ["SPY", "2800.HK"])
            A(
                f"| Equal-Weighted Benchmark | B&H ({btks}) | {b['periods']} | {_fmt_pp(b['compounded_return_pct'])} | "
                f"{_fmt_num(b['annualized_sharpe'], signed=True, digits=3)} | {_fmt_pp(b['max_drawdown_pct'], signed=False)} | "
                f"0 | 0.0 bps | +0.00% | n/a |"
            )
            bench_printed = True

    # ── Section 7: Paired Ablation & Blinding Diff ──
    A("\n## 7. Paired Ablation & Blinding Diff (Matched Ticker × Cutoff Cells)\n")
    A(
        "| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | "
        "Paired Boot Δ Hit 95% CI | Paired Boot Δ Net Ex (95% CI) | Agree % | Flip % | Assessment |"
    )
    A("|---|---|---|---|---|---|---|---|---|---|---|---|")
    for section_key in ("ablations", "blinding_diff"):
        for d in (paired.get(section_key) or {}).values():
            mc = d["mcnemar_graded"]
            bh = d["paired_bootstrap_hit_delta"]["date_clustered"]
            bex = d["paired_bootstrap_net_excess_delta_pct"]["date_clustered"]
            mc_txt = (
                f"{mc['n10_a_only']}/{mc['n01_b_only']} (p={mc['exact_p_value']:.4f})"
                if mc["exact_p_value"] is not None
                else "n/a"
            )
            bex_txt = (
                f"{_fmt_pp(bex['observed'])} {_fmt_ci(bex, as_pp=True)}"
                if bex["observed"] is not None
                else "n/a"
            )
            A(
                f"| {d['label_a']} vs {d['label_b']} | {d['matched_cells']} | {d['both_graded_cells']} | "
                f"{_fmt_pct(mc['hit_rate_a'])} | {_fmt_pct(mc['hit_rate_b'])} | {_fmt_pct(mc['hit_rate_delta'], signed=True)} | "
                f"{mc_txt} | {_fmt_ci(bh, as_percent=True)} | {bex_txt} | "
                f"{_fmt_pct(d['signal_agreement_rate'])} | {_fmt_pct(d['direction_flip_rate'])} | "
                f"{d.get('memorization_assessment', '—')} |"
            )

    # ── Section 8: Specialist Breakdown & Validation / Quality Gates ──
    A("\n## 8. Specialist Breakdown & Deterministic Validation / Quality Gate Audit\n")
    A("| Cohort | Val Clean Pass % | Val Hard Fail % | Num Discrepancies (Hard) | Qual Clean Pass % | Qual Hard Fail % | Quality Issue Codes |")
    A("|---|---|---|---|---|---|---|")
    for cdata in cohorts.values():
        vq = cdata["validation_and_quality"]
        issues_txt = (
            ", ".join(f"{k}:{v}" for k, v in vq["quality_issue_breakdown"].items())
            or "none"
        )
        A(
            f"| {cdata['label']} | {_fmt_pct(vq['validation_clean_pass_rate'])} | "
            f"{_fmt_pct(vq['validation_hard_fail_rate'])} | "
            f"{vq['total_numerical_discrepancies']} ({vq['total_hard_numerical_discrepancies']}) | "
            f"{_fmt_pct(vq['quality_clean_pass_rate'])} | {_fmt_pct(vq['quality_hard_fail_rate'])} | {issues_txt} |"
        )

    for cdata in cohorts.values():
        specs = cdata.get("specialists") or []
        if not specs:
            continue
        A(f"\n### Specialist Votes — {cdata['label']}\n")
        A("| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |")
        A("|---|---|---|---|---|---|---|---|---|")
        for sp in specs:
            A(
                f"| {sp['agent_name']} | {sp['total']} | {sp['unparsed']} | {_fmt_pct(sp['abstain_rate'])} | "
                f"{sp['directional_graded']} | {_fmt_pct(sp['directional_hit_rate'])} | "
                f"{_fmt_pp(sp['avg_net_excess_return_pct'])} | {_fmt_pct(sp['validation_clean_pass_rate'])} | "
                f"{sp['quality_hard_failures']} |"
            )

    # ── Section 9: Market Split (US vs HKEX) ──
    A("\n## 9. Market Breakdown (US 15 bps vs HKEX 40 bps)\n")
    A("| Cohort | Market | Friction | Dir. Graded | Dir. Hit Rate | Avg Net Excess | L/S Comp. Ret | L/O Comp. Ret |")
    A("|---|---|---|---|---|---|---|---|")
    for cdata in cohorts.values():
        for mkt, mdata in (cdata.get("by_market") or {}).items():
            mitt = mdata["itt"]
            mpf = mdata["portfolio"]
            A(
                f"| {cdata['label']} | {mkt.upper()} | {mdata['friction_bps']:.0f} bps | "
                f"{mitt['directional_graded']} | {_fmt_pct(mitt['directional_hit_rate'])} | "
                f"{_fmt_pp(mitt['avg_net_excess_return_pct'])} | "
                f"{_fmt_pp(mpf['long_short']['compounded_return_pct'])} | "
                f"{_fmt_pp(mpf['long_only']['compounded_return_pct'])} |"
            )

    return "\n".join(lines) + "\n"


# ── 10. CLI Entry Point ──────────────────────────────────────────────────────


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(
        description="Deterministic institutional backtest grader & statistical report generator."
    )
    ap.add_argument(
        "--shards",
        nargs="+",
        required=True,
        help="One or more raw LLM output JSON shard files or directories.",
    )
    ap.add_argument(
        "--ground-truth",
        required=True,
        help="Path to segregated ground-truth JSON (GROUND_TRUTH_DO_NOT_READ_BY_MODEL.json).",
    )
    ap.add_argument(
        "--report-md",
        default="",
        help="Output path for the institutional Markdown report.",
    )
    ap.add_argument(
        "--output-json",
        default="",
        help="Output path for the raw JSON sidecar.",
    )
    ap.add_argument(
        "--model-label",
        default="",
        help="Optional display label for the evaluated model.",
    )
    ap.add_argument(
        "--bootstrap-b",
        type=int,
        default=DEFAULT_BOOTSTRAP_RESAMPLES,
        help=f"Bootstrap resamples (default {DEFAULT_BOOTSTRAP_RESAMPLES}).",
    )
    ap.add_argument(
        "--block-length",
        type=int,
        default=DEFAULT_BLOCK_LENGTH,
        help=f"Moving-block length in cutoff dates (default {DEFAULT_BLOCK_LENGTH}).",
    )
    ap.add_argument(
        "--seed",
        type=int,
        default=DEFAULT_RNG_SEED,
        help=f"Deterministic RNG seed (default {DEFAULT_RNG_SEED}).",
    )
    ap.add_argument(
        "--no-validation-weights",
        action="store_true",
        help="Disable 0.5x validation/quality downweighting in _rule_based_verdict.",
    )
    args = ap.parse_args(argv)

    result = grade_backtest_outputs(
        args.shards,
        args.ground_truth,
        report_md_path=args.report_md or None,
        output_json_path=args.output_json or None,
        model_label=args.model_label or None,
        n_resamples=args.bootstrap_b,
        block_length=args.block_length,
        seed=args.seed,
        apply_validation_weights=not args.no_validation_weights,
    )
    print(
        f"Graded {len(result['provenance']['tickers'])} tickers across "
        f"{len(result['provenance']['cutoffs'])} cutoffs "
        f"({len(result['cohorts'])} cohorts)."
    )
    if args.report_md:
        print(f"Markdown report: {args.report_md}")
    if args.output_json:
        print(f"JSON sidecar:    {args.output_json}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
