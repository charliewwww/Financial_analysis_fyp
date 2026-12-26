"""
Accuracy resolver — closes the Chief Strategist's accountability loop.

Fetches the actual 1-week price for verdicts that are now old enough, scores
them, then asks an LLM to distil recent hits and misses into a short
"calibration notes" addendum stored in chief_strategist_memory. Those notes are
prepended to the Chief Strategist prompt on the next run, so the desk literally
learns from its own track record.

The price fetch is injected so the resolver is unit-testable without network.
"""

from __future__ import annotations

import asyncio
import logging
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

from sqlalchemy.ext.asyncio import AsyncConnection

_REPO_ROOT = str(Path(__file__).resolve().parents[3])
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)

import agents.llm_client as _llm_client
from agents.llm_client import LLMHealthCheckError, call_llm_fast, check_llm_health
from app.db.repositories import chief_strategist_memory as memory_repo
from app.db.repositories import chief_verdicts as verdict_repo
from app.services.horizon import HORIZON_CALENDAR_DAYS, HORIZON_TRADING_DAYS, MIN_MEANINGFUL_SAMPLES
from app.services.prediction_resolver import (
    _as_outcome,
    _cache_key,
    _canonicalize_ticker,
    _invoke_fetcher,
    _is_valid_price,
    _parse_source_datetime,
)

logger = logging.getLogger(__name__)

_RESOLVE_AFTER_DAYS = HORIZON_CALENDAR_DAYS
_ORIG_CALL_LLM_FAST = call_llm_fast
_ORIG_CHECK_LLM_HEALTH = check_llm_health

PriceFetcher = Callable[..., Any]


async def _commit_if_in_transaction(db: AsyncConnection) -> bool:
    """Commit any open DB transaction so outbound I/O never holds a SQLite lock.

    When ``db`` was opened via ``async with engine.begin() as db:``, committing
    mid-block closes the enclosing ``RootTransaction`` while leaving
    ``_trans_context_manager`` attached to that closed transaction, which would
    make follow-up SQL on ``db`` raise ``InvalidRequestError``. Detaching the
    inactive context pointer right after a successful commit allows follow-up
    queries and upserts on ``db`` to autobegin a fresh transaction cleanly.
    """
    in_tx = getattr(db, "in_transaction", None)
    if not callable(in_tx) or not in_tx():
        return False

    commit_fn = getattr(db, "commit", None)
    if not callable(commit_fn):
        return False

    sync_conn = getattr(db, "_proxied", None)
    await commit_fn()

    if sync_conn is not None:
        ctx_mgr = getattr(sync_conn, "_trans_context_manager", None)
        if ctx_mgr is not None and not ctx_mgr._transaction_is_active():
            sync_conn._trans_context_manager = None
    return True


async def _llm_ready_for_lessons() -> bool:
    """Fast non-locking preflight before invoking ``call_llm_fast``.

    Skips the network preflight when a unit test explicitly monkeypatches
    ``accuracy_resolver.call_llm_fast`` without patching ``check_llm_health``.
    Otherwise probes ``check_llm_health(timeout=3)`` so a stopped local engine
    fails fast instead of burning 14s+ retrying a dead endpoint.
    """
    health_fn = (
        check_llm_health
        if check_llm_health is not _ORIG_CHECK_LLM_HEALTH
        else _llm_client.check_llm_health
    )
    if (
        call_llm_fast is not _ORIG_CALL_LLM_FAST
        and health_fn is _ORIG_CHECK_LLM_HEALTH
    ):
        return True

    try:
        await asyncio.to_thread(health_fn, timeout=3)
        return True
    except LLMHealthCheckError as exc:
        first_line = str(exc).splitlines()[0] if str(exc) else type(exc).__name__
        logger.info(
            "Skipping Chief Strategist LLM self-refine (engine offline): %s",
            first_line,
        )
        return False
    except Exception as exc:  # pragma: no cover - defensive
        logger.info(
            "Skipping Chief Strategist LLM self-refine (health preflight failed): %s",
            exc,
        )
        return False


def _default_price_fetcher(ticker: str, as_of: datetime | None = None) -> Any:
    """Close 5 trading sessions after the verdict, or the live price when undated."""
    from app.services.prediction_resolver import _default_price_fetcher as fetch

    return fetch(ticker, as_of)


