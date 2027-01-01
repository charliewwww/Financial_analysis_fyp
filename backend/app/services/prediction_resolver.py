"""
Prediction resolver — closes the per-analyst accountability loop.

Mirrors ``accuracy_resolver`` (which handles the Chief Strategist's house
verdicts) but for the per-ticker ``predictions`` table. For each unchecked
prediction whose parent signal/report is at least ``min_age_days`` old, it
fetches the current price and records it as the realised ~1-week outcome, then
``update_actual_price`` computes directional correctness.

A prediction is scored on the close 5 trading sessions after it was made, not
on whatever the price happens to be when the checker runs. The price fetch is
injected so the resolver is unit-testable without network access. A fetcher
that only accepts the ticker (the unit-test shape) is still supported.

This is the engine behind the Track Record page: it is what turns a confident
directional call into a verified hit or miss over time.
"""

from __future__ import annotations

import asyncio
import logging
import math
import re
from datetime import datetime, timezone
from typing import Any, Callable

from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.repositories import predictions as pred_repo
from app.services.horizon import HORIZON_CALENDAR_DAYS, HORIZON_TRADING_DAYS

logger = logging.getLogger(__name__)

# A 5-trading-day window is mature after 7 calendar days, longer across holidays.
_RESOLVE_AFTER_DAYS = HORIZON_CALENDAR_DAYS
_HKEX_NUMERIC_RE = re.compile(r"^(\d{1,4})\.HK$")

PriceFetcher = Callable[..., Any]


def _canonicalize_ticker(raw: Any) -> str:
    """Normalize ticker symbols, left-padding numeric HKEX codes to 4 digits."""
    cleaned = re.sub(r"\s+", "", str(raw or "").strip()).upper()
    match = _HKEX_NUMERIC_RE.match(cleaned)
    if match:
        return f"{match.group(1).zfill(4)}.HK"
    return cleaned


def _is_valid_price(value: Any) -> bool:
    """Return True only for finite, strictly positive real numbers (never bool)."""
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
        and value > 0
    )


def _parse_source_datetime(value: Any) -> datetime | None:
    """Parse a datetime or ISO-8601 string (including trailing 'Z') into a UTC-aware datetime."""
    if value is None:
        return None
    if isinstance(value, datetime):
        created = value
    elif isinstance(value, str):
        text = value.strip()
        if not text:
            return None
        if text.endswith(("Z", "z")):
            text = f"{text[:-1]}+00:00"
        try:
            created = datetime.fromisoformat(text)
        except ValueError:
            return None
    else:
        return None
    if created.tzinfo is None or created.utcoffset() is None:
        created = created.replace(tzinfo=timezone.utc)
    return created


def _default_price_fetcher(ticker: str, as_of: datetime | None = None, horizon_days: int = HORIZON_TRADING_DAYS) -> Any:
    """Close `horizon_days` sessions after `as_of`, or the live price when undated."""
    canonical = _canonicalize_ticker(ticker)
    if not canonical:
        return None
    if as_of is None:
        from data_sources.yahoo_finance import get_stock_snapshot  # type: ignore[import]

        snapshot = get_stock_snapshot(canonical)
        if not isinstance(snapshot, dict) or snapshot.get("error"):
            return None
        price = snapshot.get("price")
        if _is_valid_price(price):
            return {"price": float(price), "resolution_status": "legacy_spot"}
        return None
    from data_sources.price_horizon import close_at_horizon  # type: ignore[import]

    days = (
        HORIZON_TRADING_DAYS
        if isinstance(horizon_days, bool)
        else max(1, int(horizon_days or HORIZON_TRADING_DAYS))
    )
    outcome = close_at_horizon(canonical, as_of, trading_days=days)
    return outcome


def _age_days(value: Any) -> float | None:
    """Age in days of a timestamp that may be a datetime or ISO string."""
    created = _parse_source_datetime(value)
    if created is None:
        return None
    return (datetime.now(timezone.utc) - created).total_seconds() / 86400.0


