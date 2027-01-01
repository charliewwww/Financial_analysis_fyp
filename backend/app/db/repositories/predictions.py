"""
Predictions repository — the accountability loop.

Records price at signal time, updates with actual price 1 week later,
and computes rolling accuracy stats for the Track Record page (Phase 2.3).

Operations:
    list_for_report(db, report_id)           → list[PredictionSchema]
    list_for_signal_card(db, signal_card_id) → list[PredictionSchema]
    list_unchecked(db)                       → list[dict]  (for the weekly job)
    update_actual_price(db, pred_id, price)  → None
    get_accuracy_stats(db)                   → AccuracyStats
"""

from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import case, func, insert, select, text, update
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.tables import predictions, reports, signal_cards
from app.schemas.reports import AccuracyStats, PredictionSchema
from app.services.horizon import is_correct, neutral_band


def _canonicalize_ticker(raw: Any) -> str:
    """Canonicalize ticker symbols via prediction_resolver (deferred to avoid circular import)."""
    from app.services.prediction_resolver import (
        _canonicalize_ticker as _resolve_canonical_ticker,
    )

    return _resolve_canonical_ticker(raw)


def _normalize_email(email: str | None) -> str:
    """Return canonical trimmed lowercase email address."""
    if not isinstance(email, str):
        return ""
    return email.strip().lower()


def _finite_float(value: Any) -> float | None:
    """Return a finite float for real numeric values, rejecting bool/NaN/Inf/invalid."""
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    if not math.isfinite(number):
        return None
    return 0.0 if number == 0.0 else number


def _positive_float(value: Any) -> float | None:
    """Return a finite strictly positive float (> 0), else None."""
    number = _finite_float(value)
    if number is None or number <= 0:
        return None
    return number


def _probability_float(value: Any) -> float | None:
    """Return a finite probability clamped into [0.0, 1.0], else None."""
    number = _finite_float(value)
    if number is None:
        return None
    clamped = max(0.0, min(1.0, number))
    return 0.0 if clamped == 0.0 else clamped


def _positive_int(value: Any, *, default: int | None = None) -> int | None:
    """Return a finite strictly positive integer (> 0), else default."""
    if value is None or isinstance(value, bool):
        return default
    if isinstance(value, int):
        return value if value > 0 else default
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return default
    if not math.isfinite(number):
        return default
    integer = int(number)
    return integer if integer > 0 else default


def _row_to_prediction(r: Any) -> PredictionSchema:
    d = dict(r)
    raw_ticker = d.get("ticker")
    if raw_ticker:
        canonical = _canonicalize_ticker(raw_ticker)
        if canonical:
            d["ticker"] = canonical
    if d.get("checked_at") and hasattr(d["checked_at"], "isoformat"):
        d["checked_at"] = d["checked_at"].isoformat()
    return PredictionSchema.model_validate(d)


def _user_scope(user_email: str | None):
    norm_email = _normalize_email(user_email)
    if not norm_email:
        return None
    return (func.lower(func.trim(predictions.c.user_email)) == norm_email) | (
        predictions.c.user_email.is_(None)
    )


# ── Queries ────────────────────────────────────────────────────────

async def list_for_report(
    db: AsyncConnection, report_id: int
) -> list[PredictionSchema]:
    """All predictions associated with a legacy sector report."""
    rows = (
        await db.execute(
            select(predictions)
            .where(predictions.c.report_id == report_id)
            .order_by(predictions.c.ticker)
        )
    ).mappings().all()
    return [_row_to_prediction(r) for r in rows]


async def list_for_signal_card(
    db: AsyncConnection, signal_card_id: int
) -> list[PredictionSchema]:
    """All predictions associated with a Phase 1+ signal card."""
    rows = (
        await db.execute(
            select(predictions)
            .where(predictions.c.signal_card_id == signal_card_id)
            .order_by(predictions.c.ticker)
        )
    ).mappings().all()
    return [_row_to_prediction(r) for r in rows]


