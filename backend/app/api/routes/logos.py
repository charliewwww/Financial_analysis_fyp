"""Cached company logos for the stock list."""

from __future__ import annotations

import re

from fastapi import APIRouter
from fastapi.responses import Response

from app.services.logos import load_logo

router = APIRouter(tags=["logos"])

_HIT = "public, max-age=2592000"
_MISS = "public, max-age=86400"

_VALID_LOGO_TICKER_RE = re.compile(r"^[A-Z0-9.\-]{1,16}$")
_HKEX_SHORT_CODE_RE = re.compile(r"^(\d{1,4})\.HK$")


def _canonicalize_logo_ticker(raw: str) -> str | None:
    """Normalize ticker spacing/case, validate characters, and 4-digit pad HKEX codes."""
    cleaned = re.sub(r"\s+", "", (raw or "").strip()).upper()
    if not cleaned or not _VALID_LOGO_TICKER_RE.match(cleaned):
        return None
    if ".." in cleaned or cleaned.startswith(".") or cleaned.startswith("-"):
        return None
    hk_match = _HKEX_SHORT_CODE_RE.match(cleaned)
    if hk_match:
        return f"{hk_match.group(1).zfill(4)}.HK"
    return cleaned


@router.get("/logos/{ticker}")
async def get_logo(ticker: str) -> Response:
    canonical = _canonicalize_logo_ticker(ticker)
    if canonical is None:
        return Response(status_code=400, headers={"Cache-Control": _MISS})
    found = await load_logo(canonical)
    if found is None:
        return Response(
            status_code=404,
            headers={"Cache-Control": _MISS, "X-Canonical-Ticker": canonical},
        )
    data, kind = found
    return Response(
        content=data,
        media_type=kind,
        headers={"Cache-Control": _HIT, "X-Canonical-Ticker": canonical},
    )