def _is_finite_real(value: Any) -> bool:
    """Return True only for finite real int/float values (never bool, NaN, or +/-Inf)."""
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
    )


def _verdict_age_days(created_at: Any) -> float | None:
    created = _parse_source_datetime(created_at)
    if created is None:
        return None
    return (datetime.now(timezone.utc) - created).total_seconds() / 86400.0


async def resolve_chief_verdicts(
    db: AsyncConnection,
    *,
    price_fetcher: PriceFetcher | None = None,
    min_age_days: float = _RESOLVE_AFTER_DAYS,
) -> int:
    """
    Resolve every due, unchecked verdict against its actual 1-week price.

    Returns the number of verdicts scored.
    """
    fetch = price_fetcher or _default_price_fetcher
    unchecked = await verdict_repo.list_unchecked(db)

    # One lookup per canonical ticker per entry date; same-day verdicts share a close.
    price_cache: dict[str, dict[str, Any]] = {}
    resolved = 0
    for row in unchecked:
        created = row.get("created_at")
        age = _verdict_age_days(created)
        if age is not None and age < min_age_days:
            continue
        ticker = _canonicalize_ticker(row.get("ticker"))
        if not ticker:
            continue
        as_of = _parse_source_datetime(created)

        key = _cache_key(ticker, as_of, HORIZON_TRADING_DAYS)
        if key not in price_cache:
            try:
                price_cache[key] = _as_outcome(
                    await asyncio.to_thread(_invoke_fetcher, fetch, ticker, as_of)
                )
            except Exception:  # pragma: no cover - network is best-effort
                logger.exception(
                    "Price fetch failed while resolving verdict %s", row.get("id")
                )
                price_cache[key] = {}

        outcome = price_cache[key]
        price = outcome.get("price")
        if not _is_valid_price(price):
            continue
        extras = {
            "benchmark_ticker": outcome.get("benchmark_ticker"),
            "benchmark_return_5d": outcome.get("benchmark_return_pct"),
            "excess_return_5d": outcome.get("excess_return_pct"),
            "realized_vol_5d": outcome.get("realized_vol_pct"),
            "horizon_days": HORIZON_TRADING_DAYS,
            "resolution_status": outcome.get("resolution_status") or "resolved",
        }
        await verdict_repo.update_actual_price(db, int(row["id"]), float(price), extras=extras)
        resolved += 1

    return resolved


