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

from app.schemas.analysis import ChiefVerdictAnalystView, ChiefVerdictResponse  # noqa: E402
from app.services.chief_strategist import (  # noqa: E402
    DEFAULT_ALPHA_RISK_OVERLAY_POLICY,
    DEFAULT_QUORUM_POLICY,
    AlphaRiskOverlayPolicy,
    QuorumPolicy,
    _clamp_conviction,
    _normalize_action,
    _rule_based_verdict,
    alpha_risk_overlay_horizon_verdict,
    alpha_risk_overlay_verdict,
    calibrated_horizon_verdict,
    calibrated_rule_based_verdict,
)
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
    neutral_band,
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
DEFAULT_VERDICT_POLICY = "baseline"
VALID_VERDICT_POLICIES = frozenset({"baseline", "quorum", "both", "alpha_risk_overlay", "all"})
DEFAULT_CONVICTION_THRESHOLDS: tuple[int, ...] = (2, 3, 4)
DEFAULT_FRICTION_MULTIPLIERS: tuple[float, ...] = (0.0, 1.0, 2.0)
VIX_HIGH_THRESHOLD = 20.0
QUORUM_MIN_ACTIVE_SPECIALISTS = 2
QUORUM_MIN_AVG_CONVICTION = 3.0
QUORUM_MAX_OPPOSITION_RATIO = 0.65

_FENCED_JSON_RE = re.compile(r"```(?:json)?\s*(\{.*?\})\s*```", re.DOTALL | re.IGNORECASE)
_FUNDAMENTAL_NUMERIC_KEYS = frozenset({
    "ttm_revenue",
    "revenue_ttm",
    "yoy_revenue_growth_pct",
    "gross_margin_pct",
    "operating_margin_pct",
    "net_margin_pct",
    "fcf_margin_pct",
    "ttm_eps",
    "eps_ttm",
    "pit_pe_ratio",
    "pe_ratio",
    "free_cash_flow_ttm",
    "cash_and_equivalents",
    "total_debt",
})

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


def _clean_prob(raw: Any) -> float | None:
    prob = _safe_float(raw)
    if prob is None:
        return None
    if 1.0 < prob <= 100.0:
        prob = prob / 100.0
    if not (0.0 <= prob <= 1.0):
        return None
    return prob


def _extract_raw_json_dict(text: str) -> dict[str, Any]:
    """Extract the last fenced (or balanced-brace) JSON dict from raw text."""
    if not isinstance(text, str) or not text.strip():
        return {}
    matches = list(_FENCED_JSON_RE.finditer(text))
    for m in reversed(matches):
        try:
            parsed = json.loads(m.group(1))
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            continue
    candidates: list[dict[str, Any]] = []
    depth = 0
    start = -1
    in_str = False
    esc = False
    for idx, ch in enumerate(text):
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
        elif ch == '"':
            in_str = True
        elif ch == "{":
            if depth == 0:
                start = idx
            depth += 1
        elif ch == "}":
            if depth > 0:
                depth -= 1
                if depth == 0 and start >= 0:
                    try:
                        parsed = json.loads(text[start : idx + 1])
                        if isinstance(parsed, dict):
                            candidates.append(parsed)
                    except json.JSONDecodeError:
                        pass
                    start = -1
    return candidates[-1] if candidates else {}


def _merge_horizon_metadata(raw_text: str, base_horizons: dict[str, Any]) -> dict[str, Any]:
    """Enrich parsed ``horizons`` blocks with optional ``probability_up`` and
    ``expected_move_pct`` fields emitted inside ``horizons.short`` / ``horizons.medium``."""
    raw_obj = _extract_raw_json_dict(raw_text)
    raw_h = raw_obj.get("horizons") if isinstance(raw_obj, dict) else None
    merged: dict[str, Any] = {
        k: dict(v) for k, v in (base_horizons or {}).items() if isinstance(v, dict)
    }
    if not isinstance(raw_h, dict):
        return merged
    for key in ("short", "medium", "long"):
        item = raw_h.get(key)
        if not isinstance(item, dict):
            continue
        entry = dict(merged.get(key) or {})
        if not entry.get("stance"):
            st = _clean_direction(item.get("stance") or item.get("signal") or item.get("action"))
            if st:
                entry["stance"] = st
        if entry.get("conviction") is None:
            conv = _clean_conviction(item.get("conviction"))
            if conv is not None:
                entry["conviction"] = conv
        prob = _clean_prob(item.get("probability_up"))
        if prob is not None:
            entry["probability_up"] = round(prob, 4)
        exp = _safe_float(item.get("expected_move_pct"))
        if exp is None:
            exp = _safe_float(midpoint_pct(item.get("expected_move")))
        if exp is not None:
            entry["expected_move_pct"] = round(exp, 4)
        if item.get("veto_directional") is True:
            entry["veto_directional"] = True
        if entry.get("stance") or entry.get("probability_up") is not None or entry.get("expected_move_pct") is not None:
            merged[key] = entry
    return merged


def _extract_vix_from_macro_obj(macro: Any) -> float | None:
    if isinstance(macro, (int, float)) and not isinstance(macro, bool):
        val = _safe_float(macro)
        return val if (val is not None and val >= 0.0) else None
    if not isinstance(macro, dict):
        return None
    for direct_key in ("VIXCLS", "vix", "^VIX", "VIX", "vix_spot", "vix_level", "vix_close"):
        if direct_key not in macro:
            continue
        cand = macro.get(direct_key)
        if isinstance(cand, dict):
            for sub_key in ("spot", "value", "close", "price", "level", "current", "last"):
                val = _safe_float(cand.get(sub_key))
                if val is not None and val >= 0.0:
                    return val
        else:
            val = _safe_float(cand)
            if val is not None and val >= 0.0:
                return val
    for nested_key in ("_regime", "risk", "indicators", "series", "market_regime", "volatility", "indices", "benchmarks"):
        nested = macro.get(nested_key)
        if isinstance(nested, dict):
            val = _extract_vix_from_macro_obj(nested)
            if val is not None:
                return val
    return None


def _extract_vix_level(cell: dict[str, Any], gt_rec: dict[str, Any] | None = None) -> float | None:
    """Extract point-in-time VIX level from cell metadata or PIT macro snapshot."""
    sources: list[dict[str, Any]] = [cell]
    if isinstance(cell.get("regime_meta"), dict):
        sources.append(cell["regime_meta"])
    if isinstance(gt_rec, dict):
        sources.append(gt_rec)

    for src in sources:
        for key in ("vix", "vix_level", "vix_spot", "^VIX", "VIX"):
            val = _safe_float(src.get(key))
            if val is not None and val >= 0.0:
                return val
        for macro_key in ("macro", "pit_macro", "pit_macro_regime", "benchmarks"):
            val = _extract_vix_from_macro_obj(src.get(macro_key))
            if val is not None:
                return val
        for snap_key in ("pit_snapshot_raw", "pit_snapshot"):
            snap = src.get(snap_key)
            if isinstance(snap, dict):
                val = _extract_vix_from_macro_obj(snap.get("macro"))
                if val is not None:
                    return val
                val = _extract_vix_from_macro_obj(snap.get("benchmarks"))
                if val is not None:
                    return val
        actual = src.get("actual") or src.get("forward_return")
        if isinstance(actual, dict):
            val = _safe_float(actual.get("vix"))
            if val is not None and val >= 0.0:
                return val
    return None


def _vix_regime_label(vix: float | None) -> str:
    if vix is None or not _is_finite_real(vix):
        return "unknown_vix"
    return "high_vix" if float(vix) >= VIX_HIGH_THRESHOLD else "calm_vix"


def _fundamentals_payload_present(obj: Any, ticker: str = "") -> bool:
    """Return True iff ``obj`` contains real PIT SEC XBRL / verified fundamental metrics."""
    if obj is None or isinstance(obj, bool):
        return False
    norm_tk = str(ticker or "").strip().upper()
    if isinstance(obj, list):
        dict_items = [item for item in obj if isinstance(item, dict)]
        if norm_tk and any(str(it.get("ticker") or "").strip() for it in dict_items):
            matched = [
                it
                for it in dict_items
                if str(it.get("ticker") or "").strip().upper() in {norm_tk, norm_tk.lstrip("0")}
            ]
            if matched:
                return any(_fundamentals_payload_present(it, ticker="") for it in matched)
            return False
        return any(_fundamentals_payload_present(item, ticker=norm_tk) for item in obj)
    if not isinstance(obj, dict) or not obj:
        return False

    avail = str(obj.get("availability") or obj.get("status") or "").strip().lower()
    if avail.startswith("unavailable") or avail in {"none", "missing", "error", "disabled"}:
        return False

    # Check direct numeric fundamental metrics
    for k in _FUNDAMENTAL_NUMERIC_KEYS:
        if _safe_float(obj.get(k)) is not None:
            return True

    # Check nested metrics block or ticker-keyed mapping (e.g. {"NVDA": {...}})
    if isinstance(obj.get("metrics"), dict) and _fundamentals_payload_present(obj["metrics"], ticker=norm_tk):
        return True
    if norm_tk:
        for cand_k in (norm_tk, ticker):
            sub = obj.get(cand_k)
            if isinstance(sub, dict) and _fundamentals_payload_present(sub, ticker=""):
                return True
    for val in obj.values():
        if isinstance(val, dict) and _fundamentals_payload_present(val, ticker=""):
            return True

    # Explicit positive availability with no error
    if not obj.get("error") and avail in {"available", "ok", "sec_xbrl", "pit_sec_xbrl", "verified"}:
        return True
    return False


def _has_pit_fundamentals(cell: dict[str, Any], gt_rec: dict[str, Any] | None = None) -> bool:
    """Determine whether a cell has PIT SEC XBRL / verified fundamental enrichment."""
    ticker = str(
        cell.get("ticker") or (gt_rec.get("ticker") if isinstance(gt_rec, dict) else "") or ""
    ).strip().upper()

    for container in (cell, cell.get("regime_meta"), gt_rec):
        if not isinstance(container, dict):
            continue
        for flag_key in ("has_fundamentals", "fundamental_enriched"):
            val = container.get(flag_key)
            if isinstance(val, bool):
                return val

    for container in (cell, gt_rec):
        if not isinstance(container, dict):
            continue
        for fkey in ("fundamentals", "pit_fundamentals"):
            if _fundamentals_payload_present(container.get(fkey), ticker=ticker):
                return True
        for snap_key in ("pit_snapshot_raw", "pit_snapshot"):
            snap = container.get(snap_key)
            if isinstance(snap, dict):
                if _fundamentals_payload_present(snap.get("fundamentals"), ticker=ticker):
                    return True
                # Also detect SEC XBRL enriched fields backfilled onto matching prices row
                for prow in snap.get("prices") or []:
                    if not isinstance(prow, dict):
                        continue
                    ptk = str(prow.get("ticker") or "").strip().upper()
                    if ticker and ptk and ptk != ticker:
                        continue
                    if any(
                        _safe_float(prow.get(mk)) is not None
                        for mk in ("revenue_ttm", "eps_ttm", "gross_margin", "operating_margin", "pe_ratio", "profit_margin")
                    ):
                        return True
    return False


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
    if not isinstance(raw_actual, dict) or not raw_actual:
        for map_key in ("forward_returns", "forward_return_multi_horizon", "multi_horizon_returns"):
            fmap = cell.get(map_key)
            if isinstance(fmap, dict):
                for hkey in ("5d", 5, "5", "short"):
                    cand = fmap.get(hkey)
                    if isinstance(cand, dict):
                        raw_actual = cand
                        break
            if isinstance(raw_actual, dict) and raw_actual:
                break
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


def _cell_actual_20d(cell: dict[str, Any]) -> dict[str, Any] | None:
    """Extract optional 20-trading-day realized ground-truth return dict, or None."""
    raw_actual: Any = None
    for direct_key in ("actual_20d", "forward_return_20d"):
        cand = cell.get(direct_key)
        if isinstance(cand, dict):
            raw_actual = cand
            break
    if raw_actual is None:
        for map_key in ("forward_returns", "forward_return_multi_horizon", "multi_horizon_returns"):
            fmap = cell.get(map_key)
            if isinstance(fmap, dict):
                for hkey in ("20d", 20, "20", "medium"):
                    cand = fmap.get(hkey)
                    if isinstance(cand, dict):
                        raw_actual = cand
                        break
            if raw_actual is not None:
                break
    if not isinstance(raw_actual, dict):
        return None

    change_pct = _safe_float(raw_actual.get("change_pct"))
    if change_pct is None:
        return None

    bench_ret = _safe_float(
        raw_actual.get("benchmark_return_pct")
        if raw_actual.get("benchmark_return_pct") is not None
        else raw_actual.get("benchmark_return")
    )
    excess_ret = _safe_float(
        raw_actual.get("excess_return_pct")
        if raw_actual.get("excess_return_pct") is not None
        else raw_actual.get("excess_return")
    )
    if excess_ret is None and bench_ret is not None:
        excess_ret = round(change_pct - bench_ret, 6)

    band = _safe_float(raw_actual.get("neutral_band_pct"))
    if band is None or band <= 0:
        rvol = _safe_float(raw_actual.get("realized_vol_pct") or raw_actual.get("realized_vol_20d"))
        band = neutral_band(rvol, horizon_days=20) if rvol is not None else DEFAULT_NEUTRAL_BAND_PCT

    ticker = str(cell.get("ticker") or "").strip().upper()
    bench_ticker = (
        raw_actual.get("benchmark_ticker")
        or cell.get("benchmark_ticker")
        or (benchmark_for(ticker) if ticker else None)
    )

    return {
        "change_pct": change_pct,
        "benchmark_return_pct": bench_ret,
        "excess_return_pct": excess_ret,
        "benchmark_ticker": bench_ticker,
        "neutral_band_pct": band,
        "actual_direction": raw_actual.get("actual_direction"),
        "entry_date": raw_actual.get("entry_date"),
        "settled_on": raw_actual.get("settled_on"),
        "horizon_days": int(_safe_float(raw_actual.get("horizon_days")) or 20),
    }


def _extract_20d_prediction_fields(
    cell: dict[str, Any], *, has_error: bool
) -> tuple[str | None, int | None, float | None, float | None]:
    """Extract ``(direction_20d, conviction_20d, prob_up_20d, exp_move_20d)``."""
    if has_error:
        return None, None, None, None

    med_block: dict[str, Any] = {}
    for h_container in (cell.get("house_horizons"), cell.get("horizons")):
        if isinstance(h_container, dict) and isinstance(h_container.get("medium"), dict):
            med_block = h_container["medium"]
            break

    raw_dir_20d = cell.get("predicted_direction_20d")
    if raw_dir_20d is None:
        raw_dir_20d = cell.get("direction_20d")
    if raw_dir_20d is None and med_block:
        raw_dir_20d = med_block.get("stance") or med_block.get("direction") or med_block.get("signal")
    dir_20d = _clean_direction(raw_dir_20d)

    conv_20d = _clean_conviction(cell.get("conviction_20d"))
    if conv_20d is None and med_block:
        conv_20d = _clean_conviction(med_block.get("conviction"))

    prob_20d = _clean_prob(cell.get("probability_up_20d"))
    if prob_20d is None and med_block:
        prob_20d = _clean_prob(med_block.get("probability_up"))

    exp_20d = _safe_float(cell.get("expected_move_pct_20d"))
    if exp_20d is None and med_block:
        exp_20d = _safe_float(med_block.get("expected_move_pct"))
        if exp_20d is None:
            exp_20d = _safe_float(midpoint_pct(med_block.get("expected_move")))

    return dir_20d, conv_20d, prob_20d, exp_20d


