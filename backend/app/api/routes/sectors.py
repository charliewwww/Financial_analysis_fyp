"""Sectors router — exposes curated US (`config/sectors.py`) and HKEX
(`config/markets.py`) sector definitions to the frontend.

This is read-only metadata: the dropdown on the pipeline page, the supply
chain page, and any future admin UI all consume `GET /api/v1/sectors`.

The legacy modules live at the repo root (added to sys.path by
app.pipeline.runner at import time).
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, status

from app.pipeline import runner as _runner  # noqa: F401 — ensures sys.path patch

from config.markets import list_sector_catalog  # type: ignore[import]  # legacy module
from config.sectors import SECTORS  # type: ignore[import]  # legacy module

router = APIRouter(tags=["sectors"])


def _format_us_sector(sid: str, sector: dict) -> dict:
    tickers = list(sector["tickers"])
    return {
        "id": sid,
        "name": sector["name"],
        "description": sector.get("description", ""),
        "tickers": tickers,
        "market": "us",
        "ticker_count": len(tickers),
    }


def _format_hk_sectors() -> list[dict]:
    formatted: list[dict] = []
    for sector in list_sector_catalog("hk"):
        tickers = list(sector.get("constituents", []))
        inst_name = str(sector.get("instrument_name") or "").strip()
        inst = str(sector.get("instrument") or "").strip()
        description = str(sector.get("description") or "").strip()
        if not description:
            if inst_name and inst and inst_name != inst:
                description = f"{inst_name} ({inst})"
            else:
                description = inst_name or inst
        formatted.append(
            {
                "id": sector["id"],
                "name": sector["name"],
                "description": description,
                "tickers": tickers,
                "market": "hk",
                "ticker_count": len(tickers),
            }
        )
    return formatted


@router.get(
    "/sectors",
    summary="List configured sectors",
    description=(
        "Returns the curated sector universe defined in `config/sectors.py` "
        "(US/default) or `config/markets.py` (when `?market=hk`). "
        "Used by the pipeline trigger dropdown and the supply chain page."
    ),
)
async def list_sectors(
    market: str | None = Query(
        default=None,
        description="Optional market filter: 'us', 'hk', or 'all'.",
    ),
) -> list[dict]:
    wanted = market.strip().lower() if market and market.strip() else None
    if wanted == "all":
        wanted = None

    if wanted is None or wanted == "us":
        return [_format_us_sector(sid, s) for sid, s in SECTORS.items()]

    if wanted == "hk":
        return _format_hk_sectors()

    return []


@router.get(
    "/sectors/{sector_id}",
    summary="Get sector detail",
    description=(
        "Returns a single curated US (`config/sectors.py`) or HKEX "
        "(`config/markets.py`) sector definition by ID."
    ),
)
async def get_sector_detail(sector_id: str) -> dict:
    clean_id = sector_id.strip().lower()
    if clean_id in SECTORS:
        return _format_us_sector(clean_id, SECTORS[clean_id])

    for sector in _format_hk_sectors():
        if str(sector.get("id", "")).strip().lower() == clean_id:
            return sector

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"Sector '{clean_id}' not found.",
    )