async def create_for_signal_card(
    db: AsyncConnection,
    signal_card_id: int,
    rows: list[dict[str, Any]],
    user_email: str | None = None,
) -> list[int]:
    """Persist prediction rows created alongside a structured signal card."""
    inserted: list[int] = []
    norm_email = _normalize_email(user_email) or None
    for row in rows:
        if not isinstance(row, dict):
            continue
        ticker = _canonicalize_ticker(row.get("ticker"))
        if not ticker:
            continue
        raw_dir = row.get("ai_direction")
        ai_direction = (
            raw_dir.strip().upper() or None
            if isinstance(raw_dir, str)
            else None
        )
        raw_pred_change = row.get("ai_predicted_change")
        ai_predicted_change = (
            raw_pred_change.strip() or None
            if isinstance(raw_pred_change, str)
            else None
        )
        result = await db.execute(
            insert(predictions)
            .values(
                signal_card_id=signal_card_id,
                ticker=ticker,
                price_at_report=_positive_float(row.get("price_at_report")),
                change_1w_at_report=_finite_float(row.get("change_1w_at_report")),
                ai_direction=ai_direction,
                ai_predicted_change=ai_predicted_change,
                ai_reasoning=row.get("ai_reasoning"),
                ai_risk=row.get("ai_risk"),
                probability_up=_probability_float(row.get("probability_up")),
                expected_move_pct=_finite_float(row.get("expected_move_pct")),
                horizon_days=_positive_int(row.get("horizon_days")),
                target_price=_positive_float(row.get("target_price")),
                stop_price=_positive_float(row.get("stop_price")),
                model=row.get("model"),
                prompt_version=row.get("prompt_version"),
                user_email=norm_email,
            )
            .returning(predictions.c.id)
        )
        inserted.append(result.scalar_one())
    return inserted


async def list_unchecked(db: AsyncConnection) -> list[dict]:
    """
    Predictions without a verified actual price.
    Consumed by the daily accuracy-check background job (prediction_resolver).

    Returns enough data to age-gate, fetch the actual price, and call
    update_actual_price(). ``source_date`` is the creation time of the parent
    signal card (or legacy report), used to decide whether the 1-week outcome
    is mature enough to score.
    """
    source_date = func.coalesce(
        signal_cards.c.created_at, reports.c.created_at
    ).label("source_date")

    rows = (
        await db.execute(
            select(
                predictions.c.id,
                predictions.c.ticker,
                predictions.c.price_at_report,
                predictions.c.signal_card_id,
                predictions.c.report_id,
                predictions.c.ai_direction,
                predictions.c.horizon_days,
                source_date,
            )
            .select_from(
                predictions
                .outerjoin(
                    signal_cards,
                    predictions.c.signal_card_id == signal_cards.c.id,
                )
                .outerjoin(
                    reports,
                    predictions.c.report_id == reports.c.id,
                )
            )
            .where(predictions.c.price_1w_later.is_(None))
            .order_by(predictions.c.id)
        )
    ).mappings().all()

    return [dict(r) for r in rows]


# ── Mutations ──────────────────────────────────────────────────────

async def backfill_missing_directions(db: AsyncConnection) -> int:
    """Copy the parent signal card's direction onto predictions that have none.

    Older runs saved a price without a BULLISH/BEARISH/NEUTRAL label, so the
    track record could never score them. Only the card's own ticker is filled
    in, so a sector write-up is not stamped onto every name in the basket.
    """
    result = await db.execute(
        text(
            """
            UPDATE predictions
            SET ai_direction = (
                SELECT signal_cards.signal
                FROM signal_cards
                WHERE signal_cards.id = predictions.signal_card_id
                  AND UPPER(signal_cards.ticker) = UPPER(predictions.ticker)
                  AND signal_cards.signal IS NOT NULL
                  AND signal_cards.signal != ''
            )
            WHERE (ai_direction IS NULL OR TRIM(ai_direction) = '')
              AND signal_card_id IS NOT NULL
              AND EXISTS (
                SELECT 1 FROM signal_cards
                WHERE signal_cards.id = predictions.signal_card_id
                  AND UPPER(signal_cards.ticker) = UPPER(predictions.ticker)
                  AND signal_cards.signal IS NOT NULL
                  AND signal_cards.signal != ''
              )
            """
        )
    )
    return int(result.rowcount or 0)


async def hit_rates_by_agent(
    db: AsyncConnection, user_email: str | None = None
) -> dict[int, dict[str, float | int | None]]:
    """Scored hit rate per analyst. Callers should ignore rows with a tiny n."""
    scope = _user_scope(user_email)
    query = (
        select(
            signal_cards.c.agent_id,
            func.count(predictions.c.id).label("n"),
            func.count(case((predictions.c.prediction_correct == True, 1))).label("correct"),  # noqa: E712
        )
        .select_from(
            predictions.join(signal_cards, predictions.c.signal_card_id == signal_cards.c.id)
        )
        .where(predictions.c.prediction_correct.isnot(None))
        .where(signal_cards.c.agent_id.isnot(None))
        .group_by(signal_cards.c.agent_id)
    )
    if scope is not None:
        query = query.where(scope)
    rates: dict[int, dict[str, float | int | None]] = {}
    for row in (await db.execute(query)).mappings().all():
        n = int(row["n"] or 0)
        correct = int(row["correct"] or 0)
        rates[int(row["agent_id"])] = {
            "n": n,
            "correct": correct,
            "hit_rate": round(correct / n, 4) if n else None,
        }
    return rates


