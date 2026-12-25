"""
Watchlist router — the user's "My Favourites" tickers.

Endpoints:
    GET    /api/v1/watchlist            List the current user's favourites
    POST   /api/v1/watchlist            Add a ticker to favourites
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
from app.schemas.watchlist import WatchlistAddRequest, WatchlistItemSchema

router = APIRouter(prefix="/watchlist", tags=["watchlist"])

DB = Annotated[AsyncConnection, Depends(get_db)]

_HKEX_NUMERIC_RE = re.compile(r"^(\d{1,4})\.HK$")


def _canonicalize_ticker(raw: str) -> str:
    """Normalize tickers for storage/lookup, left-padding HKEX numeric codes to 4 digits."""
    cleaned = re.sub(r"\s+", "", raw.strip()).upper()
    match = _HKEX_NUMERIC_RE.match(cleaned)
    if match:
        return f"{match.group(1).zfill(4)}.HK"
    return cleaned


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
        description="Optional market filter: 'us' or 'hk'.",
    ),
) -> list[WatchlistItemSchema]:
    items = await watchlist_repo.list_for_user(db, user)
    scope = (market or "").strip().lower()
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
    canonical = _canonicalize_ticker(body.ticker)
    return await watchlist_repo.add(
        db, user, canonical, notes=body.notes, sector_id=body.sector_id
    )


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
