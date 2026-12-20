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


def _user_scope(user_email: str | None):
    if not user_email:
        return None
    return (chief_verdicts.c.user_email == user_email) | (
        chief_verdicts.c.user_email.is_(None)
    )


def _market_scope(market: str | None):
    """Restrict to one market by ticker suffix (hk = '*.HK', us = everything else)."""
    if not market:
        return None
    m = market.strip().lower()
    if m == "hk":
        return chief_verdicts.c.ticker.like("%.HK")
    if m == "us":
        return chief_verdicts.c.ticker.notlike("%.HK")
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
        n = int(round(float(value)))
    except (TypeError, ValueError):
        return default
    return max(1, min(5, n))


def _optional_float(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if number != number:
        return None
    return number


def _row_to_verdict_response(r: Any) -> ChiefVerdictResponse:
    """Hydrate a persisted chief_verdicts row into a read-only ChiefVerdictResponse."""
    d = dict(r)
    action = _normalize_action(d.get("action"))
    default_conviction = 1 if action == "NO_EDGE" else 3
    conviction = _clamp_conviction(d.get("conviction"), default=default_conviction)

    raw_agreement = str(d.get("agreement") or "mixed").strip().lower()
    agreement: Literal["aligned", "mixed", "split"] = (
        raw_agreement  # type: ignore[assignment]
        if raw_agreement in {"aligned", "mixed", "split"}
        else "mixed"
    )

    raw_horizon_days = d.get("horizon_days")
    try:
        horizon_days = int(raw_horizon_days) if raw_horizon_days is not None else 5
        if horizon_days <= 0:
            horizon_days = 5
    except (TypeError, ValueError):
        horizon_days = 5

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
        ticker=str(d.get("ticker") or "").strip().upper(),
        action=action,
        probability_up=_optional_float(d.get("probability_up")),
        expected_move_pct=_optional_float(d.get("expected_move_pct")),
        horizon_days=horizon_days,
        target_price=_optional_float(d.get("target_price")),
        stop_price=_optional_float(d.get("stop_price")),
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
    d["created_at"] = _iso(d.get("created_at")) or ""
    d["checked_at"] = _iso(d.get("checked_at"))
    correct = d.get("verdict_correct")
    if correct is not None:
        d["verdict_correct"] = bool(correct)
    return ChiefVerdictRecord.model_validate(
        {
            "id": d.get("id"),
            "ticker": d.get("ticker"),
            "run_id": d.get("run_id"),
            "action": d.get("action") or "HOLD",
            "conviction": d.get("conviction"),
            "deciding_reason": d.get("deciding_reason") or "",
            "summary": d.get("summary") or "",
            "agreement": d.get("agreement") or "",
            "dissent": d.get("dissent") or "",
            "risk_assessment": d.get("risk_assessment") or "",
            "analyst_count": d.get("analyst_count") or 0,
            "price_at_verdict": d.get("price_at_verdict"),
            "price_1w_later": d.get("price_1w_later"),
            "actual_change_1w": d.get("actual_change_1w"),
            "checked_at": d.get("checked_at"),
            "verdict_correct": d.get("verdict_correct"),
            "created_at": d.get("created_at"),
        }
    )


# ── Mutations ──────────────────────────────────────────────────────

async def create(db: AsyncConnection, values: dict[str, Any]) -> int:
    """Persist a new Chief Strategist verdict; returns the new id."""
    payload = dict(values)
    payload.setdefault("created_at", datetime.now(timezone.utc))
    result = await db.execute(
        insert(chief_verdicts).values(**payload).returning(chief_verdicts.c.id)
    )
    return result.scalar_one()


async def distinct_user_emails(db: AsyncConnection) -> list[str | None]:
    """Every owner who has a house verdict, plus the shared (NULL) lessons row."""
    rows = (await db.execute(select(chief_verdicts.c.user_email).distinct())).all()
    emails: list[str | None] = [row[0] for row in rows]
    if None not in emails:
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

    price_at_verdict: float | None = row["price_at_verdict"]
    action: str = (row["action"] or "HOLD").upper()
    now = datetime.now(timezone.utc)

    actual_change: float | None = None
    if price_at_verdict and price_at_verdict > 0:
        actual_change = round(
            ((actual_price - price_at_verdict) / price_at_verdict) * 100, 2
        )

    extra = extras or {}
    vol = extra.get("realized_vol_5d")
    horizon_days = extra.get("horizon_days") or row.get("horizon_days") or 5
    try:
        horizon_days = int(horizon_days)
    except (TypeError, ValueError):
        horizon_days = 5
    band = neutral_band(vol if isinstance(vol, (int, float)) else None, horizon_days)
    verdict_correct: bool | None = None
    status = "resolved"
    if action == "NO_EDGE":
        # Abstaining is not a hit. Store the move, leave the score empty.
        status = "unscored"
    elif actual_change is not None:
        verdict_correct = is_correct(action, actual_change, band=band)

    values: dict[str, Any] = {
        "price_1w_later": actual_price,
        "actual_change_1w": actual_change,
        "checked_at": now,
        "verdict_correct": verdict_correct,
        "resolution_status": extra.get("resolution_status") or status,
    }
    for key in (
        "benchmark_ticker",
        "benchmark_return_5d",
        "excess_return_5d",
        "horizon_days",
    ):
        if extra.get(key) is not None:
            values[key] = extra[key]
    if (
        values.get("excess_return_5d") is None
        and actual_change is not None
        and isinstance(extra.get("benchmark_return_5d"), (int, float))
    ):
        values["excess_return_5d"] = round(actual_change - float(extra["benchmark_return_5d"]), 4)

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
    query = select(chief_verdicts).order_by(chief_verdicts.c.created_at.desc())
    scope = _user_scope(user_email)
    if scope is not None:
        query = query.where(scope)
    query = query.limit(limit)
    rows = (await db.execute(query)).mappings().all()
    return [_row_to_record(r) for r in rows]


async def latest_for_ticker(
    db: AsyncConnection,
    ticker: str,
    user_email: str | None = None,
) -> ChiefVerdictRecord | None:
    """The most recent verdict for a ticker, if any."""
    query = (
        select(chief_verdicts)
        .where(chief_verdicts.c.ticker == ticker.strip().upper())
        .order_by(chief_verdicts.c.created_at.desc())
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
    query = (
        select(chief_verdicts)
        .where(chief_verdicts.c.ticker == ticker.strip().upper())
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
        if r["price_1w_later"] is not None and (r["action"] or "").upper() != "NO_EDGE"
    ]
    checked = len(scored)
    correct = sum(1 for r in scored if r["verdict_correct"] in (True, 1))
    buy_calls = sum(1 for r in rows if (r["action"] or "").upper() == "BUY")
    sell_calls = sum(1 for r in rows if (r["action"] or "").upper() == "SELL")
    hold_calls = sum(1 for r in rows if (r["action"] or "").upper() == "HOLD")
    no_edge_calls = sum(1 for r in rows if (r["action"] or "").upper() == "NO_EDGE")
    hit_rate = round(correct / checked, 4) if checked else None

    recent_q = select(chief_verdicts).order_by(
        chief_verdicts.c.created_at.desc()
    )
    if scope is not None:
        recent_q = recent_q.where(scope)
    if market_scope is not None:
        recent_q = recent_q.where(market_scope)
    recent_q = recent_q.limit(recent_limit)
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