async def hit_rates_by_agent_horizon(
    db: AsyncConnection, user_email: str | None = None
) -> dict[int, dict[int, dict[str, float | int | None]]]:
    """Scored hit rate per analyst and horizon_days."""
    scope = _user_scope(user_email)
    query = (
        select(
            signal_cards.c.agent_id,
            predictions.c.horizon_days,
            func.count(predictions.c.id).label("n"),
            func.count(case((predictions.c.prediction_correct == True, 1))).label("correct"),  # noqa: E712
        )
        .select_from(
            predictions.join(signal_cards, predictions.c.signal_card_id == signal_cards.c.id)
        )
        .where(predictions.c.prediction_correct.isnot(None))
        .where(signal_cards.c.agent_id.isnot(None))
        .group_by(signal_cards.c.agent_id, predictions.c.horizon_days)
    )
    if scope is not None:
        query = query.where(scope)
    rates: dict[int, dict[int, dict[str, float | int | None]]] = {}
    for row in (await db.execute(query)).mappings().all():
        n = int(row["n"] or 0)
        correct = int(row["correct"] or 0)
        days = _positive_int(row["horizon_days"], default=5) or 5
        rates.setdefault(int(row["agent_id"]), {})[days] = {
            "n": n,
            "correct": correct,
            "hit_rate": round(correct / n, 4) if n else None,
        }
    return rates


_OUTCOME_FIELDS = (
    "benchmark_ticker",
    "benchmark_return_5d",
    "excess_return_5d",
    "realized_vol_5d",
    "horizon_days",
    "resolution_status",
)


async def update_actual_price(
    db: AsyncConnection,
    prediction_id: int,
    actual_price: float,
    *,
    extras: dict | None = None,
) -> None:
    """
    Record the actual price 1 week after the signal.
    Computes directional accuracy automatically.

    Called by the weekly accuracy-check background job.
    """
    clean_actual = _positive_float(actual_price)
    if clean_actual is None:
        raise ValueError("actual_price must be a positive finite number.")

    # Fetch the existing row to compute derived fields
    row = (
        await db.execute(
            select(
                predictions.c.price_at_report,
                predictions.c.ai_direction,
                predictions.c.horizon_days,
            ).where(predictions.c.id == prediction_id)
        )
    ).mappings().first()

    if row is None:
        return

    price_at_report = _positive_float(row["price_at_report"])
    ai_direction: str | None = row["ai_direction"]
    now = datetime.now(timezone.utc)

    actual_change: float | None = None
    if price_at_report is not None:
        actual_change = round(
            ((clean_actual - price_at_report) / price_at_report) * 100, 2
        )
        if actual_change == 0.0:
            actual_change = 0.0

    extra = extras if isinstance(extras, dict) else {}
    vol = _finite_float(extra.get("realized_vol_5d"))
    extra_horizon = _positive_int(extra.get("horizon_days"))
    horizon_days = extra_horizon or _positive_int(row.get("horizon_days"), default=5) or 5
    band = neutral_band(vol, horizon_days)
    prediction_correct: bool | None = None
    if ai_direction and actual_change is not None:
        prediction_correct = is_correct(ai_direction, actual_change, band=band)

    raw_status = extra.get("resolution_status")
    resolution_status = (
        raw_status.strip() or "resolved"
        if isinstance(raw_status, str)
        else "resolved"
    )
    values: dict[str, Any] = {
        "price_1w_later": clean_actual,
        "actual_change_1w": actual_change,
        "checked_at": now,
        "prediction_correct": prediction_correct,
        "resolution_status": resolution_status,
    }
    raw_bench_ticker = extra.get("benchmark_ticker")
    if isinstance(raw_bench_ticker, str) and raw_bench_ticker.strip():
        values["benchmark_ticker"] = raw_bench_ticker.strip().upper()
    bench_ret = _finite_float(extra.get("benchmark_return_5d"))
    if bench_ret is not None:
        values["benchmark_return_5d"] = bench_ret
    excess_ret = _finite_float(extra.get("excess_return_5d"))
    if excess_ret is not None:
        values["excess_return_5d"] = excess_ret
    elif actual_change is not None and bench_ret is not None:
        values["excess_return_5d"] = round(actual_change - bench_ret, 4)
    if vol is not None and vol >= 0:
        values["realized_vol_5d"] = vol
    if extra_horizon is not None:
        values["horizon_days"] = extra_horizon

    await db.execute(
        update(predictions)
        .where(predictions.c.id == prediction_id)
        .values(**values)
    )


