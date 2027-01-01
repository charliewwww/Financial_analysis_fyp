"""
3-Year Multi-Wave Pooled Meta-Analysis, Chief Strategist LLM Ablation Grader,
and Master Campaign Report Renderer.

Reuses core statistical, portfolio, horizon, and verdict primitives from:
  - ``evals/backtest_stats.py`` (deterministic date-clustered & moving-block
    bootstrap, McNemar exact test, paired cohort diffs, Rank IC + ICIR,
    Brier / BSS, L/O vs L/S equal-weighted portfolios, 0x/1x/2x friction
    stress, multi-horizon 5d + 20d grading, and quorum verdict re-application)
  - ``backend/app/services/horizon.py`` (``is_correct``, ``is_directional``,
    ``is_abstain``, ``wilson_interval``, ``binomial_p_value``,
    ``effective_sample_size``, ``round_trip_cost_bps``, ``market_of``)
  - ``backend/app/services/chief_strategist.py`` (``_normalize_action``)
  - ``utils/structured_call.py`` (``extract_structured_call``, ``extract_horizons``,
    ``midpoint_pct``)

All stochastic routines default to ``B=10000``, ``block_L=2``, ``seed=42`` over
deterministically sorted cutoff dates so repeated executions produce bit-identical
confidence intervals and p-values.

CLI usage:
    python -m evals.pooled_meta_analysis pool \\
        --runs "2024 Track 1E=path/to/1e.json" "2025 Track 1D=path/to/1d.json" "2026 Track 1C=path/to/1c.json" \\
        --bootstrap-b 10000 --block-length 2 --seed 42 \\
        --report-md path/to/MASTER_REPORT.md \\
        --output-json path/to/MASTER_RESULTS.json

    python -m evals.pooled_meta_analysis grade-chief \\
        --chief-shards path/to/chief_outputs_dir_or_files \\
        --ground-truth path/to/GT_1C.json path/to/GT_1D.json \\
        --baseline-results path/to/1c_results.json path/to/1d_results.json \\
        --bootstrap-b 10000 --block-length 2 --seed 42 \\
        --report-md path/to/CHIEF_REPORT.md \\
        --output-json path/to/CHIEF_RESULTS.json

    python -m evals.pooled_meta_analysis campaign \\
        --runs "2024 Track 1E=..." "2025 Track 1D=..." "2026 Track 1C=..." \\
        --chief-shards ... --ground-truth ... --baseline-results ... \\
        --report-md path/to/CAMPAIGN_REPORT.md \\
        --output-json path/to/CAMPAIGN_RESULTS.json
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Mapping, Sequence

# ── Ensure repo root and backend/ are importable (backend BEFORE root so `app` resolves to backend/app) ──
ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT / "backend"
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(BACKEND_DIR) in sys.path:
    sys.path.remove(str(BACKEND_DIR))
sys.path.insert(0, str(BACKEND_DIR))

from app.services.chief_strategist import _normalize_action  # noqa: E402
from app.services.horizon import (  # noqa: E402
    HKEX_ROUND_TRIP_COST_BPS,
    MIN_MEANINGFUL_SAMPLES,
    US_ROUND_TRIP_COST_BPS,
    _is_finite_real,
    is_abstain,
    is_directional,
    market_of,
    round_trip_cost_bps,
    wilson_interval,
)
from evals import backtest_stats as bs  # noqa: E402
from evals.run_backtest import _resolve_company_name, get_git_sha  # noqa: E402
from utils.structured_call import (  # noqa: E402
    extract_horizons,
    extract_structured_call,
    midpoint_pct,
)

DEFAULT_META_BOOTSTRAP_RESAMPLES = 10_000
DEFAULT_BLOCK_LENGTH = bs.DEFAULT_BLOCK_LENGTH  # 2
DEFAULT_RNG_SEED = bs.DEFAULT_RNG_SEED  # 42

PRIMARY_COHORT_KEYS: tuple[str, ...] = (
    "unblinded_full_desk",
    "unblinded_full_desk_quorum",
    "unblinded_single_llm",
    "blinded_full_desk",
    "blinded_full_desk_quorum",
    "blinded_single_llm",
)

ALL_COHORT_KEYS: tuple[str, ...] = PRIMARY_COHORT_KEYS + (
    "always_bullish",
    "prior_1w_momentum",
)

COHORT_LABELS: dict[str, str] = {
    "unblinded_full_desk": "Full-Desk Baseline (Unblinded)",
    "unblinded_full_desk_quorum": "Full-Desk Calibrated Quorum (Unblinded)",
    "unblinded_single_llm": "Single-LLM (Unblinded)",
    "blinded_full_desk": "Full-Desk Baseline (Blinded --anonymize)",
    "blinded_full_desk_quorum": "Full-Desk Calibrated Quorum (Blinded --anonymize)",
    "blinded_single_llm": "Single-LLM (Blinded --anonymize)",
    "always_bullish": "Always-Bullish Baseline",
    "prior_1w_momentum": "Prior-1W Momentum Baseline",
}

STABILITY_COHORT_KEYS: tuple[str, ...] = (
    "unblinded_full_desk",
    "unblinded_full_desk_quorum",
    "unblinded_single_llm",
)

_LOCAL_USER_PATH_RE = re.compile(
    r"(?:[A-Za-z]:\\Users\\[^\s\"'`<>|]+|/Users/[^\s\"'`<>|]+|/home/[^\s\"'`<>|]+)",
    re.IGNORECASE,
)
_NUMERIC_RANGE_RE = re.compile(
    r"^\s*[+-]?\d+(?:\.\d+)?%?(?:\s*(?:to|[-–—])\s*[+-]?\d+(?:\.\d+)?%?)?\s*$",
    re.IGNORECASE,
)
_CHIEF_LABELED_5D_RE = re.compile(
    r"(?im)^[\s>#*\-•0-9.)]*"
    r"(?:\*{1,2}|__)?\s*(?:final\s+)?(?:action|verdict|signal|5d\s+(?:action|stance|verdict|signal))\s*(?:\*{1,2}|__)?"
    r"\s*[:=]\s*(?:\*{1,2}|__)?\s*"
    r"(NO[\s_-]?EDGE|ABSTAIN|INSUFFICIENT|BULLISH|BEARISH|NEUTRAL|BUY|SELL|HOLD|AVOID)"
    r"(?:\*{1,2}|__)?\s*(?:\([^)\n]{1,40}\))?\s*[.,;]?\s*$"
)
_CHIEF_LABELED_20D_RE = re.compile(
    r"(?im)^[\s>#*\-•0-9.)]*"
    r"(?:\*{1,2}|__)?\s*(?:20d\s+(?:action|stance|verdict|signal)|medium(?:\s+horizon)?\s+(?:action|stance|verdict|signal))\s*(?:\*{1,2}|__)?"
    r"\s*[:=]\s*(?:\*{1,2}|__)?\s*"
    r"(NO[\s_-]?EDGE|ABSTAIN|INSUFFICIENT|BULLISH|BEARISH|NEUTRAL|BUY|SELL|HOLD|AVOID)"
    r"(?:\*{1,2}|__)?\s*(?:\([^)\n]{1,40}\))?\s*[.,;]?\s*$"
)
_CHIEF_LABELED_CONV_RE = re.compile(
    r"(?im)^[\s>#*\-•0-9.)]*"
    r"(?:\*{1,2}|__)?\s*(?:conviction)\s*(?:\*{1,2}|__)?"
    r"\s*[:=]\s*(?:\*{1,2}|__)?\s*([1-5])(?:\s*/\s*5)?(?:\*{1,2}|__)?\s*[.,;]?\s*$"
)
_CELL_ID_ISO_DATE_RE = re.compile(r"(\d{4}-\d{2}-\d{2})")


# ── General Sanitization & Input Loading Helpers ─────────────────────────────


def _portable_source_name(src: Any, fallback_label: str) -> str:
    """Return a portable filename/label with zero local user-directory leaks."""
    if isinstance(src, (str, Path)):
        p = Path(src)
        return _scrub_local_paths(p.name or fallback_label)
    return _scrub_local_paths(fallback_label)


def _scrub_local_paths(text: str) -> str:
    """Replace any accidental local user-home absolute path with its safe basename."""
    if not isinstance(text, str) or not text:
        return text

    def _repl(match: re.Match[str]) -> str:
        raw = match.group(0).replace("\\", "/")
        tail = raw.rstrip("/").rsplit("/", 1)[-1]
        return tail or "<redacted_path>"

    return _LOCAL_USER_PATH_RE.sub(_repl, text)


def _sanitize_json_strict(value: Any) -> Any:
    """Recursively ensure every float is finite (None otherwise) and no local user paths leak."""
    if value is None or isinstance(value, bool):
        return value
    if isinstance(value, int):
        return int(value)
    if isinstance(value, float):
        return float(value) if math.isfinite(value) else None
    if isinstance(value, str):
        return _scrub_local_paths(value)
    if isinstance(value, Path):
        return _scrub_local_paths(value.name)
    if isinstance(value, dict):
        return {str(k): _sanitize_json_strict(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_sanitize_json_strict(item) for item in value]
    item_fn = getattr(value, "item", None)
    if callable(item_fn):
        try:
            return _sanitize_json_strict(item_fn())
        except Exception:
            pass
    return _scrub_local_paths(str(value))


def _normalize_run_specs(
    run_paths_with_labels: (
        Sequence[tuple[str, str | Path | dict[str, Any]]]
        | Sequence[str | Path | dict[str, Any]]
        | Mapping[str, str | Path | dict[str, Any]]
    ),
) -> list[tuple[str, str | Path | dict[str, Any]]]:
    """Normalize ``[(label, src), ...]``, ``{label: src}``, or ``[path, ...]`` inputs."""
    if isinstance(run_paths_with_labels, Mapping):
        items = [(str(k).strip(), v) for k, v in run_paths_with_labels.items() if v is not None]
    else:
        items = []
        for idx, elem in enumerate(run_paths_with_labels, start=1):
            if isinstance(elem, (tuple, list)) and len(elem) == 2:
                lbl = str(elem[0] or "").strip() or f"Wave {idx}"
                items.append((lbl, elem[1]))
            elif isinstance(elem, (str, Path)):
                p = Path(elem)
                items.append((p.stem or f"Wave {idx}", elem))
            elif isinstance(elem, dict):
                items.append((f"Wave {idx}", elem))
            else:
                raise ValueError(f"Unsupported run entry at index {idx - 1}: {type(elem).__name__}")

    clean: list[tuple[str, str | Path | dict[str, Any]]] = []
    seen_labels: set[str] = set()
    for lbl, src in items:
        safe_lbl = _scrub_local_paths(lbl).strip()
        if not safe_lbl:
            raise ValueError("Wave label must be non-empty")
        if safe_lbl in seen_labels:
            raise ValueError(f"Duplicate wave label {safe_lbl!r} in run_paths_with_labels")
        seen_labels.add(safe_lbl)
        clean.append((safe_lbl, src))
    return clean


def _load_graded_run_cohorts(
    label: str,
    src: str | Path | dict[str, Any],
) -> tuple[dict[str, list[dict[str, Any]]], dict[str, Any], dict[str, Any]]:
    """Load a graded backtest results JSON and ensure quorum cohorts are available."""
    payload = bs._load_json_input(src)
    if not isinstance(payload, dict):
        raise ValueError(f"Expected graded results JSON dict for {label!r}, got {type(payload).__name__}")

    prov = payload.get("provenance") if isinstance(payload.get("provenance"), dict) else {}
    graded_map = payload.get("graded_cells")
    if not isinstance(graded_map, dict):
        raise ValueError(f"Graded results for {label!r} missing 'graded_cells' dict")

    apply_w = bool(prov.get("apply_validation_weights", True))
    out: dict[str, list[dict[str, Any]]] = {}

    for ckey in PRIMARY_COHORT_KEYS:
        raw_cells = graded_map.get(ckey)
        if isinstance(raw_cells, list) and raw_cells:
            out[ckey] = [bs._normalize_cell(c) for c in raw_cells if isinstance(c, dict)]

    # Synthesize missing *_quorum cohorts deterministically for legacy Wave 0 JSONs
    for base_key, quorum_key in (
        ("unblinded_full_desk", "unblinded_full_desk_quorum"),
        ("blinded_full_desk", "blinded_full_desk_quorum"),
    ):
        if quorum_key not in out and base_key in out:
            base_cells = out[base_key]
            if any(c.get("analyst_votes") for c in base_cells):
                out[quorum_key] = bs.reapply_verdict_policy(
                    base_cells,
                    policy="quorum",
                    apply_validation_weights=apply_w,
                )

    ref_universe = (
        out.get("unblinded_full_desk")
        or out.get("unblinded_single_llm")
        or out.get("blinded_full_desk")
        or out.get("blinded_single_llm")
        or []
    )
    if ref_universe:
        out["always_bullish"] = bs.build_always_bullish_baseline(ref_universe)
        out["prior_1w_momentum"] = bs.build_prior_1w_momentum_baseline(ref_universe)

    meta = {
        "wave_label": label,
        "source_name": _portable_source_name(src, label),
        "model_label": _scrub_local_paths(str(prov.get("model_label") or "")),
        "verdict_policy": str(prov.get("verdict_policy") or "baseline"),
        "apply_validation_weights": apply_w,
    }
    precomputed_cohorts = payload.get("cohorts") if isinstance(payload.get("cohorts"), dict) else {}
    return out, meta, precomputed_cohorts


def _summarize_wave_cohort_fast(
    cells: Sequence[dict[str, Any]],
    *,
    label: str,
    n_resamples: int,
    block_length: int,
    seed: int,
    precomputed: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Reuse precomputed wave scorecard when intact, or compute lightweight wave
    5d+20d scorecard without redundant per-wave regime/frontier recomputation."""
    if (
        isinstance(precomputed, dict)
        and isinstance(precomputed.get("itt"), dict)
        and precomputed["itt"].get("attempted") == len(cells)
        and isinstance(precomputed.get("horizons"), dict)
        and isinstance(precomputed.get("friction_sensitivity"), dict)
    ):
        return {**precomputed, "label": label}

    norm = sorted(
        (bs._normalize_cell(c) for c in cells),
        key=lambda r: (r["cutoff"], r["ticker"]),
    )
    wave_b = min(max(100, int(n_resamples)), 500)
    itt_5d = bs.compute_itt_and_abstention(norm)
    boot_5d = bs.compute_bootstrap_metrics(norm, n_resamples=wave_b, block_length=block_length, seed=seed)
    ic_5d = bs.compute_rank_ic(norm)
    cal_5d = bs.compute_calibration(norm)
    cm_5d = bs.compute_conviction_monotonicity(norm)
    pf_5d = bs.compute_portfolio_metrics(norm)
    fric_5d = bs.compute_friction_sensitivity(norm)
    horizons = bs.compute_multi_horizon_summary(
        norm,
        n_resamples=wave_b,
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
    return {
        "label": label,
        "itt": itt_5d,
        "bootstrap": boot_5d,
        "rank_ic": ic_5d,
        "calibration": cal_5d,
        "conviction_monotonicity": cm_5d,
        "portfolio": pf_5d,
        "friction_sensitivity": fric_5d,
        "horizons": horizons,
    }


# ── Stability Breakdowns (Per-Ticker, US vs HKEX, High/Calm VIX, 1x vs 2x) ──


def _project_cells_for_horizon(
    cells: Sequence[dict[str, Any]],
    horizon_days: int,
) -> tuple[list[dict[str, Any]], int]:
    """Return normalized cells projected onto 5d or 20d, filtering out rows lacking
    realized outcomes on 20d and returning ``(projected_cells, excluded_no_gt)``."""
    norm = sorted(
        (bs._normalize_cell(c) for c in cells),
        key=lambda r: (r["cutoff"], r["ticker"], r["cell_id"], r["mode"]),
    )
    if horizon_days == 20:
        proj_all = [bs._project_cell_to_20d(c) for c in norm]
        with_gt = [c for c in proj_all if c["actual"]["change_pct"] is not None]
        return with_gt, len(proj_all) - len(with_gt)
    return norm, 0


def compute_per_ticker_stability(
    cells: Sequence[dict[str, Any]],
    *,
    horizon_days: int = 5,
) -> dict[str, Any]:
    """Compute exact per-ticker accuracy, net excess (1x & 2x), breadth, and
    Leave-One-Ticker-Out (LOTO) outlier resilience diagnostics."""
    projected, excluded_no_gt = _project_cells_for_horizon(cells, horizon_days)
    total_n = len(projected)

    by_ticker: dict[str, list[dict[str, Any]]] = {}
    for c in projected:
        tk = c["ticker"] or "UNKNOWN"
        by_ticker.setdefault(tk, []).append(c)

    rows: list[dict[str, Any]] = []
    for tk in sorted(by_ticker.keys()):
        t_cells = by_ticker[tk]
        itt_1x = bs.compute_itt_and_abstention(t_cells, friction_multiplier=1.0)
        itt_2x = bs.compute_itt_and_abstention(t_cells, friction_multiplier=2.0)

        dir_cells_1x = [
            bs._normalize_cell(c, friction_multiplier=1.0)
            for c in t_cells
            if not c["error"]
            and is_directional(c["predicted_direction"])
            and c["actual"]["change_pct"] is not None
        ]
        net_exs_1x = [
            float(c["net_excess_return_pct"])
            for c in dir_cells_1x
            if c["net_excess_return_pct"] is not None
        ]
        net_strats_1x = [
            float(c["net_strategy_return_pct"])
            for c in dir_cells_1x
            if c["net_strategy_return_pct"] is not None
        ]
        total_net_ex_1x = sum(net_exs_1x) if net_exs_1x else None
        avg_net_strat_1x = (sum(net_strats_1x) / len(net_strats_1x)) if net_strats_1x else None
        avg_net_ex_1x = itt_1x["avg_net_excess_return_pct"]

        mkt = t_cells[0]["market"] if t_cells else market_of(tk)
        company = t_cells[0]["company"] or _resolve_company_name(tk)

        rows.append({
            "ticker": tk,
            "company": company,
            "market": mkt,
            "friction_bps": round_trip_cost_bps(mkt),
            "n_cells": len(t_cells),
            "n_cutoffs": len({c["cutoff"] for c in t_cells if c["cutoff"]}),
            "abstained": itt_1x["abstained"],
            "active_coverage": itt_1x["active_coverage"],
            "directional_graded": itt_1x["directional_graded"],
            "directional_hits": itt_1x["directional_hits"],
            "directional_hit_rate": itt_1x["directional_hit_rate"],
            "wilson_low": itt_1x["wilson_low"],
            "wilson_high": itt_1x["wilson_high"],
            "avg_net_strategy_1x_pct": bs._safe_round(avg_net_strat_1x, 4),
            "avg_net_excess_1x_pct": avg_net_ex_1x,
            "avg_net_excess_2x_pct": itt_2x["avg_net_excess_return_pct"],
            "total_net_excess_1x_pct": bs._safe_round(total_net_ex_1x, 4),
            "positive_net_excess": bool(avg_net_ex_1x is not None and avg_net_ex_1x > 0.0),
        })

    # Overall & Leave-One-Ticker-Out (LOTO) breadth audit
    overall_itt_1x = bs.compute_itt_and_abstention(projected, friction_multiplier=1.0)
    overall_itt_2x = bs.compute_itt_and_abstention(projected, friction_multiplier=2.0)

    active_rows = [r for r in rows if r["directional_graded"] > 0]
    n_active_tickers = len(active_rows)
    pos_ex_tickers = sum(1 for r in active_rows if r["positive_net_excess"])
    gt50_hit_tickers = sum(
        1
        for r in active_rows
        if r["directional_hit_rate"] is not None and r["directional_hit_rate"] > 0.5
    )

    contrib_rows = [r for r in active_rows if r["total_net_excess_1x_pct"] is not None]
    total_all_ex = sum(float(r["total_net_excess_1x_pct"]) for r in contrib_rows)
    top_ticker_row = (
        max(contrib_rows, key=lambda r: (float(r["total_net_excess_1x_pct"]), r["ticker"]))
        if contrib_rows
        else None
    )
    worst_ticker_row = (
        min(contrib_rows, key=lambda r: (float(r["total_net_excess_1x_pct"]), r["ticker"]))
        if contrib_rows
        else None
    )

    top_ticker = top_ticker_row["ticker"] if top_ticker_row else None
    top_share: float | None = None
    if top_ticker_row is not None and total_all_ex > 1e-9:
        top_share = bs._safe_round(float(top_ticker_row["total_net_excess_1x_pct"]) / total_all_ex, 4)

    loto: dict[str, Any] = {
        "dropped_top_ticker": top_ticker,
        "remaining_tickers": max(0, len(rows) - (1 if top_ticker else 0)),
        "remaining_directional_graded": 0,
        "remaining_directional_hit_rate": None,
        "remaining_avg_net_excess_1x_pct": None,
        "remaining_avg_net_excess_2x_pct": None,
        "alpha_survives_drop_top_ticker": False,
    }
    if top_ticker is not None:
        rem_cells = [c for c in projected if c["ticker"] != top_ticker]
        if rem_cells:
            rem_1x = bs.compute_itt_and_abstention(rem_cells, friction_multiplier=1.0)
            rem_2x = bs.compute_itt_and_abstention(rem_cells, friction_multiplier=2.0)
            loto.update({
                "remaining_directional_graded": rem_1x["directional_graded"],
                "remaining_directional_hit_rate": rem_1x["directional_hit_rate"],
                "remaining_avg_net_excess_1x_pct": rem_1x["avg_net_excess_return_pct"],
                "remaining_avg_net_excess_2x_pct": rem_2x["avg_net_excess_return_pct"],
                "alpha_survives_drop_top_ticker": bool(
                    overall_itt_1x["avg_net_excess_return_pct"] is not None
                    and overall_itt_1x["avg_net_excess_return_pct"] > 0.0
                    and rem_1x["avg_net_excess_return_pct"] is not None
                    and rem_1x["avg_net_excess_return_pct"] > 0.0
                ),
            })

    return {
        "horizon_days": horizon_days,
        "total_n": total_n,
        "excluded_no_gt": excluded_no_gt,
        "partition_total_n": sum(r["n_cells"] for r in rows),
        "rows": rows,
        "breadth_summary": {
            "n_tickers_total": len(rows),
            "n_tickers_with_active_calls": n_active_tickers,
            "tickers_positive_net_excess": pos_ex_tickers,
            "pct_tickers_positive_net_excess": (
                bs._safe_round(pos_ex_tickers / n_active_tickers, 4)
                if n_active_tickers
                else None
            ),
            "tickers_gt_50pct_hit": gt50_hit_tickers,
            "pct_tickers_gt_50pct_hit": (
                bs._safe_round(gt50_hit_tickers / n_active_tickers, 4)
                if n_active_tickers
                else None
            ),
            "overall_directional_hit_rate": overall_itt_1x["directional_hit_rate"],
            "overall_avg_net_excess_1x_pct": overall_itt_1x["avg_net_excess_return_pct"],
            "overall_avg_net_excess_2x_pct": overall_itt_2x["avg_net_excess_return_pct"],
            "top_contributor_ticker": top_ticker,
            "top_contributor_total_net_excess_1x_pct": (
                top_ticker_row["total_net_excess_1x_pct"] if top_ticker_row else None
            ),
            "top_contributor_share_of_total_net_excess": top_share,
            "worst_contributor_ticker": worst_ticker_row["ticker"] if worst_ticker_row else None,
            "worst_contributor_total_net_excess_1x_pct": (
                worst_ticker_row["total_net_excess_1x_pct"] if worst_ticker_row else None
            ),
            "leave_one_out": loto,
        },
    }


def compute_pooled_stability_breakdowns(
    cells: Sequence[dict[str, Any]],
    *,
    horizon_days: int = 5,
    cached_regimes: dict[str, Any] | None = None,
    cached_friction: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Compute complete partition-conserving stability breakdowns for a cohort on 5d or 20d:
      1. Per-ticker (10-ticker breadth + Leave-One-Ticker-Out outlier check)
      2. Market (US 15 bps vs HKEX 40 bps)
      3. Volatility Regime (High-VIX >= 20 vs Calm-VIX < 20 vs Unknown-VIX)
      4. Friction Stress (0x Gross vs 1x Standard 15/40 bps vs 2x Stressed 30/80 bps)
    """
    projected, excluded_no_gt = _project_cells_for_horizon(cells, horizon_days)
    per_ticker = compute_per_ticker_stability(cells, horizon_days=horizon_days)
    regimes = cached_regimes if cached_regimes is not None else bs.compute_regime_breakdowns(projected)
    friction = cached_friction if cached_friction is not None else bs.compute_friction_sensitivity(projected)
    return {
        "horizon_days": horizon_days,
        "total_n": len(projected),
        "excluded_no_gt": excluded_no_gt,
        "per_ticker": per_ticker,
        "by_market": regimes["market"],
        "by_vix": regimes["vix"],
        "by_fundamentals": regimes["fundamentals"],
        "conviction_frontier": regimes["conviction_frontier"],
        "friction_stress": friction,
    }


# ── 1. Multi-Year Pooled Meta-Analysis Engine ────────────────────────────────


def _compare_pair_multi_horizon(
    cells_a: Sequence[dict[str, Any]],
    cells_b: Sequence[dict[str, Any]],
    *,
    label_a: str,
    label_b: str,
    n_resamples: int,
    block_length: int,
    seed: int,
    include_memorization: bool = False,
) -> dict[str, Any]:
    """Run paired McNemar & bootstrap comparison on BOTH 5d and 20d horizons."""
    diff_5d = bs.compare_paired_cohorts(
        cells_a,
        cells_b,
        label_a=label_a,
        label_b=label_b,
        n_resamples=n_resamples,
        block_length=block_length,
        seed=seed,
    )
    if include_memorization:
        diff_5d["memorization_assessment"] = bs._memorization_verdict(diff_5d)

    proj_a_20, _ = _project_cells_for_horizon(cells_a, 20)
    proj_b_20, _ = _project_cells_for_horizon(cells_b, 20)
    if proj_a_20 and proj_b_20:
        diff_20d = bs.compare_paired_cohorts(
            proj_a_20,
            proj_b_20,
            label_a=f"{label_a} (20d)",
            label_b=f"{label_b} (20d)",
            n_resamples=n_resamples,
            block_length=block_length,
            seed=seed + 50,
        )
        if include_memorization:
            diff_20d["memorization_assessment"] = bs._memorization_verdict(diff_20d)
        has_20d = diff_20d["matched_cells"] > 0
    else:
        diff_20d = bs.compare_paired_cohorts(
            [],
            [],
            label_a=f"{label_a} (20d)",
            label_b=f"{label_b} (20d)",
            n_resamples=n_resamples,
            block_length=block_length,
            seed=seed + 50,
        )
        if include_memorization:
            diff_20d["memorization_assessment"] = "UNDERPOWERED_MATCHED_SAMPLE"
        has_20d = False

    return {
        "has_20d": has_20d,
        "5d": diff_5d,
        "20d": diff_20d,
    }


def _collect_within_wave_blinding_pairs(
    wave_entries: list[tuple[str, dict[str, list[dict[str, Any]]]]],
    pooled_unblinded_fallback: dict[str, list[dict[str, Any]]],
    *,
    strict_dedupe: bool,
) -> tuple[
    dict[str, tuple[list[dict[str, Any]], list[dict[str, Any]]]],
    list[dict[str, Any]],
]:
    """Assemble strictly matched (unblinded, blinded) pairs per track without double counting.

    Each wave that contains blinded cells matches them against THAT SAME wave's
    unblinded cells first (preventing cross-wave price-only vs enriched mixing),
    falling back to the pooled unblinded cohort only when blinded cells were passed
    in a standalone run dict without accompanying unblinded cells.
    """
    pair_specs = (
        ("full_desk_unblinded_vs_blinded", "unblinded_full_desk", "blinded_full_desk"),
        ("full_desk_quorum_unblinded_vs_blinded", "unblinded_full_desk_quorum", "blinded_full_desk_quorum"),
        ("single_llm_unblinded_vs_blinded", "unblinded_single_llm", "blinded_single_llm"),
    )

    pooled_pairs: dict[str, tuple[list[dict[str, Any]], list[dict[str, Any]]]] = {
        pname: ([], []) for pname, _, _ in pair_specs
    }
    seen_blind_keys: dict[str, dict[tuple[str, str], str]] = {pname: {} for pname, _, _ in pair_specs}
    seen_blind_ids: dict[str, dict[str, str]] = {pname: {} for pname, _, _ in pair_specs}
    per_wave_records: list[dict[str, Any]] = []

    for w_label, w_cohorts in wave_entries:
        wave_has_any_blind = any(w_cohorts.get(bk) for _, _, bk in pair_specs)
        if not wave_has_any_blind:
            continue
        wave_pair_map: dict[str, tuple[list[dict[str, Any]], list[dict[str, Any]]]] = {}
        for pname, u_key, b_key in pair_specs:
            b_cells = w_cohorts.get(b_key) or []
            if not b_cells:
                continue
            u_source = w_cohorts.get(u_key) or pooled_unblinded_fallback.get(u_key) or []
            u_by_pair = {(c["ticker"], c["cutoff"]): c for c in u_source}

            wave_u: list[dict[str, Any]] = []
            wave_b: list[dict[str, Any]] = []
            for bc in sorted(b_cells, key=lambda r: (r["cutoff"], r["ticker"], r["cell_id"])):
                pair_key = (bc["ticker"], bc["cutoff"])
                cid = str(bc["cell_id"])
                if pair_key in seen_blind_keys[pname]:
                    prev_lbl = seen_blind_keys[pname][pair_key]
                    if strict_dedupe:
                        raise ValueError(
                            f"Duplicate blinded (ticker, cutoff) {pair_key!r} in {pname!r} "
                            f"(already seen in {prev_lbl!r}, repeated in {w_label!r})"
                        )
                    continue
                if cid in seen_blind_ids[pname]:
                    prev_lbl = seen_blind_ids[pname][cid]
                    if strict_dedupe:
                        raise ValueError(
                            f"Duplicate blinded cell_id {cid!r} in {pname!r} "
                            f"(already seen in {prev_lbl!r}, repeated in {w_label!r})"
                        )
                    continue
                seen_blind_keys[pname][pair_key] = w_label
                seen_blind_ids[pname][cid] = w_label
                wave_b.append(bc)
                pooled_pairs[pname][1].append(bc)
                if pair_key in u_by_pair:
                    uc = u_by_pair[pair_key]
                    wave_u.append(uc)
                    pooled_pairs[pname][0].append(uc)
            wave_pair_map[pname] = (wave_u, wave_b)
        if wave_pair_map:
            per_wave_records.append({"wave_label": w_label, "pairs": wave_pair_map})

    return pooled_pairs, per_wave_records


def pool_graded_results(
    run_paths_with_labels: (
        Sequence[tuple[str, str | Path | dict[str, Any]]]
        | Sequence[str | Path | dict[str, Any]]
        | Mapping[str, str | Path | dict[str, Any]]
    ),
    *,
    blinding_supplement_runs: (
        Sequence[tuple[str, str | Path | dict[str, Any]]]
        | Sequence[str | Path | dict[str, Any]]
        | Mapping[str, str | Path | dict[str, Any]]
        | None
    ) = None,
    n_resamples: int = DEFAULT_META_BOOTSTRAP_RESAMPLES,
    block_length: int = DEFAULT_BLOCK_LENGTH,
    seed: int = DEFAULT_RNG_SEED,
    strict_dedupe: bool = True,
) -> dict[str, Any]:
    """Pool arbitrary graded backtest result JSONs into a unified multi-year
    meta-analysis with year-by-year + pooled scorecards (5d & 20d), date-clustered
    (L=1) & moving-block (L=2) bootstrap CIs (B=10,000), pooled blinding
    meta-analysis (McNemar exact test + paired bootstrap delta), and stability
    breakdowns (per-ticker LOTO, US vs HKEX, High/Calm VIX, 1x vs 2x friction)."""
    run_specs = _normalize_run_specs(run_paths_with_labels)
    if not run_specs:
        raise ValueError("run_paths_with_labels must contain at least one graded run")

    loaded_waves: list[tuple[str, dict[str, list[dict[str, Any]]], dict[str, Any], dict[str, Any]]] = []
    for lbl, src in run_specs:
        cohorts_map, meta, pre_cohorts = _load_graded_run_cohorts(lbl, src)
        loaded_waves.append((lbl, cohorts_map, meta, pre_cohorts))

    # Pool primary cohorts with strict zero-duplicate cell_id & (ticker, cutoff) enforcement
    pooled_cells: dict[str, list[dict[str, Any]]] = {k: [] for k in PRIMARY_COHORT_KEYS}
    per_wave_counts: dict[str, dict[str, int]] = {k: {} for k in ALL_COHORT_KEYS}
    dedupe_skipped: dict[str, list[dict[str, str]]] = {k: [] for k in PRIMARY_COHORT_KEYS}

    for ckey in PRIMARY_COHORT_KEYS:
        seen_ids: dict[str, str] = {}
        seen_pairs: dict[tuple[str, str], str] = {}
        for lbl, w_cohorts, _meta, _pre in loaded_waves:
            w_cells = w_cohorts.get(ckey) or []
            per_wave_counts[ckey][lbl] = len(w_cells)
            for cell in sorted(w_cells, key=lambda r: (r["cutoff"], r["ticker"], r["cell_id"])):
                cid = str(cell["cell_id"])
                pair = (cell["ticker"], cell["cutoff"])
                if cid in seen_ids:
                    prev_lbl = seen_ids[cid]
                    if strict_dedupe:
                        raise ValueError(
                            f"Duplicate cell_id {cid!r} in cohort {ckey!r} "
                            f"(already seen in {prev_lbl!r}, repeated in {lbl!r})"
                        )
                    dedupe_skipped[ckey].append({
                        "reason": "duplicate_cell_id",
                        "cell_id": cid,
                        "wave": lbl,
                        "first_wave": prev_lbl,
                    })
                    continue
                if pair in seen_pairs:
                    prev_lbl = seen_pairs[pair]
                    if strict_dedupe:
                        raise ValueError(
                            f"Duplicate (ticker, cutoff) {pair!r} in cohort {ckey!r} "
                            f"(already seen in {prev_lbl!r}, repeated in {lbl!r})"
                        )
                    dedupe_skipped[ckey].append({
                        "reason": "duplicate_ticker_cutoff",
                        "cell_id": cid,
                        "wave": lbl,
                        "first_wave": prev_lbl,
                    })
                    continue
                seen_ids[cid] = lbl
                seen_pairs[pair] = lbl
                pooled_cells[ckey].append(cell)

    # Synthesize pooled deterministic baselines on the exact pooled reference universe
    ref_pool = (
        pooled_cells["unblinded_full_desk"]
        or pooled_cells["unblinded_single_llm"]
        or pooled_cells["blinded_full_desk"]
        or pooled_cells["blinded_single_llm"]
    )
    if ref_pool:
        pooled_cells["always_bullish"] = bs.build_always_bullish_baseline(ref_pool)
        pooled_cells["prior_1w_momentum"] = bs.build_prior_1w_momentum_baseline(ref_pool)
    else:
        pooled_cells["always_bullish"] = []
        pooled_cells["prior_1w_momentum"] = []

    for lbl, w_cohorts, _meta, _pre in loaded_waves:
        per_wave_counts["always_bullish"][lbl] = len(w_cohorts.get("always_bullish") or [])
        per_wave_counts["prior_1w_momentum"][lbl] = len(w_cohorts.get("prior_1w_momentum") or [])

    # Sort every pooled cohort deterministically
    for ckey in list(pooled_cells.keys()):
        pooled_cells[ckey] = sorted(
            pooled_cells[ckey],
            key=lambda r: (r["cutoff"], r["ticker"], r["cell_id"], r["mode"]),
        )

    pooled_counts = {ckey: len(pooled_cells[ckey]) for ckey in ALL_COHORT_KEYS}
    conservation_ok = {
        ckey: (sum(per_wave_counts[ckey].values()) == pooled_counts[ckey])
        for ckey in ALL_COHORT_KEYS
    }

    # Year-by-year scorecards (reuse intact precomputed wave summaries when available)
    per_wave_summaries: list[dict[str, Any]] = []
    for w_idx, (lbl, w_cohorts, meta, pre_cohorts) in enumerate(loaded_waves):
        w_sum_map: dict[str, Any] = {}
        for c_idx, ckey in enumerate(ALL_COHORT_KEYS):
            w_cells = w_cohorts.get(ckey) or []
            if w_cells:
                w_sum_map[ckey] = _summarize_wave_cohort_fast(
                    w_cells,
                    label=f"{lbl} — {COHORT_LABELS[ckey]}",
                    n_resamples=n_resamples,
                    block_length=block_length,
                    seed=seed + 5000 + w_idx * 1000 + c_idx * 50,
                    precomputed=pre_cohorts.get(ckey),
                )
        w_ref = (
            w_cohorts.get("unblinded_full_desk")
            or w_cohorts.get("unblinded_single_llm")
            or w_cohorts.get("blinded_full_desk")
            or []
        )
        w_tickers = sorted({c["ticker"] for c in w_ref if c["ticker"]})
        w_cutoffs = sorted({c["cutoff"] for c in w_ref if c["cutoff"]})
        per_wave_summaries.append({
            "wave_label": lbl,
            "meta": meta,
            "n_tickers": len(w_tickers),
            "n_cutoffs": len(w_cutoffs),
            "tickers": w_tickers,
            "cutoffs": w_cutoffs,
            "cell_counts": {ckey: len(w_cohorts.get(ckey) or []) for ckey in ALL_COHORT_KEYS if w_cohorts.get(ckey)},
            "cohorts": w_sum_map,
        })

    # 3-Year Pooled scorecards (full institutional battery with exact n_resamples)
    pooled_cohort_summaries: dict[str, Any] = {}
    for c_idx, ckey in enumerate(ALL_COHORT_KEYS):
        c_cells = pooled_cells.get(ckey) or []
        if c_cells:
            pooled_cohort_summaries[ckey] = bs.summarize_cohort(
                c_cells,
                label=f"Pooled — {COHORT_LABELS[ckey]}",
                n_resamples=n_resamples,
                block_length=block_length,
                seed=seed + c_idx * 100,
            )

    # 3-Year Pooled Paired Cross-Cohort Ablations (5d & 20d)
    paired_ablations: dict[str, Any] = {}
    ablation_specs = (
        ("full_desk_vs_single_llm", "unblinded_full_desk", "unblinded_single_llm", "Full-Desk Baseline", "Single-LLM"),
        ("quorum_vs_baseline", "unblinded_full_desk_quorum", "unblinded_full_desk", "Full-Desk Quorum", "Full-Desk Baseline"),
        ("quorum_vs_single_llm", "unblinded_full_desk_quorum", "unblinded_single_llm", "Full-Desk Quorum", "Single-LLM"),
        ("full_desk_vs_always_bullish", "unblinded_full_desk", "always_bullish", "Full-Desk Baseline", "Always-Bullish"),
        ("quorum_vs_always_bullish", "unblinded_full_desk_quorum", "always_bullish", "Full-Desk Quorum", "Always-Bullish"),
        ("full_desk_vs_prior_1w_momentum", "unblinded_full_desk", "prior_1w_momentum", "Full-Desk Baseline", "Prior-1W Momentum"),
        ("quorum_vs_prior_1w_momentum", "unblinded_full_desk_quorum", "prior_1w_momentum", "Full-Desk Quorum", "Prior-1W Momentum"),
        ("single_llm_vs_always_bullish", "unblinded_single_llm", "always_bullish", "Single-LLM", "Always-Bullish"),
    )
    for idx, (aname, ka, kb, la, lb) in enumerate(ablation_specs):
        if pooled_cells.get(ka) and pooled_cells.get(kb):
            paired_ablations[aname] = _compare_pair_multi_horizon(
                pooled_cells[ka],
                pooled_cells[kb],
                label_a=la,
                label_b=lb,
                n_resamples=n_resamples,
                block_length=block_length,
                seed=seed + 1500 + idx * 100,
                include_memorization=False,
            )

    # 3-Year Pooled Blinding Meta-Analysis (with optional blinding_supplement_runs)
    blinding_wave_entries: list[tuple[str, dict[str, list[dict[str, Any]]]]] = [
        (lbl, w_cohorts) for lbl, w_cohorts, _meta, _pre in loaded_waves
    ]
    supplement_labels: list[str] = []
    if blinding_supplement_runs:
        supp_specs = _normalize_run_specs(blinding_supplement_runs)
        for slbl, ssrc in supp_specs:
            s_cohorts, _smeta, _spre = _load_graded_run_cohorts(slbl, ssrc)
            blinding_wave_entries.append((slbl, s_cohorts))
            supplement_labels.append(slbl)

    pooled_blind_pairs, per_wave_blind_raw = _collect_within_wave_blinding_pairs(
        blinding_wave_entries,
        pooled_cells,
        strict_dedupe=strict_dedupe,
    )

    blinding_labels = {
        "full_desk_unblinded_vs_blinded": ("Full-Desk Baseline (Unblinded)", "Full-Desk Baseline (Blinded)"),
        "full_desk_quorum_unblinded_vs_blinded": ("Full-Desk Quorum (Unblinded)", "Full-Desk Quorum (Blinded)"),
        "single_llm_unblinded_vs_blinded": ("Single-LLM (Unblinded)", "Single-LLM (Blinded)"),
    }
    pooled_blinding_diffs: dict[str, Any] = {}
    pooled_blinded_cohorts_summary: dict[str, Any] = {}
    for idx, (pname, (la, lb)) in enumerate(blinding_labels.items()):
        u_cells, b_cells = pooled_blind_pairs[pname]
        if u_cells and b_cells:
            pooled_blinding_diffs[pname] = _compare_pair_multi_horizon(
                u_cells,
                b_cells,
                label_a=la,
                label_b=lb,
                n_resamples=n_resamples,
                block_length=block_length,
                seed=seed + 3000 + idx * 100,
                include_memorization=True,
            )
            pooled_blinded_cohorts_summary[pname] = {
                "n_blinded_cells": len(b_cells),
                "n_matched_unblinded_cells": len(u_cells),
                "blinded_summary": _summarize_wave_cohort_fast(
                    b_cells,
                    label=f"Pooled Blinding Pool — {lb}",
                    n_resamples=n_resamples,
                    block_length=block_length,
                    seed=seed + 3500 + idx * 100,
                ),
            }

    per_wave_blinding: list[dict[str, Any]] = []
    for w_idx, w_item in enumerate(per_wave_blind_raw):
        w_diffs: dict[str, Any] = {}
        for p_idx, (pname, (la, lb)) in enumerate(blinding_labels.items()):
            pair_tuple = w_item["pairs"].get(pname)
            if pair_tuple and pair_tuple[0] and pair_tuple[1]:
                w_diffs[pname] = _compare_pair_multi_horizon(
                    pair_tuple[0],
                    pair_tuple[1],
                    label_a=f"{w_item['wave_label']} {la}",
                    label_b=f"{w_item['wave_label']} {lb}",
                    n_resamples=min(n_resamples, 1000),
                    block_length=block_length,
                    seed=seed + 4000 + w_idx * 200 + p_idx * 50,
                    include_memorization=True,
                )
        if w_diffs:
            per_wave_blinding.append({
                "wave_label": w_item["wave_label"],
                "comparisons": w_diffs,
            })

    total_blinded_cells_matched = max(
        (d["5d"]["matched_cells"] for d in pooled_blinding_diffs.values()),
        default=0,
    )
    blinding_meta_analysis: dict[str, Any] = {
        "supplement_waves": supplement_labels,
        "total_matched_cells": total_blinded_cells_matched,
        "pooled": pooled_blinding_diffs,
        "pooled_blinded_cohorts": pooled_blinded_cohorts_summary,
        "per_wave": per_wave_blinding,
    }

    # 3-Year Pooled Stability Breakdowns (5d & 20d; reuse cached 5d regimes & friction)
    stability_breakdowns: dict[str, Any] = {}
    for ckey in STABILITY_COHORT_KEYS:
        c_cells = pooled_cells.get(ckey) or []
        if not c_cells:
            continue
        has_20d = any(c.get("actual_20d") is not None for c in c_cells)
        pooled_sum = pooled_cohort_summaries.get(ckey) or {}
        cached_5d_reg = pooled_sum.get("regimes")
        cached_5d_fric = pooled_sum.get("friction_sensitivity")
        cached_20d_fric = (
            ((pooled_sum.get("horizons") or {}).get("20d") or {}).get("friction_sensitivity")
            if has_20d and all(c.get("actual_20d") is not None for c in c_cells)
            else None
        )
        entry: dict[str, Any] = {
            "label": COHORT_LABELS[ckey],
            "5d": compute_pooled_stability_breakdowns(
                c_cells,
                horizon_days=5,
                cached_regimes=cached_5d_reg,
                cached_friction=cached_5d_fric,
            ),
            "20d": (
                compute_pooled_stability_breakdowns(
                    c_cells,
                    horizon_days=20,
                    cached_friction=cached_20d_fric,
                )
                if has_20d
                else None
            ),
        }
        stability_breakdowns[ckey] = entry

    all_tickers = sorted({c["ticker"] for c in ref_pool if c["ticker"]})
    all_cutoffs = sorted({c["cutoff"] for c in ref_pool if c["cutoff"]})
    unblinded_eff_n = (
        (pooled_cohort_summaries.get("unblinded_full_desk") or {})
        .get("itt", {})
        .get("effective_n")
    )
    quorum_eff_n_20d = (
        (pooled_cohort_summaries.get("unblinded_full_desk_quorum") or {})
        .get("horizons", {})
        .get("20d", {})
        .get("itt", {})
        .get("effective_n")
    )

    result = {
        "provenance": {
            "generated_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "git_sha": get_git_sha(),
            "waves": [lbl for lbl, _, _, _ in loaded_waves],
            "wave_sources": [meta["source_name"] for _, _, meta, _ in loaded_waves],
            "blinding_supplement_waves": supplement_labels,
            "n_waves": len(loaded_waves),
            "n_tickers": len(all_tickers),
            "tickers": all_tickers,
            "n_cutoffs": len(all_cutoffs),
            "cutoffs": all_cutoffs,
            "us_friction_bps": US_ROUND_TRIP_COST_BPS,
            "hk_friction_bps": HKEX_ROUND_TRIP_COST_BPS,
            "bootstrap_resamples": int(n_resamples),
            "moving_block_length": int(block_length),
            "rng_seed": int(seed),
            "strict_dedupe": bool(strict_dedupe),
            "unblinded_effective_n_5d": unblinded_eff_n,
            "quorum_effective_n_20d": quorum_eff_n_20d,
        },
        "pooling_conservation": {
            "per_wave_counts": per_wave_counts,
            "pooled_counts": pooled_counts,
            "conservation_ok": conservation_ok,
            "all_conserved": all(conservation_ok.values()),
            "dedupe_skipped": {k: v for k, v in dedupe_skipped.items() if v},
        },
        "per_wave": per_wave_summaries,
        "pooled_cohorts": pooled_cohort_summaries,
        "paired_ablations": paired_ablations,
        "blinding_meta_analysis": blinding_meta_analysis,
        "stability_breakdowns": stability_breakdowns,
        "pooled_cells": {k: v for k, v in pooled_cells.items() if v},
    }
    return _sanitize_json_strict(result)


# ── 2. Chief Strategist LLM Ablation Grader ──────────────────────────────────


def _parse_optional_expected_move(raw: Any) -> float | None:
    """Parse numeric ``expected_move_pct`` or strict numeric range (never prose numbers)."""
    num = bs._safe_float(raw)
    if num is not None:
        return round(num, 4)
    if isinstance(raw, str) and _NUMERIC_RANGE_RE.match(raw):
        mid = midpoint_pct(raw)
        if mid is not None and math.isfinite(mid):
            return round(float(mid), 4)
    return None


def _normalize_horizon_20d_stance(raw: Any) -> str | None:
    clean = bs._clean_direction(raw)
    if clean is None:
        return None
    if clean in {"BULLISH", "BUY", "LONG"}:
        return "BUY"
    if clean in {"BEARISH", "SELL", "SHORT", "AVOID"}:
        return "AVOID"
    if clean in {"NEUTRAL", "HOLD"}:
        return "HOLD"
    if clean == "NO_EDGE":
        return "NO_EDGE"
    return None


def _extract_chief_raw_payload(entry: dict[str, Any]) -> Any:
    """Extract raw Chief Strategist output payload from flexible shard entry shapes."""
    for key in (
        "chief_llm",
        "chief_strategist",
        "chief_response",
        "chief_verdict",
        "raw_response",
        "response",
        "output",
        "text",
        "content",
    ):
        val = entry.get(key)
        if val is None:
            continue
        if isinstance(val, str) and val.strip():
            return val
        if isinstance(val, dict) and val:
            return val
    # Direct verdict JSON entry (e.g. {"cell_id": "...", "action": "BUY", "horizons": {...}})
    if any(k in entry for k in ("action", "signal", "verdict", "horizons")):
        return entry
    return ""


def parse_chief_llm_response(raw_payload: Any) -> dict[str, Any]:
    """Strictly parse a Chief Strategist LLM response across BOTH 5d & 20d horizons.

    Priority chain (ZERO bare-word prose regex!):
      1. Direct dict / fenced or balanced JSON object (``action`` / ``signal`` /
         ``verdict`` / ``horizons.short`` / ``horizons.medium``).
      2. ``utils.structured_call.extract_structured_call`` + ``extract_horizons``.
      3. Strict standalone labeled header line (``Action: BUY``, ``Signal: SELL``,
         ``20d Stance: AVOID``) — refusal/error prose fails closed to ``unparsed=True``.

    Enforces ``NO_EDGE`` forecast hygiene: whenever 5d or 20d stance is ``NO_EDGE``,
    that horizon's ``probability_up`` and ``expected_move_pct`` are cleared to ``None``.
    """
    raw_dict: dict[str, Any] = {}
    raw_text = ""

    if isinstance(raw_payload, dict):
        # Unwrap nested {"raw_response": "..."} wrapper if present without direct verdict keys
        if not any(k in raw_payload for k in ("action", "signal", "verdict", "horizons")):
            for sub_key in ("raw_response", "response", "output", "text", "content", "chief_llm"):
                sub_val = raw_payload.get(sub_key)
                if isinstance(sub_val, str) and sub_val.strip():
                    raw_text = sub_val
                    break
                if isinstance(sub_val, dict) and sub_val:
                    raw_dict = sub_val
                    break
        else:
            raw_dict = raw_payload
    elif isinstance(raw_payload, str):
        raw_text = raw_payload

    parse_source = "unparsed"
    if not raw_dict and raw_text:
        extracted = bs._extract_raw_json_dict(raw_text)
        if extracted:
            raw_dict = extracted

    # Tier 1: Direct JSON dict
    dir_5d: str | None = None
    conv_5d: int | None = None
    prob_5d: float | None = None
    exp_5d: float | None = None
    dir_20d: str | None = None
    conv_20d: int | None = None
    prob_20d: float | None = None
    exp_20d: float | None = None
    deciding_reason = ""
    summary = ""
    horizons_out: dict[str, Any] = {}

    if raw_dict:
        horizons_raw = raw_dict.get("horizons") if isinstance(raw_dict.get("horizons"), dict) else {}
        short_block = horizons_raw.get("short") if isinstance(horizons_raw.get("short"), dict) else {}
        med_block = horizons_raw.get("medium") if isinstance(horizons_raw.get("medium"), dict) else {}

        raw_5d_sig = (
            raw_dict.get("action")
            or raw_dict.get("signal")
            or raw_dict.get("verdict")
            or short_block.get("stance")
            or short_block.get("action")
            or short_block.get("signal")
        )
        clean_5d = bs._clean_direction(raw_5d_sig)
        if clean_5d is not None:
            dir_5d = _normalize_action(clean_5d)
            parse_source = "json"

        conv_5d = bs._clean_conviction(
            raw_dict.get("conviction")
            if raw_dict.get("conviction") is not None
            else short_block.get("conviction")
        )
        prob_5d = bs._clean_prob(
            raw_dict.get("probability_up")
            if raw_dict.get("probability_up") is not None
            else short_block.get("probability_up")
        )
        exp_5d = _parse_optional_expected_move(
            raw_dict.get("expected_move_pct")
            if raw_dict.get("expected_move_pct") is not None
            else short_block.get("expected_move_pct")
        )

        # 20d medium horizon strictly isolated from 5d fields
        raw_20d_sig = (
            med_block.get("stance")
            or med_block.get("action")
            or med_block.get("signal")
            or raw_dict.get("action_20d")
            or raw_dict.get("direction_20d")
            or raw_dict.get("stance_20d")
            or raw_dict.get("predicted_direction_20d")
        )
        dir_20d = _normalize_horizon_20d_stance(raw_20d_sig)
        conv_20d = bs._clean_conviction(
            med_block.get("conviction")
            if med_block.get("conviction") is not None
            else raw_dict.get("conviction_20d")
        )
        prob_20d = bs._clean_prob(
            med_block.get("probability_up")
            if med_block.get("probability_up") is not None
            else raw_dict.get("probability_up_20d")
        )
        exp_20d = _parse_optional_expected_move(
            med_block.get("expected_move_pct")
            if med_block.get("expected_move_pct") is not None
            else raw_dict.get("expected_move_pct_20d")
        )
        if dir_20d is not None and parse_source == "unparsed":
            parse_source = "json"

        deciding_reason = str(raw_dict.get("deciding_reason") or "").strip()[:400]
        summary = str(raw_dict.get("summary") or "").strip()[:800]

        if short_block or dir_5d is not None:
            horizons_out["short"] = {
                "stance": "AVOID" if dir_5d == "SELL" else dir_5d,
                "conviction": conv_5d,
                "probability_up": prob_5d,
                "expected_move_pct": exp_5d,
                "why": str(short_block.get("why") or "").strip()[:300],
            }
        if med_block or dir_20d is not None:
            horizons_out["medium"] = {
                "stance": dir_20d,
                "conviction": conv_20d,
                "probability_up": prob_20d,
                "expected_move_pct": exp_20d,
                "why": str(med_block.get("why") or "").strip()[:300],
            }

    # Tier 2: utils.structured_call (fenced/balanced JSON via structured_call contract)
    if dir_5d is None and raw_text:
        structured = extract_structured_call(raw_text)
        st_sig = bs._clean_direction(structured.get("signal"))
        if st_sig is not None:
            dir_5d = _normalize_action(st_sig)
            parse_source = "structured_call"
            if conv_5d is None:
                conv_5d = bs._clean_conviction(structured.get("conviction"))
            if prob_5d is None:
                prob_5d = bs._clean_prob(structured.get("probability_up"))
            if exp_5d is None:
                exp_5d = _parse_optional_expected_move(structured.get("expected_move_pct"))
        if dir_20d is None:
            ex_h = structured.get("horizons") or extract_horizons(raw_text)
            med = ex_h.get("medium") if isinstance(ex_h, dict) else None
            if isinstance(med, dict):
                dir_20d = _normalize_horizon_20d_stance(med.get("stance"))
                if conv_20d is None:
                    conv_20d = bs._clean_conviction(med.get("conviction"))
                if dir_20d is not None and parse_source == "unparsed":
                    parse_source = "structured_call"

    # Tier 3: Strict standalone labeled header line (NEVER bare prose words!)
    if dir_5d is None and raw_text:
        m5 = list(_CHIEF_LABELED_5D_RE.finditer(raw_text))
        if m5:
            clean_h5 = bs._clean_direction(m5[-1].group(1))
            if clean_h5 is not None:
                dir_5d = _normalize_action(clean_h5)
                parse_source = "labeled_header"
                if conv_5d is None:
                    mc = list(_CHIEF_LABELED_CONV_RE.finditer(raw_text))
                    if mc:
                        conv_5d = bs._clean_conviction(mc[-1].group(1))
    if dir_20d is None and raw_text:
        m20 = list(_CHIEF_LABELED_20D_RE.finditer(raw_text))
        if m20:
            dir_20d = _normalize_horizon_20d_stance(m20[-1].group(1))
            if dir_20d is not None and parse_source == "unparsed":
                parse_source = "labeled_header"

    # Strict NO_EDGE forecast clearing on BOTH 5d and 20d (prevents abstained IC/Brier contamination)
    no_edge_5d_cleared = False
    if dir_5d is not None and is_abstain(dir_5d):
        if prob_5d is not None or exp_5d is not None:
            no_edge_5d_cleared = True
        prob_5d = None
        exp_5d = None
        if "short" in horizons_out:
            horizons_out["short"]["probability_up"] = None
            horizons_out["short"]["expected_move_pct"] = None

    no_edge_20d_cleared = False
    if dir_20d is not None and is_abstain(dir_20d):
        if prob_20d is not None or exp_20d is not None:
            no_edge_20d_cleared = True
        prob_20d = None
        exp_20d = None
        if "medium" in horizons_out:
            horizons_out["medium"]["probability_up"] = None
            horizons_out["medium"]["expected_move_pct"] = None

    # Default conviction only when a valid stance was parsed
    if dir_5d is not None and conv_5d is None:
        conv_5d = 1 if is_abstain(dir_5d) else 3
    if dir_20d is not None and conv_20d is None:
        conv_20d = 1 if is_abstain(dir_20d) else 3

    if dir_5d is not None and "short" not in horizons_out:
        horizons_out["short"] = {
            "stance": "AVOID" if dir_5d == "SELL" else dir_5d,
            "conviction": conv_5d,
            "probability_up": prob_5d,
            "expected_move_pct": exp_5d,
        }
    if dir_20d is not None and "medium" not in horizons_out:
        horizons_out["medium"] = {
            "stance": dir_20d,
            "conviction": conv_20d,
            "probability_up": prob_20d,
            "expected_move_pct": exp_20d,
        }

    unparsed = dir_5d is None
    return {
        "predicted_direction": dir_5d,
        "conviction": conv_5d,
        "probability_up": prob_5d,
        "expected_move_pct": exp_5d,
        "predicted_direction_20d": dir_20d,
        "conviction_20d": conv_20d,
        "probability_up_20d": prob_20d,
        "expected_move_pct_20d": exp_20d,
        "horizons": horizons_out or None,
        "deciding_reason": deciding_reason,
        "summary": summary,
        "unparsed": unparsed,
        "unparsed_20d": dir_20d is None,
        "parse_source": parse_source,
        "no_edge_5d_cleared": no_edge_5d_cleared,
        "no_edge_20d_cleared": no_edge_20d_cleared,
    }


def _infer_ticker_cutoff_from_cell_id(cell_id: str) -> tuple[str, str]:
    """Best-effort parse of ``(TICKER, CUTOFF)`` from standard cell_id conventions
    such as ``t1c__NVDA__2026-03-06`` or ``NVDA|2026-03-06``."""
    cid = str(cell_id or "").strip()
    if not cid:
        return "", ""
    if "__" in cid:
        parts = [p.strip() for p in cid.split("__") if p.strip()]
        if len(parts) >= 3 and _CELL_ID_ISO_DATE_RE.fullmatch(parts[-1]):
            return parts[-2].upper(), parts[-1]
        if len(parts) >= 2 and _CELL_ID_ISO_DATE_RE.fullmatch(parts[0]):
            return parts[1].upper(), parts[0]
    if "|" in cid:
        parts = [p.strip() for p in cid.split("|") if p.strip()]
        if len(parts) >= 2 and _CELL_ID_ISO_DATE_RE.fullmatch(parts[1][:10]):
            return parts[0].upper(), parts[1][:10]
    return "", ""


def _load_merged_ground_truth(
    ground_truth_paths: Sequence[str | Path | dict[str, Any] | list[Any]] | str | Path | dict[str, Any] | list[Any],
) -> tuple[
    dict[tuple[str, str, bool], dict[str, Any]],
    dict[tuple[str, str], dict[str, Any]],
    dict[str, dict[str, Any]],
]:
    if isinstance(ground_truth_paths, (str, Path, dict)):
        sources: Sequence[Any] = [ground_truth_paths]
    elif isinstance(ground_truth_paths, list) and ground_truth_paths and all(isinstance(x, dict) and ("ticker" in x or "cell_id" in x) for x in ground_truth_paths):
        sources = [ground_truth_paths]
    else:
        sources = list(ground_truth_paths)

    merged_pair_anon: dict[tuple[str, str, bool], dict[str, Any]] = {}
    merged_pair: dict[tuple[str, str], dict[str, Any]] = {}
    merged_id: dict[str, dict[str, Any]] = {}

    for src in sources:
        payload = bs._load_json_input(src)
        by_pa, by_p, by_id, _meta = bs._index_ground_truth(payload)
        merged_pair_anon.update(by_pa)
        for k, v in by_p.items():
            if k not in merged_pair or not bs._infer_anonymize(v):
                merged_pair[k] = v
        merged_id.update(by_id)
    return merged_pair_anon, merged_pair, merged_id


def _load_comparator_cohorts(
    baseline_results_paths: Sequence[str | Path | dict[str, Any]] | str | Path | dict[str, Any] | None,
) -> dict[str, list[dict[str, Any]]]:
    """Pool comparator cohorts (Rule-Based, Calibrated Quorum, Single-LLM) from
    one or more graded backtest result JSONs."""
    if baseline_results_paths is None:
        return {}
    if isinstance(baseline_results_paths, (str, Path, dict)):
        sources: Sequence[Any] = [baseline_results_paths]
    else:
        sources = list(baseline_results_paths)
    if not sources:
        return {}

    pooled: dict[str, dict[tuple[str, str], dict[str, Any]]] = {
        "deterministic_rule_based": {},
        "calibrated_quorum": {},
        "single_llm": {},
    }
    key_map = (
        ("unblinded_full_desk", "deterministic_rule_based"),
        ("unblinded_full_desk_quorum", "calibrated_quorum"),
        ("unblinded_single_llm", "single_llm"),
    )

    for idx, src in enumerate(sources, start=1):
        cohorts_map, _meta, _pre = _load_graded_run_cohorts(f"Baseline_{idx}", src)
        for src_key, dst_key in key_map:
            for cell in cohorts_map.get(src_key) or []:
                pair = (cell["ticker"], cell["cutoff"])
                if pair in pooled[dst_key]:
                    raise ValueError(
                        f"Duplicate (ticker, cutoff) {pair!r} across baseline_results_paths in {dst_key!r}"
                    )
                pooled[dst_key][pair] = cell

    return {
        k: [v[p] for p in sorted(v.keys(), key=lambda x: (x[1], x[0]))]
        for k, v in pooled.items()
        if v
    }


def grade_chief_llm_outputs(
    chief_shards: Sequence[str | Path | dict[str, Any] | list[Any]] | str | Path | dict[str, Any] | list[Any],
    ground_truth_paths: Sequence[str | Path | dict[str, Any] | list[Any]] | str | Path | dict[str, Any] | list[Any],
    baseline_results_paths: Sequence[str | Path | dict[str, Any]] | str | Path | dict[str, Any] | None = None,
    *,
    model_label: str = "Chief Strategist LLM",
    n_resamples: int = DEFAULT_META_BOOTSTRAP_RESAMPLES,
    block_length: int = DEFAULT_BLOCK_LENGTH,
    seed: int = DEFAULT_RNG_SEED,
    output_json_path: str | Path | None = None,
    report_md_path: str | Path | None = None,
) -> dict[str, Any]:
    """Deterministically grade raw Chief Strategist LLM JSON outputs against
    segregated ground truth across 5d + 20d (1x & 2x frictions) and compare
    head-to-head (exact McNemar + paired bootstrap) against Deterministic
    Rule-Based, Calibrated Quorum, and Single-LLM on matched cells."""
    gt_by_pa, gt_by_pair, gt_by_id = _load_merged_ground_truth(ground_truth_paths)

    shard_payloads = bs._expand_shard_sources(chief_shards)
    raw_entries: list[dict[str, Any]] = []
    for sp in shard_payloads:
        raw_entries.extend(bs._extract_raw_entries(sp))

    if not raw_entries:
        raise ValueError("No Chief Strategist LLM entries found in chief_shards")

    graded_cells: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    seen_pairs: set[tuple[str, str]] = set()
    unmatched_ids: list[str] = []

    parse_counts: dict[str, int] = {
        "json": 0,
        "structured_call": 0,
        "labeled_header": 0,
        "unparsed": 0,
        "error": 0,
        "no_edge_5d_cleared": 0,
        "no_edge_20d_cleared": 0,
    }

    for idx, entry in enumerate(raw_entries):
        cid = str(entry.get("cell_id") or "").strip()
        gt_rec = bs._resolve_gt_for_entry(entry, gt_by_pa, gt_by_pair, gt_by_id)
        if not gt_rec and cid:
            inf_tk, inf_cut = _infer_ticker_cutoff_from_cell_id(cid)
            if inf_tk and inf_cut:
                anon_hint = bs._infer_anonymize(entry)
                gt_rec = gt_by_pa.get((inf_tk, inf_cut, anon_hint)) or gt_by_pair.get((inf_tk, inf_cut)) or {}

        ticker = str(gt_rec.get("ticker") or entry.get("ticker") or "").strip().upper()
        cutoff = str(gt_rec.get("cutoff") or "") or bs._cell_cutoff(entry)
        if not ticker or not cutoff:
            inf_tk, inf_cut = _infer_ticker_cutoff_from_cell_id(cid)
            ticker = ticker or inf_tk
            cutoff = cutoff or inf_cut

        if not gt_rec:
            unmatched_ids.append(cid or f"row_{idx}")
        if not ticker or not cutoff:
            raise ValueError(f"Chief Strategist entry {cid or idx!r} missing ticker/cutoff and not found in ground truth")

        eff_cid = cid or str(gt_rec.get("cell_id") or f"{ticker}|{cutoff}")
        if eff_cid in seen_ids:
            raise ValueError(f"Duplicate cell_id {eff_cid!r} in chief_shards")
        if (ticker, cutoff) in seen_pairs:
            raise ValueError(f"Duplicate (ticker, cutoff) {(ticker, cutoff)!r} in chief_shards")
        seen_ids.add(eff_cid)
        seen_pairs.add((ticker, cutoff))

        company = str(gt_rec.get("company") or entry.get("company") or _resolve_company_name(ticker))
        sector = str(gt_rec.get("sector") or entry.get("sector") or "")
        actual = bs._cell_actual(gt_rec)
        actual_20d = bs._cell_actual_20d(gt_rec)
        vix_val = bs._extract_vix_level(entry, gt_rec)
        regime_meta = {
            "vix": bs._safe_round(vix_val, 4),
            "vix_regime": bs._vix_regime_label(vix_val),
            "has_fundamentals": bs._has_pit_fundamentals(entry, gt_rec),
        }

        if entry.get("error"):
            parse_counts["error"] += 1
            graded_cells.append(
                bs._normalize_cell({
                    "cell_id": eff_cid,
                    "ticker": ticker,
                    "company": company,
                    "sector": sector,
                    "cutoff": cutoff,
                    "market": market_of(ticker),
                    "mode": "chief-llm",
                    "anonymize": bs._infer_anonymize(entry, gt_rec),
                    "model": str(entry.get("model") or model_label),
                    "error": str(entry["error"]),
                    "actual": actual,
                    "actual_20d": actual_20d,
                    "regime_meta": regime_meta,
                })
            )
            continue

        raw_payload = _extract_chief_raw_payload(entry)
        parsed = parse_chief_llm_response(raw_payload)
        src_bucket = parsed["parse_source"]
        parse_counts[src_bucket] = parse_counts.get(src_bucket, 0) + 1
        if parsed["no_edge_5d_cleared"]:
            parse_counts["no_edge_5d_cleared"] += 1
        if parsed["no_edge_20d_cleared"]:
            parse_counts["no_edge_20d_cleared"] += 1

        norm_cell = bs._normalize_cell({
            "cell_id": eff_cid,
            "ticker": ticker,
            "company": company,
            "sector": sector,
            "cutoff": cutoff,
            "market": market_of(ticker),
            "mode": "chief-llm",
            "anonymize": bs._infer_anonymize(entry, gt_rec),
            "model": str(entry.get("model") or model_label),
            "predicted_direction": parsed["predicted_direction"],
            "conviction": parsed["conviction"],
            "probability_up": parsed["probability_up"],
            "expected_move_pct": parsed["expected_move_pct"],
            "actual": actual,
            "actual_20d": actual_20d,
            "predicted_direction_20d": parsed["predicted_direction_20d"],
            "conviction_20d": parsed["conviction_20d"],
            "probability_up_20d": parsed["probability_up_20d"],
            "expected_move_pct_20d": parsed["expected_move_pct_20d"],
            "regime_meta": regime_meta,
            "house_horizons": parsed["horizons"],
            "house_verdict": (
                {
                    "action": parsed["predicted_direction"],
                    "conviction": parsed["conviction"],
                    "deciding_reason": parsed["deciding_reason"],
                    "summary": parsed["summary"],
                    "synthesizer": "chief_strategist_llm",
                    "parse_source": parsed["parse_source"],
                }
                if parsed["predicted_direction"] is not None
                else None
            ),
        })
        norm_cell["unparsed"] = parsed["unparsed"]
        norm_cell["parse_source"] = parsed["parse_source"]
        graded_cells.append(norm_cell)

    graded_cells.sort(key=lambda r: (r["cutoff"], r["ticker"], r["cell_id"]))

    chief_summary = bs.summarize_cohort(
        graded_cells,
        label=model_label,
        n_resamples=n_resamples,
        block_length=block_length,
        seed=seed,
    )
    has_20d = any(c.get("actual_20d") is not None for c in graded_cells)
    chief_stability = {
        "5d": compute_pooled_stability_breakdowns(
            graded_cells,
            horizon_days=5,
            cached_regimes=chief_summary.get("regimes"),
            cached_friction=chief_summary.get("friction_sensitivity"),
        ),
        "20d": (
            compute_pooled_stability_breakdowns(
                graded_cells,
                horizon_days=20,
                cached_friction=((chief_summary.get("horizons") or {}).get("20d") or {}).get("friction_sensitivity")
                if all(c.get("actual_20d") is not None for c in graded_cells)
                else None,
            )
            if has_20d
            else None
        ),
    }

    # Build deterministic baselines on exact Chief-LLM universe
    always_bull_cells = bs.build_always_bullish_baseline(graded_cells)
    prior_1w_cells = bs.build_prior_1w_momentum_baseline(graded_cells)

    # Load and align comparator cohorts (Rule-Based, Quorum, Single-LLM) to exact Chief universe
    chief_pair_set = {(c["ticker"], c["cutoff"]) for c in graded_cells}
    raw_comparators = _load_comparator_cohorts(baseline_results_paths)
    matched_comparators: dict[str, list[dict[str, Any]]] = {
        "always_bullish": always_bull_cells,
        "prior_1w_momentum": prior_1w_cells,
    }
    for comp_key, comp_cells in raw_comparators.items():
        aligned = [c for c in comp_cells if (c["ticker"], c["cutoff"]) in chief_pair_set]
        if aligned:
            matched_comparators[comp_key] = aligned

    comparator_labels = {
        "deterministic_rule_based": "Deterministic Rule-Based",
        "calibrated_quorum": "Calibrated Quorum",
        "single_llm": "Single-LLM",
        "always_bullish": "Always-Bullish Baseline",
        "prior_1w_momentum": "Prior-1W Momentum Baseline",
    }
    comparator_summaries: dict[str, Any] = {}
    for idx, (ckey, clabel) in enumerate(comparator_labels.items()):
        c_cells = matched_comparators.get(ckey)
        if c_cells:
            comparator_summaries[ckey] = bs.summarize_cohort(
                c_cells,
                label=clabel,
                n_resamples=n_resamples,
                block_length=block_length,
                seed=seed + 500 + idx * 100,
            )

    # Paired head-to-head comparisons (5d & 20d)
    head_to_head: dict[str, Any] = {}
    h2h_specs = (
        ("chief_llm_vs_rule_based", "deterministic_rule_based", "Deterministic Rule-Based"),
        ("chief_llm_vs_quorum", "calibrated_quorum", "Calibrated Quorum"),
        ("chief_llm_vs_single_llm", "single_llm", "Single-LLM"),
        ("chief_llm_vs_always_bullish", "always_bullish", "Always-Bullish"),
        ("chief_llm_vs_prior_1w_momentum", "prior_1w_momentum", "Prior-1W Momentum"),
    )
    for idx, (hname, comp_key, comp_label) in enumerate(h2h_specs):
        comp_cells = matched_comparators.get(comp_key)
        if comp_cells:
            head_to_head[hname] = _compare_pair_multi_horizon(
                graded_cells,
                comp_cells,
                label_a=model_label,
                label_b=comp_label,
                n_resamples=n_resamples,
                block_length=block_length,
                seed=seed + 2000 + idx * 100,
                include_memorization=False,
            )

    # Also compute comparator-vs-comparator on the exact matched subset for 4-way completeness
    if matched_comparators.get("calibrated_quorum") and matched_comparators.get("deterministic_rule_based"):
        head_to_head["quorum_vs_rule_based"] = _compare_pair_multi_horizon(
            matched_comparators["calibrated_quorum"],
            matched_comparators["deterministic_rule_based"],
            label_a="Calibrated Quorum",
            label_b="Deterministic Rule-Based",
            n_resamples=n_resamples,
            block_length=block_length,
            seed=seed + 2600,
            include_memorization=False,
        )

    tickers = sorted({c["ticker"] for c in graded_cells if c["ticker"]})
    cutoffs = sorted({c["cutoff"] for c in graded_cells if c["cutoff"]})

    result = {
        "provenance": {
            "generated_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "git_sha": get_git_sha(),
            "model_label": _scrub_local_paths(model_label),
            "n_cells": len(graded_cells),
            "n_tickers": len(tickers),
            "tickers": tickers,
            "n_cutoffs": len(cutoffs),
            "cutoffs": cutoffs,
            "us_friction_bps": US_ROUND_TRIP_COST_BPS,
            "hk_friction_bps": HKEX_ROUND_TRIP_COST_BPS,
            "bootstrap_resamples": int(n_resamples),
            "moving_block_length": int(block_length),
            "rng_seed": int(seed),
            "unmatched_gt_cell_ids": unmatched_ids,
        },
        "parse_breakdown": parse_counts,
        "chief_summary": chief_summary,
        "chief_stability": chief_stability,
        "comparator_summaries": comparator_summaries,
        "head_to_head": head_to_head,
        "graded_cells": graded_cells,
    }
    clean_result = _sanitize_json_strict(result)

    if report_md_path is not None:
        md_text = render_chief_llm_report(clean_result)
        mp = Path(report_md_path)
        mp.parent.mkdir(parents=True, exist_ok=True)
        mp.write_text(md_text, encoding="utf-8")
    if output_json_path is not None:
        jp = Path(output_json_path)
        jp.parent.mkdir(parents=True, exist_ok=True)
        jp.write_text(
            json.dumps(clean_result, indent=2, ensure_ascii=False, allow_nan=False),
            encoding="utf-8",
        )
    return clean_result


# ── 3. Publication-Grade Markdown & Strict JSON Report Renderers ─────────────


def _fmt_pct(val: float | None, *, signed: bool = False, digits: int = 1) -> str:
    return bs._fmt_pct(val, signed=signed, digits=digits)


def _fmt_pp(val: float | None, *, signed: bool = True, digits: int = 2) -> str:
    return bs._fmt_pp(val, signed=signed, digits=digits)


def _fmt_num(val: float | None, *, signed: bool = False, digits: int = 3) -> str:
    return bs._fmt_num(val, signed=signed, digits=digits)


def _fmt_ci(boot: dict[str, Any] | None, *, as_percent: bool = False, as_pp: bool = False) -> str:
    return bs._fmt_ci(boot, as_percent=as_percent, as_pp=as_pp)


def _horizon_block(cohort_summary: dict[str, Any], hkey: str) -> dict[str, Any] | None:
    mh = cohort_summary.get("horizons") or {}
    blk = mh.get(hkey)
    if isinstance(blk, dict) and blk.get("available"):
        return blk
    if hkey == "5d" and cohort_summary.get("itt"):
        return {
            "available": True,
            "itt": cohort_summary["itt"],
            "bootstrap": cohort_summary["bootstrap"],
            "rank_ic": cohort_summary["rank_ic"],
            "calibration": cohort_summary["calibration"],
            "portfolio": cohort_summary["portfolio"],
            "friction_sensitivity": cohort_summary["friction_sensitivity"],
        }
    return None


def _render_scorecard_row(label: str, blk: dict[str, Any]) -> str:
    itt = blk["itt"]
    ic = blk["rank_ic"]
    cal = blk["calibration"]
    pf = blk["portfolio"]
    f2x = (blk.get("friction_sensitivity") or {}).get("stressed_2x") or {}
    dhr = (
        f"{itt['directional_hit_rate']:.1%} ({itt['directional_hits']}/{itt['directional_graded']})"
        if itt["directional_hit_rate"] is not None
        else "n/a"
    )
    ci = (
        f"[{itt['wilson_low']:.1%}, {itt['wilson_high']:.1%}]"
        if itt["wilson_low"] is not None
        else "n/a"
    )
    b_txt = (
        f"{_fmt_num(cal['brier_score'], digits=4)} / {_fmt_num(cal['brier_skill_score'], signed=True, digits=3)}"
        if cal["brier_score"] is not None
        else "n/a"
    )
    lo = pf["long_only"]
    ls = pf["long_short"]
    lo_txt = f"{_fmt_pp(lo['compounded_return_pct'])} ({_fmt_num(lo['annualized_sharpe'], signed=True, digits=2)})"
    ls_txt = f"{_fmt_pp(ls['compounded_return_pct'])} ({_fmt_num(ls['annualized_sharpe'], signed=True, digits=2)})"
    return (
        f"| {label} | {itt['attempted']} | {_fmt_pct(itt['abstain_rate'])} | "
        f"{_fmt_pct(itt['active_coverage'])} | {itt['effective_n']} | {dhr} | {ci} | "
        f"{_fmt_pp(itt['avg_net_excess_return_pct'])} | {_fmt_pp(f2x.get('avg_net_excess_return_pct'))} | "
        f"{_fmt_num(ic['pooled_rank_ic'], signed=True, digits=4)} | {b_txt} | "
        f"{lo_txt} | {ls_txt} | {_fmt_pp(ls['max_drawdown_pct'], signed=False)} |"
    )


def _render_benchmark_bh_row(label: str, blk: dict[str, Any]) -> str | None:
    bh = (blk.get("portfolio") or {}).get("benchmark_bh")
    if not bh or not bh.get("periods"):
        return None
    btks = "/".join(bh.get("benchmark_tickers_used") or ["SPY", "2800.HK"])
    comp = f"{_fmt_pp(bh['compounded_return_pct'])} ({_fmt_num(bh['annualized_sharpe'], signed=True, digits=2)})"
    return (
        f"| {label} ({btks} B&H) | {bh['periods']}p | — | 100.0% | — | — | — | "
        f"+0.00% | +0.00% | — | — | {comp} | — | {_fmt_pp(bh['max_drawdown_pct'], signed=False)} |"
    )


def _render_paired_row(d: dict[str, Any], *, include_assessment: bool = False) -> str:
    mc = d["mcnemar_graded"]
    bh = d["paired_bootstrap_hit_delta"]["date_clustered"]
    bex = d["paired_bootstrap_net_excess_delta_pct"]["date_clustered"]
    bex_mb = d["paired_bootstrap_net_excess_delta_pct"]["moving_block"]
    mc_txt = (
        f"{mc['n10_a_only']}/{mc['n01_b_only']} (p={mc['exact_p_value']:.4f})"
        if mc["exact_p_value"] is not None
        else "n/a"
    )
    ex_txt = (
        f"{_fmt_pp(bex['observed'])} {_fmt_ci(bex, as_pp=True)}"
        if bex["observed"] is not None
        else "n/a"
    )
    ex_mb_txt = _fmt_ci(bex_mb, as_pp=True) if bex_mb["ci_low"] is not None else "n/a"
    tail = f" | {d.get('memorization_assessment', '—')} |" if include_assessment else " |"
    return (
        f"| {d['label_a']} vs {d['label_b']} | {d['matched_cells']} | {d['both_graded_cells']} | "
        f"{_fmt_pct(mc['hit_rate_a'])} | {_fmt_pct(mc['hit_rate_b'])} | {_fmt_pct(mc['hit_rate_delta'], signed=True)} | "
        f"{mc_txt} | {_fmt_ci(bh, as_percent=True)} | {ex_txt} | {ex_mb_txt} | "
        f"{_fmt_pct(d['signal_agreement_rate'])} | {_fmt_pct(d['direction_flip_rate'])}{tail}"
    )


def _append_chief_llm_sections(lines: list[str], chief_eval: dict[str, Any], *, section_prefix: str) -> None:
    A = lines.append
    prov = chief_eval.get("provenance") or {}
    pb = chief_eval.get("parse_breakdown") or {}
    chief_sum = chief_eval.get("chief_summary") or {}
    comp_sums = chief_eval.get("comparator_summaries") or {}
    h2h = chief_eval.get("head_to_head") or {}

    A(f"\n## {section_prefix}. Chief Strategist LLM Synthesis Ablation\n")
    A(
        f"> Model: `{prov.get('model_label', 'Chief Strategist LLM')}` · "
        f"Cells: `{prov.get('n_cells', 0)}` across `{prov.get('n_cutoffs', 0)}` cutoffs × `{prov.get('n_tickers', 0)}` tickers · "
        f"Parse breakdown: `json={pb.get('json', 0)}`, `structured_call={pb.get('structured_call', 0)}`, "
        f"`labeled_header={pb.get('labeled_header', 0)}`, `unparsed={pb.get('unparsed', 0)}`, "
        f"`error={pb.get('error', 0)}` · `NO_EDGE` forecasts cleared: `5d={pb.get('no_edge_5d_cleared', 0)}`, "
        f"`20d={pb.get('no_edge_20d_cleared', 0)}`.\n"
    )

    ordered_arms: list[tuple[str, dict[str, Any]]] = [
        (prov.get("model_label", "Chief Strategist LLM"), chief_sum),
    ]
    for ckey, clabel in (
        ("deterministic_rule_based", "Deterministic Rule-Based"),
        ("calibrated_quorum", "Calibrated Quorum"),
        ("single_llm", "Single-LLM"),
        ("always_bullish", "Always-Bullish Baseline"),
        ("prior_1w_momentum", "Prior-1W Momentum Baseline"),
    ):
        if ckey in comp_sums:
            ordered_arms.append((clabel, comp_sums[ckey]))

    for hkey, hlabel in (("5d", "5-Trading-Day Short Horizon"), ("20d", "20-Trading-Day Medium Horizon")):
        avail_arms = [(lbl, _horizon_block(s, hkey)) for lbl, s in ordered_arms]
        avail_arms = [(lbl, blk) for lbl, blk in avail_arms if blk is not None]
        if not avail_arms:
            continue
        A(f"### {section_prefix}A. Matched 4-Way Scorecard — {hlabel}\n")
        A(
            "| Strategy | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | "
            "Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |"
        )
        A("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
        for lbl, blk in avail_arms:
            A(_render_scorecard_row(lbl, blk))
        bh_row = _render_benchmark_bh_row("Benchmark", avail_arms[0][1])
        if bh_row:
            A(bh_row)
        A("")

    # Paired McNemar & Bootstrap Head-to-Head Table
    if h2h:
        for hkey, hlabel in (("5d", "5d Short Horizon"), ("20d", "20d Medium Horizon")):
            rows_h = [
                v[hkey]
                for v in h2h.values()
                if isinstance(v, dict)
                and (hkey == "5d" or v.get("has_20d"))
                and isinstance(v.get(hkey), dict)
                and v[hkey].get("matched_cells", 0) > 0
            ]
            if not rows_h:
                continue
            A(f"### {section_prefix}B. Paired McNemar & Bootstrap Head-to-Head ({hlabel})\n")
            A(
                "| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | "
                "McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex (L=1) | Boot Δ Net Ex CI (L=2) | Agree % | Flip % |"
            )
            A("|---|---|---|---|---|---|---|---|---|---|---|---|")
            for d in rows_h:
                A(_render_paired_row(d, include_assessment=False))
            A("")


def render_chief_llm_report(chief_eval: dict[str, Any]) -> str:
    """Render standalone Markdown report for ``grade_chief_llm_outputs``."""
    lines: list[str] = [
        f"# MarketPulse Chief Strategist LLM Synthesis Ablation — {chief_eval.get('provenance', {}).get('model_label', 'Chief Strategist LLM')}\n"
    ]
    _append_chief_llm_sections(lines, chief_eval, section_prefix="1")
    return _scrub_local_paths("\n".join(lines).rstrip() + "\n")


def render_campaign_report(
    pooled_meta: dict[str, Any],
    *,
    chief_llm_eval: dict[str, Any] | None = None,
    prospective_summary: dict[str, Any] | None = None,
    title: str = "MarketPulse 3-Year Multi-Wave Pooled Meta-Analysis & Campaign Report",
    output_md_path: str | Path | None = None,
    output_json_path: str | Path | None = None,
) -> dict[str, Any]:
    """Render publication-grade Master Campaign Markdown report and strict JSON
    payload (`allow_nan=False`, zero local user-directory path leaks)."""
    prov = pooled_meta.get("provenance") or {}
    cons = pooled_meta.get("pooling_conservation") or {}
    per_wave = pooled_meta.get("per_wave") or []
    pooled_cohorts = pooled_meta.get("pooled_cohorts") or {}
    paired_abl = pooled_meta.get("paired_ablations") or {}
    blinding = pooled_meta.get("blinding_meta_analysis") or {}
    stability = pooled_meta.get("stability_breakdowns") or {}

    lines: list[str] = []
    A = lines.append

    A(f"# {_scrub_local_paths(title)}\n")
    A(
        "> **LLM Pretraining Knowledge-Cutoff Caveat:** Historical cutoffs that precede a model's "
        "pretraining cutoff may reflect parametric memory rather than pure out-of-sample alpha. "
        "Compare unblinded pooled results against the matched `--anonymize` Blinding Meta-Analysis "
        "(Section 3) and strictly prospective live calls in the Frozen Weekly Ledger.\n"
    )
    A(
        f"> Generated: `{prov.get('generated_at_utc', '')}` · "
        f"`git_sha={prov.get('git_sha', 'unknown')}` · "
        f"`waves={', '.join(prov.get('waves') or [])}` · "
        f"`cutoffs={prov.get('n_cutoffs', 0)}` · `tickers={prov.get('n_tickers', 0)}` · "
        f"`unblinded_effective_n_5d={prov.get('unblinded_effective_n_5d')}` · "
        f"`frictions={prov.get('us_friction_bps', US_ROUND_TRIP_COST_BPS):.0f}/{prov.get('hk_friction_bps', HKEX_ROUND_TRIP_COST_BPS):.0f} bps (1x)` & "
        f"`{prov.get('us_friction_bps', US_ROUND_TRIP_COST_BPS) * 2:.0f}/{prov.get('hk_friction_bps', HKEX_ROUND_TRIP_COST_BPS) * 2:.0f} bps (2x)` · "
        f"`bootstrap B={prov.get('bootstrap_resamples', DEFAULT_META_BOOTSTRAP_RESAMPLES)}` "
        f"(`block_L={prov.get('moving_block_length', DEFAULT_BLOCK_LENGTH)}`, `seed={prov.get('rng_seed', DEFAULT_RNG_SEED)}`) · "
        f"`pooling_conservation={'PASS' if cons.get('all_conserved') else 'CHECK'}`\n"
    )

    # ── Section 1: Year-by-Year & 3-Year Pooled Scorecards (5d & 20d) ──
    A("## 1. Year-by-Year & 3-Year Pooled Executive Scorecards (5d & 20d)\n")
    scorecard_order = (
        ("unblinded_full_desk", "Full-Desk Baseline"),
        ("unblinded_full_desk_quorum", "Full-Desk Calibrated Quorum"),
        ("unblinded_single_llm", "Single-LLM"),
        ("always_bullish", "Always-Bullish"),
        ("prior_1w_momentum", "Prior-1W Momentum"),
    )

    for hkey, hlabel in (("5d", "5-Trading-Day Short Horizon"), ("20d", "20-Trading-Day Medium Horizon")):
        pooled_rows: list[tuple[str, dict[str, Any]]] = []
        for ckey, clabel in scorecard_order:
            csum = pooled_cohorts.get(ckey)
            if csum:
                blk = _horizon_block(csum, hkey)
                if blk is not None:
                    pooled_rows.append((f"**Pooled — {clabel}**", blk))
        if not pooled_rows:
            continue

        A(f"### 1.{1 if hkey == '5d' else 2}. {hlabel} — 3-Year Pooled Scorecard\n")
        A(
            "| Cohort | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | "
            "Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |"
        )
        A("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
        for lbl, blk in pooled_rows:
            A(_render_scorecard_row(lbl, blk))
        bh_row = _render_benchmark_bh_row("**Pooled Benchmark**", pooled_rows[0][1])
        if bh_row:
            A(bh_row)
        A("")

        # Year-by-Year table for the same horizon
        A(f"#### Year-by-Year Breakdown ({hlabel})\n")
        A(
            "| Wave / Year | Cohort | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | "
            "Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |"
        )
        A("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
        for w in per_wave:
            wlbl = w["wave_label"]
            w_cohorts = w.get("cohorts") or {}
            first_blk: dict[str, Any] | None = None
            for ckey, clabel in scorecard_order:
                csum = w_cohorts.get(ckey)
                if not csum:
                    continue
                blk = _horizon_block(csum, hkey)
                if blk is None:
                    continue
                if first_blk is None:
                    first_blk = blk
                row_txt = _render_scorecard_row(clabel, blk)
                A(f"| {wlbl} {row_txt}")
            if first_blk is not None:
                wbh = _render_benchmark_bh_row("Benchmark", first_blk)
                if wbh:
                    A(f"| {wlbl} {wbh}")
        A("")

    # ── Section 2: 3-Year Pooled Date-Clustered & Moving-Block Bootstrap ──
    A("## 2. 3-Year Pooled Bootstrap Significance (Date-Clustered L=1 & Moving-Block L=2)\n")
    A("| Horizon | Cohort | Metric | Scheme | Observed | 95% Bootstrap CI | One-Sided p (>0) | Two-Sided p | Dates (N obs) |")
    A("|---|---|---|---|---|---|---|---|---|")
    for hkey, hlabel in (("5d", "5d"), ("20d", "20d")):
        for ckey in ("unblinded_full_desk", "unblinded_full_desk_quorum", "unblinded_single_llm"):
            csum = pooled_cohorts.get(ckey)
            if not csum:
                continue
            blk = _horizon_block(csum, hkey)
            if blk is None:
                continue
            boot = blk["bootstrap"]
            for mkey, mlabel, as_pct, as_pp in (
                ("active_hit_lift_vs_always_bullish", "Hit Lift vs Always-Bull", True, False),
                ("active_hit_lift_vs_coin", "Hit Lift vs 50% Coin", True, False),
                ("net_excess_return_pct", "Net Excess Return (1x)", False, True),
            ):
                for skey, slabel in (
                    ("date_clustered", "Cluster (L=1)"),
                    ("moving_block", f"Block (L={boot['moving_block_length']})"),
                ):
                    b = boot[mkey][skey]
                    obs_s = _fmt_pct(b["observed"], signed=True) if as_pct else _fmt_pp(b["observed"])
                    ci_s = _fmt_ci(b, as_percent=as_pct, as_pp=as_pp)
                    A(
                        f"| {hlabel} | {COHORT_LABELS[ckey]} | {mlabel} | {slabel} | {obs_s} | {ci_s} | "
                        f"{_fmt_num(b['p_value_gt_zero'], digits=4)} | {_fmt_num(b['p_value_two_sided'], digits=4)} | "
                        f"{b['n_dates']} ({b['n_obs']}) |"
                    )
    A("")

    # Paired cross-cohort ablations table
    if paired_abl:
        A("### 2B. 3-Year Pooled Paired Cross-Cohort Ablations (McNemar + Paired Bootstrap)\n")
        A(
            "| Horizon | Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | "
            "McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex (L=1) | Boot Δ Net Ex CI (L=2) | Agree % | Flip % |"
        )
        A("|---|---|---|---|---|---|---|---|---|---|---|---|---|")
        for hkey in ("5d", "20d"):
            for v in paired_abl.values():
                if hkey == "20d" and not v.get("has_20d"):
                    continue
                d = v.get(hkey)
                if d and d.get("matched_cells", 0) > 0:
                    A(f"| {hkey} {_render_paired_row(d, include_assessment=False)}")
        A("")

    # ── Section 3: 3-Year Pooled Blinding Meta-Analysis ──
    A("## 3. 3-Year Pooled Blinding Meta-Analysis (Unblinded vs Blinded `--anonymize`)\n")
    pooled_bl = blinding.get("pooled") or {}
    if pooled_bl:
        A(
            f"> Total matched blinded pairs: `{blinding.get('total_matched_cells', 0)}` cells"
            + (
                f" (including blinding supplement waves: `{', '.join(blinding.get('supplement_waves') or [])}`)"
                if blinding.get("supplement_waves")
                else ""
            )
            + ".\n"
        )
        A(
            "| Horizon | Comparison (Unblinded − Blinded) | Matched | Both Graded | Hit Unbl. | Hit Blind | Δ Hit | "
            "McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex (L=1) | Boot Δ Net Ex CI (L=2) | Agree % | Flip % | Assessment |"
        )
        A("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
        for hkey in ("5d", "20d"):
            for v in pooled_bl.values():
                if hkey == "20d" and not v.get("has_20d"):
                    continue
                d = v.get(hkey)
                if d and d.get("matched_cells", 0) > 0:
                    A(f"| {hkey} {_render_paired_row(d, include_assessment=True)}")
        A("")
    else:
        A("*No matched blinded cells present in the pooled input runs.*\n")

    # ── Section 4: 3-Year Pooled Stability Breakdowns ──
    A("## 4. 3-Year Pooled Stability Breakdowns (Per-Ticker, US vs HKEX, VIX Regimes, 1x vs 2x Friction)\n")
    for ckey in STABILITY_COHORT_KEYS:
        st_entry = stability.get(ckey)
        if not st_entry:
            continue
        for hkey, hlabel in (("5d", "5d Short"), ("20d", "20d Medium")):
            st_h = st_entry.get(hkey)
            if not st_h or st_h.get("total_n", 0) == 0:
                continue
            A(f"### 4. {st_entry['label']} — {hlabel} Stability Audit\n")

            # 4A. Per-ticker table + LOTO breadth summary
            pt = st_h["per_ticker"]
            br = pt["breadth_summary"]
            loto = br["leave_one_out"]
            A(
                f"**Per-Ticker Breadth & Outlier Check:** `{br['tickers_positive_net_excess']}/{br['n_tickers_with_active_calls']}` "
                f"active tickers positive net excess ({_fmt_pct(br['pct_tickers_positive_net_excess'])}), "
                f"`{br['tickers_gt_50pct_hit']}/{br['n_tickers_with_active_calls']}` > 50% hit rate; "
                f"Top contributor: `{br['top_contributor_ticker']}` ({_fmt_pp(br['top_contributor_total_net_excess_1x_pct'])} total net ex); "
                f"Leave-One-Ticker-Out (dropping `{loto['dropped_top_ticker']}`): "
                f"Hit `{_fmt_pct(loto['remaining_directional_hit_rate'])}`, "
                f"Net Ex `1x`: `{_fmt_pp(loto['remaining_avg_net_excess_1x_pct'])}` (`2x`: `{_fmt_pp(loto['remaining_avg_net_excess_2x_pct'])}`), "
                f"`alpha_survives_drop_top_ticker={loto['alpha_survives_drop_top_ticker']}`.\n"
            )
            A("| Ticker | Company | Market | N | Active Cov | Dir. Hit Rate | 95% Wilson CI | Avg Net Ex (1x) | Avg Net Ex (2x) | Total Net Ex (1x) |")
            A("|---|---|---|---:|---|---|---|---|---|---|")
            for row in pt["rows"]:
                dhr = (
                    f"{row['directional_hit_rate']:.1%} ({row['directional_hits']}/{row['directional_graded']})"
                    if row["directional_hit_rate"] is not None
                    else "n/a"
                )
                ci = (
                    f"[{row['wilson_low']:.1%}, {row['wilson_high']:.1%}]"
                    if row["wilson_low"] is not None
                    else "n/a"
                )
                A(
                    f"| `{row['ticker']}` | {row['company']} | {row['market'].upper()} | {row['n_cells']} | "
                    f"{_fmt_pct(row['active_coverage'])} | {dhr} | {ci} | "
                    f"{_fmt_pp(row['avg_net_excess_1x_pct'])} | {_fmt_pp(row['avg_net_excess_2x_pct'])} | "
                    f"{_fmt_pp(row['total_net_excess_1x_pct'])} |"
                )
            A("")

            # 4B. US vs HKEX + VIX Regime table
            A("| Dimension | Bucket | N Cells | Dir. Graded | Dir. Hit Rate | Net Ex (1x) | Net Ex (2x) | L/O Comp (Sh) | L/S Comp (Sh) |")
            A("|---|---|---:|---:|---|---|---|---|---|")
            for dim_label, dim_obj in (("Market", st_h["by_market"]), ("VIX Regime", st_h["by_vix"])):
                for bdata in (dim_obj.get("buckets") or {}).values():
                    if bdata.get("n_cells", 0) == 0:
                        continue
                    bitt = bdata["itt"]
                    bpf = bdata["portfolio"]
                    b2x = bdata["friction_sensitivity"]["stressed_2x"]
                    A(
                        f"| {dim_label} | {bdata['label']} | {bdata['n_cells']} | {bitt['directional_graded']} | "
                        f"{_fmt_pct(bitt['directional_hit_rate'])} | {_fmt_pp(bitt['avg_net_excess_return_pct'])} | "
                        f"{_fmt_pp(b2x['avg_net_excess_return_pct'])} | "
                        f"{_fmt_pp(bpf['long_only']['compounded_return_pct'])} ({_fmt_num(bpf['long_only']['annualized_sharpe'], signed=True, digits=2)}) | "
                        f"{_fmt_pp(bpf['long_short']['compounded_return_pct'])} ({_fmt_num(bpf['long_short']['annualized_sharpe'], signed=True, digits=2)}) |"
                    )
            A("")

            # 4C. Friction Stress (0x / 1x / 2x)
            fs = st_h["friction_stress"]
            drag = fs.get("drag_2x_vs_1x") or {}
            A("| Friction Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sh) | L/S Comp (Sh) | 2x vs 1x L/S Drag |")
            A("|---|---|---|---|---|---|---|")
            for skey in ("gross_0x", "standard_1x", "stressed_2x"):
                sc = fs.get(skey)
                if not sc:
                    continue
                d_txt = _fmt_pp(drag.get("ls_compounded_drag_pct")) if skey == "stressed_2x" else "—"
                A(
                    f"| {sc['label']} | {sc['us_friction_bps']:.0f} / {sc['hk_friction_bps']:.0f} | "
                    f"{_fmt_pp(sc['avg_net_strategy_return_pct'])} | {_fmt_pp(sc['avg_net_excess_return_pct'])} | "
                    f"{_fmt_pp(sc['long_only']['compounded_return_pct'])} ({_fmt_num(sc['long_only']['annualized_sharpe'], signed=True, digits=2)}) | "
                    f"{_fmt_pp(sc['long_short']['compounded_return_pct'])} ({_fmt_num(sc['long_short']['annualized_sharpe'], signed=True, digits=2)}) | "
                    f"{d_txt} |"
                )
            A("")

    # ── Section 5: Chief Strategist LLM Synthesis Ablation (optional) ──
    if chief_llm_eval is not None:
        _append_chief_llm_sections(lines, chief_llm_eval, section_prefix="5")

    # ── Section 6: Prospective Live Walk-Forward Ledger Status (optional) ──
    if prospective_summary is not None:
        sec_num = "6" if chief_llm_eval is not None else "5"
        A(f"\n## {sec_num}. Prospective Live Weekly Walk-Forward Ledger Status\n")
        A(
            f"- **Integrity Verified:** `{prospective_summary.get('integrity_ok')}` · "
            f"**Sealed Weeks:** `{prospective_summary.get('sealed_weeks', 0)}` · "
            f"**Predictions:** `{prospective_summary.get('total_predictions', 0)}` · "
            f"**Settled:** `{prospective_summary.get('settled', 0)}` · "
            f"**Pending:** `{prospective_summary.get('pending', 0)}` · "
            f"**Max Effective N:** `{prospective_summary.get('max_effective_n', 0.0)}` / `{MIN_MEANINGFUL_SAMPLES}`\n"
        )

    md_text = _scrub_local_paths("\n".join(lines).rstrip() + "\n")

    payload = _sanitize_json_strict({
        "title": title,
        "pooled_meta_analysis": pooled_meta,
        "chief_llm_ablation": chief_llm_eval,
        "prospective_summary": prospective_summary,
    })

    if output_md_path is not None:
        mp = Path(output_md_path)
        mp.parent.mkdir(parents=True, exist_ok=True)
        mp.write_text(md_text, encoding="utf-8")
    if output_json_path is not None:
        jp = Path(output_json_path)
        jp.parent.mkdir(parents=True, exist_ok=True)
        jp.write_text(
            json.dumps(payload, indent=2, ensure_ascii=False, allow_nan=False),
            encoding="utf-8",
        )

    return {
        "markdown": md_text,
        "payload": payload,
    }


# ── 4. CLI Entrypoint ────────────────────────────────────────────────────────


def _parse_labeled_run_args(raw_specs: Sequence[str]) -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    for spec in raw_specs:
        text = str(spec or "").strip()
        if not text:
            continue
        if "=" in text:
            lbl, path_str = text.split("=", 1)
            lbl = lbl.strip()
            path_str = path_str.strip()
            if lbl and path_str:
                out.append((lbl, path_str))
                continue
        out.append((Path(text).stem, text))
    return out


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m evals.pooled_meta_analysis",
        description="3-Year Multi-Wave Pooled Meta-Analysis, Chief Strategist LLM Ablation Grader & Campaign Report Renderer.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    def _add_bootstrap_args(p: argparse.ArgumentParser) -> None:
        p.add_argument("--bootstrap-b", type=int, default=DEFAULT_META_BOOTSTRAP_RESAMPLES, help=f"Bootstrap resamples (default: {DEFAULT_META_BOOTSTRAP_RESAMPLES}).")
        p.add_argument("--block-length", type=int, default=DEFAULT_BLOCK_LENGTH, help=f"Moving-block length in cutoff dates (default: {DEFAULT_BLOCK_LENGTH}).")
        p.add_argument("--seed", type=int, default=DEFAULT_RNG_SEED, help=f"Deterministic RNG seed (default: {DEFAULT_RNG_SEED}).")
        p.add_argument("--report-md", default="", help="Optional output path for publication-grade Markdown report.")
        p.add_argument("--output-json", default="", help="Optional output path for strict JSON results sidecar.")

    p_pool = sub.add_parser("pool", help="Pool multi-year graded backtest result JSONs and render meta-analysis.")
    p_pool.add_argument("--runs", nargs="+", required=True, help="Labeled or plain paths: 'Label=path/to/results.json' ...")
    p_pool.add_argument("--blinded-supplements", nargs="+", default=None, help="Optional extra blinded-matched runs for blinding meta-analysis.")
    p_pool.add_argument("--allow-dedupe", action="store_true", help="Skip duplicates instead of failing loudly.")
    p_pool.add_argument("--title", default="MarketPulse 3-Year Multi-Wave Pooled Meta-Analysis Report", help="Report title.")
    _add_bootstrap_args(p_pool)

    p_chief = sub.add_parser("grade-chief", help="Grade raw Chief Strategist LLM JSON outputs vs deterministic & single-LLM comparators.")
    p_chief.add_argument("--chief-shards", nargs="+", required=True, help="Raw Chief Strategist LLM output shard files or directories.")
    p_chief.add_argument("--ground-truth", nargs="+", required=True, help="One or more GROUND_TRUTH_*.json files.")
    p_chief.add_argument("--baseline-results", nargs="+", default=None, help="Matching graded backtest result JSONs for Rule-Based/Quorum/Single-LLM comparison.")
    p_chief.add_argument("--model-label", default="Chief Strategist LLM", help="Display label for Chief Strategist LLM.")
    _add_bootstrap_args(p_chief)

    p_camp = sub.add_parser("campaign", help="Run full pooled meta-analysis + optional Chief Strategist LLM ablation and render Master Campaign Report.")
    p_camp.add_argument("--runs", nargs="+", required=True, help="Labeled or plain paths: 'Label=path/to/results.json' ...")
    p_camp.add_argument("--blinded-supplements", nargs="+", default=None, help="Optional extra blinded-matched runs for blinding meta-analysis.")
    p_camp.add_argument("--chief-shards", nargs="+", default=None, help="Optional Chief Strategist LLM output shard files or directories.")
    p_camp.add_argument("--ground-truth", nargs="+", default=None, help="Ground-truth JSON(s) required when --chief-shards is set.")
    p_camp.add_argument("--baseline-results", nargs="+", default=None, help="Comparator results JSON(s) for Chief-LLM head-to-head (defaults to --runs paths).")
    p_camp.add_argument("--chief-model-label", default="Chief Strategist LLM", help="Display label for Chief Strategist LLM.")
    p_camp.add_argument("--allow-dedupe", action="store_true", help="Skip duplicates instead of failing loudly.")
    p_camp.add_argument("--title", default="MarketPulse 3-Year Multi-Wave Pooled Meta-Analysis & Campaign Report", help="Master campaign report title.")
    _add_bootstrap_args(p_camp)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)

    if args.command == "pool":
        run_specs = _parse_labeled_run_args(args.runs)
        supp_specs = _parse_labeled_run_args(args.blinded_supplements) if args.blinded_supplements else None
        pooled = pool_graded_results(
            run_specs,
            blinding_supplement_runs=supp_specs,
            n_resamples=args.bootstrap_b,
            block_length=args.block_length,
            seed=args.seed,
            strict_dedupe=not args.allow_dedupe,
        )
        rendered = render_campaign_report(
            pooled,
            title=args.title,
            output_md_path=args.report_md or None,
            output_json_path=args.output_json or None,
        )
        if not args.report_md:
            print(rendered["markdown"])
        else:
            prov = pooled["provenance"]
            print(
                f"Pooled {prov['n_waves']} waves ({prov['n_cutoffs']} cutoffs, {prov['n_tickers']} tickers, "
                f"eff_n_5d={prov['unblinded_effective_n_5d']}, blinded_matched={pooled['blinding_meta_analysis']['total_matched_cells']})."
            )
            print(f"Markdown report: {args.report_md}")
        if args.output_json:
            print(f"JSON sidecar:    {args.output_json}")
        return 0

    if args.command == "grade-chief":
        res = grade_chief_llm_outputs(
            args.chief_shards,
            args.ground_truth,
            args.baseline_results,
            model_label=args.model_label,
            n_resamples=args.bootstrap_b,
            block_length=args.block_length,
            seed=args.seed,
            output_json_path=args.output_json or None,
            report_md_path=args.report_md or None,
        )
        if not args.report_md:
            print(render_chief_llm_report(res))
        else:
            print(
                f"Graded {res['provenance']['n_cells']} Chief Strategist LLM cells "
                f"(unparsed={res['parse_breakdown']['unparsed']}, errors={res['parse_breakdown']['error']})."
            )
            print(f"Markdown report: {args.report_md}")
        if args.output_json:
            print(f"JSON sidecar:    {args.output_json}")
        return 0

    if args.command == "campaign":
        run_specs = _parse_labeled_run_args(args.runs)
        supp_specs = _parse_labeled_run_args(args.blinded_supplements) if args.blinded_supplements else None
        pooled = pool_graded_results(
            run_specs,
            blinding_supplement_runs=supp_specs,
            n_resamples=args.bootstrap_b,
            block_length=args.block_length,
            seed=args.seed,
            strict_dedupe=not args.allow_dedupe,
        )
        chief_eval = None
        if args.chief_shards:
            if not args.ground_truth:
                parser.error("--ground-truth is required when --chief-shards is set.")
            baseline_srcs = args.baseline_results or [path_str for _, path_str in run_specs]
            chief_eval = grade_chief_llm_outputs(
                args.chief_shards,
                args.ground_truth,
                baseline_srcs,
                model_label=args.chief_model_label,
                n_resamples=args.bootstrap_b,
                block_length=args.block_length,
                seed=args.seed,
            )
        rendered = render_campaign_report(
            pooled,
            chief_llm_eval=chief_eval,
            title=args.title,
            output_md_path=args.report_md or None,
            output_json_path=args.output_json or None,
        )
        if not args.report_md:
            print(rendered["markdown"])
        else:
            print(f"Campaign report: {args.report_md}")
        if args.output_json:
            print(f"JSON sidecar:    {args.output_json}")
        return 0

    parser.error(f"Unknown command: {args.command}")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
