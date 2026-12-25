"""Evaluations router — exposes ablation study + detailed accuracy stats.

These are heavy operations, so each endpoint is read-only and deliberately
simple. The frontend calls them lazily from the Accuracy → "Ablation" tab.
"""

from __future__ import annotations

import logging
from dataclasses import asdict, is_dataclass
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncConnection

from app.core.auth import CurrentUser
from app.db.engine import get_db
from app.pipeline import runner as _runner  # noqa: F401 — sys.path patch
from app.services import accuracy_resolver, prediction_resolver
from app.services.performance import build_performance

logger = logging.getLogger(__name__)

DB = Annotated[AsyncConnection, Depends(get_db)]

router = APIRouter(tags=["evaluations"])


def _concise_error_summary(exc: Exception, *, max_len: int = 160) -> str:
    """Return a single-line, traceback-free summary for client-visible error notes."""
    first_line = next(
        (line.strip() for line in str(exc).splitlines() if line.strip()),
        "",
    )
    if not first_line or "traceback" in first_line.lower():
        return type(exc).__name__
    if len(first_line) > max_len:
        return f"{first_line[: max_len - 1].rstrip()}…"
    return first_line


def _to_dict(obj: Any) -> Any:
    if is_dataclass(obj):
        return asdict(obj)
    if isinstance(obj, list):
        return [_to_dict(x) for x in obj]
    if isinstance(obj, dict):
        return {k: _to_dict(v) for k, v in obj.items()}
    return obj


@router.get(
    "/evaluations/ablation",
    summary="Run the validation-layer ablation study",
)
async def get_ablation(max_reports: int = 100) -> dict:
    try:
        from evals.ablation_study import run_ablation_study  # type: ignore[import]
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"ablation module unavailable: {exc}",
        ) from exc
    result = run_ablation_study(max_reports=max_reports)
    return _to_dict(result)


@router.get(
    "/evaluations/accuracy-detailed",
    summary="Detailed prediction accuracy breakdown (direction, sector, time)",
)
async def get_detailed_accuracy() -> dict:
    try:
        from evals.prediction_stats import get_prediction_stats  # type: ignore[import]
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"prediction_stats module unavailable: {exc}",
        ) from exc
    stats = get_prediction_stats()
    return _to_dict(stats)


@router.get(
    "/evaluations/performance",
    summary="Hit rate, calibration and a paper portfolio of followed calls",
)
async def get_performance(
    db: DB,
    user: CurrentUser,
    market: str | None = Query(default=None, description="us | hk"),
    source: str = Query(default="all", description="all | analyst | house"),
    agent: str | None = Query(default=None),
    date_from: str | None = Query(default=None, description="YYYY-MM-DD"),
    date_to: str | None = Query(default=None, description="YYYY-MM-DD"),
    horizon: str | None = Query(default="all", description="5 | 63 | 252 | all"),
) -> dict[str, Any]:
    clean_market = market.strip().lower() if market and market.strip() else None
    if clean_market == "all":
        clean_market = None
    return await build_performance(
        db,
        user_email=user,
        market=clean_market,
        source=source,
        agent=agent,
        date_from=date_from,
        date_to=date_to,
        horizon=horizon,
    )


@router.post(
    "/evaluations/resolve",
    summary="Score due calls against the close 5 trading days later",
)
async def resolve_now(db: DB, user: CurrentUser) -> dict[str, Any]:
    """Backfill missing directions, then score predictions and house verdicts."""
    del user  # auth gate; resolution itself is global for this local desk
    errors: list[str] = []

    predictions_resolved = 0
    try:
        raw_predictions = await prediction_resolver.resolve_predictions(db)
        predictions_resolved = int(raw_predictions or 0)
    except Exception as exc:
        logger.warning("Prediction resolution failed: %s", exc)
        errors.append(f"Prediction scoring skipped: {_concise_error_summary(exc)}")

    verdicts_resolved = 0
    lessons_updated = False
    try:
        verdicts = await accuracy_resolver.run_resolution(db)
        if isinstance(verdicts, dict):
            verdicts_resolved = int(verdicts.get("resolved", 0) or 0)
            lessons_updated = bool(verdicts.get("lessons_updated", False))
    except Exception as exc:
        logger.warning("House verdict resolution failed: %s", exc)
        errors.append(f"House verdict scoring skipped: {_concise_error_summary(exc)}")

    return {
        "predictions_resolved": predictions_resolved,
        "verdicts_resolved": verdicts_resolved,
        "lessons_updated": lessons_updated,
        "partial_error": bool(errors),
        "errors": errors,
    }
