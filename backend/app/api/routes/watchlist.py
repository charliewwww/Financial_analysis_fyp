"""
Watchlist router — the user's "My Favourites" tickers.

Endpoints:
    GET    /api/v1/watchlist            List the current user's favourites
    POST   /api/v1/watchlist            Add a ticker to favourites
    POST   /api/v1/watchlist/bulk       Bulk add up to 50 tickers idempotently
    DELETE /api/v1/watchlist/{ticker}   Remove a ticker from favourites

Every row is scoped to the authenticated user's email, so one user never
sees another's favourites.
"""

import re
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncConnection

from app.core.auth import CurrentUser
from app.db.engine import get_db
from app.db.repositories import watchlist as watchlist_repo
from app.schemas.watchlist import (
    WatchlistAddRequest,
    WatchlistBulkAddRequest,
    WatchlistBulkAddResponse,
    WatchlistItemSchema,
)

router = APIRouter(prefix="/watchlist", tags=["watchlist"])

DB = Annotated[AsyncConnection, Depends(get_db)]

_HKEX_NUMERIC_RE = re.compile(r"^(\d{1,4})\.HK$")
_VALID_TICKER_RE = re.compile(r"^[A-Z0-9.\-^]{1,16}$")
_ALLOWED_MARKETS = frozenset({"", "all", "us", "hk"})
_MAX_BULK_TICKERS = 50


def _canonicalize_ticker(raw: str) -> str:
    """Normalize tickers for storage/lookup, left-padding HKEX numeric codes to 4 digits."""
    cleaned = re.sub(r"\s+", "", raw.strip()).upper()
    match = _HKEX_NUMERIC_RE.match(cleaned)
    if match:
        return f"{match.group(1).zfill(4)}.HK"
    return cleaned


def _validate_ticker(raw: str) -> str:
    """Canonicalize and validate a ticker symbol against `_VALID_TICKER_RE`."""
    canonical = _canonicalize_ticker(raw)
    if not _VALID_TICKER_RE.match(canonical):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid ticker symbol.",
        )
    return canonical


def _normalize_notes(notes: str | None) -> str | None:
    if notes is None:
        return None
    cleaned = notes.strip()
    return cleaned or None


def _normalize_sector_id(sector_id: str | None) -> str | None:
    if sector_id is None:
        return None
    cleaned = sector_id.strip().lower()
    return cleaned or None


@router.get(
    "",
    response_model=list[WatchlistItemSchema],
    summary="List my favourites",
    description="Returns the authenticated user's saved favourite tickers, newest first.",
)
async def list_watchlist(
    db: DB,
    user: CurrentUser,
    market: str | None = Query(
        default=None,
        description="Optional market filter: 'us', 'hk', or 'all'.",
    ),
) -> list[WatchlistItemSchema]:
    scope = (market or "").strip().lower()
    if scope not in _ALLOWED_MARKETS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid market filter. Use 'us', 'hk', or 'all'.",
        )
    items = await watchlist_repo.list_for_user(db, user)
    if scope == "hk":
        return [item for item in items if item.ticker.upper().endswith(".HK")]
    if scope == "us":
        return [item for item in items if not item.ticker.upper().endswith(".HK")]
    return items


@router.post(
    "",
    response_model=WatchlistItemSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Add to favourites",
    description=(
        "Adds a ticker to the user's favourites. Idempotent: re-adding an "
        "existing ticker updates its notes/sector instead of erroring."
    ),
)
async def add_to_watchlist(
    body: WatchlistAddRequest, db: DB, user: CurrentUser
) -> WatchlistItemSchema:
    canonical = _validate_ticker(body.ticker)
    return await watchlist_repo.add(
        db,
        user,
        canonical,
        notes=_normalize_notes(body.notes),
        sector_id=_normalize_sector_id(body.sector_id),
    )


@router.post(
    "/bulk",
    response_model=WatchlistBulkAddResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Bulk add to favourites",
    description=(
        "Canonicalizes, deduplicates preserving order, validates, and idempotently "
        "upserts up to 50 tickers to the authenticated user's favourites."
    ),
)
async def bulk_add_to_watchlist(
    body: WatchlistBulkAddRequest, db: DB, user: CurrentUser
) -> WatchlistBulkAddResponse:
    if not body.tickers:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one ticker symbol is required.",
        )
    if len(body.tickers) > _MAX_BULK_TICKERS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"At most {_MAX_BULK_TICKERS} tickers may be added per request.",
        )

    canonical_tickers: list[str] = []
    seen: set[str] = set()
    for raw_ticker in body.tickers:
        canonical = _validate_ticker(raw_ticker)
        if canonical not in seen:
            seen.add(canonical)
            canonical_tickers.append(canonical)

    sector_id = _normalize_sector_id(body.sector_id)
    items: list[WatchlistItemSchema] = []
    for canonical in canonical_tickers:
        item = await watchlist_repo.add(
            db, user, canonical, notes=None, sector_id=sector_id
        )
        items.append(item)

    return WatchlistBulkAddResponse(items=items, added_count=len(items))


@router.delete(
    "/{ticker}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove from favourites",
    description="Removes a ticker from the user's favourites.",
)
async def remove_from_watchlist(ticker: str, db: DB, user: CurrentUser) -> None:
    canonical = _canonicalize_ticker(ticker)
    removed = await watchlist_repo.remove(db, user, canonical)
    raw_upper = re.sub(r"\s+", "", ticker.strip()).upper()
    if not removed and raw_upper and raw_upper != canonical:
        removed = await watchlist_repo.remove(db, user, raw_upper)
    if not removed:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"'{canonical or ticker.upper()}' is not in your favourites.",
        )