def _normalize_cell(
    cell: dict[str, Any],
    *,
    friction_multiplier: float = 1.0,
) -> dict[str, Any]:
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

    f_mult = (
        max(0.0, float(friction_multiplier))
        if _is_finite_real(friction_multiplier)
        else 1.0
    )
    cost_bps = round_trip_cost_bps(market) * f_mult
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

    prob_up = _clean_prob(cell.get("probability_up"))

    exp_move = _safe_float(cell.get("expected_move_pct"))
    if exp_move is None:
        exp_move = _safe_float(midpoint_pct(cell.get("predicted_change")))

    # Optional 20-trading-day medium horizon grading
    actual_20d = _cell_actual_20d(cell)
    dir_20d, conv_20d, prob_20d, exp_20d = _extract_20d_prediction_fields(cell, has_error=has_error)
    hit_20d: bool | None = None
    gross_strat_20d: float | None = None
    net_strat_20d: float | None = None
    gross_excess_20d: float | None = None
    net_excess_20d: float | None = None
    if actual_20d is not None and not has_error and dir_20d is not None:
        chg_20d = actual_20d["change_pct"]
        bench_20d = actual_20d["benchmark_return_pct"]
        if chg_20d is not None:
            hit_20d = grade_prediction(dir_20d, actual_20d)
            gross_strat_20d = strategy_return(dir_20d, chg_20d)
            if gross_strat_20d is not None:
                net_strat_20d = (
                    gross_strat_20d - cost_pct if is_directional(dir_20d) else gross_strat_20d
                )
            if bench_20d is not None:
                gross_excess_20d = excess_strategy_return(dir_20d, chg_20d, bench_20d)
                if gross_excess_20d is not None:
                    net_excess_20d = gross_excess_20d - cost_pct

    vix_val = _extract_vix_level(cell)
    vix_regime = _vix_regime_label(vix_val)
    has_fund = _has_pit_fundamentals(cell)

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
        "actual_20d": actual_20d,
        "predicted_direction_20d": dir_20d,
        "conviction_20d": conv_20d,
        "probability_up_20d": prob_20d,
        "expected_move_pct_20d": exp_20d,
        "hit_20d": hit_20d,
        "gross_strategy_return_20d_pct": _safe_round(gross_strat_20d, 6),
        "net_strategy_return_20d_pct": _safe_round(net_strat_20d, 6),
        "gross_excess_return_20d_pct": _safe_round(gross_excess_20d, 6),
        "net_excess_return_20d_pct": _safe_round(net_excess_20d, 6),
        "regime_meta": {
            "vix": _safe_round(vix_val, 4),
            "vix_regime": vix_regime,
            "has_fundamentals": has_fund,
        },
        "validation_status": str(cell.get("validation_status") or ""),
        "validation_discrepancies": int(cell.get("validation_discrepancies") or 0),
        "validation_hard_discrepancies": int(cell.get("validation_hard_discrepancies") or 0),
        "quality_status": str(cell.get("quality_status") or ""),
        "quality_issues": list(cell.get("quality_issues") or []),
        "analyst_votes": list(cell.get("analyst_votes") or []),
        "house_verdict": cell.get("house_verdict"),
        "house_horizons": cell.get("house_horizons"),
    }


def _project_cell_to_20d(
    cell: dict[str, Any],
    *,
    friction_multiplier: float = 1.0,
) -> dict[str, Any]:
    """Project a cell onto the 20-trading-day medium horizon so all statistical
    engines evaluate ``horizons.medium`` against ``forward_return_20d`` identically."""
    norm = _normalize_cell(cell, friction_multiplier=friction_multiplier)
    act_20 = norm["actual_20d"] or {
        "change_pct": None,
        "benchmark_return_pct": None,
        "excess_return_pct": None,
        "benchmark_ticker": norm["actual"].get("benchmark_ticker"),
        "neutral_band_pct": DEFAULT_NEUTRAL_BAND_PCT,
        "actual_direction": None,
        "entry_date": None,
        "settled_on": None,
    }
    return _normalize_cell(
        {
            "cell_id": norm["cell_id"],
            "ticker": norm["ticker"],
            "company": norm["company"],
            "sector": norm["sector"],
            "cutoff": norm["cutoff"],
            "market": norm["market"],
            "mode": norm["mode"],
            "anonymize": norm["anonymize"],
            "model": norm["model"],
            "error": norm["error"],
            "predicted_direction": norm["predicted_direction_20d"],
            "conviction": norm["conviction_20d"],
            "probability_up": norm["probability_up_20d"],
            "expected_move_pct": norm["expected_move_pct_20d"],
            "actual": act_20,
            "regime_meta": norm["regime_meta"],
            "validation_status": norm["validation_status"],
            "validation_discrepancies": norm["validation_discrepancies"],
            "validation_hard_discrepancies": norm["validation_hard_discrepancies"],
            "quality_status": norm["quality_status"],
            "quality_issues": norm["quality_issues"],
            "analyst_votes": norm["analyst_votes"],
            "house_verdict": norm["house_verdict"],
            "house_horizons": norm["house_horizons"],
        },
        friction_multiplier=friction_multiplier,
    )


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

    sums = np.array(
        [math.fsum(sorted(clean_clusters[d])) for d in ordered_dates], dtype=np.float64
    )
    counts = np.array([len(clean_clusters[d]) for d in ordered_dates], dtype=np.float64)
    observed = float(math.fsum(sums.tolist()) / math.fsum(counts.tolist()))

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
        key=lambda r: (r["cutoff"], r["ticker"], r["cell_id"], r["mode"]),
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

    norm = sorted(
        (_normalize_cell(raw) for raw in cells),
        key=lambda r: (r["cutoff"], r["ticker"], r["cell_id"], r["mode"]),
    )
    for c in norm:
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
    norm = sorted(
        (_normalize_cell(raw) for raw in cells),
        key=lambda r: (r["cutoff"], r["ticker"], r["cell_id"], r["mode"]),
    )
    for c in norm:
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
    norm = sorted(
        (_normalize_cell(c) for c in cells),
        key=lambda r: (r["cutoff"], r["ticker"], r["cell_id"], r["mode"]),
    )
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


def compute_portfolio_metrics(
    cells: Sequence[dict[str, Any]],
    *,
    friction_multiplier: float = 1.0,
) -> dict[str, Any]:
    """Equal-weighted date-bucketed Long-Only (L/O) vs Long/Short (L/S) portfolios
    vs equal-weighted ``SPY`` / ``2800.HK`` (``^HSI``) Buy-and-Hold.

    Each cutoff date forms one equal-weighted rebalance bucket across the
    universe tickers on that date (1/M_d per slot):
      - US active trades deduct ``15 bps * friction_multiplier`` round-trip friction.
      - HKEX active trades deduct ``40 bps * friction_multiplier`` round-trip friction.
      - ``HOLD`` / ``NEUTRAL`` / ``NO_EDGE`` / unparsed / errored slots sit in
        0% cash with 0 bps friction (zero silent error censoring).
      - Long-Only additionally sits in 0% cash on bearish/short/AVOID calls.
    """
    f_mult = (
        max(0.0, float(friction_multiplier))
        if _is_finite_real(friction_multiplier)
        else 1.0
    )
    us_bps = round(US_ROUND_TRIP_COST_BPS * f_mult, 4)
    hk_bps = round(HKEX_ROUND_TRIP_COST_BPS * f_mult, 4)

    buckets: dict[str, list[dict[str, Any]]] = {}
    for raw in cells:
        c = _normalize_cell(raw, friction_multiplier=f_mult)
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
            "friction_multiplier": f_mult,
            "us_friction_bps": us_bps,
            "hk_friction_bps": hk_bps,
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
        day_cells = sorted(
            buckets[d_label], key=lambda r: (r["ticker"], r["cell_id"], r["mode"])
        )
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
        "friction_multiplier": f_mult,
        "us_friction_bps": us_bps,
        "hk_friction_bps": hk_bps,
        "long_only": lo_summary,
        "long_short": ls_summary,
        "benchmark_bh": bench_summary,
        "universe_stock_bh": stock_bh_summary,
    }


# ── 6. Intent-to-Treat Completion & Abstention Reliability ───────────────────


def compute_itt_and_abstention(
    cells: Sequence[dict[str, Any]],
    *,
    friction_multiplier: float = 1.0,
) -> dict[str, Any]:
    """Intent-to-treat completion, unparsed/error tracking, ``NO_EDGE`` abstention
    reliability, active coverage, Wilson CI, binomial p-values, effective N, and
    selective accuracy lift."""
    norm = sorted(
        (_normalize_cell(c, friction_multiplier=friction_multiplier) for c in cells),
        key=lambda r: (r["cutoff"], r["ticker"], r["cell_id"], r["mode"]),
    )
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
    norm = sorted(
        (_normalize_cell(raw) for raw in cells),
        key=lambda r: (r["cutoff"], r["ticker"], r["cell_id"], r["mode"]),
    )
    for c in norm:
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


# ── 6B. Transaction-Cost Stress Sensitivity (0x Gross / 1x Std / 2x Stressed) ─


def _compact_portfolio_slice(pf_side: dict[str, Any]) -> dict[str, Any]:
    return {
        "periods": pf_side["periods"],
        "compounded_return_pct": pf_side["compounded_return_pct"],
        "avg_period_return_pct": pf_side["avg_period_return_pct"],
        "annualized_sharpe": pf_side["annualized_sharpe"],
        "max_drawdown_pct": pf_side["max_drawdown_pct"],
        "trade_count": pf_side["trade_count"],
        "avg_cost_bps": pf_side["avg_cost_bps"],
        "net_alpha_compounded_pct": pf_side["net_alpha_compounded_pct"],
        "information_ratio": pf_side["information_ratio"],
    }


def _safe_diff(a: float | None, b: float | None, digits: int = 4) -> float | None:
    if a is None or b is None or not (_is_finite_real(a) and _is_finite_real(b)):
        return None
    return _safe_round(float(a) - float(b), digits)


def compute_friction_sensitivity(
    cells: Sequence[dict[str, Any]],
    *,
    multipliers: Sequence[float] = DEFAULT_FRICTION_MULTIPLIERS,
) -> dict[str, Any]:
    """Evaluate transaction-cost stress across gross (0x), standard (1x: 15/40 bps),
    and stressed (2x: 30/80 bps) round-trip frictions.

    Guarantees monotonic friction impact:
        ``net(2x) <= net(1x) <= gross(0x)``.
    """
    clean_mults: list[float] = []
    for m in multipliers:
        val = _safe_float(m)
        if val is not None and val >= 0.0:
            clean_mults.append(val)
    if not clean_mults:
        clean_mults = list(DEFAULT_FRICTION_MULTIPLIERS)
    for req in (0.0, 1.0, 2.0):
        if req not in clean_mults:
            clean_mults.append(req)
    clean_mults = sorted(set(clean_mults))

    scenarios: dict[str, dict[str, Any]] = {}
    for mult in clean_mults:
        norm = sorted(
            (_normalize_cell(c, friction_multiplier=mult) for c in cells),
            key=lambda r: (r["cutoff"], r["ticker"], r["cell_id"], r["mode"]),
        )
        dir_cells = [
            c
            for c in norm
            if not c["error"]
            and is_directional(c["predicted_direction"])
            and c["actual"]["change_pct"] is not None
        ]
        net_strats = [
            float(c["net_strategy_return_pct"])
            for c in dir_cells
            if c["net_strategy_return_pct"] is not None
        ]
        net_exs = [
            float(c["net_excess_return_pct"])
            for c in dir_cells
            if c["net_excess_return_pct"] is not None
        ]
        pf = compute_portfolio_metrics(norm, friction_multiplier=mult)

        if abs(mult - 0.0) < 1e-9:
            key = "gross_0x"
            label = "Gross (0x: 0/0 bps)"
        elif abs(mult - 1.0) < 1e-9:
            key = "standard_1x"
            label = f"Standard (1x: {US_ROUND_TRIP_COST_BPS:.0f}/{HKEX_ROUND_TRIP_COST_BPS:.0f} bps)"
        elif abs(mult - 2.0) < 1e-9:
            key = "stressed_2x"
            label = f"Stressed (2x: {US_ROUND_TRIP_COST_BPS * 2:.0f}/{HKEX_ROUND_TRIP_COST_BPS * 2:.0f} bps)"
        else:
            key = f"mult_{mult:g}x"
            label = f"Custom ({mult:g}x)"

        scenarios[key] = {
            "label": label,
            "multiplier": mult,
            "us_friction_bps": round(US_ROUND_TRIP_COST_BPS * mult, 4),
            "hk_friction_bps": round(HKEX_ROUND_TRIP_COST_BPS * mult, 4),
            "directional_n": len(dir_cells),
            "avg_net_strategy_return_pct": (
                _safe_round(sum(net_strats) / len(net_strats), 4) if net_strats else None
            ),
            "avg_net_excess_return_pct": (
                _safe_round(sum(net_exs) / len(net_exs), 4) if net_exs else None
            ),
            "median_net_excess_return_pct": median(net_exs),
            "long_only": _compact_portfolio_slice(pf["long_only"]),
            "long_short": _compact_portfolio_slice(pf["long_short"]),
        }

    s1 = scenarios["standard_1x"]
    s2 = scenarios["stressed_2x"]
    s0 = scenarios["gross_0x"]

    return {
        "gross_0x": s0,
        "standard_1x": s1,
        "stressed_2x": s2,
        "scenarios": scenarios,
        "drag_2x_vs_1x": {
            "avg_net_strategy_drag_pct": _safe_diff(
                s2["avg_net_strategy_return_pct"], s1["avg_net_strategy_return_pct"]
            ),
            "avg_net_excess_drag_pct": _safe_diff(
                s2["avg_net_excess_return_pct"], s1["avg_net_excess_return_pct"]
            ),
            "lo_compounded_drag_pct": _safe_diff(
                s2["long_only"]["compounded_return_pct"],
                s1["long_only"]["compounded_return_pct"],
            ),
            "ls_compounded_drag_pct": _safe_diff(
                s2["long_short"]["compounded_return_pct"],
                s1["long_short"]["compounded_return_pct"],
            ),
            "lo_sharpe_drag": _safe_diff(
                s2["long_only"]["annualized_sharpe"],
                s1["long_only"]["annualized_sharpe"],
            ),
            "ls_sharpe_drag": _safe_diff(
                s2["long_short"]["annualized_sharpe"],
                s1["long_short"]["annualized_sharpe"],
            ),
        },
    }


# ── 6C. Regime-Stratified Breakdowns & Conviction Threshold Frontier ─────────


def compute_conviction_frontier(
    cells: Sequence[dict[str, Any]],
    *,
    thresholds: Sequence[int] = DEFAULT_CONVICTION_THRESHOLDS,
    friction_multiplier: float = 1.0,
) -> list[dict[str, Any]]:
    """Evaluate active performance across conviction thresholds (default ``>=2, >=3, >=4``).

    Calls below the conviction threshold are gated to cash (``NO_EDGE``, 0 bps)
    while keeping the full universe denominator and rebalance buckets intact so
    coverage % and L/O & L/S compounded returns are strictly apples-to-apples.
    """
    norm = sorted(
        (_normalize_cell(c, friction_multiplier=friction_multiplier) for c in cells),
        key=lambda r: (r["cutoff"], r["ticker"]),
    )
    attempted = len(norm)
    completed = sum(1 for c in norm if not c["error"])

    clean_thresholds = sorted({int(t) for t in thresholds if _is_finite_real(t)})
    if not clean_thresholds:
        clean_thresholds = list(DEFAULT_CONVICTION_THRESHOLDS)

    rows: list[dict[str, Any]] = []
    for thr in clean_thresholds:
        gated_cells: list[dict[str, Any]] = []
        active_graded = 0
        active_hits = 0
        net_excesses: list[float] = []

        for c in norm:
            passes = (
                not c["error"]
                and is_directional(c["predicted_direction"])
                and c["conviction"] is not None
                and c["conviction"] >= thr
            )
            if passes:
                gated_cells.append(c)
                if c["hit"] is not None:
                    active_graded += 1
                    if c["hit"]:
                        active_hits += 1
                if c["net_excess_return_pct"] is not None:
                    net_excesses.append(float(c["net_excess_return_pct"]))
            else:
                # Gate below-threshold calls to cash (NO_EDGE, 0 bps) preserving universe slot
                gated_cells.append({
                    **c,
                    "predicted_direction": None if c["error"] else "NO_EDGE",
                    "hit": None,
                    "gross_strategy_return_pct": None,
                    "net_strategy_return_pct": None,
                    "gross_excess_return_pct": None,
                    "net_excess_return_pct": None,
                })

        pf_1x = compute_portfolio_metrics(gated_cells, friction_multiplier=friction_multiplier)
        pf_2x = compute_portfolio_metrics(gated_cells, friction_multiplier=friction_multiplier * 2.0)

        active_count = sum(
            1
            for c in norm
            if not c["error"]
            and is_directional(c["predicted_direction"])
            and c["conviction"] is not None
            and c["conviction"] >= thr
        )

        rows.append({
            "threshold": thr,
            "label": f"conv >= {thr}",
            "attempted": attempted,
            "completed": completed,
            "active_count": active_count,
            "coverage_pct": _safe_round(active_count / attempted, 4) if attempted else None,
            "coverage_of_completed_pct": (
                _safe_round(active_count / completed, 4) if completed else None
            ),
            "active_graded": active_graded,
            "active_hits": active_hits,
            "active_hit_rate": _safe_round(active_hits / active_graded, 4) if active_graded else None,
            "avg_net_excess_return_pct": (
                _safe_round(sum(net_excesses) / len(net_excesses), 4) if net_excesses else None
            ),
            "long_only_compounded_return_pct": pf_1x["long_only"]["compounded_return_pct"],
            "long_only_sharpe": pf_1x["long_only"]["annualized_sharpe"],
            "long_only_max_drawdown_pct": pf_1x["long_only"]["max_drawdown_pct"],
            "long_only_trades": pf_1x["long_only"]["trade_count"],
            "long_short_compounded_return_pct": pf_1x["long_short"]["compounded_return_pct"],
            "long_short_sharpe": pf_1x["long_short"]["annualized_sharpe"],
            "long_short_max_drawdown_pct": pf_1x["long_short"]["max_drawdown_pct"],
            "long_short_trades": pf_1x["long_short"]["trade_count"],
            "long_only_compounded_2x_pct": pf_2x["long_only"]["compounded_return_pct"],
            "long_short_compounded_2x_pct": pf_2x["long_short"]["compounded_return_pct"],
        })
    return rows