def build_metrics_lessons(summary: dict[str, Any] | None) -> str:
    """Turn a ``performance.summarize()`` dict into grounded calibration bullets.

    Pure and deterministic (zero LLM calls). Enforces honest low-N caveats when
    ``scored < MIN_MEANINGFUL_SAMPLES`` so small samples never masquerade as
    statistically significant alpha.
    """
    if not isinstance(summary, dict):
        return ""
    counts = summary.get("counts") or {}
    scored = int(counts.get("scored") or 0)
    if scored <= 0:
        return ""

    min_n = int(summary.get("meaningful_min") or MIN_MEANINGFUL_SAMPLES)
    hit_rate = summary.get("hit_rate")
    w_low = summary.get("wilson_low")
    w_high = summary.get("wilson_high")
    p_val = summary.get("p_value_vs_coin")
    baselines = summary.get("baselines") or {}

    bullets: list[str] = []

    # 1. Headline hit rate + Wilson CI + sample-size caveat
    hit_txt = f"{float(hit_rate):.0%}" if _is_finite_real(hit_rate) else "n/a"
    ci_txt = (
        f" (95% Wilson CI {float(w_low):.0%}–{float(w_high):.0%})"
        if _is_finite_real(w_low) and _is_finite_real(w_high)
        else ""
    )
    p_txt = f", p={float(p_val):.3f} vs coin flip" if _is_finite_real(p_val) else ""
    sample_note = (
        f"statistically meaningful sample (n={scored} >= {min_n})"
        if scored >= min_n
        else f"low-N sample (n={scored} < {min_n}) — treat weights as directional, not proven edge"
    )
    bullets.append(
        f"- Overall 5-day track record: {hit_txt}{ci_txt}{p_txt}; {sample_note}."
    )

    # 2. Baseline comparison (always-up, momentum, excess return)
    base_parts: list[str] = ["coin flip 50%"]
    always_up = baselines.get("always_up")
    if _is_finite_real(always_up):
        base_parts.append(f"always-up {float(always_up):.0%}")
    momentum = baselines.get("momentum")
    if _is_finite_real(momentum):
        base_parts.append(f"momentum {float(momentum):.0%}")
    excess = summary.get("avg_excess_followed_pct")
    excess_txt = f"; avg excess return {float(excess):+.2f}%" if _is_finite_real(excess) else ""
    bullets.append(f"- Baselines: {', '.join(base_parts)}{excess_txt}.")

    # 3. Per-analyst reliability (require >= 5 calls before advising weight shifts)
    strong_agents: list[str] = []
    weak_agents: list[str] = []
    for row in summary.get("by_agent") or []:
        n_agent = int(row.get("n") or 0)
        rate = row.get("hit_rate")
        name = str(row.get("key") or "Analyst")
        if n_agent < 5 or not _is_finite_real(rate):
            continue
        if float(rate) >= 0.60:
            strong_agents.append(f"{name} ({float(rate):.0%}, n={n_agent})")
        elif float(rate) < 0.50:
            weak_agents.append(f"{name} ({float(rate):.0%}, n={n_agent})")
    if strong_agents:
        bullets.append(f"- Stronger analysts (n>=5): {', '.join(strong_agents[:3])}.")
    if weak_agents:
        bullets.append(
            f"- Underperforming analysts (n>=5, <50%): {', '.join(weak_agents[:3])} — "
            "require corroborating evidence before letting them drive a directional call."
        )

    # 4. Conviction calibration (detect overconfident 4/5 calls)
    high_hits = 0
    high_n = 0
    low_hits = 0
    low_n = 0
    for row in summary.get("by_conviction") or []:
        try:
            conv = int(row.get("key"))
        except (TypeError, ValueError):
            continue
        n_c = int(row.get("n") or 0)
        c_hits = int(row.get("correct") or 0)
        if conv >= 4:
            high_n += n_c
            high_hits += c_hits
        elif conv <= 3:
            low_n += n_c
            low_hits += c_hits
    if high_n >= 3:
        high_rate = high_hits / high_n
        low_rate = (low_hits / low_n) if low_n else None
        if high_rate < 0.50 or (low_rate is not None and high_rate + 0.10 < low_rate):
            bullets.append(
                f"- Conviction calibration warning: high-conviction (4-5) calls hit "
                f"{high_rate:.0%} (n={high_n}); cap conviction at 3 unless catalysts and "
                "technicals clearly align."
            )

    # 5. Probability calibration (Brier score > 0.25 is worse than a constant 50% guess)
    brier = summary.get("brier_score")
    if _is_finite_real(brier) and float(brier) > 0.25:
        bullets.append(
            f"- Probability calibration: Brier score is {float(brier):.3f} (>0.25 coin-flip baseline); "
            "pull extreme probability_up estimates closer to 0.50."
        )

    # 6. Market split (US vs HK accuracy gap)
    by_market = {
        str(row.get("key") or "").lower(): row
        for row in (summary.get("by_market") or [])
        if int(row.get("n") or 0) >= 3 and _is_finite_real(row.get("hit_rate"))
    }
    if "us" in by_market and "hk" in by_market:
        us_r = float(by_market["us"]["hit_rate"])
        hk_r = float(by_market["hk"]["hit_rate"])
        if abs(us_r - hk_r) >= 0.15:
            bullets.append(
                f"- Market split: US {us_r:.0%} (n={by_market['us']['n']}) vs "
                f"HK {hk_r:.0%} (n={by_market['hk']['n']}) — apply tighter edge filters in the weaker market."
            )

    return "\n".join(bullets)


def _build_lessons_prompt(records: list[Any], metrics_block: str = "") -> str:
    lines: list[str] = []
    if metrics_block.strip():
        lines.append("MEASURED PERFORMANCE SUMMARY (deterministic, do not contradict):")
        lines.append(metrics_block.strip())
        lines.append("")
    lines.extend([
        "Here is the Chief Strategist's recent resolved track record "
        "(each line: action, conviction, ticker, actual 1-week move, outcome):",
        "",
    ])
    for r in records:
        outcome = "CORRECT" if r.verdict_correct else "WRONG"
        change = (
            f"{r.actual_change_1w:+.1f}%" if r.actual_change_1w is not None else "n/a"
        )
        lines.append(
            f"- {r.action} (conv {r.conviction}) {r.ticker}: moved {change} → {outcome}. "
            f"Reason given: {r.deciding_reason or 'n/a'}"
        )
    return "\n".join(lines)