def _invoke_fetcher(fetch: PriceFetcher, ticker: str, as_of: datetime | None, horizon_days: int = HORIZON_TRADING_DAYS) -> Any:
    """Call a 3-arg horizon fetcher, then a 2-arg one, then a 1-arg test double."""
    try:
        return fetch(ticker, as_of, horizon_days)
    except TypeError:
        try:
            return fetch(ticker, as_of)
        except TypeError:
            return fetch(ticker)


def _needed_age_days(horizon_days: int | None, floor: float) -> float:
    """5-day calls keep the existing wait. Longer windows scale from that week."""
    if isinstance(horizon_days, bool):
        days = HORIZON_TRADING_DAYS
    else:
        try:
            days = int(horizon_days or HORIZON_TRADING_DAYS)
        except (TypeError, ValueError):
            days = HORIZON_TRADING_DAYS
    if days <= HORIZON_TRADING_DAYS:
        return floor
    return max(floor, float(math.ceil(days * HORIZON_CALENDAR_DAYS / HORIZON_TRADING_DAYS)))


def _as_outcome(value: Any) -> dict[str, Any]:
    if value is None:
        return {}
    if _is_valid_price(value):
        return {"price": float(value)}
    if isinstance(value, dict):
        price = value.get("price") if value.get("price") is not None else value.get("price_after")
        if _is_valid_price(price):
            return {**value, "price": float(price)}
    return {}


def _cache_key(ticker: str, as_of: datetime | None, horizon_days: int) -> str:
    if as_of is None:
        return f"{ticker}|{horizon_days}"
    moment = as_of.astimezone(timezone.utc) if as_of.tzinfo else as_of.replace(tzinfo=timezone.utc)
    return f"{ticker}|{moment.date().isoformat()}|{horizon_days}"


async def resolve_predictions(
    db: AsyncConnection,
    *,
    price_fetcher: PriceFetcher | None = None,
    min_age_days: float = _RESOLVE_AFTER_DAYS,
) -> int:
    """
    Resolve every due, unchecked prediction against the close 5 trading days later.

    Predictions whose parent signal/report is younger than ``min_age_days`` are
    skipped. Predictions with no known source date (legacy rows) are resolved.
    When the horizon bar is not in history yet, the row stays unchecked.

    Returns the number of predictions scored.
    """
    await pred_repo.backfill_missing_directions(db)
    fetch = price_fetcher or _default_price_fetcher
    unchecked = await pred_repo.list_unchecked(db)

    # One lookup per ticker per entry date. Same-day calls share a close.
    price_cache: dict[str, dict[str, Any]] = {}
    resolved = 0

    for row in unchecked:
        source_date = row.get("source_date")
        age = _age_days(source_date)
        raw_horizon = row.get("horizon_days")
        if isinstance(raw_horizon, bool):
            horizon_days = HORIZON_TRADING_DAYS
        else:
            try:
                horizon_days = int(raw_horizon or HORIZON_TRADING_DAYS)
            except (TypeError, ValueError):
                horizon_days = HORIZON_TRADING_DAYS
        if horizon_days <= 0:
            horizon_days = HORIZON_TRADING_DAYS
        if age is not None and age < _needed_age_days(horizon_days, min_age_days):
            continue
        ticker = _canonicalize_ticker(row.get("ticker"))
        if not ticker:
            continue
        as_of = _parse_source_datetime(source_date)

        key = _cache_key(ticker, as_of, horizon_days)
        if key not in price_cache:
            try:
                price_cache[key] = _as_outcome(
                    await asyncio.to_thread(_invoke_fetcher, fetch, ticker, as_of, horizon_days)
                )
            except Exception:  # pragma: no cover - network is best-effort
                logger.exception(
                    "Price fetch failed while resolving prediction %s", row.get("id")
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
            "horizon_days": horizon_days,
            "resolution_status": outcome.get("resolution_status") or "resolved",
        }
        await pred_repo.update_actual_price(db, int(row["id"]), float(price), extras=extras)
        resolved += 1

    return resolved
