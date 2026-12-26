"""
Chief Strategist verdicts repository — the desk's own accountability loop.

Persists the single house call the Chief Strategist makes across all analysts
for a ticker, then records the actual 1-week outcome so the prediction page can
track the DESK's directional accuracy (separate from each analyst).

Operations:
    create(db, values)                       → int   (new verdict id)
    list_recent(db, user_email, limit)       → list[ChiefVerdictRecord]
    latest_for_ticker(db, ticker, email)     → ChiefVerdictRecord | None
    get_response_by_id(db, id, email)        → ChiefVerdictResponse | None
    latest_response_for_ticker(db, t, email) → ChiefVerdictResponse | None
    list_unchecked(db)                       → list[dict]  (weekly job)
    update_actual_price(db, id, price)       → None
    get_accuracy(db, user_email)             → ChiefVerdictAccuracy
"""

from __future__ import annotations

import json
import math
import re
from datetime import datetime, timezone
from typing import Any, Literal

from sqlalchemy import func, insert, select, update
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.tables import chief_verdicts
from app.schemas.analysis import (
    ChiefVerdictAccuracy,
    ChiefVerdictAnalystView,
    ChiefVerdictRecord,
    ChiefVerdictResponse,
)
from app.services.horizon import is_correct, neutral_band
from app.services.prediction_resolver import _canonicalize_ticker

_PADDED_HKEX_RE = re.compile(r"^(\d{4})\.HK$")


def _normalize_email(email: str | None) -> str:
    """Return canonical trimmed lowercase email string (empty string when blank)."""
    return (email or "").strip().lower()


def _legacy_hkex_alias(symbol: str) -> str | None:
    """
    For a 4-digit leading-zero HKEX ticker (e.g. ``0700.HK``, ``0005.HK``),
    return its legacy unpadded alias (``700.HK``, ``5.HK``); otherwise None.
    """
    cleaned = str(symbol or "").strip().upper()
    match = _PADDED_HKEX_RE.match(cleaned)
    if not match:
        return None
    digits = match.group(1)
    if not digits.startswith("0"):
        return None
    stripped = digits.lstrip("0")
    if not stripped:
        return None
    return f"{stripped}.HK"


def _ticker_candidates(ticker: str) -> tuple[str, list[str]]:
    """Return canonical symbol and deduplicated ``[canonical, legacy_alias]`` lookup list."""
    canonical = _canonicalize_ticker(ticker)
    if not canonical:
        return "", []
    candidates = [canonical]
    legacy = _legacy_hkex_alias(canonical)
    if legacy and legacy not in candidates:
        candidates.append(legacy)
    return canonical, candidates


def _clamp_limit(limit: Any, *, default: int = 20, max_limit: int = 200) -> int:
    """Clamp a query limit into ``[1, max_limit]``, rejecting bool and non-numeric values."""
    if limit is None or isinstance(limit, bool):
        return default
    try:
        number = float(limit)
    except (TypeError, ValueError, OverflowError):
        return default
    if not math.isfinite(number):
        return default
    parsed = int(number)
    return max(1, min(max_limit, parsed))


def _user_scope(user_email: str | None):
    norm_email = _normalize_email(user_email)
    if not norm_email:
        return None
    return (func.lower(func.trim(chief_verdicts.c.user_email)) == norm_email) | (
        chief_verdicts.c.user_email.is_(None)
    )


def _market_scope(market: str | None):
    """Restrict to one market by ticker suffix (hk = '*.HK', us = everything else)."""
    if not isinstance(market, str):
        return None
    m = market.strip().lower()
    if m == "hk":
        return func.upper(func.trim(chief_verdicts.c.ticker)).like("%.HK")
    if m == "us":
        return func.upper(func.trim(chief_verdicts.c.ticker)).notlike("%.HK")
    return None


def _iso(value: Any) -> str | None:
    if value is None:
        return None
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return str(value)


def _loads_json(value: Any) -> Any:
    if isinstance(value, (dict, list)):
        return value
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        return json.loads(value)
    except json.JSONDecodeError:
        return None


