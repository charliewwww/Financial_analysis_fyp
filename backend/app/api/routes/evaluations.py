"""Evaluations router — exposes ablation study + detailed accuracy stats.

These are heavy operations, so each endpoint is read-only and deliberately
simple. The frontend calls them lazily from the Accuracy → "Ablation" tab.
"""

from __future__ import annotations

import logging
from dataclasses import asdict, is_dataclass
from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncConnection

from app.api.routes.performance import router as performance_proof_router
from app.core.auth import CurrentUser
from app.db.engine import get_db
from app.pipeline import runner as _runner  # noqa: F401 — sys.path patch
from app.services import accuracy_resolver, prediction_resolver
from app.services.performance import build_performance

logger = logging.getLogger(__name__)

DB = Annotated[AsyncConnection, Depends(get_db)]

router = APIRouter(tags=["evaluations"])
router.include_router(performance_proof_router)

_ALLOWED_MARKETS = frozenset({"", "all", "us", "hk"})
_ALLOWED_SOURCES = frozenset({"all", "analyst", "house"})
_ALLOWED_HORIZONS = frozenset({"", "all", "5", "63", "252"})


def _parse_iso_date(value: str | None) -> tuple[date | None, str | None]:
    """Validate and normalize an optional YYYY-MM-DD query date."""
    if value is None or not value.strip():
        return None, None
    cleaned = value.strip()
    try:
        parsed = date.fromisoformat(cleaned)
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail="Invalid date format. Use YYYY-MM-DD.",
        ) from exc
    if parsed.isoformat() != cleaned:
        raise HTTPException(
            status_code=400,
            detail="Invalid date format. Use YYYY-MM-DD.",
        )
    return parsed, parsed.isoformat()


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
async def get_ablation(
    max_reports: int = Query(default=100, ge=1, le=500),
) -> dict:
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
    raw_market = (market or "").strip().lower()
    if raw_market not in _ALLOWED_MARKETS:
        raise HTTPException(
            status_code=400,
            detail="Invalid market filter. Use 'us', 'hk', or 'all'.",
        )
    clean_market = None if raw_market in {"", "all"} else raw_market

    clean_source = source.strip().lower()
    if clean_source not in _ALLOWED_SOURCES:
        raise HTTPException(
            status_code=400,
            detail="Invalid source filter. Use 'all', 'analyst', or 'house'.",
        )

    raw_horizon = (horizon or "").strip().lower()
    if raw_horizon not in _ALLOWED_HORIZONS:
        raise HTTPException(
            status_code=400,
            detail="Invalid horizon filter. Use 'all', '5', '63', or '252'.",
        )
    clean_horizon = "all" if raw_horizon in {"", "all"} else raw_horizon

    from_dt, clean_date_from = _parse_iso_date(date_from)
    to_dt, clean_date_to = _parse_iso_date(date_to)
    if from_dt is not None and to_dt is not None and from_dt > to_dt:
        raise HTTPException(
            status_code=400,
            detail="date_from cannot be later than date_to.",
        )

    return await build_performance(
        db,
        user_email=user,
        market=clean_market,
        source=clean_source,
        agent=agent,
        date_from=clean_date_from,
        date_to=clean_date_to,
        horizon=clean_horizon,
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