_LESSONS_SYSTEM_PROMPT = (
    "You are the Chief Strategist reviewing your own past calls to get sharper. "
    "From the resolved track record below, write 3-5 short, concrete CALIBRATION "
    "LESSONS that will improve your future BUY/SELL/HOLD verdicts. Focus on "
    "recurring mistakes (e.g. over-weighting low-probability tail risks, "
    "over-trusting a single analyst, mis-sizing conviction). Each lesson must be "
    "one actionable sentence. Output ONLY the bullet list, no preamble."
)


async def refresh_chief_lessons(
    db: AsyncConnection,
    user_email: str | None = None,
    *,
    min_samples: int = 4,
) -> str | None:
    """
    Summarise recent resolved verdicts into calibration notes and persist them.

    Returns the new lessons text, or ``None`` when there is not enough resolved
    history yet.
    """
    accuracy = await verdict_repo.get_accuracy(
        db, user_email=user_email, recent_limit=20
    )
    resolved = [r for r in accuracy.recent if r.price_1w_later is not None]
    if len(resolved) < min_samples:
        return None

    # Gather deterministic performance metrics so calibration notes are anchored
    # to Wilson CIs, naive baselines, analyst hit rates, and conviction sizing.
    metrics_block = ""
    try:
        from app.services.performance import build_performance

        perf_summary = await build_performance(db, user_email=user_email)
        metrics_block = build_metrics_lessons(perf_summary)
    except Exception:  # pragma: no cover - metrics enrichment is best-effort
        logger.debug("Performance metrics enrichment skipped for chief lessons", exc_info=True)

    # Commit any pending DB transaction before awaiting outbound network/LLM calls
    # so SQLite never holds a write lock across slow or offline model probes.
    await _commit_if_in_transaction(db)

    prompt = _build_lessons_prompt(resolved, metrics_block=metrics_block)
    lessons = ""
    if await _llm_ready_for_lessons():
        try:
            lessons = await asyncio.to_thread(
                call_llm_fast,
                prompt,
                _LESSONS_SYSTEM_PROMPT,
                temperature=0.3,
                max_tokens=400,
                langfuse_name="chief_strategist_self_refine",
                langfuse_metadata={"samples": len(resolved)},
            )
        except Exception:  # pragma: no cover - best-effort
            logger.exception("Chief Strategist self-refine LLM call failed")
            lessons = ""

    lessons = (lessons or "").strip()
    hit = accuracy.hit_rate
    hit_text = f"{hit:.0%}" if _is_finite_real(hit) else "n/a"
    measured = (
        f"Measured track record: {hit_text} hit rate over {len(resolved)} resolved "
        "house calls, scored on the close 5 trading days later. NO_EDGE abstentions "
        "are not wins. Weight an analyst only after that analyst has a scored sample."
    )
    sections = [measured]
    if metrics_block:
        sections.append(metrics_block)
    if lessons:
        sections.append(lessons)
    lessons = "\n".join(sections).strip()
    if not lessons:
        return None

    await memory_repo.upsert_lessons(
        db,
        user_email,
        lessons,
        sample_size=len(resolved),
        hit_rate=accuracy.hit_rate,
    )
    await _commit_if_in_transaction(db)
    return lessons


async def run_resolution(
    db: AsyncConnection,
    *,
    price_fetcher: PriceFetcher | None = None,
    min_age_days: float = _RESOLVE_AFTER_DAYS,
    refresh_lessons: bool = True,
) -> dict[str, Any]:
    """Resolve due verdicts then refresh the self-refining lessons addendum."""
    resolved = await resolve_chief_verdicts(
        db, price_fetcher=price_fetcher, min_age_days=min_age_days
    )
    # Commit verdict resolution writes before starting lesson refreshes so
    # concurrent API requests never wait behind a SQLite write lock.
    await _commit_if_in_transaction(db)
    lessons_updated = False
    if refresh_lessons:
        for email in await verdict_repo.distinct_user_emails(db):
            notes = await refresh_chief_lessons(db, email)
            lessons_updated = lessons_updated or notes is not None
    return {"resolved": resolved, "lessons_updated": lessons_updated}
