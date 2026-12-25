"""
Background scheduler — the Track Record / backtester heartbeat.

Once a day (configurable) it matures outstanding calls into verified outcomes:
  * per-ticker analyst predictions  → ``prediction_resolver.resolve_predictions``
  * Chief Strategist house verdicts  → ``accuracy_resolver.run_resolution``

Each resolver runs inside its own isolated short-lived transactional connection
from the engine, and logs a combined summary. Any failure in one step is caught,
logged, and recorded in ``errors`` so it never blocks or rolls back the other
step or takes the API process down.

Wired into the FastAPI lifespan (see app.main). Disabled in tests via
``settings.scheduler_enabled = False``.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger
from fastapi import FastAPI

from app.core.config import settings
from app.db.engine import get_engine
from app.db.repositories import signals as signal_repo
from app.services import accuracy_resolver, prediction_resolver

logger = logging.getLogger(__name__)

_JOB_ID = "resolve_outcomes"
_REAPER_JOB_ID = "reap_stale_runs"


async def run_resolution_cycle() -> dict[str, int | bool | list[str]]:
    """Resolve predictions and house verdicts in two isolated transactions."""
    engine = get_engine()
    predictions_resolved = 0
    verdicts_resolved = 0
    lessons_updated = False
    errors: list[str] = []

    try:
        async with engine.begin() as db:
            predictions_resolved = int(
                await prediction_resolver.resolve_predictions(db)
            )
    except Exception as exc:
        logger.exception("Prediction resolution step failed")
        errors.append(f"predictions: {type(exc).__name__}")

    try:
        async with engine.begin() as db:
            verdicts = await accuracy_resolver.run_resolution(db)
        if isinstance(verdicts, dict):
            verdicts_resolved = int(verdicts.get("resolved", 0))
            lessons_updated = bool(verdicts.get("lessons_updated", False))
    except Exception as exc:
        logger.exception("Verdict resolution step failed")
        errors.append(f"verdicts: {type(exc).__name__}")

    summary: dict[str, int | bool | list[str]] = {
        "predictions_resolved": predictions_resolved,
        "verdicts_resolved": verdicts_resolved,
        "lessons_updated": lessons_updated,
        "errors": errors,
    }
    logger.info("Outcome resolution complete: %s", summary)
    return summary


async def _safe_cycle() -> None:
    try:
        await run_resolution_cycle()
    except Exception:  # pragma: no cover - defensive: never kill the scheduler
        logger.exception("Scheduled outcome resolution failed")


async def _safe_reap() -> None:
    """Fail runs that have been in-flight too long (hung-worker safety net)."""
    try:
        timeout_minutes = max(1, int(settings.stale_run_timeout_minutes or 1))
        engine = get_engine()
        async with engine.begin() as db:
            reaped = await signal_repo.fail_stale_runs(
                db,
                older_than_minutes=timeout_minutes,
                reason=(
                    "This run sat on one stage longer than "
                    f"{timeout_minutes} minutes, so it was stopped. "
                    "Start it again."
                ),
            )
        if reaped:
            logger.info("Reaped %d stale pipeline run(s) as failed.", reaped)
    except Exception:  # pragma: no cover - defensive: never kill the scheduler
        logger.exception("Stale-run reaper failed")


def start_scheduler(app: FastAPI) -> None:
    """Create and start the AsyncIOScheduler, storing it on app.state."""
    if not settings.scheduler_enabled:
        logger.info("Scheduler disabled (settings.scheduler_enabled=False).")
        return

    scheduler = AsyncIOScheduler(timezone="UTC")
    # Daily at 06:15 UTC, and once immediately. The API restarts at sign-in, so a
    # job whose first fire is 24 hours after start would often never run.
    scheduler.add_job(
        _safe_cycle,
        trigger=CronTrigger(hour=6, minute=15, timezone="UTC"),
        id=_JOB_ID,
        next_run_time=datetime.now(timezone.utc),
        replace_existing=True,
        coalesce=True,
        max_instances=1,
        misfire_grace_time=3600,
    )
    scheduler.add_job(
        _safe_reap,
        trigger=IntervalTrigger(minutes=settings.stale_run_sweep_minutes),
        id=_REAPER_JOB_ID,
        replace_existing=True,
        coalesce=True,
        max_instances=1,
    )
    scheduler.start()
    app.state.scheduler = scheduler
    logger.info(
        "Outcome-resolution scheduler started (at startup, then daily at 06:15 UTC; interval setting %sh is unused).",
        settings.resolution_interval_hours,
    )


def stop_scheduler(app: FastAPI) -> None:
    """Shut the scheduler down if it is running."""
    scheduler = getattr(app.state, "scheduler", None)
    if scheduler is None:
        return
    try:
        scheduler.shutdown(wait=False)
        logger.info("Outcome-resolution scheduler stopped.")
    except Exception:
        logger.exception("Error while shutting down outcome-resolution scheduler")
    finally:
        app.state.scheduler = None
