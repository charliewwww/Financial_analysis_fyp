"""Server-side scan of many stocks.

Every queued stock starts. Only model calls take a slot from the LLM pool
(24 for DeepSeek). Fetching news and prices does not. Pipelines that need a
model call wait for a free slot. The batch does not consult the daily quota
of 25 or the 60-run cap, and it skips names scanned in the last 12 hours
when asked.
"""

from __future__ import annotations

import asyncio
import json
import math
import os
from datetime import datetime, timedelta, timezone
from typing import Any, Awaitable, Callable
from uuid import uuid4

from sqlalchemy import select, text, update
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.tables import pipeline_batch_items, pipeline_batches

# Kept so a caller can still bound a test. A real batch passes len(items).
STOCKS_AT_A_TIME = 8
# Same default as config.settings for DeepSeek. Env overrides both.
LLM_POOL = max(1, int(os.getenv("LLM_MAX_CONCURRENCY", "24")))
SKIP_HOURS = 12
# One long model call, used only to estimate the wait. Non-model work is not in this number.
SECONDS_PER_MODEL_CALL = 90

_STANCE_RANK = {"AVOID": 0, "HOLD": 1, "NO_EDGE": 1, "BUY": 2}
_CHANGE_ORDER = {"downgrade": 0, "upgrade": 1, "change": 2, "new": 3}


def preflight(
    stock_count: int,
    analyst_count: int,
    *,
    seconds_per_model_call: int = SECONDS_PER_MODEL_CALL,
    cost_per_run: float | None = None,
) -> dict[str, Any]:
    """Time and cost line before a batch starts. The batch is cap-exempt."""
    stocks = max(0, int(stock_count))
    analysts = max(0, int(analyst_count))
    runs = stocks * analysts
    waves = math.ceil(runs / LLM_POOL) if runs else 0
    return {
        "stocks": stocks,
        "analysts": analysts,
        "runs": runs,
        "eta_seconds": waves * seconds_per_model_call,
        "estimated_cost_usd": None if cost_per_run is None else round(cost_per_run * runs, 4),
        "in_flight_cap": LLM_POOL,
        "llm_pool": LLM_POOL,
        "exempt_from_daily_quota": True,
        "exempt_from_active_cap": True,
        "note": (
            "This batch does not use the daily quota of 25 or the 60 active-run cap. "
            f"Up to {LLM_POOL} model calls run at once. "
            "Fetching news and prices does not use that pool, and other pipelines wait for a free call."
        ),
    }


def should_skip(finished_at: Any, *, now: datetime, hours: int = SKIP_HOURS) -> bool:
    moment = _parse_time(finished_at)
    if moment is None or hours <= 0:
        return False
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return now - moment < timedelta(hours=hours)


def stance_changes(previous: dict[str, Any], current: dict[str, Any]) -> list[dict[str, Any]]:
    """Upgrades and downgrades first, then other stance changes."""
    changes: list[dict[str, Any]] = []
    for ticker, now_block in (current or {}).items():
        before = (previous or {}).get(ticker) or {}
        if not isinstance(now_block, dict):
            continue
        for horizon in ("short", "medium", "long"):
            old = str((before.get(horizon) or {}).get("stance") or "").upper()
            new = str((now_block.get(horizon) or {}).get("stance") or "").upper()
            if not new or old == new:
                continue
            if not old:
                kind = "new"
            elif _STANCE_RANK.get(new, 1) > _STANCE_RANK.get(old, 1):
                kind = "upgrade"
            elif _STANCE_RANK.get(new, 1) < _STANCE_RANK.get(old, 1):
                kind = "downgrade"
            else:
                kind = "change"
            changes.append({
                "ticker": ticker,
                "horizon": horizon,
                "from": old or None,
                "to": new,
                "kind": kind,
            })
    changes.sort(key=lambda row: (_CHANGE_ORDER.get(row["kind"], 9), row["ticker"], row["horizon"]))
    return changes


async def run_bounded(
    items: list[Any],
    worker: Callable[[Any], Awaitable[None]],
    *,
    limit: int = STOCKS_AT_A_TIME,
    cancelled: Callable[[], Awaitable[bool]] | None = None,
) -> int:
    """Run worker on each item with at most `limit` in flight. Returns the peak."""
    sem = asyncio.Semaphore(max(1, limit))
    state = {"current": 0, "peak": 0}
    lock = asyncio.Lock()

    async def one(item: Any) -> None:
        if cancelled is not None and await cancelled():
            return
        async with sem:
            if cancelled is not None and await cancelled():
                return
            async with lock:
                state["current"] += 1
                state["peak"] = max(state["peak"], state["current"])
            try:
                await worker(item)
            finally:
                async with lock:
                    state["current"] -= 1

    await asyncio.gather(*(one(item) for item in items))
    return state["peak"]


