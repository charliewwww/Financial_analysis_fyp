"""Cached company logos for the stock list."""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import Response

from app.services.logos import load_logo

router = APIRouter(tags=["logos"])

_HIT = "public, max-age=2592000"
_MISS = "public, max-age=86400"


@router.get("/logos/{ticker}")
async def get_logo(ticker: str) -> Response:
    found = await load_logo(ticker)
    if found is None:
        return Response(status_code=404, headers={"Cache-Control": _MISS})
    data, kind = found
    return Response(content=data, media_type=kind, headers={"Cache-Control": _HIT})
