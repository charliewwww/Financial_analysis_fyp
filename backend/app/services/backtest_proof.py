"""Lightweight cached audited backtest proof & live prospective ledger service.

Extracts a compact (~2 KB), strictly finite (``allow_nan=False``) summary from
the newest audited multi-year master backtest JSON in ``evals/backtest_results/``
and pairs it with a read-only SHA-256 integrity check of the Track 2 prospective
ledger in ``evals/prospective_ledger/``.

Never streams raw multi-megabyte backtest JSON files over HTTP and degrades
gracefully (``{"available": false, ...}``) in minimal containers where ``evals/``
artifacts are absent.
"""

from __future__ import annotations

import copy
import json
import logging
import math
import re
import sys
import threading
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

_REPO_ROOT = Path(__file__).resolve().parents[3]
_DEFAULT_RESULTS_DIR = _REPO_ROOT / "evals" / "backtest_results"
_DEFAULT_LEDGER_DIR = _REPO_ROOT / "evals" / "prospective_ledger"

MASTER_RESULT_CANDIDATES: tuple[str, ...] = (
    "grand_60_ticker_5year_master_results.json",
    "grand_50_ticker_5year_master_results.json",
    "grand_40_ticker_4year_master_results.json",
    "grand_30_ticker_master_results.json",
)

_DEFAULT_MODEL_ID = "gemini-helium-medium"
_CACHE_MAX_ENTRIES = 16
_CACHE_LOCK = threading.Lock()
_PROOF_CACHE: dict[tuple[Any, ...], dict[str, Any]] = {}


def clear_backtest_proof_cache() -> None:
    """Clear the in-memory backtest proof cache (primarily for tests)."""
    with _CACHE_LOCK:
        _PROOF_CACHE.clear()


def _safe_float(value: Any, *, digits: int | None = None) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        num = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    if not math.isfinite(num):
        return None
    if digits is not None:
        num = round(num, digits)
    return 0.0 if num == 0.0 else num


def _safe_int(value: Any, default: int | None = None) -> int | None:
    if value is None or isinstance(value, bool):
        return default
    try:
        num = float(value)
    except (TypeError, ValueError, OverflowError):
        return default
    if not math.isfinite(num):
        return default
    return int(round(num))


def _safe_bool(value: Any) -> bool | None:
    if isinstance(value, bool):
        return value
    return None


