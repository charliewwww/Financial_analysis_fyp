"""Performance backtest-proof router.

Exposes the lightweight, cached institutional backtest proof & Track 2
prospective SHA-256 ledger integrity summary at
``GET /api/v1/performance/backtest-proof``.
"""

from __future__ import annotations

import asyncio
import json

from fastapi import APIRouter, Response

from app.services.backtest_proof import get_backtest_proof

router = APIRouter(tags=["performance"])


@router.get(
    "/performance/backtest-proof",
    summary="Audited multi-year backtest proof and prospective SHA-256 ledger status",
    description=(
        "Returns a compact (~2 KB), in-memory cached, strictly finite summary of "
        "the latest audited multi-year backtest results and a read-only SHA-256 "
        "integrity check of the Track 2 prospective ledger."
    ),
)
async def get_performance_backtest_proof() -> Response:
    payload = await asyncio.to_thread(get_backtest_proof)
    encoded = json.dumps(payload, allow_nan=False)
    return Response(content=encoded, media_type="application/json")