def _summarize_regime_slice(
    label: str,
    subset_cells: Sequence[dict[str, Any]],
) -> dict[str, Any]:
    itt = compute_itt_and_abstention(subset_cells)
    pf = compute_portfolio_metrics(subset_cells)
    fric = compute_friction_sensitivity(subset_cells)
    return {
        "label": label,
        "n_cells": len(subset_cells),
        "itt": itt,
        "portfolio": {
            "periods": pf["periods"],
            "long_only": _compact_portfolio_slice(pf["long_only"]),
            "long_short": _compact_portfolio_slice(pf["long_short"]),
            "benchmark_bh": _compact_portfolio_slice(pf["benchmark_bh"]),
        },
        "friction_sensitivity": {
            "gross_0x": fric["gross_0x"],
            "standard_1x": fric["standard_1x"],
            "stressed_2x": fric["stressed_2x"],
            "drag_2x_vs_1x": fric["drag_2x_vs_1x"],
        },
    }


def compute_regime_breakdowns(
    cells: Sequence[dict[str, Any]],
    *,
    conviction_thresholds: Sequence[int] = DEFAULT_CONVICTION_THRESHOLDS,
) -> dict[str, Any]:
    """Compute exact partition-conserving regime breakdowns:
      1. Market: US (SPY, 15 bps) vs HKEX (2800.HK/^HSI, 40 bps)
      2. Volatility Regime: High-VIX (vix >= 20) vs Calm-VIX (vix < 20) vs Unknown-VIX
      3. Enrichment Regime: Fundamental-Enriched (SEC XBRL present) vs Technical-Only
      4. Conviction Threshold Frontier: conv >= 2, >= 3, >= 4
    """
    norm = sorted(
        (_normalize_cell(c) for c in cells),
        key=lambda r: (r["cutoff"], r["ticker"]),
    )
    total_n = len(norm)

    # 1. Market partition (US vs HKEX; preserves sum == total_n even if exotic market exists)
    us_cells = [c for c in norm if c["market"] == "us"]
    hk_cells = [c for c in norm if c["market"] == "hk"]
    other_mkt_cells = [c for c in norm if c["market"] not in {"us", "hk"}]
    market_buckets: dict[str, Any] = {
        "us": {
            **_summarize_regime_slice(f"US (SPY, {US_ROUND_TRIP_COST_BPS:.0f} bps)", us_cells),
            "friction_bps": US_ROUND_TRIP_COST_BPS,
            "benchmark": "SPY",
        },
        "hk": {
            **_summarize_regime_slice(f"HKEX (2800.HK/^HSI, {HKEX_ROUND_TRIP_COST_BPS:.0f} bps)", hk_cells),
            "friction_bps": HKEX_ROUND_TRIP_COST_BPS,
            "benchmark": "2800.HK/^HSI",
        },
    }
    if other_mkt_cells:
        market_buckets["other"] = {
            **_summarize_regime_slice("Other Markets", other_mkt_cells),
            "friction_bps": US_ROUND_TRIP_COST_BPS,
            "benchmark": "SPY",
        }

    # 2. VIX regime partition (High-VIX >= 20 vs Calm-VIX < 20 vs Unknown-VIX)
    high_vix_cells = [c for c in norm if c["regime_meta"]["vix_regime"] == "high_vix"]
    calm_vix_cells = [c for c in norm if c["regime_meta"]["vix_regime"] == "calm_vix"]
    unknown_vix_cells = [c for c in norm if c["regime_meta"]["vix_regime"] == "unknown_vix"]
    vix_buckets: dict[str, Any] = {
        "high_vix": _summarize_regime_slice(f"High-VIX (VIX >= {VIX_HIGH_THRESHOLD:.0f})", high_vix_cells),
        "calm_vix": _summarize_regime_slice(f"Calm-VIX (VIX < {VIX_HIGH_THRESHOLD:.0f})", calm_vix_cells),
        "unknown_vix": _summarize_regime_slice("No Macro / Unknown VIX", unknown_vix_cells),
    }

    # 3. Fundamental-Enriched (SEC XBRL present) vs Technical-Only partition
    fund_cells = [c for c in norm if c["regime_meta"]["has_fundamentals"]]
    tech_cells = [c for c in norm if not c["regime_meta"]["has_fundamentals"]]
    fund_buckets: dict[str, Any] = {
        "fundamental_enriched": _summarize_regime_slice(
            "Fundamental-Enriched (SEC XBRL Present)", fund_cells
        ),
        "technical_only": _summarize_regime_slice(
            "Technical-Only (No PIT Fundamentals)", tech_cells
        ),
    }

    # 4. Conviction threshold frontier
    frontier = compute_conviction_frontier(norm, thresholds=conviction_thresholds)

    return {
        "total_n": total_n,
        "market": {
            "buckets": market_buckets,
            "partition_total_n": sum(b["n_cells"] for b in market_buckets.values()),
        },
        "vix": {
            "threshold": VIX_HIGH_THRESHOLD,
            "metadata_available": (len(high_vix_cells) + len(calm_vix_cells)) > 0,
            "n_with_vix": len(high_vix_cells) + len(calm_vix_cells),
            "buckets": vix_buckets,
            "partition_total_n": sum(b["n_cells"] for b in vix_buckets.values()),
        },
        "fundamentals": {
            "buckets": fund_buckets,
            "partition_total_n": sum(b["n_cells"] for b in fund_buckets.values()),
        },
        "conviction_frontier": frontier,
    }


# ── 6D. Multi-Horizon (5d Short vs 20d Medium) Grading Engine ────────────────