def _sanitize_finite(obj: Any) -> Any:
    """Recursively scrub any NaN/Inf float to None so JSON allow_nan=False never fails."""
    if isinstance(obj, bool) or obj is None or isinstance(obj, (int, str)):
        return obj
    if isinstance(obj, float):
        if not math.isfinite(obj):
            return None
        return 0.0 if obj == 0.0 else obj
    if isinstance(obj, dict):
        return {str(k): _sanitize_finite(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_sanitize_finite(v) for v in obj]
    return str(obj)


def discover_latest_master_results(results_dir: Path | None = None) -> Path | None:
    """Return the newest available audited master backtest JSON path, or None."""
    root = Path(results_dir) if results_dir is not None else _DEFAULT_RESULTS_DIR
    if not root.is_dir():
        return None
    for filename in MASTER_RESULT_CANDIDATES:
        candidate = root / filename
        if candidate.is_file():
            return candidate
    return None


def _ledger_mtime_signature(ledger_root: Path) -> tuple[Any, ...]:
    """Build a lightweight stat signature across prospective ledger files."""
    if not ledger_root.is_dir():
        return ()
    entries: list[tuple[str, int]] = []
    for name in ("ledger.jsonl", "settlements.jsonl"):
        p = ledger_root / name
        if p.is_file():
            try:
                entries.append((name, p.stat().st_mtime_ns))
            except OSError:
                pass
    snapshots_dir = ledger_root / "snapshots"
    if snapshots_dir.is_dir():
        try:
            for snap in sorted(snapshots_dir.glob("*.json")):
                if snap.is_file():
                    entries.append((f"snapshots/{snap.name}", snap.stat().st_mtime_ns))
        except OSError:
            pass
    return tuple(entries)


def _read_ledger_model_id(ledger_root: Path) -> str | None:
    """Read model_id from the first line of ledger.jsonl if available."""
    ledger_file = ledger_root / "ledger.jsonl"
    if not ledger_file.is_file():
        return None
    try:
        with ledger_file.open("r", encoding="utf-8") as fh:
            first_line = fh.readline().strip()
        if not first_line:
            return None
        row = json.loads(first_line)
        if isinstance(row, dict):
            raw = row.get("model_id")
            if isinstance(raw, str) and raw.strip():
                return raw.strip()
    except Exception:
        return None
    return None


def _check_prospective_ledger(ledger_root: Path) -> dict[str, Any]:
    """Run read-only SHA-256 verification against the Track 2 prospective ledger."""
    empty = {
        "ok": False,
        "predictions_checked": 0,
        "settlements_checked": 0,
        "ledger_head_hash_short": None,
    }
    ledger_file = ledger_root / "ledger.jsonl"
    snapshots_dir = ledger_root / "snapshots"
    has_snapshots = snapshots_dir.is_dir() and any(snapshots_dir.glob("*.json"))
    if not ledger_file.is_file() and not has_snapshots:
        return empty

    try:
        repo_str = str(_REPO_ROOT)
        if repo_str not in sys.path:
            sys.path.append(repo_str)
        from evals.prospective_ledger import verify_integrity  # type: ignore[import]

        result = verify_integrity(ledger_dir=ledger_root)
    except Exception:
        logger.debug("Prospective ledger verification unavailable", exc_info=True)
        return empty

    if not isinstance(result, dict):
        return empty

    preds = _safe_int(result.get("predictions_checked"), 0) or 0
    settlements = _safe_int(result.get("settlements_checked"), 0) or 0
    snaps = _safe_int(result.get("snapshots_checked"), 0) or 0
    head_raw = str(result.get("ledger_head_hash") or "").strip()
    head_short = (
        head_raw[:12]
        if len(head_raw) >= 12 and set(head_raw) != {"0"}
        else None
    )
    ok = bool(result.get("ok")) and (preds > 0 or snaps > 0)
    return {
        "ok": ok,
        "predictions_checked": max(0, preds),
        "settlements_checked": max(0, settlements),
        "ledger_head_hash_short": head_short,
    }


def _find_grand_arm_bundle(data: dict[str, Any]) -> dict[str, Any] | None:
    """Locate the canonical grand pool arm dictionary across 50/40/30-ticker JSONs."""
    candidates: list[str] = [
        k
        for k in data
        if isinstance(data.get(k), dict)
        and k.startswith("grand_")
        and k.endswith("_arms")
        and "_struct_" not in k
    ]
    if not candidates:
        candidates = [
            k
            for k in data
            if isinstance(data.get(k), dict)
            and k.startswith("grand_")
            and k.endswith("_arms")
        ]
    for key in sorted(candidates, reverse=True):
        bundle = data.get(key)
        if isinstance(bundle, dict) and isinstance(
            bundle.get("unblinded_full_desk_alpha_overlay"), dict
        ):
            return bundle["unblinded_full_desk_alpha_overlay"]
    return None


def _find_prereg_arm_bundle(data: dict[str, Any]) -> dict[str, Any] | None:
    """Locate the locked-in pre-registered structured-v2 arm dictionary."""
    priority_prefixes = (
        "prereg_structured_v2_",
        "prereg_",
        "locked_in_structured_v2_",
    )
    for prefix in priority_prefixes:
        for key in sorted(data.keys(), reverse=True):
            if key.startswith(prefix) and key.endswith("_arms"):
                bundle = data.get(key)
                if isinstance(bundle, dict) and isinstance(
                    bundle.get("unblinded_full_desk_alpha_overlay"), dict
                ):
                    return bundle["unblinded_full_desk_alpha_overlay"]
    return None


def _extract_loto_passes(loto_section: Any) -> bool | None:
    if not isinstance(loto_section, dict):
        return None
    arm = loto_section.get("unblinded_full_desk_alpha_overlay")
    if not isinstance(arm, dict):
        return None
    h20 = arm.get("20d")
    if not isinstance(h20, dict):
        return None
    breadth = h20.get("breadth_summary")
    if not isinstance(breadth, dict):
        return None
    loo = breadth.get("leave_one_out")
    if not isinstance(loo, dict):
        return None
    return _safe_bool(loo.get("alpha_survives_drop_top_ticker"))


def _find_grand_loto_h20(data: dict[str, Any]) -> dict[str, Any] | None:
    for key in sorted(data.keys(), reverse=True):
        if key.startswith("grand_") and key.endswith("_loto"):
            section = data.get(key)
            if isinstance(section, dict):
                arm = section.get("unblinded_full_desk_alpha_overlay")
                if isinstance(arm, dict) and isinstance(arm.get("20d"), dict):
                    return arm["20d"]
    return None


def _find_grand_loto_passes(data: dict[str, Any]) -> bool | None:
    for key in sorted(data.keys(), reverse=True):
        if key.startswith("grand_") and key.endswith("_loto"):
            val = _extract_loto_passes(data.get(key))
            if val is not None:
                return val
    return None


def _extract_hkex_20d_context(
    data: dict[str, Any],
) -> tuple[float | None, str | None, float | None]:
    """Return ``(hkex_pooled_net_ex_1x, top_hk_ticker, hkex_ex_top_net_ex_1x)`` for 20d overlay."""
    hkex_net_ex: float | None = None
    for key in sorted(data.keys(), reverse=True):
        if key.startswith("grand_") and key.endswith("_regimes"):
            reg = data.get(key)
            if not isinstance(reg, dict):
                continue
            arm = reg.get("unblinded_full_desk_alpha_overlay")
            h20 = arm.get("20d") if isinstance(arm, dict) else None
            mkt = h20.get("market") if isinstance(h20, dict) else None
            buckets = mkt.get("buckets") if isinstance(mkt, dict) else None
            if isinstance(buckets, dict):
                for bname, bval in buckets.items():
                    if "hkex" in str(bname).lower() and isinstance(bval, dict):
                        itt = bval.get("itt") if isinstance(bval.get("itt"), dict) else {}
                        hkex_net_ex = _safe_float(itt.get("avg_net_excess_return_pct"))
                        if hkex_net_ex is not None:
                            break
            if hkex_net_ex is not None:
                break

    top_ticker: str | None = None
    hkex_ex_top: float | None = None
    loto_h20 = _find_grand_loto_h20(data)
    if isinstance(loto_h20, dict):
        breadth = loto_h20.get("breadth_summary")
        if isinstance(breadth, dict):
            raw_top = breadth.get("top_contributor_ticker")
            if isinstance(raw_top, str) and raw_top.strip():
                top_ticker = raw_top.strip().upper()
        rows = loto_h20.get("rows")
        if top_ticker and top_ticker.endswith(".HK") and isinstance(rows, list):
            ex_total = 0.0
            ex_graded = 0
            for row in rows:
                if not isinstance(row, dict):
                    continue
                if str(row.get("market") or "").strip().lower() != "hk":
                    continue
                if str(row.get("ticker") or "").strip().upper() == top_ticker:
                    continue
                graded = _safe_int(row.get("directional_graded"), 0) or 0
                tot_ex = _safe_float(row.get("total_net_excess_1x_pct"))
                if graded > 0 and tot_ex is not None:
                    ex_total += tot_ex
                    ex_graded += graded
            if ex_graded > 0:
                hkex_ex_top = _safe_float(ex_total / ex_graded, digits=4)
    return hkex_net_ex, top_ticker, hkex_ex_top


def _find_prereg_loto_passes(data: dict[str, Any]) -> bool | None:
    for prefix in ("prereg_", "struct_v2_"):
        for key in sorted(data.keys(), reverse=True):
            if key.startswith(prefix) and key.endswith("_loto"):
                val = _extract_loto_passes(data.get(key))
                if val is not None:
                    return val
    return None


def _extract_blinding_20d(data: dict[str, Any]) -> tuple[str | None, float | None, float | None]:
    blinding = data.get("blinding_audit")
    if not isinstance(blinding, dict):
        return None, None, None
    grand_keys = [k for k in sorted(blinding.keys(), reverse=True) if k.startswith("grand_")]
    for gkey in grand_keys:
        cohort = blinding.get(gkey)
        if not isinstance(cohort, dict):
            continue
        overlay_arm = cohort.get("full_desk_alpha_overlay")
        if not isinstance(overlay_arm, dict):
            continue
        h20 = overlay_arm.get("20d")
        if not isinstance(h20, dict):
            continue
        verdict_raw = h20.get("memorization_assessment")
        verdict = str(verdict_raw).strip() if isinstance(verdict_raw, str) and verdict_raw.strip() else None
        mcnemar = h20.get("mcnemar_graded") or h20.get("mcnemar_directional")
        unblinded_hit = None
        blinded_hit = None
        if isinstance(mcnemar, dict):
            unblinded_hit = _safe_float(mcnemar.get("hit_rate_a"), digits=4)
            blinded_hit = _safe_float(mcnemar.get("hit_rate_b"), digits=4)
        return verdict, unblinded_hit, blinded_hit
    return None, None, None


def _extract_years(
    provenance: dict[str, Any],
    h20_overlay: dict[str, Any],
    source_name: str,
) -> tuple[int, list[str]]:
    """Derive distinct calendar years covered from equity curve dates or provenance."""
    years_set: set[str] = set()
    portfolio = h20_overlay.get("portfolio")
    if isinstance(portfolio, dict):
        lo = portfolio.get("long_only")
        if isinstance(lo, dict) and isinstance(lo.get("equity_curve"), list):
            for pt in lo["equity_curve"]:
                if isinstance(pt, dict) and isinstance(pt.get("date"), str):
                    dt = pt["date"].strip()
                    if len(dt) >= 4 and dt[:4].isdigit():
                        years_set.add(dt[:4])
    sorted_years = sorted(years_set)
    if sorted_years:
        return len(sorted_years), sorted_years

    prov_years = _safe_int(provenance.get("years_covered"))
    if prov_years is not None and prov_years > 0:
        return prov_years, []

    match = re.search(r"(\d+)year", source_name.lower())
    if match:
        return int(match.group(1)), []
    return 0, []


def _extract_universe_stocks(provenance: dict[str, Any]) -> int:
    total = _safe_int(provenance.get("total_unique_tickers"))
    if total is not None and total > 0:
        return total
    tickers: set[str] = set()
    for k, v in provenance.items():
        if k.startswith("universe_") and k.endswith("_tickers") and isinstance(v, list):
            for item in v:
                if isinstance(item, str) and item.strip():
                    tickers.add(item.strip().upper())
    return len(tickers)


def _extract_total_evaluations(
    provenance: dict[str, Any],
    h20_itt: dict[str, Any],
) -> int:
    conservation = provenance.get("conservation")
    if isinstance(conservation, dict):
        campaign_total = _safe_int(conservation.get("campaign_total_evaluations"))
        if campaign_total is not None and campaign_total > 0:
            return campaign_total
        for key in sorted(conservation.keys(), reverse=True):
            if key.startswith("grand_"):
                val = _safe_int(conservation.get(key))
                if val is not None and val > 0:
                    return val
    prov_total = _safe_int(provenance.get("total_evaluations"))
    if prov_total is not None and prov_total > 0:
        return prov_total
    return _safe_int(h20_itt.get("attempted"), 0) or 0


def _extract_real_hallucinations(
    provenance: dict[str, Any],
    grand_overlay: dict[str, Any],
) -> int:
    explicit = _safe_int(provenance.get("validator_real_hallucinations"))
    if explicit is not None and explicit >= 0:
        return explicit
    vq = grand_overlay.get("validation_and_quality")
    if isinstance(vq, dict):
        quality_counts = vq.get("quality_counts")
        if isinstance(quality_counts, dict):
            failed = _safe_int(quality_counts.get("FAILED"))
            if failed is not None and failed >= 0:
                return failed
    return 0


def _build_unavailable_payload(ledger: dict[str, Any]) -> dict[str, Any]:
    return {
        "available": False,
        "source_file": None,
        "model_id": None,
        "universe_stocks": 0,
        "years_covered": 0,
        "total_evaluations": 0,
        "judgement_completion_pct": None,
        "validator_real_hallucinations": None,
        "overlay_20d": None,
        "pre_registered_20d": None,
        "short_5d_note": "5d horizon is noise after frictions; 20d is the primary evaluation horizon.",
        "prospective_ledger": ledger,
        "caveats": [
            "Audited multi-year backtest results are not bundled in this runtime image.",
            "Past simulated results do not guarantee future performance.",
            "Live prospective ledger verification requires an active Track 2 ledger file.",
        ],
    }


def _extract_proof_from_json(
    data: dict[str, Any],
    *,
    source_name: str,
    ledger: dict[str, Any],
    ledger_root: Path,
) -> dict[str, Any]:
    provenance = data.get("provenance") if isinstance(data.get("provenance"), dict) else {}
    grand_overlay = _find_grand_arm_bundle(data)
    if not isinstance(grand_overlay, dict):
        return _build_unavailable_payload(ledger)

    horizons = grand_overlay.get("horizons")
    h20 = horizons.get("20d") if isinstance(horizons, dict) else None
    if not isinstance(h20, dict):
        return _build_unavailable_payload(ledger)

    h20_itt = h20.get("itt") if isinstance(h20.get("itt"), dict) else {}
    h20_fs = h20.get("friction_sensitivity") if isinstance(h20.get("friction_sensitivity"), dict) else {}
    h20_port = h20.get("portfolio") if isinstance(h20.get("portfolio"), dict) else {}
    h20_lo = h20_port.get("long_only") if isinstance(h20_port.get("long_only"), dict) else {}
    h20_ls = h20_port.get("long_short") if isinstance(h20_port.get("long_short"), dict) else {}

    std_1x = h20_fs.get("standard_1x") if isinstance(h20_fs.get("standard_1x"), dict) else {}
    stress_2x = h20_fs.get("stressed_2x") if isinstance(h20_fs.get("stressed_2x"), dict) else {}

    completion_rate = _safe_float(h20_itt.get("completion_rate"))
    if completion_rate is None:
        attempted = _safe_int(h20_itt.get("attempted"), 0) or 0
        completed = _safe_int(h20_itt.get("completed"), 0) or 0
        completion_rate = (completed / attempted) if attempted > 0 else None
    judgement_completion_pct = (
        _safe_float(completion_rate * 100.0, digits=2)
        if completion_rate is not None
        else None
    )

    blinding_verdict, blinding_u_hit, blinding_b_hit = _extract_blinding_20d(data)

    overlay_20d = {
        "hit_rate": _safe_float(
            h20_itt.get("directional_hit_rate")
            if h20_itt.get("directional_hit_rate") is not None
            else h20_itt.get("graded_hit_rate"),
            digits=4,
        ),
        "net_excess_1x_pct": _safe_float(
            std_1x.get("avg_net_excess_return_pct")
            if std_1x.get("avg_net_excess_return_pct") is not None
            else h20_itt.get("avg_net_excess_return_pct"),
            digits=4,
        ),
        "net_excess_2x_pct": _safe_float(
            stress_2x.get("avg_net_excess_return_pct"),
            digits=4,
        ),
        "lo_sharpe": _safe_float(h20_lo.get("annualized_sharpe"), digits=3),
        "ls_return_pct": _safe_float(h20_ls.get("compounded_return_pct"), digits=4),
        "ls_sharpe": _safe_float(h20_ls.get("annualized_sharpe"), digits=3),
        "loto_passes": _find_grand_loto_passes(data),
        "blinding_verdict": blinding_verdict,
        "blinding_unblinded_hit": blinding_u_hit,
        "blinding_blinded_hit": blinding_b_hit,
    }

    pre_registered_20d: dict[str, Any] | None = None
    prereg_overlay = _find_prereg_arm_bundle(data)
    if isinstance(prereg_overlay, dict):
        prereg_horizons = prereg_overlay.get("horizons")
        ph20 = prereg_horizons.get("20d") if isinstance(prereg_horizons, dict) else None
        if isinstance(ph20, dict):
            ph20_itt = ph20.get("itt") if isinstance(ph20.get("itt"), dict) else {}
            ph20_fs = ph20.get("friction_sensitivity") if isinstance(ph20.get("friction_sensitivity"), dict) else {}
            ph20_std1x = ph20_fs.get("standard_1x") if isinstance(ph20_fs.get("standard_1x"), dict) else {}
            ph20_port = ph20.get("portfolio") if isinstance(ph20.get("portfolio"), dict) else {}
            ph20_ls = ph20_port.get("long_short") if isinstance(ph20_port.get("long_short"), dict) else {}
            pre_registered_20d = {
                "n": _safe_int(ph20_itt.get("attempted"), 0) or 0,
                "hit_rate": _safe_float(
                    ph20_itt.get("directional_hit_rate")
                    if ph20_itt.get("directional_hit_rate") is not None
                    else ph20_itt.get("graded_hit_rate"),
                    digits=4,
                ),
                "net_excess_1x_pct": _safe_float(
                    ph20_std1x.get("avg_net_excess_return_pct")
                    if ph20_std1x.get("avg_net_excess_return_pct") is not None
                    else ph20_itt.get("avg_net_excess_return_pct"),
                    digits=4,
                ),
                "ls_return_pct": _safe_float(ph20_ls.get("compounded_return_pct"), digits=4),
                "loto_passes": _find_prereg_loto_passes(data),
            }

    # Short 5d note (concise 1-line honesty)
    abstain_5d_rate = _safe_float(
        grand_overlay.get("itt", {}).get("abstain_rate")
        if isinstance(grand_overlay.get("itt"), dict)
        else None
    )
    if abstain_5d_rate is not None:
        short_5d_note = (
            f"5d horizon is noise after frictions (overlay abstains on "
            f"{abstain_5d_rate * 100:.1f}% of setups); 20d is the primary horizon."
        )
    else:
        short_5d_note = "5d horizon is noise after frictions; 20d is the primary evaluation horizon."

    # Model ID discovery: JSON provenance -> prospective ledger -> audited default
    raw_model = provenance.get("model_id") or provenance.get("model") or data.get("model_id")
    model_id = (
        str(raw_model).strip()
        if isinstance(raw_model, str) and raw_model.strip()
        else (_read_ledger_model_id(ledger_root) or _DEFAULT_MODEL_ID)
    )

    years_covered, sorted_years = _extract_years(provenance, h20, source_name)
    year_span = (
        f"{sorted_years[0]}–{sorted_years[-1]}"
        if len(sorted_years) >= 2
        else (sorted_years[0] if sorted_years else f"{years_covered}Y")
    )

    # Bootstrap p-value for honest caveat 1
    boot_p: float | None = None
    h20_boot = h20.get("bootstrap")
    if isinstance(h20_boot, dict):
        ne_boot = h20_boot.get("net_excess_return_pct")
        if isinstance(ne_boot, dict):
            dc = ne_boot.get("date_clustered")
            if isinstance(dc, dict):
                boot_p = _safe_float(dc.get("p_value_gt_zero"), digits=2)

    p_clause = f" (20d net excess L1 p={boot_p:.2f})" if boot_p is not None else ""
    settled_n = ledger.get("settlements_checked", 0)
    sealed_n = ledger.get("predictions_checked", 0)

    hkex_net_ex, top_ticker, hkex_ex_top = _extract_hkex_20d_context(data)
    if hkex_net_ex is None or hkex_net_ex < 0.0:
        hkex_caveat = (
            "US equities (15 bps) drive positive 20d edge; "
            "HKEX carries 40 bps friction and negative pooled 20d net excess."
        )
    elif top_ticker and top_ticker.endswith(".HK") and hkex_ex_top is not None and hkex_ex_top < 0.0:
        hkex_caveat = (
            f"US equities (15 bps) drive consistent 20d edge; HKEX (40 bps) shows "
            f"{hkex_net_ex:+.2f}% pooled 20d net excess driven by {top_ticker} concentration "
            f"({hkex_ex_top:+.2f}% ex-{top_ticker})."
        )
    elif top_ticker and top_ticker.endswith(".HK"):
        hkex_caveat = (
            f"US equities (15 bps) drive consistent 20d edge; HKEX carries 40 bps friction "
            f"({hkex_net_ex:+.2f}% pooled 20d net excess; top contributor {top_ticker})."
        )
    else:
        hkex_caveat = (
            f"US equities (15 bps) drive consistent 20d edge; "
            f"HKEX carries 40 bps round-trip friction ({hkex_net_ex:+.2f}% pooled 20d net excess)."
        )

    caveats = [
        f"Backtest ({year_span}) is not statistically significant at p < 0.05{p_clause}; research proof, not guaranteed alpha.",
        hkex_caveat,
        f"Live SHA-256 prospective ledger has {settled_n}/{sealed_n} settled calls; sign-off requires >= 30 settled 20d cohorts.",
    ]

    return {
        "available": True,
        "source_file": source_name,
        "model_id": model_id,
        "universe_stocks": _extract_universe_stocks(provenance),
        "years_covered": years_covered,
        "total_evaluations": _extract_total_evaluations(provenance, h20_itt),
        "judgement_completion_pct": judgement_completion_pct,
        "validator_real_hallucinations": _extract_real_hallucinations(provenance, grand_overlay),
        "overlay_20d": overlay_20d,
        "pre_registered_20d": pre_registered_20d,
        "short_5d_note": short_5d_note,
        "prospective_ledger": ledger,
        "caveats": caveats,
    }


def get_backtest_proof(
    *,
    results_dir: Path | None = None,
    ledger_dir: Path | None = None,
) -> dict[str, Any]:
    """Return the cached, strictly JSON-finite audited backtest proof summary."""
    results_root = Path(results_dir) if results_dir is not None else _DEFAULT_RESULTS_DIR
    ledger_root = Path(ledger_dir) if ledger_dir is not None else _DEFAULT_LEDGER_DIR

    source_path = discover_latest_master_results(results_root)
    source_mtime_ns: int | None = None
    if source_path is not None:
        try:
            source_mtime_ns = source_path.stat().st_mtime_ns
        except OSError:
            source_path = None
            source_mtime_ns = None

    ledger_sig = _ledger_mtime_signature(ledger_root)
    cache_key = (
        str(results_root),
        source_path.name if source_path is not None else None,
        source_mtime_ns,
        str(ledger_root),
        ledger_sig,
    )

    with _CACHE_LOCK:
        cached = _PROOF_CACHE.get(cache_key)
        if cached is not None:
            return copy.deepcopy(cached)

    ledger = _check_prospective_ledger(ledger_root)

    if source_path is None:
        payload = _build_unavailable_payload(ledger)
    else:
        try:
            raw_data = json.loads(source_path.read_text(encoding="utf-8"))
        except Exception:
            logger.warning("Failed to parse backtest proof JSON '%s'", source_path.name)
            raw_data = None
        if isinstance(raw_data, dict):
            payload = _extract_proof_from_json(
                raw_data,
                source_name=source_path.name,
                ledger=ledger,
                ledger_root=ledger_root,
            )
        else:
            payload = _build_unavailable_payload(ledger)

    clean_payload = _sanitize_finite(payload)
    # Guarantee strict JSON finiteness before caching and returning.
    json.dumps(clean_payload, allow_nan=False)

    with _CACHE_LOCK:
        if len(_PROOF_CACHE) >= _CACHE_MAX_ENTRIES:
            _PROOF_CACHE.clear()
        _PROOF_CACHE[cache_key] = clean_payload
        return copy.deepcopy(clean_payload)