def _parse_time(value: Any) -> datetime | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value
    text_value = str(value).strip()
    if not text_value:
        return None
    try:
        return datetime.fromisoformat(text_value.replace("Z", "+00:00"))
    except ValueError:
        return None


def _loads(value: Any) -> Any:
    if isinstance(value, str):
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            return None
    return value


async def recent_completed(conn: AsyncConnection, user_email: str | None, *, since: datetime) -> dict[str, str]:
    rows = (
        await conn.execute(
            text(
                """
                SELECT UPPER(ticker) AS ticker, MAX(finished_at) AS finished_at
                FROM pipeline_runs
                WHERE status = 'completed'
                  AND finished_at IS NOT NULL
                  AND finished_at >= :since
                  AND (user_email = :user OR user_email IS NULL OR :user = '')
                GROUP BY UPPER(ticker)
                """
            ),
            {"since": since.isoformat(), "user": user_email or ""},
        )
    ).mappings().all()
    return {str(row["ticker"]): str(row["finished_at"]) for row in rows if row["ticker"]}


async def create_batch(
    conn: AsyncConnection,
    *,
    user_email: str | None,
    tickers: list[str],
    agent_ids: list[int],
    skip_hours: int = SKIP_HOURS,
    cost_per_run: float | None = None,
) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    clean = []
    seen = set()
    for ticker in tickers:
        symbol = str(ticker or "").strip().upper().replace(" ", "")
        if symbol and symbol not in seen:
            seen.add(symbol)
            clean.append(symbol)
    recent = {}
    if skip_hours > 0 and clean:
        recent = await recent_completed(
            conn,
            user_email,
            since=now - timedelta(hours=skip_hours),
        )
    items = []
    skipped = 0
    for symbol in clean:
        if should_skip(recent.get(symbol), now=now, hours=skip_hours):
            items.append({"ticker": symbol, "status": "skipped", "error": "Scanned in the last 12 hours"})
            skipped += 1
        else:
            items.append({"ticker": symbol, "status": "queued", "error": None})
    plan = preflight(len(clean) - skipped, len(agent_ids) or 1, cost_per_run=cost_per_run)
    batch_id = str(uuid4())
    await conn.execute(
        pipeline_batches.insert().values(
            id=batch_id,
            user_email=user_email,
            status="queued",
            skip_hours=skip_hours,
            cancel_requested=0,
            stock_count=len(clean),
            done_count=0,
            failed_count=0,
            skipped_count=skipped,
            eta_seconds=plan["eta_seconds"],
            spend_usd=plan["estimated_cost_usd"],
            preflight=json.dumps(plan),
            digest=None,
            error=None,
            created_at=now.isoformat(),
            finished_at=None,
        )
    )
    if items:
        await conn.execute(
            pipeline_batch_items.insert(),
            [
                {
                    "batch_id": batch_id,
                    "ticker": item["ticker"],
                    "status": item["status"],
                    "error": item["error"],
                    "run_ids": None,
                    "horizons": None,
                }
                for item in items
            ],
        )
    return await get_batch(conn, batch_id)


async def get_batch(conn: AsyncConnection, batch_id: str) -> dict[str, Any]:
    row = (
        await conn.execute(select(pipeline_batches).where(pipeline_batches.c.id == batch_id))
    ).mappings().first()
    if row is None:
        return {}
    items = (
        await conn.execute(
            select(pipeline_batch_items)
            .where(pipeline_batch_items.c.batch_id == batch_id)
            .order_by(pipeline_batch_items.c.id)
        )
    ).mappings().all()
    failures = [
        {"ticker": item["ticker"], "error": item["error"] or "failed"}
        for item in items
        if item["status"] == "failed"
    ]
    payload = dict(row)
    payload["preflight"] = _loads(payload.get("preflight")) or {}
    payload["digest"] = _loads(payload.get("digest")) or []
    payload["items"] = [
        {
            "ticker": item["ticker"],
            "status": item["status"],
            "error": item["error"],
            "run_ids": _loads(item["run_ids"]) or [],
            "horizons": _loads(item["horizons"]) or {},
        }
        for item in items
    ]
    payload["failures"] = failures
    return payload