def compute_multi_horizon_summary(
    cells: Sequence[dict[str, Any]],
    *,
    n_resamples: int = DEFAULT_BOOTSTRAP_RESAMPLES,
    block_length: int = DEFAULT_BLOCK_LENGTH,
    seed: int = DEFAULT_RNG_SEED,
    primary_5d_cache: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Compute side-by-side 5-trading-day (short) vs 20-trading-day (medium)
    institutional scorecards: ITT/hit rates, bootstrap CIs, IC/ICIR, Brier/BSS,
    conviction monotonicity, L/O & L/S portfolio Sharpe, and 1x/2x friction stress."""
    norm = sorted(
        (_normalize_cell(c) for c in cells),
        key=lambda r: (r["cutoff"], r["ticker"]),
    )

    if primary_5d_cache is not None:
        h5 = {
            "horizon_days": 5,
            "available": any(c["actual"]["change_pct"] is not None for c in norm),
            "n_outcomes": sum(1 for c in norm if c["actual"]["change_pct"] is not None),
            "n_predictions": sum(1 for c in norm if not c["error"] and c["predicted_direction"] is not None),
            "itt": primary_5d_cache["itt"],
            "bootstrap": primary_5d_cache["bootstrap"],
            "rank_ic": primary_5d_cache["rank_ic"],
            "calibration": primary_5d_cache["calibration"],
            "conviction_monotonicity": primary_5d_cache["conviction_monotonicity"],
            "portfolio": primary_5d_cache["portfolio"],
            "friction_sensitivity": primary_5d_cache["friction_sensitivity"],
        }
    else:
        h5 = {
            "horizon_days": 5,
            "available": any(c["actual"]["change_pct"] is not None for c in norm),
            "n_outcomes": sum(1 for c in norm if c["actual"]["change_pct"] is not None),
            "n_predictions": sum(1 for c in norm if not c["error"] and c["predicted_direction"] is not None),
            "itt": compute_itt_and_abstention(norm),
            "bootstrap": compute_bootstrap_metrics(
                norm, n_resamples=n_resamples, block_length=block_length, seed=seed
            ),
            "rank_ic": compute_rank_ic(norm),
            "calibration": compute_calibration(norm),
            "conviction_monotonicity": compute_conviction_monotonicity(norm),
            "portfolio": compute_portfolio_metrics(norm),
            "friction_sensitivity": compute_friction_sensitivity(norm),
        }

    cells_20d = [_project_cell_to_20d(c) for c in norm]
    n_20d_outcomes = sum(1 for c in cells_20d if c["actual"]["change_pct"] is not None)
    n_20d_preds = sum(
        1 for c in cells_20d if not c["error"] and c["predicted_direction"] is not None
    )
    has_20d = n_20d_outcomes > 0

    if has_20d:
        h20 = {
            "horizon_days": 20,
            "available": True,
            "n_outcomes": n_20d_outcomes,
            "n_predictions": n_20d_preds,
            "itt": compute_itt_and_abstention(cells_20d),
            "bootstrap": compute_bootstrap_metrics(
                cells_20d, n_resamples=n_resamples, block_length=block_length, seed=seed + 50
            ),
            "rank_ic": compute_rank_ic(cells_20d),
            "calibration": compute_calibration(cells_20d),
            "conviction_monotonicity": compute_conviction_monotonicity(cells_20d),
            "portfolio": compute_portfolio_metrics(cells_20d),
            "friction_sensitivity": compute_friction_sensitivity(cells_20d),
        }
    else:
        empty_cells: list[dict[str, Any]] = []
        h20 = {
            "horizon_days": 20,
            "available": False,
            "n_outcomes": 0,
            "n_predictions": n_20d_preds,
            "itt": compute_itt_and_abstention(empty_cells),
            "bootstrap": compute_bootstrap_metrics(
                empty_cells, n_resamples=n_resamples, block_length=block_length, seed=seed + 50
            ),
            "rank_ic": compute_rank_ic(empty_cells),
            "calibration": compute_calibration(empty_cells),
            "conviction_monotonicity": compute_conviction_monotonicity(empty_cells),
            "portfolio": compute_portfolio_metrics(empty_cells),
            "friction_sensitivity": compute_friction_sensitivity(empty_cells),
        }

    comparison = {
        "directional_hit_rate_20d_minus_5d": _safe_diff(
            h20["itt"]["directional_hit_rate"], h5["itt"]["directional_hit_rate"]
        ),
        "avg_net_excess_20d_minus_5d_pct": _safe_diff(
            h20["itt"]["avg_net_excess_return_pct"], h5["itt"]["avg_net_excess_return_pct"]
        ),
        "pooled_rank_ic_20d_minus_5d": _safe_diff(
            h20["rank_ic"]["pooled_rank_ic"], h5["rank_ic"]["pooled_rank_ic"]
        ),
        "icir_20d_minus_5d": _safe_diff(h20["rank_ic"]["icir"], h5["rank_ic"]["icir"]),
        "brier_20d_minus_5d": _safe_diff(
            h20["calibration"]["brier_score"], h5["calibration"]["brier_score"]
        ),
        "bss_20d_minus_5d": _safe_diff(
            h20["calibration"]["brier_skill_score"], h5["calibration"]["brier_skill_score"]
        ),
        "lo_sharpe_20d_minus_5d": _safe_diff(
            h20["portfolio"]["long_only"]["annualized_sharpe"],
            h5["portfolio"]["long_only"]["annualized_sharpe"],
        ),
        "ls_sharpe_20d_minus_5d": _safe_diff(
            h20["portfolio"]["long_short"]["annualized_sharpe"],
            h5["portfolio"]["long_short"]["annualized_sharpe"],
        ),
        "lo_compounded_20d_minus_5d_pct": _safe_diff(
            h20["portfolio"]["long_only"]["compounded_return_pct"],
            h5["portfolio"]["long_only"]["compounded_return_pct"],
        ),
        "ls_compounded_20d_minus_5d_pct": _safe_diff(
            h20["portfolio"]["long_short"]["compounded_return_pct"],
            h5["portfolio"]["long_short"]["compounded_return_pct"],
        ),
    }

    return {
        "has_20d_ground_truth": has_20d,
        "5d": h5,
        "20d": h20,
        "comparison_20d_minus_5d": comparison,
    }


# ── 6E. Principled Calibrated Quorum-Gated Verdict Engine ────────────────────


def quorum_rule_based_verdict(
    symbol: str,
    analysts: Sequence[ChiefVerdictAnalystView],
    generated_at: str,
    weights: dict[Any, float] | None = None,
    *,
    total_specialists: int | None = None,
    min_active_quorum: int = QUORUM_MIN_ACTIVE_SPECIALISTS,
    min_avg_conviction: float = QUORUM_MIN_AVG_CONVICTION,
    max_opposition_ratio: float = QUORUM_MAX_OPPOSITION_RATIO,
) -> ChiefVerdictResponse:
    """Principled calibrated quorum-gated House verdict delegating directly to
    ``app.services.chief_strategist.calibrated_rule_based_verdict`` so offline
    ablation matches production quorum math bit-for-bit."""
    policy = QuorumPolicy(
        min_active_quorum=int(min_active_quorum),
        min_avg_conviction=float(min_avg_conviction),
        max_opposing_ratio=float(max_opposition_ratio),
    )
    return calibrated_rule_based_verdict(
        symbol,
        list(analysts or []),
        generated_at,
        weights=weights,
        policy=policy,
        total_bench_size=total_specialists,
    )


def quorum_medium_horizon_verdict(
    ticker: str,
    analyst_votes: Sequence[dict[str, Any]],
    generated_at: str,
    *,
    apply_validation_weights: bool = True,
    min_active_quorum: int = QUORUM_MIN_ACTIVE_SPECIALISTS,
    min_avg_conviction: float = QUORUM_MIN_AVG_CONVICTION,
    max_opposition_ratio: float = QUORUM_MAX_OPPOSITION_RATIO,
) -> dict[str, Any]:
    """Synthesize a calibrated quorum-gated 20-trading-day medium-horizon House call
    via ``app.services.chief_strategist.calibrated_horizon_verdict``."""
    policy = QuorumPolicy(
        min_active_quorum=int(min_active_quorum),
        min_avg_conviction=float(min_avg_conviction),
        max_opposing_ratio=float(max_opposition_ratio),
    )
    analysts_payload: list[dict[str, Any]] = []
    med_weights: dict[Any, float] = {}

    for idx, vote in enumerate(analyst_votes or [], start=1):
        if not isinstance(vote, dict):
            continue
        name = str(vote.get("agent_name") or f"Specialist_{idx}")
        if vote.get("error"):
            analysts_payload.append({"agent_id": idx, "name": name, "horizons": {}})
            med_weights[idx] = 1.0
            continue
        w = _safe_float(vote.get("weight"))
        if not apply_validation_weights:
            w = 1.0
        elif w is None or w <= 0:
            w = 1.0
            v_st = str(vote.get("validation_status") or "").upper()
            q_st = str(vote.get("quality_status") or "").upper()
            if "FAIL" in v_st or "WARN" in v_st:
                w *= 0.5
            if q_st == "FAILED":
                w *= 0.5
        med_weights[idx] = w
        horizons = vote.get("horizons") if isinstance(vote.get("horizons"), dict) else {}
        analysts_payload.append({
            "agent_id": idx,
            "name": name,
            "horizons": horizons,
            "weight": w,
        })

    result = calibrated_horizon_verdict(
        analysts_payload,
        horizon_key="medium",
        policy=policy,
        weights=med_weights if apply_validation_weights else None,
    )
    return {
        **result,
        "deciding_reason": result.get("why", ""),
    }


def _build_alpha_overlay_payloads(
    analyst_votes: Sequence[dict[str, Any]],
    *,
    apply_validation_weights: bool = True,
) -> tuple[list[dict[str, Any]], dict[Any, float]]:
    """Build deterministic specialist view dicts & weight map for the Institutional
    Alpha-Desk + Risk-Overlay engine (row-order invariant across specialist votes)."""
    ordered_votes = sorted(
        (v for v in (analyst_votes or []) if isinstance(v, dict)),
        key=lambda v: str(v.get("agent_name") or v.get("name") or ""),
    )
    payloads: list[dict[str, Any]] = []
    weights: dict[Any, float] = {}

    for idx, vote in enumerate(ordered_votes, start=1):
        name = str(vote.get("agent_name") or vote.get("name") or f"Specialist_{idx}").strip() or f"Specialist_{idx}"
        if vote.get("error"):
            payloads.append({
                "agent_id": idx,
                "agent_name": name,
                "name": name,
                "error": str(vote["error"]),
                "horizons": {},
                "weight": 1.0,
                "veto_directional": bool(vote.get("veto_directional", False)),
            })
            weights[idx] = 1.0
            continue

        w = _safe_float(vote.get("weight"))
        if not apply_validation_weights:
            w = 1.0
        elif w is None or w <= 0.0:
            w = 1.0
            v_st = str(vote.get("validation_status") or "").upper()
            q_st = str(vote.get("quality_status") or "").upper()
            if "FAIL" in v_st or "WARN" in v_st:
                w *= 0.5
            if q_st == "FAILED":
                w *= 0.5
        weights[idx] = w

        vote_dir = _to_analyst_signal(vote.get("direction") or vote.get("signal"))
        conv = _clean_conviction(vote.get("conviction"))
        if conv is None:
            conv = 3 if vote_dir in {"BULLISH", "BEARISH", "NEUTRAL"} else 1

        prob = None if (vote_dir is None or is_abstain(vote_dir)) else _clean_prob(vote.get("probability_up"))
        exp = None if (vote_dir is None or is_abstain(vote_dir)) else _safe_float(vote.get("expected_move_pct"))
        horizons = vote.get("horizons") if isinstance(vote.get("horizons"), dict) else {}

        payloads.append({
            "agent_id": idx,
            "agent_name": name,
            "name": name,
            "signal": vote_dir or "NO_EDGE",
            "direction": vote_dir or "NO_EDGE",
            "conviction": conv,
            "probability_up": prob,
            "expected_move_pct": exp,
            "weight": w,
            "horizons": horizons,
            "one_line": str(vote.get("one_line") or ""),
            "veto_directional": bool(vote.get("veto_directional", False)),
        })
    return payloads, weights


def alpha_overlay_rule_based_verdict(
    ticker: str,
    analyst_votes: Sequence[dict[str, Any]],
    generated_at: str,
    *,
    apply_validation_weights: bool = True,
    policy: AlphaRiskOverlayPolicy | None = None,
    vix_level: float | None = None,
    cost_bps: float | None = None,
) -> ChiefVerdictResponse:
    """Institutional Alpha-Desk + Risk-Overlay 5d primary House verdict delegating
    directly to ``app.services.chief_strategist.alpha_risk_overlay_verdict``."""
    payloads, weights = _build_alpha_overlay_payloads(
        analyst_votes, apply_validation_weights=apply_validation_weights
    )
    eff_cost = _safe_float(cost_bps)
    if eff_cost is None:
        eff_cost = round_trip_cost_bps(market_of(ticker))
    return alpha_risk_overlay_verdict(
        ticker,
        payloads,
        generated_at=generated_at,
        policy=policy or DEFAULT_ALPHA_RISK_OVERLAY_POLICY,
        weights=weights if apply_validation_weights else None,
        vix_level=_safe_float(vix_level),
        round_trip_cost_bps=eff_cost,
    )


def alpha_overlay_medium_horizon_verdict(
    ticker: str,
    analyst_votes: Sequence[dict[str, Any]],
    generated_at: str,
    *,
    apply_validation_weights: bool = True,
    policy: AlphaRiskOverlayPolicy | None = None,
    vix_level: float | None = None,
    cost_bps: float | None = None,
) -> dict[str, Any]:
    """Institutional Alpha-Desk + Risk-Overlay 20d medium-horizon House verdict
    delegating directly to ``app.services.chief_strategist.alpha_risk_overlay_horizon_verdict``."""
    payloads, weights = _build_alpha_overlay_payloads(
        analyst_votes, apply_validation_weights=apply_validation_weights
    )
    eff_cost = _safe_float(cost_bps)
    if eff_cost is None:
        eff_cost = round_trip_cost_bps(market_of(ticker))
    return alpha_risk_overlay_horizon_verdict(
        ticker,
        payloads,
        horizon_key="medium",
        generated_at=generated_at,
        policy=policy or DEFAULT_ALPHA_RISK_OVERLAY_POLICY,
        weights=weights if apply_validation_weights else None,
        vix_level=_safe_float(vix_level),
        round_trip_cost_bps=eff_cost,
    )


def _summarize_overlay_gates(cells: Sequence[dict[str, Any]]) -> dict[str, Any] | None:
    """Summarize Alpha-Desk + Risk-Overlay gate decisions across 5d & 20d cells.

    Returns ``None`` when no cell carries ``overlay_metadata`` so non-overlay
    cohorts remain 100% schema-identical to Wave 3.
    """
    norm = sorted(
        (_normalize_cell(c) for c in cells),
        key=lambda r: (r["cutoff"], r["ticker"], r["cell_id"]),
    )

    def _collect(hkey: str) -> dict[str, Any] | None:
        metas: list[tuple[dict[str, Any], str | None]] = []
        for c in norm:
            if hkey == "5d":
                hv = c.get("house_verdict")
                meta = hv.get("overlay_metadata") if isinstance(hv, dict) else None
                act = c.get("predicted_direction")
            else:
                hh = c.get("house_horizons")
                med = hh.get("medium") if isinstance(hh, dict) else None
                meta = med.get("overlay_metadata") if isinstance(med, dict) else None
                act = c.get("predicted_direction_20d")
            if isinstance(meta, dict):
                metas.append((meta, act))
        if not metas:
            return None

        passed = 0
        gated = 0
        reason_counts: dict[str, int] = {}
        action_counts: dict[str, int] = {}
        vix_values: list[float] = []
        high_vix_cells = 0
        cost_bps_counts: dict[str, int] = {}

        for meta, act in metas:
            act_lbl = str(act or "UNPARSED")
            action_counts[act_lbl] = action_counts.get(act_lbl, 0) + 1
            if meta.get("gating_passed"):
                passed += 1
            else:
                gated += 1
                reason = str(meta.get("risk_gate_reason") or "unspecified_gate")
                reason_counts[reason] = reason_counts.get(reason, 0) + 1
            vx = _safe_float(meta.get("vix_level"))
            if vx is not None:
                vix_values.append(vx)
                if vx >= VIX_HIGH_THRESHOLD:
                    high_vix_cells += 1
            cb = _safe_float(meta.get("round_trip_cost_bps"))
            if cb is not None:
                ckey = f"{cb:.0f}_bps"
                cost_bps_counts[ckey] = cost_bps_counts.get(ckey, 0) + 1

        n_eval = len(metas)
        return {
            "total_cells": len(norm),
            "evaluated_cells": n_eval,
            "passed_count": passed,
            "gated_count": gated,
            "pass_rate": _safe_round(passed / n_eval, 4) if n_eval else None,
            "gate_rate": _safe_round(gated / n_eval, 4) if n_eval else None,
            "action_counts": {k: action_counts[k] for k in sorted(action_counts)},
            "gate_reason_counts": {k: reason_counts[k] for k in sorted(reason_counts)},
            "vix_non_null_cells": len(vix_values),
            "high_vix_cells": high_vix_cells,
            "vix_min": _safe_round(min(vix_values), 4) if vix_values else None,
            "vix_max": _safe_round(max(vix_values), 4) if vix_values else None,
            "cost_bps_counts": {k: cost_bps_counts[k] for k in sorted(cost_bps_counts)},
        }

    s5 = _collect("5d")
    s20 = _collect("20d")
    if s5 is None and s20 is None:
        return None
    return {
        "5d": s5,
        "20d": s20,
    }


def reapply_verdict_policy(
    cells: Sequence[dict[str, Any]],
    *,
    policy: str = "quorum",
    apply_validation_weights: bool = True,
    min_active_quorum: int = QUORUM_MIN_ACTIVE_SPECIALISTS,
    min_avg_conviction: float = QUORUM_MIN_AVG_CONVICTION,
    max_opposition_ratio: float = QUORUM_MAX_OPPOSITION_RATIO,
    overlay_policy: AlphaRiskOverlayPolicy | None = None,
) -> list[dict[str, Any]]:
    """Re-synthesize House verdicts (5d & 20d) on full-desk cells under ``baseline``,
    ``quorum``, or ``alpha_risk_overlay`` verdict policy using recorded ``analyst_votes``."""
    pol = str(policy or DEFAULT_VERDICT_POLICY).strip().lower()
    if pol not in {"baseline", "quorum", "alpha_risk_overlay"}:
        raise ValueError(
            f"Unsupported verdict policy {policy!r}: expected 'baseline', 'quorum', or 'alpha_risk_overlay'"
        )

    out: list[dict[str, Any]] = []
    for raw in cells:
        c = _normalize_cell(raw)
        votes = c.get("analyst_votes") or []
        if c["error"] or not votes:
            out.append(c)
            continue

        parsed_votes = [v for v in votes if isinstance(v, dict) and _clean_direction(v.get("direction")) is not None]
        if not parsed_votes:
            out.append(c)
            continue

        views: list[ChiefVerdictAnalystView] = []
        weights: dict[Any, float] = {}
        horizon_inputs: list[dict[str, Any]] = []
        short_probs: list[tuple[float, float]] = []
        short_exps: list[tuple[float, float]] = []
        med_probs: list[tuple[float, float]] = []
        med_exps: list[tuple[float, float]] = []

        for idx, v in enumerate(votes, start=1):
            if not isinstance(v, dict) or v.get("error"):
                continue
            d = _to_analyst_signal(v.get("direction"))
            conv = _clean_conviction(v.get("conviction")) or (3 if d is not None else None)
            w = _safe_float(v.get("weight"))
            if not apply_validation_weights:
                w = 1.0
            elif w is None or w <= 0:
                w = 1.0
                v_st = str(v.get("validation_status") or "").upper()
                q_st = str(v.get("quality_status") or "").upper()
                if "FAIL" in v_st or "WARN" in v_st:
                    w *= 0.5
                if q_st == "FAILED":
                    w *= 0.5
            weights[idx] = w
            sp = _clean_prob(v.get("probability_up"))
            if sp is not None:
                short_probs.append((sp, w))
            se = _safe_float(v.get("expected_move_pct"))
            if se is not None:
                short_exps.append((se, w))
            if d in {"BULLISH", "BEARISH", "NEUTRAL"} and conv is not None:
                views.append(
                    ChiefVerdictAnalystView(
                        agent_id=idx,
                        agent_name=str(v.get("agent_name") or f"Specialist_{idx}"),
                        signal=d,  # type: ignore[arg-type]
                        conviction=conv,
                        one_line="",
                    )
                )
            h_dict = v.get("horizons") if isinstance(v.get("horizons"), dict) else {}
            horizon_inputs.append({
                "name": str(v.get("agent_name") or f"Specialist_{idx}"),
                "horizons": h_dict,
                "hit_rate": None,
                "hit_rates": {},
            })
            med_block = h_dict.get("medium") if isinstance(h_dict, dict) else None
            if isinstance(med_block, dict):
                mp = _clean_prob(med_block.get("probability_up"))
                if mp is not None:
                    med_probs.append((mp, w))
                me = _safe_float(med_block.get("expected_move_pct"))
                if me is not None:
                    med_exps.append((me, w))

        gen_ts = f"{c['cutoff']}T00:00:00+00:00"
        house_horizons = combine_horizon_stances(horizon_inputs)
        overlay_meta_5d: dict[str, Any] | None = None

        if pol == "alpha_risk_overlay":
            vix_lvl = _extract_vix_level(raw if isinstance(raw, dict) else c)
            if vix_lvl is None:
                vix_lvl = _extract_vix_level(c)
            eff_cost_bps = round_trip_cost_bps(c["market"] or market_of(c["ticker"]))
            verdict = alpha_overlay_rule_based_verdict(
                c["ticker"],
                votes,
                gen_ts,
                apply_validation_weights=apply_validation_weights,
                policy=overlay_policy,
                vix_level=vix_lvl,
                cost_bps=eff_cost_bps,
            )
            overlay_meta_5d = getattr(verdict, "overlay_metadata", None)
            med_house = alpha_overlay_medium_horizon_verdict(
                c["ticker"],
                votes,
                gen_ts,
                apply_validation_weights=apply_validation_weights,
                policy=overlay_policy,
                vix_level=vix_lvl,
                cost_bps=eff_cost_bps,
            )
            house_horizons["medium"] = {
                **(house_horizons.get("medium") or {}),
                **med_house,
            }
            dir_20d = _clean_direction(med_house.get("action") or med_house.get("stance"))
            conv_20d = _clean_conviction(med_house.get("conviction"))
            if dir_20d == "NO_EDGE":
                prob_20d = None
                exp_20d = None
                house_horizons["medium"]["probability_up"] = None
                house_horizons["medium"]["expected_move_pct"] = None
                house_horizons["medium"].pop("expected_move", None)
            else:
                prob_20d = med_house.get("probability_up")
                exp_20d = med_house.get("expected_move_pct")
            synth_tag = "alpha_risk_overlay"
        elif pol == "quorum":
            verdict = quorum_rule_based_verdict(
                c["ticker"],
                views,
                gen_ts,
                weights=weights if apply_validation_weights else None,
                total_specialists=len(votes),
                min_active_quorum=min_active_quorum,
                min_avg_conviction=min_avg_conviction,
                max_opposition_ratio=max_opposition_ratio,
            )
            med_house = quorum_medium_horizon_verdict(
                c["ticker"],
                votes,
                gen_ts,
                apply_validation_weights=apply_validation_weights,
                min_active_quorum=min_active_quorum,
                min_avg_conviction=min_avg_conviction,
                max_opposition_ratio=max_opposition_ratio,
            )
            house_horizons["medium"] = {
                **(house_horizons.get("medium") or {}),
                **med_house,
            }
            dir_20d = med_house["action"]
            conv_20d = med_house["conviction"]
            prob_20d = med_house["probability_up"]
            exp_20d = med_house["expected_move_pct"]
            synth_tag = "quorum_rule_based"
        else:
            verdict = _rule_based_verdict(
                c["ticker"],
                views,
                generated_at=gen_ts,
                weights=weights if apply_validation_weights else None,
            )
            med_block = house_horizons.get("medium") or {}
            dir_20d = _clean_direction(med_block.get("stance"))
            conv_20d = _clean_conviction(med_block.get("conviction"))
            prob_20d = (
                round(sum(x * w for x, w in med_probs) / sum(w for _, w in med_probs), 4)
                if med_probs and sum(w for _, w in med_probs) > 0
                else c["probability_up_20d"]
            )
            exp_20d = (
                round(sum(x * w for x, w in med_exps) / sum(w for _, w in med_exps), 4)
                if med_exps and sum(w for _, w in med_exps) > 0
                else c["expected_move_pct_20d"]
            )
            if prob_20d is not None:
                med_block["probability_up"] = prob_20d
            if exp_20d is not None:
                med_block["expected_move_pct"] = exp_20d
            house_horizons["medium"] = med_block
            synth_tag = "rule_based"

        house_action = _normalize_action(verdict.action)
        if pol == "alpha_risk_overlay":
            if house_action == "NO_EDGE":
                house_prob: float | None = None
                house_exp: float | None = None
            else:
                house_prob = getattr(verdict, "probability_up", None)
                house_exp = getattr(verdict, "expected_move_pct", None)
        elif pol == "quorum" and house_action == "NO_EDGE":
            house_prob = None
            house_exp = None
        else:
            house_prob = (
                round(sum(x * w for x, w in short_probs) / sum(w for _, w in short_probs), 4)
                if short_probs and sum(w for _, w in short_probs) > 0
                else c["probability_up"]
            )
            house_exp = (
                round(sum(x * w for x, w in short_exps) / sum(w for _, w in short_exps), 4)
                if short_exps and sum(w for _, w in short_exps) > 0
                else c["expected_move_pct"]
            )

        house_verdict_dict: dict[str, Any] = {
            "action": house_action,
            "conviction": int(verdict.conviction),
            "agreement": verdict.agreement,
            "deciding_reason": verdict.deciding_reason,
            "summary": verdict.summary,
            "synthesizer": synth_tag,
            "short_horizon_stance": (house_horizons.get("short") or {}).get("stance"),
            "medium_horizon_stance": (house_horizons.get("medium") or {}).get("stance"),
        }
        if overlay_meta_5d is not None:
            house_verdict_dict["overlay_metadata"] = overlay_meta_5d

        rebuilt = _normalize_cell({
            **c,
            "predicted_direction": house_action,
            "conviction": int(verdict.conviction),
            "probability_up": house_prob,
            "expected_move_pct": house_exp,
            "predicted_direction_20d": dir_20d,
            "conviction_20d": conv_20d,
            "probability_up_20d": prob_20d,
            "expected_move_pct_20d": exp_20d,
            "house_verdict": house_verdict_dict,
            "house_horizons": house_horizons,
        })
        out.append(rebuilt)
    return out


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

    itt_5d = compute_itt_and_abstention(norm)
    boot_5d = compute_bootstrap_metrics(
        norm, n_resamples=n_resamples, block_length=block_length, seed=seed
    )
    ic_5d = compute_rank_ic(norm)
    cal_5d = compute_calibration(norm)
    cm_5d = compute_conviction_monotonicity(norm)
    pf_5d = compute_portfolio_metrics(norm)
    fric_5d = compute_friction_sensitivity(norm)
    regimes = compute_regime_breakdowns(norm)
    horizons = compute_multi_horizon_summary(
        norm,
        n_resamples=n_resamples,
        block_length=block_length,
        seed=seed,
        primary_5d_cache={
            "itt": itt_5d,
            "bootstrap": boot_5d,
            "rank_ic": ic_5d,
            "calibration": cal_5d,
            "conviction_monotonicity": cm_5d,
            "portfolio": pf_5d,
            "friction_sensitivity": fric_5d,
        },
    )

    summary_out: dict[str, Any] = {
        "label": label,
        "itt": itt_5d,
        "bootstrap": boot_5d,
        "rank_ic": ic_5d,
        "calibration": cal_5d,
        "conviction_monotonicity": cm_5d,
        "portfolio": pf_5d,
        "friction_sensitivity": fric_5d,
        "regimes": regimes,
        "horizons": horizons,
        "validation_and_quality": _summarize_validation_and_quality(norm),
        "specialists": _summarize_specialists(norm),
        "by_market": by_market,
    }
    overlay_gates = _summarize_overlay_gates(norm)
    if overlay_gates is not None:
        summary_out["overlay_gates"] = overlay_gates
    return summary_out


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
            "actual_20d": base.get("actual_20d"),
            "predicted_direction_20d": "BUY" if base.get("actual_20d") is not None else None,
            "conviction_20d": 3 if base.get("actual_20d") is not None else None,
            "regime_meta": base.get("regime_meta"),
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
            "actual_20d": base.get("actual_20d"),
            "predicted_direction_20d": direction if base.get("actual_20d") is not None else None,
            "conviction_20d": (3 if direction in {"BUY", "SELL"} else 1) if base.get("actual_20d") is not None else None,
            "expected_move_pct_20d": prior_1w if base.get("actual_20d") is not None else None,
            "regime_meta": base.get("regime_meta"),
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

    overlay_pairs_to_run = (
        ("alpha_overlay_vs_baseline", "unblinded_full_desk_alpha_overlay", "unblinded_full_desk", "Alpha-Risk-Overlay (Unblinded)", "Full-Desk Baseline (Unblinded)"),
        ("alpha_overlay_vs_quorum", "unblinded_full_desk_alpha_overlay", "unblinded_full_desk_quorum", "Alpha-Risk-Overlay (Unblinded)", "Calibrated Quorum (Unblinded)"),
        ("alpha_overlay_vs_single_llm", "unblinded_full_desk_alpha_overlay", "unblinded_single_llm", "Alpha-Risk-Overlay (Unblinded)", "Single-LLM (Unblinded)"),
        ("alpha_overlay_vs_always_bullish", "unblinded_full_desk_alpha_overlay", "always_bullish", "Alpha-Risk-Overlay (Unblinded)", "Always-Bullish"),
        ("alpha_overlay_vs_prior_1w_momentum", "unblinded_full_desk_alpha_overlay", "prior_1w_momentum", "Alpha-Risk-Overlay (Unblinded)", "Prior-1W Momentum"),
        ("blinded_alpha_overlay_vs_blinded_single_llm", "blinded_full_desk_alpha_overlay", "blinded_single_llm", "Alpha-Risk-Overlay (Blinded)", "Single-LLM (Blinded)"),
    )
    for idx, (name, ka, kb, la, lb) in enumerate(overlay_pairs_to_run):
        if ka in norm_cohorts and kb in norm_cohorts:
            ablations[name] = compare_paired_cohorts(
                norm_cohorts[ka],
                norm_cohorts[kb],
                label_a=la,
                label_b=lb,
                n_resamples=n_resamples,
                block_length=block_length,
                seed=seed + 300 + idx * 10,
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

    if "unblinded_full_desk_alpha_overlay" in norm_cohorts and "blinded_full_desk_alpha_overlay" in norm_cohorts:
        ov_diff = compare_paired_cohorts(
            norm_cohorts["unblinded_full_desk_alpha_overlay"],
            norm_cohorts["blinded_full_desk_alpha_overlay"],
            label_a="Alpha-Risk-Overlay (Unblinded)",
            label_b="Alpha-Risk-Overlay (Blinded)",
            n_resamples=n_resamples,
            block_length=block_length,
            seed=seed + 400,
        )
        ov_diff["memorization_assessment"] = _memorization_verdict(ov_diff)
        blinding_diff["full_desk_alpha_overlay_unblinded_vs_blinded"] = ov_diff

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
    if "unblind" in track or "1b" in track:
        return False
    if "1a" in track or "blind" in track or "anon" in track:
        return True
    if gt_rec:
        for key in ("anonymized", "anonymize", "blinded"):
            if key in gt_rec and gt_rec[key] is not None:
                return bool(gt_rec[key])
        gt_track = str(gt_rec.get("track") or "").strip().lower()
        if "unblind" in gt_track or "1b" in gt_track:
            return False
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
    *,
    filing_excerpts: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Parse structured call (JSON block -> ``extract_structured_call`` -> explicit
    ``Signal:``/``Action:``/``Verdict:`` header line; NEVER bare prose words) and
    run deterministic ``validate_numbers`` + ``check_output_quality``."""
    json_signal = _extract_json_signal(raw_text)
    raw_json_obj = _extract_raw_json_dict(raw_text)
    veto_directional = bool(raw_json_obj.get("veto_directional") is True) if isinstance(raw_json_obj, dict) else False
    structured = extract_structured_call(raw_text)
    base_horizons = structured.get("horizons") or extract_horizons(raw_text)
    horizons = _merge_horizon_metadata(raw_text, base_horizons)
    direction = _clean_direction(
        json_signal
        or structured.get("signal")
        or _extract_labeled_header_signal(raw_text)
    )
    conviction = _clean_conviction(structured.get("conviction"))
    prob_up = _clean_prob(structured.get("probability_up"))
    exp_move = _safe_float(structured.get("expected_move_pct"))

    if prices or technicals:
        if filing_excerpts:
            val_res = validate_numbers(raw_text, prices, technicals, filing_excerpts=filing_excerpts)
        else:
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
        "veto_directional": veto_directional,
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
    verdict_policy: str = DEFAULT_VERDICT_POLICY,
) -> dict[str, Any]:
    company = str(gt_rec.get("company") or _resolve_company_name(ticker))
    sector = str(gt_rec.get("sector") or "")
    actual = _cell_actual(gt_rec)
    actual_20d = _cell_actual_20d(gt_rec)
    vix_val = _extract_vix_level({}, gt_rec)
    regime_meta = {
        "vix": _safe_round(vix_val, 4),
        "vix_regime": _vix_regime_label(vix_val),
        "has_fundamentals": _has_pit_fundamentals({}, gt_rec),
    }
    prices, technicals, spot_price = _pit_prices_and_technicals(
        gt_rec, anonymize=anonymize, ticker=ticker, company=company, cutoff=cutoff
    )
    raw_pit_snap = gt_rec.get("pit_snapshot_raw") if isinstance(gt_rec.get("pit_snapshot_raw"), dict) else {}
    raw_excerpts = None if anonymize else raw_pit_snap.get("filing_excerpts")
    filing_excerpts = raw_excerpts if (isinstance(raw_excerpts, list) and raw_excerpts) else None

    analyst_votes: list[dict[str, Any]] = []
    analyst_views: list[ChiefVerdictAnalystView] = []
    weights: dict[Any, float] = {}
    horizon_inputs: list[dict[str, Any]] = []
    probs: list[tuple[float, float]] = []
    exps: list[tuple[float, float]] = []
    med_probs: list[tuple[float, float]] = []
    med_exps: list[tuple[float, float]] = []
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
        parsed = _grade_single_text(
            raw_text, prices, technicals, spot_price, filing_excerpts=filing_excerpts
        )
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

        med_block = (parsed["horizons"] or {}).get("medium")
        if isinstance(med_block, dict):
            mp = _clean_prob(med_block.get("probability_up"))
            if mp is not None:
                med_probs.append((mp, weight))
            me = _safe_float(med_block.get("expected_move_pct"))
            if me is not None:
                med_exps.append((me, weight))

        one_line = (parsed["catalyst"] or raw_text[:280]).strip()
        vote_hit = (
            grade_prediction(vote_dir, actual)
            if vote_dir and actual["change_pct"] is not None
            else None
        )
        vote_record: dict[str, Any] = {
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
        }
        if parsed.get("veto_directional"):
            vote_record["veto_directional"] = True
        analyst_votes.append(vote_record)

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
            "actual_20d": actual_20d,
            "regime_meta": regime_meta,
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
            "actual_20d": actual_20d,
            "regime_meta": regime_meta,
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
            "actual_20d": actual_20d,
            "regime_meta": regime_meta,
            "validation_status": agg_val,
            "validation_discrepancies": total_disc,
            "validation_hard_discrepancies": total_hard_disc,
            "quality_status": agg_qual,
            "quality_issues": sorted(set(all_qual_issues)),
            "analyst_votes": analyst_votes,
            "house_verdict": None,
            "house_horizons": house_horizons,
        })

    gen_ts = f"{cutoff}T00:00:00+00:00"
    norm_policy = str(verdict_policy or DEFAULT_VERDICT_POLICY).strip().lower()
    use_alpha_overlay = norm_policy == "alpha_risk_overlay"
    use_quorum = norm_policy == "quorum"
    overlay_meta_5d: dict[str, Any] | None = None

    if use_alpha_overlay:
        cell_cost_bps = round_trip_cost_bps(market_of(ticker))
        eff_vix = regime_meta["vix"]
        rule_verdict = alpha_overlay_rule_based_verdict(
            ticker,
            analyst_votes,
            gen_ts,
            apply_validation_weights=apply_validation_weights,
            vix_level=eff_vix,
            cost_bps=cell_cost_bps,
        )
        overlay_meta_5d = getattr(rule_verdict, "overlay_metadata", None)
        med_ov = alpha_overlay_medium_horizon_verdict(
            ticker,
            analyst_votes,
            gen_ts,
            apply_validation_weights=apply_validation_weights,
            vix_level=eff_vix,
            cost_bps=cell_cost_bps,
        )
        house_horizons["medium"] = {
            **(house_horizons.get("medium") or {}),
            **med_ov,
        }
        dir_20d = _clean_direction(med_ov.get("action") or med_ov.get("stance"))
        conv_20d = _clean_conviction(med_ov.get("conviction"))
        if dir_20d == "NO_EDGE":
            prob_20d = None
            exp_20d = None
            house_horizons["medium"]["probability_up"] = None
            house_horizons["medium"]["expected_move_pct"] = None
            house_horizons["medium"].pop("expected_move", None)
        else:
            prob_20d = med_ov.get("probability_up")
            exp_20d = med_ov.get("expected_move_pct")
        synth_tag = "alpha_risk_overlay"
    elif use_quorum:
        rule_verdict = quorum_rule_based_verdict(
            ticker,
            analyst_views,
            generated_at=gen_ts,
            weights=weights if apply_validation_weights else None,
            total_specialists=len(ordered_specs),
        )
        med_quorum = quorum_medium_horizon_verdict(
            ticker,
            analyst_votes,
            generated_at=gen_ts,
            apply_validation_weights=apply_validation_weights,
        )
        house_horizons["medium"] = {
            **(house_horizons.get("medium") or {}),
            **med_quorum,
        }
        dir_20d = med_quorum["action"]
        conv_20d = med_quorum["conviction"]
        prob_20d = med_quorum["probability_up"]
        exp_20d = med_quorum["expected_move_pct"]
        synth_tag = "quorum_rule_based"
    else:
        rule_verdict = _rule_based_verdict(
            ticker,
            analyst_views,
            generated_at=gen_ts,
            weights=weights if apply_validation_weights else None,
        )
        med_house = dict(house_horizons.get("medium") or {})
        dir_20d = _clean_direction(med_house.get("stance"))
        conv_20d = _clean_conviction(med_house.get("conviction"))
        prob_20d = (
            round(sum(v * w for v, w in med_probs) / sum(w for _, w in med_probs), 4)
            if med_probs and sum(w for _, w in med_probs) > 0
            else None
        )
        exp_20d = (
            round(sum(v * w for v, w in med_exps) / sum(w for _, w in med_exps), 4)
            if med_exps and sum(w for _, w in med_exps) > 0
            else None
        )
        if prob_20d is not None:
            med_house["probability_up"] = prob_20d
        if exp_20d is not None:
            med_house["expected_move_pct"] = exp_20d
        house_horizons["medium"] = med_house
        synth_tag = "rule_based"

    house_action = _normalize_action(rule_verdict.action)
    if use_alpha_overlay:
        if house_action == "NO_EDGE":
            house_prob: float | None = None
            house_exp: float | None = None
        else:
            house_prob = getattr(rule_verdict, "probability_up", None)
            house_exp = getattr(rule_verdict, "expected_move_pct", None)
    else:
        house_prob = None
        if probs:
            wsum = sum(w for _, w in probs)
            house_prob = round(sum(v * w for v, w in probs) / wsum, 4) if wsum > 0 else None
        house_exp = None
        if exps:
            wsum = sum(w for _, w in exps)
            house_exp = round(sum(v * w for v, w in exps) / wsum, 4) if wsum > 0 else None
        if use_quorum and house_action == "NO_EDGE":
            house_prob = None
            house_exp = None

    house_verdict_dict: dict[str, Any] = {
        "action": house_action,
        "conviction": rule_verdict.conviction,
        "agreement": rule_verdict.agreement,
        "deciding_reason": rule_verdict.deciding_reason,
        "summary": rule_verdict.summary,
        "synthesizer": synth_tag,
        "short_horizon_stance": (house_horizons.get("short") or {}).get("stance"),
        "medium_horizon_stance": (house_horizons.get("medium") or {}).get("stance"),
    }
    if overlay_meta_5d is not None:
        house_verdict_dict["overlay_metadata"] = overlay_meta_5d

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
        "actual_20d": actual_20d,
        "predicted_direction_20d": dir_20d,
        "conviction_20d": conv_20d,
        "probability_up_20d": prob_20d,
        "expected_move_pct_20d": exp_20d,
        "regime_meta": regime_meta,
        "validation_status": agg_val,
        "validation_discrepancies": total_disc,
        "validation_hard_discrepancies": total_hard_disc,
        "quality_status": agg_qual,
        "quality_issues": sorted(set(all_qual_issues)),
        "analyst_votes": analyst_votes,
        "house_verdict": house_verdict_dict,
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
    actual_20d = _cell_actual_20d(gt_rec)
    vix_val = _extract_vix_level({}, gt_rec)
    regime_meta = {
        "vix": _safe_round(vix_val, 4),
        "vix_regime": _vix_regime_label(vix_val),
        "has_fundamentals": _has_pit_fundamentals({}, gt_rec),
    }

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
            "actual_20d": actual_20d,
            "regime_meta": regime_meta,
        })

    prices, technicals, spot_price = _pit_prices_and_technicals(
        gt_rec, anonymize=anonymize, ticker=ticker, company=company, cutoff=cutoff
    )
    raw_pit_snap = gt_rec.get("pit_snapshot_raw") if isinstance(gt_rec.get("pit_snapshot_raw"), dict) else {}
    raw_excerpts = None if anonymize else raw_pit_snap.get("filing_excerpts")
    filing_excerpts = raw_excerpts if (isinstance(raw_excerpts, list) and raw_excerpts) else None
    raw_text = _extract_response_text(entry)
    parsed = _grade_single_text(
        raw_text, prices, technicals, spot_price, filing_excerpts=filing_excerpts
    )
    med_h = (parsed.get("horizons") or {}).get("medium") or {}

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
        "actual_20d": actual_20d,
        "predicted_direction_20d": _clean_direction(med_h.get("stance")),
        "conviction_20d": _clean_conviction(med_h.get("conviction")),
        "probability_up_20d": _clean_prob(med_h.get("probability_up")),
        "expected_move_pct_20d": _safe_float(med_h.get("expected_move_pct")),
        "house_horizons": parsed.get("horizons") or None,
        "regime_meta": regime_meta,
        "validation_status": parsed["validation_status"],
        "validation_discrepancies": parsed["validation_discrepancies"],
        "validation_hard_discrepancies": parsed["validation_hard_discrepancies"],
        "quality_status": parsed["quality_status"],
        "quality_issues": parsed["quality_issues"],
    })