# ── Accuracy stats ─────────────────────────────────────────────────

async def get_accuracy_stats(
    db: AsyncConnection,
    user_email: str | None = None,
) -> AccuracyStats:
    """
    Aggregate accuracy stats for the Track Record page (Phase 2.3).

    Returns overall counts + directional accuracy + avg absolute error.
    """
    scope = _user_scope(user_email)

    total_q = select(func.count()).select_from(predictions)
    if scope is not None:
        total_q = total_q.where(scope)
    total: int = (await db.execute(total_q)).scalar_one()

    checked_q = (
        select(func.count())
        .select_from(predictions)
        .where(predictions.c.price_1w_later.isnot(None))
    )
    if scope is not None:
        checked_q = checked_q.where(scope)
    checked: int = (await db.execute(checked_q)).scalar_one()

    # Directional accuracy
    direction_q = select(
        func.count(
            case((predictions.c.prediction_correct == True, 1))  # noqa: E712
        ).label("correct"),
        func.count(
            case((predictions.c.prediction_correct == False, 1))  # noqa: E712
        ).label("incorrect"),
    ).where(predictions.c.prediction_correct.isnot(None))
    if scope is not None:
        direction_q = direction_q.where(scope)
    direction_row = (await db.execute(direction_q)).mappings().first()

    correct = int(direction_row["correct"]) if direction_row else 0
    incorrect = int(direction_row["incorrect"]) if direction_row else 0
    total_rated = correct + incorrect
    accuracy_pct = round(correct / total_rated * 100, 1) if total_rated > 0 else None

    # True forecast MAE: AVG(|actual_change_1w - expected_move_pct|) when numeric
    # forecasts exist; fall back to legacy AVG(|actual_change_1w|) ONLY when zero
    # scored rows carry expected_move_pct.
    mae_q = (
        select(
            func.avg(
                func.abs(
                    predictions.c.actual_change_1w - predictions.c.expected_move_pct
                )
            ).label("avg_err")
        )
        .where(predictions.c.actual_change_1w.isnot(None))
        .where(predictions.c.expected_move_pct.isnot(None))
    )
    if scope is not None:
        mae_q = mae_q.where(scope)
    mae_row = (await db.execute(mae_q)).mappings().first()
    avg_err_val = _finite_float(mae_row["avg_err"]) if mae_row else None

    if avg_err_val is None:
        legacy_err_q = select(
            func.avg(func.abs(predictions.c.actual_change_1w)).label("avg_err")
        ).where(predictions.c.actual_change_1w.isnot(None))
        if scope is not None:
            legacy_err_q = legacy_err_q.where(scope)
        legacy_row = (await db.execute(legacy_err_q)).mappings().first()
        avg_err_val = _finite_float(legacy_row["avg_err"]) if legacy_row else None

    avg_err = round(avg_err_val, 2) if avg_err_val is not None else None

    by_type: dict[str, Any] = {}
    type_q = (
        select(
            signal_cards.c.signal_type.label("signal_type"),
            func.count(predictions.c.id).label("checked"),
            func.count(case((predictions.c.prediction_correct == True, 1))).label("correct"),  # noqa: E712
        )
        .select_from(predictions.join(signal_cards, predictions.c.signal_card_id == signal_cards.c.id))
        .where(predictions.c.prediction_correct.isnot(None))
        .where(signal_cards.c.signal_type.isnot(None))
        .group_by(signal_cards.c.signal_type)
    )
    if scope is not None:
        type_q = type_q.where(scope)
    for row in (await db.execute(type_q)).mappings().all():
        checked_for_type = int(row["checked"] or 0)
        correct_for_type = int(row["correct"] or 0)
        by_type[str(row["signal_type"])] = {
            "total": checked_for_type,
            "correct": correct_for_type,
            "accuracy_pct": round(correct_for_type / checked_for_type * 100, 1)
            if checked_for_type
            else None,
        }

    return AccuracyStats(
        total=total,
        checked=checked,
        unchecked=total - checked,
        direction_correct=correct,
        direction_incorrect=incorrect,
        direction_accuracy_pct=accuracy_pct,
        avg_absolute_error_pct=avg_err,
        by_signal_type=by_type,
    )