async def cancel_requested(conn: AsyncConnection, batch_id: str) -> bool:
    row = (
        await conn.execute(
            select(pipeline_batches.c.cancel_requested).where(pipeline_batches.c.id == batch_id)
        )
    ).first()
    return bool(row and row[0])


async def request_cancel(conn: AsyncConnection, batch_id: str) -> None:
    await conn.execute(
        update(pipeline_batches)
        .where(pipeline_batches.c.id == batch_id)
        .values(cancel_requested=1, status="cancelling")
    )
    await conn.execute(
        update(pipeline_batch_items)
        .where(pipeline_batch_items.c.batch_id == batch_id)
        .where(pipeline_batch_items.c.status == "queued")
        .values(status="cancelled", error="Cancelled before start")
    )


async def retry_failed(conn: AsyncConnection, batch_id: str) -> list[str]:
    rows = (
        await conn.execute(
            select(pipeline_batch_items.c.ticker)
            .where(pipeline_batch_items.c.batch_id == batch_id)
            .where(pipeline_batch_items.c.status == "failed")
        )
    ).all()
    tickers = [str(row[0]) for row in rows]
    if tickers:
        await conn.execute(
            update(pipeline_batch_items)
            .where(pipeline_batch_items.c.batch_id == batch_id)
            .where(pipeline_batch_items.c.status == "failed")
            .values(status="queued", error=None)
        )
        await conn.execute(
            update(pipeline_batches)
            .where(pipeline_batches.c.id == batch_id)
            .values(status="queued", cancel_requested=0, finished_at=None)
        )
    return tickers


async def mark_item(
    conn: AsyncConnection,
    batch_id: str,
    ticker: str,
    *,
    status: str,
    error: str | None = None,
    run_ids: list[str] | None = None,
    horizons: dict | None = None,
) -> None:
    values: dict[str, Any] = {"status": status, "error": error}
    if run_ids is not None:
        values["run_ids"] = json.dumps(run_ids)
    if horizons is not None:
        values["horizons"] = json.dumps(horizons)
    await conn.execute(
        update(pipeline_batch_items)
        .where(pipeline_batch_items.c.batch_id == batch_id)
        .where(pipeline_batch_items.c.ticker == ticker)
        .values(**values)
    )


def _eta_for_queued(record: dict[str, Any], queued: int) -> int:
    """Rough wait from the model pool. Stocks still fetching are not a wave of their own."""
    if queued <= 0:
        return 0
    plan = record.get("preflight") or {}
    try:
        analysts = max(1, int(plan.get("analysts") or 1))
    except (TypeError, ValueError):
        analysts = 1
    return math.ceil((queued * analysts) / LLM_POOL) * SECONDS_PER_MODEL_CALL


async def refresh_counts(conn: AsyncConnection, batch_id: str, *, status: str | None = None, digest: list | None = None) -> None:
    record = await get_batch(conn, batch_id)
    items = record.get("items") or []
    done = sum(1 for item in items if item["status"] == "completed")
    failed = sum(1 for item in items if item["status"] == "failed")
    skipped = sum(1 for item in items if item["status"] == "skipped")
    queued = sum(1 for item in items if item["status"] in {"queued", "running"})
    values: dict[str, Any] = {
        "done_count": done,
        "failed_count": failed,
        "skipped_count": skipped,
        "eta_seconds": _eta_for_queued(record, queued),
    }
    if digest is not None:
        values["digest"] = json.dumps(digest)
    if status:
        values["status"] = status
        if status in {"completed", "cancelled", "failed"}:
            values["finished_at"] = datetime.now(timezone.utc).isoformat()
    await conn.execute(
        update(pipeline_batches).where(pipeline_batches.c.id == batch_id).values(**values)
    )


async def previous_stances(conn: AsyncConnection, user_email: str | None, batch_id: str) -> dict[str, Any]:
    query = (
        select(pipeline_batches.c.id)
        .where(pipeline_batches.c.status == "completed")
        .where(pipeline_batches.c.id != batch_id)
        .order_by(pipeline_batches.c.created_at.desc())
        .limit(1)
    )
    if user_email:
        query = query.where(pipeline_batches.c.user_email == user_email)
    row = (await conn.execute(query)).first()
    if row is None:
        return {}
    record = await get_batch(conn, str(row[0]))
    stances: dict[str, Any] = {}
    for item in record.get("items") or []:
        if item.get("horizons"):
            stances[item["ticker"]] = item["horizons"]
    return stances