def _compute_verdict_policy_ablation(
    desk_cells: Sequence[dict[str, Any]],
    *,
    track_label: str,
    active_policy: str,
    apply_validation_weights: bool,
    n_resamples: int,
    block_length: int,
    seed: int,
    alpha_overlay_cells: Sequence[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Compare baseline ``_rule_based_verdict`` vs calibrated ``quorum_rule_based_verdict``
    (and optional Institutional ``alpha_risk_overlay``) on identical full-desk cells."""
    if active_policy == "quorum":
        quorum_cells = list(desk_cells)
        baseline_cells = reapply_verdict_policy(
            desk_cells, policy="baseline", apply_validation_weights=apply_validation_weights
        )
    else:
        baseline_cells = list(desk_cells)
        quorum_cells = reapply_verdict_policy(
            desk_cells, policy="quorum", apply_validation_weights=apply_validation_weights
        )

    def _side_summary(cells_seq: Sequence[dict[str, Any]]) -> dict[str, Any]:
        itt = compute_itt_and_abstention(cells_seq)
        pf = compute_portfolio_metrics(cells_seq)
        fric = compute_friction_sensitivity(cells_seq)
        mh = compute_multi_horizon_summary(
            cells_seq, n_resamples=n_resamples, block_length=block_length, seed=seed + 25
        )
        return {
            "itt": itt,
            "portfolio": {
                "periods": pf["periods"],
                "long_only": _compact_portfolio_slice(pf["long_only"]),
                "long_short": _compact_portfolio_slice(pf["long_short"]),
            },
            "friction_2x": {
                "avg_net_excess_return_pct": fric["stressed_2x"]["avg_net_excess_return_pct"],
                "long_only_compounded_pct": fric["stressed_2x"]["long_only"]["compounded_return_pct"],
                "long_short_compounded_pct": fric["stressed_2x"]["long_short"]["compounded_return_pct"],
            },
            "horizon_20d": {
                "available": mh["20d"]["available"],
                "directional_graded": mh["20d"]["itt"]["directional_graded"],
                "directional_hit_rate": mh["20d"]["itt"]["directional_hit_rate"],
                "avg_net_excess_return_pct": mh["20d"]["itt"]["avg_net_excess_return_pct"],
                "long_only_compounded_pct": mh["20d"]["portfolio"]["long_only"]["compounded_return_pct"],
                "long_short_compounded_pct": mh["20d"]["portfolio"]["long_short"]["compounded_return_pct"],
            },
        }

    base_sum = _side_summary(baseline_cells)
    quor_sum = _side_summary(quorum_cells)
    paired = compare_paired_cohorts(
        quorum_cells,
        baseline_cells,
        label_a=f"{track_label} (Quorum)",
        label_b=f"{track_label} (Baseline)",
        n_resamples=n_resamples,
        block_length=block_length,
        seed=seed,
    )
    out: dict[str, Any] = {
        "track": track_label,
        "baseline": base_sum,
        "quorum": quor_sum,
        "delta_quorum_minus_baseline": {
            "abstain_rate_delta": _safe_diff(
                quor_sum["itt"]["abstain_rate"], base_sum["itt"]["abstain_rate"]
            ),
            "active_coverage_delta": _safe_diff(
                quor_sum["itt"]["active_coverage"], base_sum["itt"]["active_coverage"]
            ),
            "directional_hit_rate_delta": _safe_diff(
                quor_sum["itt"]["directional_hit_rate"], base_sum["itt"]["directional_hit_rate"]
            ),
            "avg_net_excess_delta_pct": _safe_diff(
                quor_sum["itt"]["avg_net_excess_return_pct"],
                base_sum["itt"]["avg_net_excess_return_pct"],
            ),
            "lo_compounded_delta_pct": _safe_diff(
                quor_sum["portfolio"]["long_only"]["compounded_return_pct"],
                base_sum["portfolio"]["long_only"]["compounded_return_pct"],
            ),
            "ls_compounded_delta_pct": _safe_diff(
                quor_sum["portfolio"]["long_short"]["compounded_return_pct"],
                base_sum["portfolio"]["long_short"]["compounded_return_pct"],
            ),
            "ls_max_drawdown_delta_pct": _safe_diff(
                quor_sum["portfolio"]["long_short"]["max_drawdown_pct"],
                base_sum["portfolio"]["long_short"]["max_drawdown_pct"],
                digits=2,
            ),
        },
        "paired_quorum_vs_baseline": paired,
    }
    if alpha_overlay_cells is not None:
        ov_list = list(alpha_overlay_cells)
        ov_sum = _side_summary(ov_list)
        out["alpha_risk_overlay"] = ov_sum
        out["overlay_gates"] = _summarize_overlay_gates(ov_list)
        out["delta_alpha_overlay_minus_baseline"] = {
            "abstain_rate_delta": _safe_diff(
                ov_sum["itt"]["abstain_rate"], base_sum["itt"]["abstain_rate"]
            ),
            "active_coverage_delta": _safe_diff(
                ov_sum["itt"]["active_coverage"], base_sum["itt"]["active_coverage"]
            ),
            "directional_hit_rate_delta": _safe_diff(
                ov_sum["itt"]["directional_hit_rate"], base_sum["itt"]["directional_hit_rate"]
            ),
            "avg_net_excess_delta_pct": _safe_diff(
                ov_sum["itt"]["avg_net_excess_return_pct"],
                base_sum["itt"]["avg_net_excess_return_pct"],
            ),
            "lo_compounded_delta_pct": _safe_diff(
                ov_sum["portfolio"]["long_only"]["compounded_return_pct"],
                base_sum["portfolio"]["long_only"]["compounded_return_pct"],
            ),
            "ls_compounded_delta_pct": _safe_diff(
                ov_sum["portfolio"]["long_short"]["compounded_return_pct"],
                base_sum["portfolio"]["long_short"]["compounded_return_pct"],
            ),
            "ls_max_drawdown_delta_pct": _safe_diff(
                ov_sum["portfolio"]["long_short"]["max_drawdown_pct"],
                base_sum["portfolio"]["long_short"]["max_drawdown_pct"],
                digits=2,
            ),
        }
        out["paired_alpha_overlay_vs_baseline"] = compare_paired_cohorts(
            ov_list,
            baseline_cells,
            label_a=f"{track_label} (Alpha-Risk-Overlay)",
            label_b=f"{track_label} (Baseline)",
            n_resamples=n_resamples,
            block_length=block_length,
            seed=seed + 10,
        )
        out["paired_alpha_overlay_vs_quorum"] = compare_paired_cohorts(
            ov_list,
            quorum_cells,
            label_a=f"{track_label} (Alpha-Risk-Overlay)",
            label_b=f"{track_label} (Quorum)",
            n_resamples=n_resamples,
            block_length=block_length,
            seed=seed + 20,
        )
    return out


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
    verdict_policy: str = DEFAULT_VERDICT_POLICY,
) -> dict[str, Any]:
    """Deterministically grade raw LLM shard outputs against a segregated ground-truth
    JSON file, compute all institutional tables, and optionally write the Markdown report
    and raw JSON sidecar.

    Supports three raw shard layouts seamlessly:
      1. Flat per-prompt entries (one entry per specialist or ``single-llm`` prompt).
      2. Cell-grouped entries (``mode="full-desk"`` with ``specialists`` dict/list,
         ``mode="single-llm"`` with ``raw_response``).
      3. Combined cell entries containing both ``full_desk`` and ``single_llm`` blocks.

    ``verdict_policy`` selects how full-desk House verdicts are synthesized:
      - ``"baseline"`` (default): standard ``_rule_based_verdict`` (100% backward compatible),
        plus automatic baseline-vs-quorum sensitivity ablation in ``verdict_policy_ablation``.
      - ``"quorum"``: calibrated quorum-gated House verdicts as primary full-desk cohorts,
        plus automatic baseline-vs-quorum sensitivity ablation.
      - ``"both"``: includes both baseline cohorts AND ``*_full_desk_quorum`` cohorts.
    """
    policy = str(verdict_policy or DEFAULT_VERDICT_POLICY).strip().lower()
    if policy not in VALID_VERDICT_POLICIES:
        raise ValueError(
            f"Unsupported verdict_policy {verdict_policy!r}: expected one of {sorted(VALID_VERDICT_POLICIES)}"
        )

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
    include_quorum_cohort = policy in {"both", "all"}
    include_alpha_overlay_cohort = policy in {"alpha_risk_overlay", "all"}
    if include_quorum_cohort:
        graded_cohorts["unblinded_full_desk_quorum"] = []
        graded_cohorts["blinded_full_desk_quorum"] = []
    if include_alpha_overlay_cohort:
        graded_cohorts["unblinded_full_desk_alpha_overlay"] = []
        graded_cohorts["blinded_full_desk_alpha_overlay"] = []

    primary_desk_policy = "quorum" if policy == "quorum" else "baseline"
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
            verdict_policy=primary_desk_policy,
        )
        cohort_key = "blinded_full_desk" if anonymize else "unblinded_full_desk"
        graded_cohorts[cohort_key].append(graded)

        if include_quorum_cohort:
            graded_q = _grade_full_desk_group(
                ticker=ticker,
                cutoff=cutoff,
                anonymize=anonymize,
                model=model,
                specialist_entries=desk_groups[key],
                gt_rec=gt_rec,
                apply_validation_weights=apply_validation_weights,
                verdict_policy="quorum",
            )
            q_key = "blinded_full_desk_quorum" if anonymize else "unblinded_full_desk_quorum"
            graded_cohorts[q_key].append(graded_q)

        if include_alpha_overlay_cohort:
            graded_ov = _grade_full_desk_group(
                ticker=ticker,
                cutoff=cutoff,
                anonymize=anonymize,
                model=model,
                specialist_entries=desk_groups[key],
                gt_rec=gt_rec,
                apply_validation_weights=apply_validation_weights,
                verdict_policy="alpha_risk_overlay",
            )
            ov_key = "blinded_full_desk_alpha_overlay" if anonymize else "unblinded_full_desk_alpha_overlay"
            graded_cohorts[ov_key].append(graded_ov)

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

    desk_suffix = " [Quorum]" if policy == "quorum" else ""
    cohort_labels = {
        "unblinded_full_desk": f"Full-Desk (Track 1B Unblinded){desk_suffix}",
        "unblinded_single_llm": "Single-LLM (Track 1B Unblinded)",
        "blinded_full_desk": f"Full-Desk (Track 1A Blinded --anonymize){desk_suffix}",
        "blinded_single_llm": "Single-LLM (Track 1A Blinded --anonymize)",
        "always_bullish": "Always-Bullish Baseline",
        "prior_1w_momentum": "Prior-1W Momentum Baseline",
        "unblinded_full_desk_quorum": "Full-Desk (Track 1B Unblinded, Quorum-Gated)",
        "blinded_full_desk_quorum": "Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated)",
        "unblinded_full_desk_alpha_overlay": "Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay)",
        "blinded_full_desk_alpha_overlay": "Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay)",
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

    verdict_policy_ablation: dict[str, Any] = {}
    for idx, (track_key, ckey, ov_ckey, track_label) in enumerate((
        ("unblinded_full_desk", "unblinded_full_desk", "unblinded_full_desk_alpha_overlay", "Full-Desk (Track 1B Unblinded)"),
        ("blinded_full_desk", "blinded_full_desk", "blinded_full_desk_alpha_overlay", "Full-Desk (Track 1A Blinded)"),
    )):
        if graded_cohorts.get(ckey):
            verdict_policy_ablation[track_key] = _compute_verdict_policy_ablation(
                graded_cohorts[ckey],
                track_label=track_label,
                active_policy=primary_desk_policy,
                apply_validation_weights=apply_validation_weights,
                n_resamples=n_resamples,
                block_length=block_length,
                seed=seed + 2000 + idx * 50,
                alpha_overlay_cells=graded_cohorts.get(ov_ckey) if include_alpha_overlay_cohort else None,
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
            "verdict_policy": policy,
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
        "verdict_policy_ablation": verdict_policy_ablation,
        "graded_cells": {k: v for k, v in graded_cohorts.items() if v},
    }
    if include_alpha_overlay_cohort:
        ov_diag: dict[str, Any] = {}
        for ov_k in ("unblinded_full_desk_alpha_overlay", "blinded_full_desk_alpha_overlay"):
            ov_sum = cohort_summaries.get(ov_k)
            if isinstance(ov_sum, dict) and ov_sum.get("overlay_gates"):
                ov_diag[ov_k] = ov_sum["overlay_gates"]
        if ov_diag:
            result["overlay_gate_diagnostics"] = ov_diag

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

    # ── Section 10: Multi-Horizon Scorecard (5d Short vs 20d Medium) ──
    has_any_20d = any(
        ((cdata.get("horizons") or {}).get("has_20d_ground_truth"))
        for cdata in cohorts.values()
    )
    if has_any_20d:
        A("\n## 10. Multi-Horizon Scorecard (5d Short vs 20d Medium)\n")
        A(
            "| Cohort | Horizon | Dir. Graded | Dir. Hit Rate | Avg Net Excess | "
            "Boot Net Ex 95% CI | Pooled Rank IC | ICIR | Brier / BSS | L/O Comp (Sharpe) | L/S Comp (Sharpe) |"
        )
        A("|---|---|---|---|---|---|---|---|---|---|---|")
        for cdata in cohorts.values():
            mh = cdata.get("horizons") or {}
            for hkey, hlabel in (("5d", "5d Short"), ("20d", "20d Medium")):
                hd = mh.get(hkey)
                if not hd or not hd.get("available"):
                    continue
                hitt = hd["itt"]
                hic = hd["rank_ic"]
                hcal = hd["calibration"]
                hpf = hd["portfolio"]
                hboot = hd["bootstrap"]["net_excess_return_pct"]["date_clustered"]
                b_txt = (
                    f"{_fmt_num(hcal['brier_score'], digits=4)} / {_fmt_num(hcal['brier_skill_score'], signed=True, digits=3)}"
                    if hcal["brier_score"] is not None
                    else "n/a"
                )
                lo_txt = f"{_fmt_pp(hpf['long_only']['compounded_return_pct'])} ({_fmt_num(hpf['long_only']['annualized_sharpe'], signed=True, digits=2)})"
                ls_txt = f"{_fmt_pp(hpf['long_short']['compounded_return_pct'])} ({_fmt_num(hpf['long_short']['annualized_sharpe'], signed=True, digits=2)})"
                A(
                    f"| {cdata['label']} | {hlabel} | {hitt['directional_graded']} | "
                    f"{_fmt_pct(hitt['directional_hit_rate'])} | {_fmt_pp(hitt['avg_net_excess_return_pct'])} | "
                    f"{_fmt_ci(hboot, as_pp=True)} | {_fmt_num(hic['pooled_rank_ic'], signed=True, digits=4)} | "
                    f"{_fmt_num(hic['icir'], signed=True, digits=3)} | {b_txt} | {lo_txt} | {ls_txt} |"
                )

    # ── Section 11: Verdict Policy Sensitivity (Baseline vs Calibrated Quorum [vs Alpha-Risk-Overlay]) ──
    vpa = result.get("verdict_policy_ablation") or {}
    if vpa:
        has_ov_vpa = any("alpha_risk_overlay" in item for item in vpa.values())
        sec11_title = (
            "## 11. Verdict Policy Sensitivity (Baseline vs Calibrated Quorum vs Alpha-Risk-Overlay)"
            if has_ov_vpa
            else "## 11. Verdict Policy Sensitivity (Baseline vs Calibrated Quorum Gating)"
        )
        A(f"\n{sec11_title}\n")
        A(
            "| Track | Policy | NO_EDGE % | Active Cov | Dir. Graded | Dir. Hit Rate | "
            "Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Max DD |"
        )
        A("|---|---|---|---|---|---|---|---|---|---|---|")
        for item in vpa.values():
            pol_rows = [("baseline", "Baseline"), ("quorum", "Calibrated Quorum")]
            if "alpha_risk_overlay" in item:
                pol_rows.append(("alpha_risk_overlay", "Alpha-Risk-Overlay"))
            for pkey, plabel in pol_rows:
                ps = item[pkey]
                pitt = ps["itt"]
                ppf = ps["portfolio"]
                A(
                    f"| {item['track']} | {plabel} | {_fmt_pct(pitt['abstain_rate'])} | "
                    f"{_fmt_pct(pitt['active_coverage'])} | {pitt['directional_graded']} | "
                    f"{_fmt_pct(pitt['directional_hit_rate'])} | {_fmt_pp(pitt['avg_net_excess_return_pct'])} | "
                    f"{_fmt_pp(ps['friction_2x']['avg_net_excess_return_pct'])} | "
                    f"{_fmt_pp(ppf['long_only']['compounded_return_pct'])} ({_fmt_num(ppf['long_only']['annualized_sharpe'], signed=True, digits=2)}) | "
                    f"{_fmt_pp(ppf['long_short']['compounded_return_pct'])} ({_fmt_num(ppf['long_short']['annualized_sharpe'], signed=True, digits=2)}) | "
                    f"{_fmt_pp(ppf['long_short']['max_drawdown_pct'], signed=False)} |"
                )

    # ── Section 12: Regime-Stratified Breakdown & Conviction Threshold Frontier ──
    has_regimes = any(cdata.get("regimes") for cdata in cohorts.values())
    if has_regimes:
        A("\n## 12. Regime-Stratified Breakdown & Conviction Threshold Frontier\n")
        A("### Volatility (VIX) & Enrichment (SEC XBRL Fundamentals vs Technical-Only) Regimes\n")
        A("| Cohort | Dimension | Regime | N Cells | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp | L/S Comp |")
        A("|---|---|---|---|---|---|---|---|---|---|")
        for cdata in cohorts.values():
            reg = cdata.get("regimes") or {}
            for dim_key, dim_label in (("vix", "VIX"), ("fundamentals", "Fundamentals")):
                dim = reg.get(dim_key) or {}
                for bdata in (dim.get("buckets") or {}).values():
                    if bdata["n_cells"] == 0:
                        continue
                    bitt = bdata["itt"]
                    bpf = bdata["portfolio"]
                    b2x = bdata["friction_sensitivity"]["stressed_2x"]
                    A(
                        f"| {cdata['label']} | {dim_label} | {bdata['label']} | {bdata['n_cells']} | "
                        f"{bitt['directional_graded']} | {_fmt_pct(bitt['directional_hit_rate'])} | "
                        f"{_fmt_pp(bitt['avg_net_excess_return_pct'])} | {_fmt_pp(b2x['avg_net_excess_return_pct'])} | "
                        f"{_fmt_pp(bpf['long_only']['compounded_return_pct'])} | {_fmt_pp(bpf['long_short']['compounded_return_pct'])} |"
                    )

        A("\n### Conviction Threshold Frontier (`conv >= 2`, `>= 3`, `>= 4`)\n")
        A("| Cohort | Threshold | Active Calls | Coverage % | Active Hit Rate | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Comp (2x bps) |")
        A("|---|---|---|---|---|---|---|---|---|")
        for cdata in cohorts.values():
            frontier = (cdata.get("regimes") or {}).get("conviction_frontier") or []
            for row in frontier:
                A(
                    f"| {cdata['label']} | `{row['label']}` | {row['active_count']}/{row['attempted']} | "
                    f"{_fmt_pct(row['coverage_pct'])} | {_fmt_pct(row['active_hit_rate'])} | "
                    f"{_fmt_pp(row['avg_net_excess_return_pct'])} | "
                    f"{_fmt_pp(row['long_only_compounded_return_pct'])} ({_fmt_num(row['long_only_sharpe'], signed=True, digits=2)}) | "
                    f"{_fmt_pp(row['long_short_compounded_return_pct'])} ({_fmt_num(row['long_short_sharpe'], signed=True, digits=2)}) | "
                    f"{_fmt_pp(row['long_short_compounded_2x_pct'])} |"
                )

    # ── Section 13: Transaction-Cost Stress Sensitivity (1x vs 2x Frictions) ──
    has_fric = any(cdata.get("friction_sensitivity") for cdata in cohorts.values())
    if has_fric:
        A("\n## 13. Transaction-Cost Stress Sensitivity (Gross 0x vs Standard 1x 15/40 bps vs Stressed 2x 30/80 bps)\n")
        A("| Cohort | Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | 2x vs 1x L/S Drag |")
        A("|---|---|---|---|---|---|---|---|")
        for cdata in cohorts.values():
            fs = cdata.get("friction_sensitivity") or {}
            drag = (fs.get("drag_2x_vs_1x") or {}).get("ls_compounded_drag_pct")
            for skey in ("gross_0x", "standard_1x", "stressed_2x"):
                sc = fs.get(skey)
                if not sc:
                    continue
                drag_txt = _fmt_pp(drag) if skey == "stressed_2x" else "—"
                A(
                    f"| {cdata['label']} | {sc['label']} | {sc['us_friction_bps']:.0f} / {sc['hk_friction_bps']:.0f} | "
                    f"{_fmt_pp(sc['avg_net_strategy_return_pct'])} | {_fmt_pp(sc['avg_net_excess_return_pct'])} | "
                    f"{_fmt_pp(sc['long_only']['compounded_return_pct'])} ({_fmt_num(sc['long_only']['annualized_sharpe'], signed=True, digits=2)}) | "
                    f"{_fmt_pp(sc['long_short']['compounded_return_pct'])} ({_fmt_num(sc['long_short']['annualized_sharpe'], signed=True, digits=2)}) | "
                    f"{drag_txt} |"
                )

    # ── Section 14: Alpha-Desk + Risk-Overlay Gate Diagnostics (conditional) ──
    ov_cohorts = [
        (ckey, cdata)
        for ckey, cdata in cohorts.items()
        if isinstance(cdata.get("overlay_gates"), dict)
    ]
    if ov_cohorts:
        A("\n## 14. Alpha-Desk + Risk-Overlay Gate Diagnostics (5d & 20d)\n")
        A(
            "| Cohort | Horizon | Eval | Passed (%) | Gated (%) | VIX>=20 | "
            "high_vix_gate | risk_officer_veto | cost_hurdle_gate | insufficient_alpha_quorum | "
            "alpha_opposition | low_alpha_conviction | Other Gates |"
        )
        A("|---|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---|")
        key_reasons = (
            "high_vix_gate",
            "risk_officer_veto",
            "cost_hurdle_gate",
            "insufficient_alpha_quorum",
            "alpha_opposition",
            "low_alpha_conviction",
        )
        for _ckey, cdata in ov_cohorts:
            og = cdata["overlay_gates"]
            for hkey, hlabel in (("5d", "5d Short"), ("20d", "20d Medium")):
                hs = og.get(hkey)
                if not isinstance(hs, dict):
                    continue
                rc = hs.get("gate_reason_counts") or {}
                other_parts = [f"{k}:{v}" for k, v in sorted(rc.items()) if k not in key_reasons]
                other_txt = ", ".join(other_parts) or "none"
                A(
                    f"| {cdata['label']} | {hlabel} | {hs['evaluated_cells']} | "
                    f"{hs['passed_count']} ({_fmt_pct(hs['pass_rate'])}) | "
                    f"{hs['gated_count']} ({_fmt_pct(hs['gate_rate'])}) | "
                    f"{hs['high_vix_cells']} | "
                    f"{rc.get('high_vix_gate', 0)} | {rc.get('risk_officer_veto', 0)} | "
                    f"{rc.get('cost_hurdle_gate', 0)} | {rc.get('insufficient_alpha_quorum', 0)} | "
                    f"{rc.get('alpha_opposition', 0)} | {rc.get('low_alpha_conviction', 0)} | {other_txt} |"
                )

    return "\n".join(lines) + "\n"


# ── 9B. Cross-Wave Comparison Report Generator ───────────────────────────────


def _extract_wave_row(
    label: str,
    run_payload: dict[str, Any],
    *,
    cohort_key: str,
) -> dict[str, Any]:
    """Extract comparable 5d, 20d, 1x/2x friction, validation, and blinding stats
    from any Wave 0 or Wave 1+ backtest results JSON (100% backward compatible)."""
    prov = run_payload.get("provenance") or {}
    cohorts = run_payload.get("cohorts") or {}
    graded_cells_map = run_payload.get("graded_cells") or {}

    resolved_cohort_key = cohort_key
    cdata: dict[str, Any] | None = cohorts.get(resolved_cohort_key)
    recomputed_cells: list[dict[str, Any]] | None = None
    if cdata is None and resolved_cohort_key.endswith("_quorum"):
        base_key = resolved_cohort_key[: -len("_quorum")]
        base_cells = graded_cells_map.get(base_key)
        if isinstance(base_cells, list) and base_cells:
            apply_w = bool(prov.get("apply_validation_weights", True))
            recomputed_cells = reapply_verdict_policy(
                base_cells, policy="quorum", apply_validation_weights=apply_w
            )
            cdata = summarize_cohort(
                recomputed_cells,
                label=f"{label} (Quorum-Gated)",
                n_resamples=200,
                seed=DEFAULT_RNG_SEED,
            )
    if cdata is None and resolved_cohort_key.endswith("_alpha_overlay"):
        base_key = resolved_cohort_key[: -len("_alpha_overlay")]
        base_cells = graded_cells_map.get(base_key)
        if isinstance(base_cells, list) and base_cells:
            apply_w = bool(prov.get("apply_validation_weights", True))
            recomputed_cells = reapply_verdict_policy(
                base_cells, policy="alpha_risk_overlay", apply_validation_weights=apply_w
            )
            cdata = summarize_cohort(
                recomputed_cells,
                label=f"{label} (Alpha-Risk-Overlay)",
                n_resamples=200,
                seed=DEFAULT_RNG_SEED,
            )
    if cdata is None and cohorts:
        resolved_cohort_key = next(iter(cohorts.keys()))
        cdata = cohorts.get(resolved_cohort_key)
    cdata = cdata or {}
    itt = cdata.get("itt") or {}
    ic = cdata.get("rank_ic") or {}
    cal = cdata.get("calibration") or {}
    pf = cdata.get("portfolio") or {}
    vq = cdata.get("validation_and_quality") or {}

    cells_for_fallback = (
        recomputed_cells
        if recomputed_cells is not None
        else graded_cells_map.get(resolved_cohort_key)
    )

    # Backward-compatible 2x friction extraction (compute from graded_cells for Wave 0 JSONs)
    fs = cdata.get("friction_sensitivity")
    if not fs and isinstance(cells_for_fallback, list):
        fs = compute_friction_sensitivity(cells_for_fallback)
    fs_2x = (fs or {}).get("stressed_2x") or {}

    # Optional 20d horizon summary
    mh = cdata.get("horizons") or {}
    h20 = mh.get("20d") if mh.get("has_20d_ground_truth") else None
    if h20 is None and isinstance(cells_for_fallback, list):
        if any(_cell_actual_20d(c) is not None for c in cells_for_fallback if isinstance(c, dict)):
            mh_calc = compute_multi_horizon_summary(cells_for_fallback, n_resamples=200, seed=DEFAULT_RNG_SEED)
            h20 = mh_calc["20d"] if mh_calc["has_20d_ground_truth"] else None

    paired = run_payload.get("paired_analysis") or {}
    ab_desk_single = (paired.get("ablations") or {}).get("full_desk_vs_single_llm") or {}
    bd_desk = (paired.get("blinding_diff") or {}).get("full_desk_unblinded_vs_blinded") or {}

    regimes = cdata.get("regimes")
    if not regimes and isinstance(cells_for_fallback, list):
        regimes = compute_regime_breakdowns(cells_for_fallback)

    lo = pf.get("long_only") or {}
    ls = pf.get("long_short") or {}

    raw_policy = str(prov.get("verdict_policy") or "baseline").strip().lower()
    if resolved_cohort_key.endswith("_alpha_overlay"):
        eff_policy = "alpha_risk_overlay"
    elif resolved_cohort_key.endswith("_quorum"):
        eff_policy = "quorum"
    elif raw_policy in {"both", "all", "alpha_risk_overlay"}:
        eff_policy = "baseline"
    else:
        eff_policy = raw_policy

    cohort_cutoffs: list[str] = []
    cohort_tickers: list[str] = []
    if isinstance(cells_for_fallback, list) and cells_for_fallback:
        cohort_cutoffs = sorted({
            str(c.get("cutoff"))
            for c in cells_for_fallback
            if isinstance(c, dict) and c.get("cutoff")
        })
        cohort_tickers = sorted({
            str(c.get("ticker"))
            for c in cells_for_fallback
            if isinstance(c, dict) and c.get("ticker")
        })
    if not cohort_cutoffs:
        cohort_cutoffs = list(prov.get("cutoffs") or [])
    if not cohort_tickers:
        cohort_tickers = list(prov.get("tickers") or [])

    row: dict[str, Any] = {
        "wave_label": label,
        "cohort_key": resolved_cohort_key,
        "model_label": str(prov.get("model_label") or ""),
        "verdict_policy": eff_policy,
        "n_tickers": len(cohort_tickers),
        "n_cutoffs": len(cohort_cutoffs),
        "cutoffs": cohort_cutoffs,
        "attempted": itt.get("attempted"),
        "completed": itt.get("completed"),
        "abstain_rate": itt.get("abstain_rate"),
        "active_coverage": itt.get("active_coverage"),
        "effective_n": itt.get("effective_n"),
        "directional_graded": itt.get("directional_graded"),
        "directional_hits": itt.get("directional_hits"),
        "directional_hit_rate": itt.get("directional_hit_rate"),
        "avg_net_excess_1x_pct": itt.get("avg_net_excess_return_pct"),
        "avg_net_excess_2x_pct": fs_2x.get("avg_net_excess_return_pct"),
        "pooled_rank_ic": ic.get("pooled_rank_ic"),
        "icir": ic.get("icir"),
        "brier_score": cal.get("brier_score"),
        "brier_skill_score": cal.get("brier_skill_score"),
        "lo_compounded_1x_pct": lo.get("compounded_return_pct"),
        "lo_sharpe_1x": lo.get("annualized_sharpe"),
        "lo_compounded_2x_pct": (fs_2x.get("long_only") or {}).get("compounded_return_pct"),
        "ls_compounded_1x_pct": ls.get("compounded_return_pct"),
        "ls_sharpe_1x": ls.get("annualized_sharpe"),
        "ls_max_drawdown_pct": ls.get("max_drawdown_pct"),
        "ls_compounded_2x_pct": (fs_2x.get("long_short") or {}).get("compounded_return_pct"),
        "validation_clean_pass_rate": vq.get("validation_clean_pass_rate"),
        "total_hard_numerical_discrepancies": vq.get("total_hard_numerical_discrepancies"),
        "desk_vs_single_hit_delta": (ab_desk_single.get("mcnemar_graded") or {}).get("hit_rate_delta"),
        "desk_vs_single_mcnemar_p": (ab_desk_single.get("mcnemar_graded") or {}).get("exact_p_value"),
        "blinding_hit_delta": (bd_desk.get("mcnemar_graded") or {}).get("hit_rate_delta"),
        "blinding_assessment": bd_desk.get("memorization_assessment"),
        "horizon_20d": None,
        "regimes_summary": None,
    }

    if isinstance(h20, dict) and h20.get("available"):
        h20_itt = h20.get("itt") or {}
        h20_ic = h20.get("rank_ic") or {}
        h20_cal = h20.get("calibration") or {}
        h20_pf = h20.get("portfolio") or {}
        h20_2x = (h20.get("friction_sensitivity") or {}).get("stressed_2x") or {}
        row["horizon_20d"] = {
            "directional_graded": h20_itt.get("directional_graded"),
            "directional_hits": h20_itt.get("directional_hits"),
            "directional_hit_rate": h20_itt.get("directional_hit_rate"),
            "avg_net_excess_1x_pct": h20_itt.get("avg_net_excess_return_pct"),
            "avg_net_excess_2x_pct": h20_2x.get("avg_net_excess_return_pct"),
            "pooled_rank_ic": h20_ic.get("pooled_rank_ic"),
            "icir": h20_ic.get("icir"),
            "brier_score": h20_cal.get("brier_score"),
            "brier_skill_score": h20_cal.get("brier_skill_score"),
            "lo_compounded_1x_pct": (h20_pf.get("long_only") or {}).get("compounded_return_pct"),
            "lo_sharpe_1x": (h20_pf.get("long_only") or {}).get("annualized_sharpe"),
            "ls_compounded_1x_pct": (h20_pf.get("long_short") or {}).get("compounded_return_pct"),
            "ls_sharpe_1x": (h20_pf.get("long_short") or {}).get("annualized_sharpe"),
        }

    if isinstance(regimes, dict):
        mkt_b = (regimes.get("market") or {}).get("buckets") or {}
        vix_b = (regimes.get("vix") or {}).get("buckets") or {}
        fnd_b = (regimes.get("fundamentals") or {}).get("buckets") or {}
        row["regimes_summary"] = {
            "us_hit_rate": ((mkt_b.get("us") or {}).get("itt") or {}).get("directional_hit_rate"),
            "hk_hit_rate": ((mkt_b.get("hk") or {}).get("itt") or {}).get("directional_hit_rate"),
            "high_vix_hit_rate": ((vix_b.get("high_vix") or {}).get("itt") or {}).get("directional_hit_rate"),
            "calm_vix_hit_rate": ((vix_b.get("calm_vix") or {}).get("itt") or {}).get("directional_hit_rate"),
            "fund_enriched_hit_rate": ((fnd_b.get("fundamental_enriched") or {}).get("itt") or {}).get("directional_hit_rate"),
            "tech_only_hit_rate": ((fnd_b.get("technical_only") or {}).get("itt") or {}).get("directional_hit_rate"),
        }
    return row


def summarize_cross_wave_comparison(
    baseline_json: str | Path | dict[str, Any],
    enriched_json: str | Path | dict[str, Any] | None = None,
    holdout_json: str | Path | dict[str, Any] | None = None,
    *,
    extra_runs: Sequence[tuple[str, str | Path | dict[str, Any]]] | None = None,
    labels: Sequence[str] | None = None,
    cohort_key: str = "unblinded_full_desk",
) -> dict[str, Any]:
    """Build structured cross-wave comparison rows, deltas vs Wave 0 baseline, and Markdown."""
    raw_runs: list[tuple[str, str | Path | dict[str, Any]]] = []
    default_names = [
        "Wave 0 Price-Only Baseline",
        "Enriched Track 1C",
        "Unseen 2025 Holdout Track 1D",
    ]
    provided_primary = [
        (0, baseline_json),
        (1, enriched_json),
        (2, holdout_json),
    ]
    for idx, src in provided_primary:
        if src is None:
            continue
        lbl = (
            str(labels[idx])
            if labels is not None and idx < len(labels) and str(labels[idx]).strip()
            else default_names[idx]
        )
        raw_runs.append((lbl, src))
    if extra_runs:
        for lbl, src in extra_runs:
            if src is not None:
                raw_runs.append((str(lbl), src))

    rows: list[dict[str, Any]] = []
    for lbl, src in raw_runs:
        payload = _load_json_input(src)
        if not isinstance(payload, dict):
            raise ValueError(f"Expected JSON dict for run {lbl!r}")
        rows.append(_extract_wave_row(lbl, payload, cohort_key=cohort_key))

    base_row = rows[0] if rows else {}
    deltas_vs_baseline: list[dict[str, Any]] = []
    for row in rows:
        delta_entry = {
            "wave_label": row["wave_label"],
            "directional_hit_rate_delta": _safe_diff(
                row["directional_hit_rate"], base_row.get("directional_hit_rate")
            ),
            "avg_net_excess_1x_delta_pct": _safe_diff(
                row["avg_net_excess_1x_pct"], base_row.get("avg_net_excess_1x_pct")
            ),
            "avg_net_excess_2x_delta_pct": _safe_diff(
                row["avg_net_excess_2x_pct"], base_row.get("avg_net_excess_2x_pct")
            ),
            "pooled_rank_ic_delta": _safe_diff(
                row["pooled_rank_ic"], base_row.get("pooled_rank_ic")
            ),
            "bss_delta": _safe_diff(
                row["brier_skill_score"], base_row.get("brier_skill_score")
            ),
            "lo_compounded_1x_delta_pct": _safe_diff(
                row["lo_compounded_1x_pct"], base_row.get("lo_compounded_1x_pct")
            ),
            "ls_compounded_1x_delta_pct": _safe_diff(
                row["ls_compounded_1x_pct"], base_row.get("ls_compounded_1x_pct")
            ),
            "ls_sharpe_1x_delta": _safe_diff(
                row["ls_sharpe_1x"], base_row.get("ls_sharpe_1x")
            ),
            "validation_clean_pass_delta": _safe_diff(
                row["validation_clean_pass_rate"], base_row.get("validation_clean_pass_rate")
            ),
        }
        deltas_vs_baseline.append(delta_entry)

    # Render Markdown summary
    lines: list[str] = []
    A = lines.append
    A("# MarketPulse Cross-Wave Backtest Comparison Report\n")
    A(f"> Primary Cohort: `{cohort_key}` · Baseline Reference: `{base_row.get('wave_label', 'Baseline')}`\n")

    A("## 1. 5-Trading-Day Primary Scorecard & Friction Stress Comparison\n")
    A(
        "| Wave / Run | Cutoffs | Policy | Att | NO_EDGE % | Active Cov | Eff N | "
        "Dir. Hit (5d) | Δ Hit vs Base | Net Ex (1x) | Δ Net Ex | Net Ex (2x) | "
        "Rank IC | BSS | L/O Comp (Sharpe) | L/S Comp (Sharpe) | Val Clean % (Hard) |"
    )
    A("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for row, dlt in zip(rows, deltas_vs_baseline):
        is_base = row is base_row
        d_hit_txt = "baseline" if is_base else _fmt_pct(dlt["directional_hit_rate_delta"], signed=True)
        d_ex_txt = "baseline" if is_base else _fmt_pp(dlt["avg_net_excess_1x_delta_pct"])
        hit_txt = (
            f"{row['directional_hit_rate']:.1%} ({row['directional_hits']}/{row['directional_graded']})"
            if row["directional_hit_rate"] is not None
            else "n/a"
        )
        lo_txt = f"{_fmt_pp(row['lo_compounded_1x_pct'])} ({_fmt_num(row['lo_sharpe_1x'], signed=True, digits=2)})"
        ls_txt = f"{_fmt_pp(row['ls_compounded_1x_pct'])} ({_fmt_num(row['ls_sharpe_1x'], signed=True, digits=2)})"
        val_txt = (
            f"{_fmt_pct(row['validation_clean_pass_rate'])} ({row['total_hard_numerical_discrepancies']})"
            if row["validation_clean_pass_rate"] is not None
            else "n/a"
        )
        A(
            f"| {row['wave_label']} | {row['n_cutoffs']} | {row['verdict_policy']} | "
            f"{row['attempted'] if row['attempted'] is not None else 'n/a'} | "
            f"{_fmt_pct(row['abstain_rate'])} | {_fmt_pct(row['active_coverage'])} | "
            f"{row['effective_n'] if row['effective_n'] is not None else 'n/a'} | "
            f"{hit_txt} | {d_hit_txt} | {_fmt_pp(row['avg_net_excess_1x_pct'])} | {d_ex_txt} | "
            f"{_fmt_pp(row['avg_net_excess_2x_pct'])} | "
            f"{_fmt_num(row['pooled_rank_ic'], signed=True, digits=4)} | "
            f"{_fmt_num(row['brier_skill_score'], signed=True, digits=3)} | "
            f"{lo_txt} | {ls_txt} | {val_txt} |"
        )

    if any(r.get("horizon_20d") for r in rows):
        A("\n## 2. 20-Trading-Day Medium-Horizon Comparison\n")
        A("| Wave / Run | 20d Dir. Graded | 20d Dir. Hit Rate | 20d Net Ex (1x) | 20d Net Ex (2x) | 20d Rank IC | 20d Brier / BSS | 20d L/O Comp (Sharpe) | 20d L/S Comp (Sharpe) |")
        A("|---|---|---|---|---|---|---|---|---|")
        for row in rows:
            h20 = row.get("horizon_20d")
            if not h20:
                A(f"| {row['wave_label']} | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |")
                continue
            b_txt = (
                f"{_fmt_num(h20['brier_score'], digits=4)} / {_fmt_num(h20['brier_skill_score'], signed=True, digits=3)}"
                if h20["brier_score"] is not None
                else "n/a"
            )
            A(
                f"| {row['wave_label']} | {h20['directional_graded']} | {_fmt_pct(h20['directional_hit_rate'])} | "
                f"{_fmt_pp(h20['avg_net_excess_1x_pct'])} | {_fmt_pp(h20['avg_net_excess_2x_pct'])} | "
                f"{_fmt_num(h20['pooled_rank_ic'], signed=True, digits=4)} | {b_txt} | "
                f"{_fmt_pp(h20['lo_compounded_1x_pct'])} ({_fmt_num(h20['lo_sharpe_1x'], signed=True, digits=2)}) | "
                f"{_fmt_pp(h20['ls_compounded_1x_pct'])} ({_fmt_num(h20['ls_sharpe_1x'], signed=True, digits=2)}) |"
            )

    A("\n## 3. Regime, Ablation & Blinding Summary\n")
    A("| Wave / Run | US Hit | HKEX Hit | High-VIX Hit | Calm-VIX Hit | Fund-Enriched Hit | Tech-Only Hit | Desk−Single Δ Hit (p) | Unblinded−Blinded Δ Hit (Assessment) |")
    A("|---|---|---|---|---|---|---|---|---|")
    for row in rows:
        reg = row.get("regimes_summary") or {}
        ds_txt = (
            f"{_fmt_pct(row['desk_vs_single_hit_delta'], signed=True)} (p={row['desk_vs_single_mcnemar_p']:.4f})"
            if row["desk_vs_single_hit_delta"] is not None and row["desk_vs_single_mcnemar_p"] is not None
            else "n/a"
        )
        bl_txt = (
            f"{_fmt_pct(row['blinding_hit_delta'], signed=True)} ({row['blinding_assessment']})"
            if row["blinding_hit_delta"] is not None and row["blinding_assessment"]
            else "n/a"
        )
        A(
            f"| {row['wave_label']} | {_fmt_pct(reg.get('us_hit_rate'))} | {_fmt_pct(reg.get('hk_hit_rate'))} | "
            f"{_fmt_pct(reg.get('high_vix_hit_rate'))} | {_fmt_pct(reg.get('calm_vix_hit_rate'))} | "
            f"{_fmt_pct(reg.get('fund_enriched_hit_rate'))} | {_fmt_pct(reg.get('tech_only_hit_rate'))} | "
            f"{ds_txt} | {bl_txt} |"
        )

    markdown = "\n".join(lines) + "\n"
    return {
        "cohort_key": cohort_key,
        "baseline_label": base_row.get("wave_label"),
        "rows": rows,
        "deltas_vs_baseline": deltas_vs_baseline,
        "markdown": markdown,
    }


def compare_backtest_runs(
    baseline_json: str | Path | dict[str, Any],
    enriched_json: str | Path | dict[str, Any] | None = None,
    holdout_json: str | Path | dict[str, Any] | None = None,
    *,
    extra_runs: Sequence[tuple[str, str | Path | dict[str, Any]]] | None = None,
    labels: Sequence[str] | None = None,
    cohort_key: str = "unblinded_full_desk",
    output_md_path: str | Path | None = None,
    output_json_path: str | Path | None = None,
) -> str:
    """Generate a Markdown cross-wave comparison report comparing Wave 0 Price-Only
    Baseline vs Enriched Track 1C vs Unseen 2025 Holdout Track 1D (plus optional
    ``extra_runs``). Optionally persists Markdown and structured JSON sidecar."""
    summary = summarize_cross_wave_comparison(
        baseline_json,
        enriched_json,
        holdout_json,
        extra_runs=extra_runs,
        labels=labels,
        cohort_key=cohort_key,
    )
    md_text = summary["markdown"]
    if output_md_path is not None:
        mp = Path(output_md_path)
        mp.parent.mkdir(parents=True, exist_ok=True)
        mp.write_text(md_text, encoding="utf-8")
    if output_json_path is not None:
        jp = Path(output_json_path)
        jp.parent.mkdir(parents=True, exist_ok=True)
        jp.write_text(
            json.dumps(summary, indent=2, ensure_ascii=False, allow_nan=False, default=str),
            encoding="utf-8",
        )
    return md_text


# ── 10. CLI Entry Point ──────────────────────────────────────────────────────


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(
        description="Deterministic institutional backtest grader & statistical report generator."
    )
    ap.add_argument(
        "--shards",
        nargs="+",
        default=None,
        help="One or more raw LLM output JSON shard files or directories.",
    )
    ap.add_argument(
        "--ground-truth",
        default=None,
        help="Path to segregated ground-truth JSON (GROUND_TRUTH_DO_NOT_READ_BY_MODEL.json).",
    )
    ap.add_argument(
        "--compare-runs",
        nargs="+",
        default=None,
        help="Compare 1+ backtest result JSONs (baseline [enriched] [holdout ...]) and emit cross-wave Markdown.",
    )
    ap.add_argument(
        "--compare-labels",
        nargs="+",
        default=None,
        help="Optional display labels matching --compare-runs order.",
    )
    ap.add_argument(
        "--compare-cohort",
        default="unblinded_full_desk",
        help="Cohort key to compare across waves (default: unblinded_full_desk).",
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
        "--verdict-policy",
        choices=sorted(VALID_VERDICT_POLICIES),
        default=DEFAULT_VERDICT_POLICY,
        help=f"Full-desk House verdict policy (default: {DEFAULT_VERDICT_POLICY}).",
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
        help="Disable 0.5x validation/quality downweighting in House verdict synthesis.",
    )
    args = ap.parse_args(argv)

    if args.compare_runs:
        runs = list(args.compare_runs)
        baseline_src = runs[0]
        enriched_src = runs[1] if len(runs) > 1 else None
        holdout_src = runs[2] if len(runs) > 2 else None
        extra: list[tuple[str, str]] = []
        for idx, extra_path in enumerate(runs[3:], start=4):
            lbl = (
                args.compare_labels[idx - 1]
                if args.compare_labels and len(args.compare_labels) >= idx
                else f"Run {idx}"
            )
            extra.append((lbl, extra_path))
        md = compare_backtest_runs(
            baseline_src,
            enriched_src,
            holdout_src,
            extra_runs=extra or None,
            labels=args.compare_labels,
            cohort_key=args.compare_cohort,
            output_md_path=args.report_md or None,
            output_json_path=args.output_json or None,
        )
        if not args.report_md:
            print(md)
        else:
            print(f"Cross-wave comparison report: {args.report_md}")
        if args.output_json:
            print(f"Comparison JSON sidecar:      {args.output_json}")
        return 0

    if not args.shards or not args.ground_truth:
        ap.error("--shards and --ground-truth are required unless --compare-runs is specified.")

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
        verdict_policy=args.verdict_policy,
    )
    print(
        f"Graded {len(result['provenance']['tickers'])} tickers across "
        f"{len(result['provenance']['cutoffs'])} cutoffs "
        f"({len(result['cohorts'])} cohorts, verdict_policy={args.verdict_policy})."
    )
    if args.report_md:
        print(f"Markdown report: {args.report_md}")
    if args.output_json:
        print(f"JSON sidecar:    {args.output_json}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