def _normalize_action(value: Any) -> Literal["BUY", "SELL", "HOLD", "NO_EDGE"]:
    text = str(value or "HOLD").strip().upper()
    if text in {"BUY", "SELL", "HOLD", "NO_EDGE"}:
        return text  # type: ignore[return-value]
    if text in {"LONG", "ADD", "BULLISH"}:
        return "BUY"
    if text in {"SHORT", "TRIM", "AVOID", "BEARISH"}:
        return "SELL"
    if text in {"PASS", "ABSTAIN", "INSUFFICIENT", "NO EDGE"}:
        return "NO_EDGE"
    return "HOLD"


def _clamp_conviction(value: Any, *, default: int = 3) -> int:
    if value is None or isinstance(value, bool):
        return default
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return default
    if not math.isfinite(number):
        return default
    return max(1, min(5, int(round(number))))


def _optional_float(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    if not math.isfinite(number):
        return None
    return number


def _positive_float(value: Any) -> float | None:
    number = _optional_float(value)
    if number is None or number <= 0:
        return None
    return number


def _probability_float(value: Any) -> float | None:
    number = _optional_float(value)
    if number is None or not (0.0 <= number <= 1.0):
        return None
    return 0.0 if number == 0.0 else number


def _positive_int(value: Any, *, default: int = 5) -> int:
    if value is None or isinstance(value, bool):
        return default
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return default
    if not math.isfinite(number):
        return default
    parsed = int(number)
    return parsed if parsed > 0 else default


def _nonneg_int(value: Any, *, default: int = 0) -> int:
    if value is None or isinstance(value, bool):
        return default
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return default
    if not math.isfinite(number):
        return default
    parsed = int(number)
    return parsed if parsed >= 0 else default


def _row_to_verdict_response(r: Any) -> ChiefVerdictResponse:
    """Hydrate a persisted chief_verdicts row into a read-only ChiefVerdictResponse."""
    d = dict(r)
    raw_ticker = str(d.get("ticker") or "").strip().upper()
    ticker = _canonicalize_ticker(raw_ticker) or raw_ticker

    action = _normalize_action(d.get("action"))
    default_conviction = 1 if action == "NO_EDGE" else 3
    conviction = _clamp_conviction(d.get("conviction"), default=default_conviction)

    raw_agreement = str(d.get("agreement") or "mixed").strip().lower()
    agreement: Literal["aligned", "mixed", "split"] = (
        raw_agreement  # type: ignore[assignment]
        if raw_agreement in {"aligned", "mixed", "split"}
        else "mixed"
    )

    horizon_days = _positive_int(d.get("horizon_days"), default=5)

    raw_snapshot = _loads_json(d.get("analyst_snapshot"))
    analysts: list[ChiefVerdictAnalystView] = []
    if isinstance(raw_snapshot, list):
        for item in raw_snapshot:
            if not isinstance(item, dict):
                continue
            raw_agent_id = item.get("agent_id")
            agent_id: int | None = None
            if raw_agent_id is not None and not isinstance(raw_agent_id, bool):
                try:
                    agent_id = int(raw_agent_id)
                except (TypeError, ValueError):
                    agent_id = None
            agent_name = (
                str(item.get("agent_name") or item.get("name") or "").strip()
                or "Analyst"
            )
            signal = (
                str(item.get("signal") or item.get("stance") or "").strip().upper()
                or "NEUTRAL"
            )
            analysts.append(
                ChiefVerdictAnalystView(
                    agent_id=agent_id,
                    agent_name=agent_name,
                    signal=signal,
                    conviction=_clamp_conviction(item.get("conviction"), default=3),
                    one_line=str(item.get("one_line") or ""),
                )
            )

    raw_horizons = _loads_json(d.get("horizons"))
    horizons = raw_horizons if isinstance(raw_horizons, dict) else {}

    return ChiefVerdictResponse(
        ticker=ticker,
        action=action,
        probability_up=_probability_float(d.get("probability_up")),
        expected_move_pct=_optional_float(d.get("expected_move_pct")),
        horizon_days=horizon_days,
        target_price=_positive_float(d.get("target_price")),
        stop_price=_positive_float(d.get("stop_price")),
        conviction=conviction,
        deciding_reason=str(d.get("deciding_reason") or ""),
        summary=str(d.get("summary") or ""),
        agreement=agreement,
        dissent=str(d.get("dissent") or ""),
        risk_assessment=str(d.get("risk_assessment") or ""),
        analysts=analysts,
        generated_at=_iso(d.get("created_at")) or "",
        horizons=horizons,
    )


def _row_to_record(r: Any) -> ChiefVerdictRecord:
    d = dict(r)
    raw_ticker = str(d.get("ticker") or "").strip().upper()
    ticker = _canonicalize_ticker(raw_ticker) or raw_ticker

    action = _normalize_action(d.get("action"))
    raw_conviction = d.get("conviction")
    conviction: int | None = None
    if raw_conviction is not None:
        default_conviction = 1 if action == "NO_EDGE" else 3
        conviction = _clamp_conviction(raw_conviction, default=default_conviction)

    correct = d.get("verdict_correct")
    verdict_correct = bool(correct) if correct is not None else None

    return ChiefVerdictRecord.model_validate(
        {
            "id": d.get("id"),
            "ticker": ticker,
            "run_id": d.get("run_id"),
            "action": action,
            "conviction": conviction,
            "deciding_reason": d.get("deciding_reason") or "",
            "summary": d.get("summary") or "",
            "agreement": d.get("agreement") or "",
            "dissent": d.get("dissent") or "",
            "risk_assessment": d.get("risk_assessment") or "",
            "analyst_count": _nonneg_int(d.get("analyst_count"), default=0),
            "price_at_verdict": _positive_float(d.get("price_at_verdict")),
            "price_1w_later": _positive_float(d.get("price_1w_later")),
            "actual_change_1w": _optional_float(d.get("actual_change_1w")),
            "checked_at": _iso(d.get("checked_at")),
            "verdict_correct": verdict_correct,
            "created_at": _iso(d.get("created_at")) or "",
        }
    )


# ── Mutations ──────────────────────────────────────────────────────

async def create(db: AsyncConnection, values: dict[str, Any]) -> int:
    """Persist a new Chief Strategist verdict; returns the new id."""
    payload = dict(values)
    canonical_ticker = _canonicalize_ticker(payload.get("ticker"))
    if not canonical_ticker:
        raise ValueError("Verdict ticker must not be blank.")
    payload["ticker"] = canonical_ticker

    if "user_email" in payload:
        payload["user_email"] = _normalize_email(payload.get("user_email")) or None

    action = _normalize_action(payload.get("action"))
    payload["action"] = action

    if payload.get("conviction") is not None:
        default_conviction = 1 if action == "NO_EDGE" else 3
        payload["conviction"] = _clamp_conviction(
            payload.get("conviction"), default=default_conviction
        )

    for price_key in ("price_at_verdict", "target_price", "stop_price", "price_1w_later"):
        if price_key in payload:
            payload[price_key] = _positive_float(payload.get(price_key))

    if "probability_up" in payload:
        payload["probability_up"] = _probability_float(payload.get("probability_up"))

    for float_key in (
        "expected_move_pct",
        "actual_change_1w",
        "benchmark_return_5d",
        "excess_return_5d",
    ):
        if float_key in payload:
            payload[float_key] = _optional_float(payload.get(float_key))

    if "horizon_days" in payload and payload["horizon_days"] is not None:
        payload["horizon_days"] = _positive_int(payload.get("horizon_days"), default=5)

    payload.setdefault("created_at", datetime.now(timezone.utc))
    result = await db.execute(
        insert(chief_verdicts).values(**payload).returning(chief_verdicts.c.id)
    )
    return result.scalar_one()


async def distinct_user_emails(db: AsyncConnection) -> list[str | None]:
    """Every owner who has a house verdict, plus the shared (NULL) lessons row."""
    rows = (await db.execute(select(chief_verdicts.c.user_email).distinct())).all()
    emails: list[str | None] = []
    seen: set[str | None] = set()
    for row in rows:
        norm = _normalize_email(row[0]) or None
        if norm not in seen:
            seen.add(norm)
            emails.append(norm)
    if None not in seen:
        emails.append(None)
    return emails


async def update_actual_price(
    db: AsyncConnection,
    verdict_id: int,
    actual_price: float,
    *,
    extras: dict | None = None,
) -> None:
    """
    Record the actual price 1 week after the verdict and score it.

    BUY  → correct if price rose.
    SELL → correct if price fell.
    HOLD → correct if the move stayed within ±2%.
    """
    clean_actual = _positive_float(actual_price)
    if clean_actual is None:
        raise ValueError("actual_price must be a positive finite number.")

    row = (
        await db.execute(
            select(
                chief_verdicts.c.price_at_verdict,
                chief_verdicts.c.action,
                chief_verdicts.c.horizon_days,
            ).where(chief_verdicts.c.id == verdict_id)
        )
    ).mappings().first()

    if row is None:
        return

    price_at_verdict = _positive_float(row["price_at_verdict"])
    action = _normalize_action(row["action"])
    now = datetime.now(timezone.utc)

    actual_change: float | None = None
    if price_at_verdict is not None:
        actual_change = round(
            ((clean_actual - price_at_verdict) / price_at_verdict) * 100, 2
        )

    extra = extras if isinstance(extras, dict) else {}
    vol = _positive_float(extra.get("realized_vol_5d"))
    row_horizon = _positive_int(row.get("horizon_days"), default=5)
    horizon_days = (
        _positive_int(extra.get("horizon_days"), default=row_horizon)
        if "horizon_days" in extra and extra.get("horizon_days") is not None
        else row_horizon
    )
    band = neutral_band(vol, horizon_days)
    verdict_correct: bool | None = None
    status = "resolved"
    if action == "NO_EDGE":
        # Abstaining is not a hit. Store the move, leave the score empty.
        status = "unscored"
    elif actual_change is not None:
        verdict_correct = is_correct(action, actual_change, band=band)

    raw_status = extra.get("resolution_status")
    extra_status = (
        raw_status.strip()
        if isinstance(raw_status, str) and raw_status.strip()
        else None
    )
    resolved_status = "unscored" if action == "NO_EDGE" else (extra_status or status)

    values: dict[str, Any] = {
        "price_1w_later": clean_actual,
        "actual_change_1w": actual_change,
        "checked_at": now,
        "verdict_correct": verdict_correct,
        "resolution_status": resolved_status,
    }

    raw_bench_ticker = extra.get("benchmark_ticker")
    if isinstance(raw_bench_ticker, str) and raw_bench_ticker.strip():
        values["benchmark_ticker"] = raw_bench_ticker.strip().upper()

    clean_bench_return = _optional_float(extra.get("benchmark_return_5d"))
    clean_excess_return = _optional_float(extra.get("excess_return_5d"))
    if clean_bench_return is not None:
        values["benchmark_return_5d"] = clean_bench_return
    if clean_excess_return is not None:
        values["excess_return_5d"] = clean_excess_return
    elif actual_change is not None and clean_bench_return is not None:
        values["excess_return_5d"] = round(actual_change - clean_bench_return, 4)

    if "horizon_days" in extra and extra.get("horizon_days") is not None:
        values["horizon_days"] = horizon_days

    await db.execute(
        update(chief_verdicts)
        .where(chief_verdicts.c.id == verdict_id)
        .values(**values)
    )


# ── Queries ────────────────────────────────────────────────────────

async def list_recent(
    db: AsyncConnection,
    user_email: str | None = None,
    limit: int = 20,
) -> list[ChiefVerdictRecord]:
    """Most recent verdicts, newest first."""
    safe_limit = _clamp_limit(limit, default=20, max_limit=200)
    query = select(chief_verdicts).order_by(
        chief_verdicts.c.created_at.desc(), chief_verdicts.c.id.desc()
    )
    scope = _user_scope(user_email)
    if scope is not None:
        query = query.where(scope)
    query = query.limit(safe_limit)
    rows = (await db.execute(query)).mappings().all()
    return [_row_to_record(r) for r in rows]


async def latest_for_ticker(
    db: AsyncConnection,
    ticker: str,
    user_email: str | None = None,
) -> ChiefVerdictRecord | None:
    """The most recent verdict for a ticker, if any."""
    canonical, candidates = _ticker_candidates(ticker)
    if not canonical:
        return None
    query = (
        select(chief_verdicts)
        .where(func.upper(func.trim(chief_verdicts.c.ticker)).in_(candidates))
        .order_by(chief_verdicts.c.created_at.desc(), chief_verdicts.c.id.desc())
        .limit(1)
    )
    scope = _user_scope(user_email)
    if scope is not None:
        query = query.where(scope)
    row = (await db.execute(query)).mappings().first()
    return _row_to_record(row) if row else None


async def get_response_by_id(
    db: AsyncConnection,
    verdict_id: int,
    user_email: str | None = None,
) -> ChiefVerdictResponse | None:
    """Read-only lookup of a stored Chief Strategist verdict by ID (user-scoped)."""
    query = select(chief_verdicts).where(chief_verdicts.c.id == verdict_id)
    scope = _user_scope(user_email)
    if scope is not None:
        query = query.where(scope)
    row = (await db.execute(query)).mappings().first()
    return _row_to_verdict_response(row) if row else None


async def latest_response_for_ticker(
    db: AsyncConnection,
    ticker: str,
    user_email: str | None = None,
) -> ChiefVerdictResponse | None:
    """Read-only lookup of the newest stored Chief Strategist verdict for a ticker."""
    canonical, candidates = _ticker_candidates(ticker)
    if not canonical:
        return None
    query = (
        select(chief_verdicts)
        .where(func.upper(func.trim(chief_verdicts.c.ticker)).in_(candidates))
        .order_by(chief_verdicts.c.created_at.desc(), chief_verdicts.c.id.desc())
        .limit(1)
    )
    scope = _user_scope(user_email)
    if scope is not None:
        query = query.where(scope)
    row = (await db.execute(query)).mappings().first()
    return _row_to_verdict_response(row) if row else None


async def list_unchecked(db: AsyncConnection) -> list[dict]:
    """Verdicts without a verified 1-week price (for the weekly job)."""
    rows = (
        await db.execute(
            select(
                chief_verdicts.c.id,
                chief_verdicts.c.ticker,
                chief_verdicts.c.price_at_verdict,
                chief_verdicts.c.action,
                chief_verdicts.c.created_at,
            )
            .where(chief_verdicts.c.price_1w_later.is_(None))
            .order_by(chief_verdicts.c.id)
        )
    ).mappings().all()
    return [dict(r) for r in rows]


# ── Accuracy ───────────────────────────────────────────────────────

async def get_accuracy(
    db: AsyncConnection,
    user_email: str | None = None,
    recent_limit: int = 10,
    market: str | None = None,
) -> ChiefVerdictAccuracy:
    """Aggregate track record for the Chief Strategist's house calls."""
    safe_recent_limit = _clamp_limit(recent_limit, default=10, max_limit=200)
    scope = _user_scope(user_email)
    market_scope = _market_scope(market)

    base = select(chief_verdicts)
    if scope is not None:
        base = base.where(scope)
    if market_scope is not None:
        base = base.where(market_scope)
    rows = (await db.execute(base)).mappings().all()

    total = len(rows)
    scored = [
        r for r in rows
        if _positive_float(r["price_1w_later"]) is not None
        and _normalize_action(r["action"]) != "NO_EDGE"
    ]
    checked = len(scored)
    correct = sum(1 for r in scored if r["verdict_correct"] in (True, 1))
    buy_calls = sum(1 for r in rows if _normalize_action(r["action"]) == "BUY")
    sell_calls = sum(1 for r in rows if _normalize_action(r["action"]) == "SELL")
    hold_calls = sum(1 for r in rows if _normalize_action(r["action"]) == "HOLD")
    no_edge_calls = sum(1 for r in rows if _normalize_action(r["action"]) == "NO_EDGE")
    hit_rate = round(correct / checked, 4) if checked else None

    recent_q = select(chief_verdicts).order_by(
        chief_verdicts.c.created_at.desc(), chief_verdicts.c.id.desc()
    )
    if scope is not None:
        recent_q = recent_q.where(scope)
    if market_scope is not None:
        recent_q = recent_q.where(market_scope)
    recent_q = recent_q.limit(safe_recent_limit)
    recent_rows = (await db.execute(recent_q)).mappings().all()

    return ChiefVerdictAccuracy(
        total=total,
        checked=checked,
        correct=correct,
        hit_rate=hit_rate,
        buy_calls=buy_calls,
        sell_calls=sell_calls,
        hold_calls=hold_calls,
        no_edge_calls=no_edge_calls,
        recent=[_row_to_record(r) for r in recent_rows],
    )
