"""Supply chain router — exposes the static topology + flows from
`config/supply_chain_data.py` to the frontend.
"""

from __future__ import annotations

import re

from fastapi import APIRouter, HTTPException, Query

from app.pipeline import runner as _runner  # noqa: F401 — ensures sys.path patch

from config.supply_chain_data import SUPPLY_CHAIN_DATA  # type: ignore[import]

router = APIRouter(tags=["supply-chain"])

_HKEX_NUMERIC_RE = re.compile(r"^(\d{1,4})\.HK$")


def _canonicalize_ticker(raw: str) -> str:
    """Normalize ticker symbols, left-padding numeric HKEX codes to 4 digits."""
    cleaned = re.sub(r"\s+", "", raw.strip()).upper()
    match = _HKEX_NUMERIC_RE.match(cleaned)
    if match:
        return f"{match.group(1).zfill(4)}.HK"
    return cleaned


@router.get(
    "/supply-chain",
    summary="List sectors that have curated supply chain data",
)
async def list_supply_chain_sectors(
    market: str | None = Query(default=None, description="us | hk | all"),
) -> list[dict]:
    wanted = market.strip().lower() if market and market.strip() else None
    if wanted == "all":
        wanted = None
    return [
        {
            "id": sid,
            "name": data.get("sector_name", sid),
            "description": data.get("description", ""),
            "market": data.get("market", "us"),
        }
        for sid, data in SUPPLY_CHAIN_DATA.items()
        if wanted is None or str(data.get("market", "us")).strip().lower() == wanted
    ]


@router.get(
    "/supply-chain/ticker/{ticker}",
    summary="Reverse-lookup curated supply chain sectors containing a ticker",
)
async def lookup_supply_chain_by_ticker(ticker: str) -> dict:
    canonical = _canonicalize_ticker(ticker)
    matches: list[dict] = []
    if canonical:
        for sid, data in SUPPLY_CHAIN_DATA.items():
            companies = data.get("companies", {})
            for company_ticker, company in companies.items():
                if _canonicalize_ticker(company_ticker) == canonical:
                    matches.append(
                        {
                            "id": sid,
                            "name": data.get("sector_name", sid),
                            "market": data.get("market", "us"),
                            "layer": company.get("layer"),
                            "supplies_to": list(company.get("supplies_to", [])),
                            "receives_from": list(company.get("receives_from", [])),
                        }
                    )
                    break
    return {
        "ticker": canonical,
        "sectors": matches,
        "sector_count": len(matches),
    }


@router.get(
    "/supply-chain/{sector_id}",
    summary="Curated supply chain topology for one sector",
)
async def get_sector_supply_chain(sector_id: str) -> dict:
    sector = SUPPLY_CHAIN_DATA.get(sector_id)
    if sector is None:
        raise HTTPException(status_code=404, detail="Sector not found")
    companies = sector.get("companies", {})
    key_flows = sector.get("key_flows", [])
    return {
        "id": sector_id,
        "name": sector.get("sector_name", sector_id),
        "description": sector.get("description", ""),
        "market": sector.get("market", "us"),
        "company_count": len(companies),
        "flow_count": len(key_flows),
        "chain_layers": sector.get("chain_layers", []),
        "companies": [
            {
                "ticker": ticker,
                "name": c.get("name", ticker),
                "layer": c.get("layer"),
                "products": c.get("products", []),
                "supplies_to": c.get("supplies_to", []),
                "receives_from": c.get("receives_from", []),
                "revenue_segments": c.get("revenue_segments", {}),
                "cost_inputs": c.get("cost_inputs", {}),
            }
            for ticker, c in companies.items()
        ],
        "key_flows": key_flows,
    }
