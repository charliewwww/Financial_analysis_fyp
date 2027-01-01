"""
Watchlist repository — CRUD for the watchlist ("My Favourites") table.

One row per (user_email, ticker). Emails are normalized lowercase/trimmed and
tickers are canonicalized (including 4-digit zero-padded HKEX codes such as
``700.hk`` → ``0700.HK``) so the unique constraint behaves predictably across
casing, whitespace, and legacy unpadded HKEX rows.

Operations:
    list_for_user(db, email)                 → list[WatchlistItemSchema]
    add(db, email, ticker, notes, sector_id) → WatchlistItemSchema
    remove(db, email, ticker)                → bool

Kept DB-agnostic (no ON CONFLICT) so it works on both PostgreSQL (production)
and the in-memory SQLite used by the test suite.
"""

from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import delete, func, insert, select, update
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.tables import watchlist
from app.schemas.watchlist import WatchlistItemSchema
from app.services.prediction_resolver import _canonicalize_ticker

_PADDED_HKEX_RE = re.compile(r"^(\d{4})\.HK$")


def _normalize_email(email: str) -> str:
    """Return canonical trimmed lowercase email string."""
    return (email or "").strip().lower()


def _legacy_hkex_alias(symbol: str) -> str | None:
    """
    For a 4-digit leading-zero HKEX ticker (e.g. ``0700.HK``, ``0005.HK``),
    return its legacy stripped-zero alias (``700.HK``, ``5.HK``); else None.
    """
    cleaned = (symbol or "").strip().upper()
    match = _PADDED_HKEX_RE.match(cleaned)
    if not match:
        return None
    digits = match.group(1)
    if not digits.startswith("0"):
        return None
    stripped = digits.lstrip("0") or "0"
    return f"{stripped}.HK"


def _ticker_candidates(symbol: str) -> tuple[str, ...]:
    legacy = _legacy_hkex_alias(symbol)
    return (symbol, legacy) if legacy else (symbol,)


def _row_to_schema(row: Any) -> WatchlistItemSchema:
    d = dict(row)
    d["ticker"] = _canonicalize_ticker(d.get("ticker"))
    added = d.get("added_at")
    d["added_at"] = added.isoformat() if hasattr(added, "isoformat") else str(added or "")
    return WatchlistItemSchema.model_validate(d)


async def list_for_user(db: AsyncConnection, email: str) -> list[WatchlistItemSchema]:
    user_email = _normalize_email(email)
    if not user_email:
        return []
    rows = (
        await db.execute(
            select(watchlist)
            .where(func.lower(func.trim(watchlist.c.user_email)) == user_email)
            .order_by(watchlist.c.added_at.desc())
        )
    ).mappings().all()
    return [_row_to_schema(r) for r in rows]


async def add(
    db: AsyncConnection,
    email: str,
    ticker: str,
    *,
    notes: str | None = None,
    sector_id: str | None = None,
) -> WatchlistItemSchema:
    """Add (or update notes/sector for) a favourite ticker — idempotent on (user, ticker)."""
    user_email = _normalize_email(email)
    symbol = _canonicalize_ticker(ticker)
    candidates = _ticker_candidates(symbol)

    existing_rows = (
        await db.execute(
            select(watchlist)
            .where(
                (func.lower(func.trim(watchlist.c.user_email)) == user_email)
                & func.upper(func.trim(watchlist.c.ticker)).in_(candidates)
            )
            .order_by(watchlist.c.id.asc())
        )
    ).mappings().all()

    if existing_rows:
        target = next(
            (
                row
                for row in existing_rows
                if row["user_email"] == user_email and row["ticker"] == symbol
            ),
            None,
        ) or next(
            (row for row in existing_rows if row["ticker"] == symbol),
            existing_rows[0],
        )
        extra_ids = [row["id"] for row in existing_rows if row["id"] != target["id"]]
        if extra_ids:
            await db.execute(
                delete(watchlist).where(watchlist.c.id.in_(extra_ids))
            )
        result = await db.execute(
            update(watchlist)
            .where(watchlist.c.id == target["id"])
            .values(
                user_email=user_email,
                ticker=symbol,
                notes=notes,
                sector_id=sector_id,
            )
            .returning(*watchlist.c)
        )
        return _row_to_schema(result.mappings().one())

    result = await db.execute(
        insert(watchlist)
        .values(
            user_email=user_email,
            ticker=symbol,
            added_at=datetime.now(timezone.utc),
            notes=notes,
            sector_id=sector_id,
        )
        .returning(*watchlist.c)
    )
    return _row_to_schema(result.mappings().one())


async def remove(db: AsyncConnection, email: str, ticker: str) -> bool:
    user_email = _normalize_email(email)
    symbol = _canonicalize_ticker(ticker)
    if not user_email or not symbol:
        return False
    candidates = _ticker_candidates(symbol)
    result = await db.execute(
        delete(watchlist).where(
            (func.lower(func.trim(watchlist.c.user_email)) == user_email)
            & func.upper(func.trim(watchlist.c.ticker)).in_(candidates)
        )
    )
    return bool(result.rowcount)
