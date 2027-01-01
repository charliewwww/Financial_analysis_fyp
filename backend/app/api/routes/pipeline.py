"""
Pipeline router — trigger analysis runs and stream live progress via SSE.

Endpoints (all under /api/v1/pipeline):

    POST  /runs                   Start a pipeline run → {run_id, status}
    GET   /runs                   List runs (paginated, optional ?ticker filter)
    GET   /runs/{run_id}          Poll run status (fallback for non-SSE clients)
    GET   /runs/{run_id}/stream   Server-Sent Events live progress stream

SSE event types
───────────────
    node_started        data: {node, label, progress_pct}
    node_completed      data: {node, progress_pct}
    pipeline_completed  data: {report_id, confidence, signal_card_id}
    pipeline_failed     data: {message}
    heartbeat           data: {run_id}   (sent every ~15 s to keep connection alive)

The stream closes automatically after pipeline_completed or pipeline_failed.
"""

from __future__ import annotations

import asyncio
import inspect
import json
import re
import time
from datetime import datetime, timezone
from typing import Annotated, Any, AsyncGenerator
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Body, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sse_starlette.sse import EventSourceResponse
from sqlalchemy import bindparam, case, func, select, text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.core.auth import CurrentUser, is_admin
from app.core.config import settings
from app.core.models_catalog import is_allowed_model
from app.db.engine import get_db
from app.db.repositories import agents as agent_repo
from app.db.repositories import signals as signal_repo
from app.db.tables import pipeline_runs, predictions, signal_cards
from app.pipeline import runner
from app.schemas.common import PaginatedResponse
from app.schemas.agents import AgentRuntimeSchema
from app.schemas.pipeline import (
    PipelineRunSchema,
    RunFanoutItem,
    RunFanoutRequest,
    RunFanoutResponse,
    RunRequest,
    RunSectorFanoutRequest,
    RunSectorSynthesisRequest,
    RunSummary,
    RunSynthesisResponse,
)

from config.sectors import SECTORS
from config.markets import get_sector as get_market_sector

router = APIRouter(prefix="/pipeline", tags=["pipeline"])

DB = Annotated[AsyncConnection, Depends(get_db)]


def _canonicalize_pipeline_ticker(ticker: str) -> str:
    """Normalize pipeline tickers, zero-padding 1-4 digit HKEX codes to 4 digits."""
    sym = ticker.strip().upper().replace(" ", "")
    match = re.fullmatch(r"(\d{1,4})\.HK", sym)
    if match:
        return f"{match.group(1).zfill(4)}.HK"
    return sym


def _normalize_ticker(ticker: str) -> str:
    return _canonicalize_pipeline_ticker(ticker)


def _deduplicate_pipeline_tickers(tickers: list[str]) -> list[str]:
    """Canonicalize and deduplicate tickers while preserving first-seen order."""
    seen: set[str] = set()
    result: list[str] = []
    for raw in tickers:
        sym = _canonicalize_pipeline_ticker(str(raw or ""))
        if sym and sym not in seen:
            seen.add(sym)
            result.append(sym)
    return result


def _sector_constituents(sector_id: str) -> list[str] | None:
    """Configured tickers for a sector id, checked across both the legacy
    supply-chain catalog (config/sectors.py) and the market catalog
    (config/markets.py — e.g. ``hk_tech``, ``us_technology``).

    Returns ``None`` if the id is unknown to both.
    """
    legacy = SECTORS.get(sector_id)
    if legacy is not None:
        return [_normalize_ticker(str(t)) for t in legacy.get("tickers", [])]
    market_sector = get_market_sector(sector_id)
    if market_sector is not None:
        return [_normalize_ticker(str(t)) for t in market_sector.get("constituents", [])]
    return None


def _infer_sector_id(ticker: str) -> str | None:
    canonical = _canonicalize_pipeline_ticker(ticker)
    for sector_id, sector in SECTORS.items():
        tickers = {
            _canonicalize_pipeline_ticker(str(item))
            for item in sector.get("tickers", [])
        }
        if canonical in tickers:
            return sector_id
    return None


def _sector_label(sector_id: str) -> str:
    """Human-readable display name for a sector id, used as the synthesis
    signal-card "ticker" label. Falls back to the id when unknown."""
    legacy = SECTORS.get(sector_id)
    if legacy is not None:
        return str(legacy.get("name", sector_id))
    market_sector = get_market_sector(sector_id)
    if market_sector is not None:
        return str(market_sector.get("name", sector_id))
    return sector_id


def _friendly_llm_health_error(exc: Exception) -> str:
    from agents.llm_client import classify_llm_error

    message = str(exc)
    lower = message.lower()
    if "key limit exceeded" in lower or "quota" in lower or "limit exceeded" in lower:
        return (
            "LLM provider quota exceeded. OpenRouter rejected the run before the "
            "analyst board could finish. Switch to an OpenRouter :free model, "
            "add credits, rotate the API key, or use local Ollama before rerunning."
        )
    info = classify_llm_error(exc)
    category = info["category"]
    if category == "rate_limit":
        return f"LLM provider rate limit or quota reached. {info['hint']}"
    if category == "auth":
        return (
            "LLM provider authentication failed. Check the OpenRouter API key or "
            "switch to local Ollama before rerunning."
        )
    if category == "timeout":
        return f"LLM provider timed out during readiness check. {info['hint']}"
    return f"LLM provider is not reachable right now. {info['hint']}"


async def _ensure_llm_ready(
    api_key: str = "",
    base_url: str = "",
    model: str = "",
) -> None:
    try:
        from agents.llm_client import check_llm_health

        kwargs: dict[str, Any] = {"timeout": 5}
        if api_key or base_url or model:
            try:
                sig = inspect.signature(check_llm_health)
                params = sig.parameters
                accepts_var_kw = any(
                    p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values()
                )
                if api_key and (accepts_var_kw or "api_key" in params):
                    kwargs["api_key"] = api_key
                if base_url and (accepts_var_kw or "base_url" in params):
                    kwargs["base_url"] = base_url
                if model and (accepts_var_kw or "model" in params):
                    kwargs["model"] = model
            except (TypeError, ValueError):
                if api_key:
                    kwargs["api_key"] = api_key
                if base_url:
                    kwargs["base_url"] = base_url
                if model:
                    kwargs["model"] = model

        await asyncio.to_thread(check_llm_health, **kwargs)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=_friendly_llm_health_error(exc),
        ) from exc


async def _resolve_fanout_agents(
    db: AsyncConnection,
    agent_ids: list[int] | None,
    user_email: str,
) -> list[AgentRuntimeSchema]:
    if agent_ids is None:
        summaries = await agent_repo.list_agents(db, user_email=user_email)
        agent_ids = [agent.id for agent in summaries]

    seen: set[int] = set()
    agents: list[AgentRuntimeSchema] = []
    for agent_id in agent_ids:
        if agent_id in seen:
            continue
        seen.add(agent_id)
        agent = await agent_repo.get_agent(db, agent_id, user_email=user_email)
        if agent is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Agent {agent_id!r} not found.",
            )
        agents.append(agent)

    if not agents:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No agents available for fanout.",
        )
    return agents


def _resolve_model_override(model: str | None, *, allow_custom: bool = False) -> str:
    """Validate an optional per-run model against the curated allow-list.

    Returns "" when no override was requested. Rejects any model that is not
    in the allow-list so the browser cannot inject an arbitrary model string —
    unless ``allow_custom`` is set, which happens when the user supplies their
    own API key (it is their own provider, so any model name is permitted).
    """
    if not model or not model.strip():
        return ""
    candidate = model.strip()
    if not allow_custom and not is_allowed_model(candidate):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Model {candidate!r} is not in the allowed model list.",
        )
    return candidate


def _sector_tickers(sector_id: str, requested: list[str] | None = None) -> list[str]:
    configured = _sector_constituents(sector_id)
    if configured is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Sector {sector_id!r} not found.",
        )

    if requested is None:
        return configured

    configured_set = set(configured)
    tickers: list[str] = []
    for raw_ticker in requested:
        ticker = _normalize_ticker(raw_ticker)
        if not ticker or ticker in tickers:
            continue
        if ticker not in configured_set:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Ticker {ticker!r} is not configured for sector {sector_id!r}.",
            )
        tickers.append(ticker)

    if not tickers:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No valid tickers supplied for sector fanout.",
        )
    return tickers


async def _enforce_run_quota(db: AsyncConnection, user: str, additional: int) -> None:
    """
    Reject a trigger request that would exceed the user's limits, BEFORE any
    run rows are created. Two limits apply:

    1. Daily free-analysis quota (``DAILY_RUN_QUOTA``) — the app provides the AI,
       so each user gets a fixed number of analyses per UTC day. Operators are
       exempt; 0 disables the cap.
    2. Per-user concurrency cap (``PIPELINE_MAX_ACTIVE_RUNS_PER_USER``) — stops a
       single client flooding the shared thread pool.

    ``additional`` is the number of runs the incoming request would create
    (1 for a single run, N analysts for a board fanout, etc.).
    """
    # 1. Daily free-analysis quota (operators exempt).
    daily_cap = settings.daily_run_quota
    if daily_cap > 0 and not await is_admin(db, user):
        start_of_day = datetime.now(timezone.utc).replace(
            hour=0, minute=0, second=0, microsecond=0
        )
        used_today = await signal_repo.count_runs_since(
            db, user_email=user, since=start_of_day
        )
        if used_today + additional > daily_cap:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    f"Daily free-analysis limit reached ({used_today}/{daily_cap} "
                    "used today). It resets at 00:00 UTC."
                ),
            )

    # 2. Per-user concurrency cap.
    cap = settings.pipeline_max_active_runs_per_user
    active = await signal_repo.count_active_runs(db, user_email=user)
    if active + additional > cap:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                f"Too many concurrent runs: {active} active, this request adds "
                f"{additional}, limit is {cap}. Wait for runs to finish and retry."
            ),
        )


async def _launch_agent_fanout(
    *,
    db: AsyncConnection,
    user: str,
    ticker: str,
    sector_id: str,
    agents: list[AgentRuntimeSchema],
    dry_run: bool,
    max_fetch_retries: int,
    max_validation_retries: int,
    model_override: str = "",
    llm_api_key: str = "",
    llm_base_url: str = "",
    llm_model: str = "",
) -> RunFanoutResponse:
    runs: list[RunFanoutItem] = []

    for agent in agents:
        run_id = str(uuid4())
        await signal_repo.create_run(
            db,
            run_id,
            ticker,
            sector_id,
            agent_id=agent.id,
            agent_name=agent.name,
            user_email=user,
        )
        if dry_run:
            await runner.launch_dry_run(run_id=run_id, ticker=ticker)
        else:
            await runner.launch_run(
                run_id=run_id,
                ticker=ticker,
                sector_id=sector_id,
                user_email=user,
                agent_id=agent.id,
                agent_name=agent.name,
                agent_identity=agent.identity_layer,
                max_fetch_retries=max_fetch_retries,
                max_validation_retries=max_validation_retries,
                model_override=model_override,
                llm_api_key=llm_api_key,
                llm_base_url=llm_base_url,
                llm_model=llm_model,
            )
        runs.append(
            RunFanoutItem(
                run_id=run_id,
                agent_id=agent.id,
                agent_name=agent.name,
            )
        )

    return RunFanoutResponse(
        ticker=ticker,
        sector_id=sector_id,
        dry_run=dry_run,
        runs=runs,
    )


# ── Trigger ────────────────────────────────────────────────────────

@router.post(
    "/runs",
    status_code=status.HTTP_202_ACCEPTED,
    summary="Trigger a pipeline run",
    description=(
        "Starts a new pipeline run for the given ticker + sector. "
        "Returns immediately with the `run_id`. "
        "Use `GET /runs/{run_id}/stream` to follow live progress, "
        "or `GET /runs/{run_id}` to poll."
    ),
)
async def trigger_run(body: RunRequest, db: DB, user: CurrentUser) -> dict:
    agent = await agent_repo.get_agent_for_run(db, body.agent_id, user_email=user)
    if agent is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agent {body.agent_id!r} not found.",
        )

    await _enforce_run_quota(db, user, additional=1)

    model_override = _resolve_model_override(body.model, allow_custom=bool(body.api_key))
    if not body.dry_run:
        await _ensure_llm_ready(
            api_key=body.api_key or "",
            base_url=body.base_url or "",
            model=model_override,
        )
    run_id = str(uuid4())
    ticker = _canonicalize_pipeline_ticker(body.ticker)
    await signal_repo.create_run(
        db,
        run_id,
        ticker,
        body.sector_id,
        agent_id=agent.id,
        agent_name=agent.name,
        user_email=user,
    )
    if body.dry_run:
        await runner.launch_dry_run(run_id=run_id, ticker=ticker)
    else:
        await runner.launch_run(
            run_id=run_id,
            ticker=ticker,
            sector_id=body.sector_id,
            user_email=user,
            agent_id=agent.id,
            agent_name=agent.name,
            agent_identity=agent.identity_layer,
            max_fetch_retries=body.max_fetch_retries,
            max_validation_retries=body.max_validation_retries,
            model_override=model_override,
            llm_api_key=body.api_key or "",
            llm_base_url=body.base_url or "",
            llm_model=model_override,
        )
    return {
        "run_id": run_id,
        "ticker": ticker,
        "status": "pending",
        "dry_run": body.dry_run,
        "agent_id": agent.id,
    }


@router.post(
    "/runs/fanout",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=RunFanoutResponse,
    summary="Trigger Board of Analysts fanout",
    description=(
        "Starts one pipeline run per selected analyst agent for the same ticker. "
        "When `sector_id` is omitted, known tickers are mapped from the sector catalog."
    ),
)
async def trigger_run_fanout(
    body: RunFanoutRequest,
    db: DB,
    user: CurrentUser,
) -> RunFanoutResponse:
    ticker = _canonicalize_pipeline_ticker(body.ticker)
    # Any ticker is analysable. When it isn't part of a curated sector we fall
    # back to the synthetic "general" sector so the board still runs; the
    # runner builds a lightweight on-the-fly config for it.
    sector_id = body.sector_id or _infer_sector_id(ticker) or "general"

    agents = await _resolve_fanout_agents(db, body.agent_ids, user)
    await _enforce_run_quota(db, user, additional=len(agents))
    model_override = _resolve_model_override(body.model, allow_custom=bool(body.api_key))
    if not body.dry_run:
        await _ensure_llm_ready(
            api_key=body.api_key or "",
            base_url=body.base_url or "",
            model=model_override,
        )

    return await _launch_agent_fanout(
        db=db,
        user=user,
        ticker=ticker,
        sector_id=sector_id,
        agents=agents,
        dry_run=body.dry_run,
        max_fetch_retries=body.max_fetch_retries,
        max_validation_retries=body.max_validation_retries,
        model_override=model_override,
        llm_api_key=body.api_key or "",
        llm_base_url=body.base_url or "",
        llm_model=model_override,
    )


@router.post(
    "/runs/sector-fanout",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=list[RunFanoutResponse],
    summary="Trigger sector-wide Board of Analysts fanout",
    description=(
        "Starts one board fanout per ticker in a sector using a single API request. "
        "This avoids browser-side request bursts and performs LLM readiness checks once."
    ),
)
async def trigger_sector_fanout(
    body: RunSectorFanoutRequest,
    db: DB,
    user: CurrentUser,
) -> list[RunFanoutResponse]:
    tickers = _sector_tickers(body.sector_id, body.tickers)
    agents = await _resolve_fanout_agents(db, body.agent_ids, user)
    await _enforce_run_quota(db, user, additional=len(tickers) * len(agents))
    model_override = _resolve_model_override(body.model, allow_custom=bool(body.api_key))
    if not body.dry_run:
        await _ensure_llm_ready(
            api_key=body.api_key or "",
            base_url=body.base_url or "",
            model=model_override,
        )

    responses: list[RunFanoutResponse] = []
    for ticker in tickers:
        responses.append(
            await _launch_agent_fanout(
                db=db,
                user=user,
                ticker=ticker,
                sector_id=body.sector_id,
                agents=agents,
                dry_run=body.dry_run,
                max_fetch_retries=body.max_fetch_retries,
                max_validation_retries=body.max_validation_retries,
                model_override=model_override,
                llm_api_key=body.api_key or "",
                llm_base_url=body.base_url or "",
                llm_model=model_override,
            )
        )
    return responses


@router.post(
    "/runs/sector-synthesis",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=RunSynthesisResponse,
    summary="Trigger a board-level sector synthesis",
    description=(
        "Runs ONE sector-wide synthesis (macro → trend → second-order effects "
        "across constituents) instead of fanning out per ticker. Produces a "
        "single signal card labelled with the sector name."
    ),
)
async def trigger_sector_synthesis(
    body: RunSectorSynthesisRequest,
    db: DB,
    user: CurrentUser,
) -> RunSynthesisResponse:
    # Validate the sector exists (also rejects unknown ids early).
    _sector_tickers(body.sector_id)
    await _enforce_run_quota(db, user, additional=1)
    label = _sector_label(body.sector_id)
    ticker_label = label.upper()
    model_override = _resolve_model_override(body.model, allow_custom=bool(body.api_key))
    await _ensure_llm_ready(
        api_key=body.api_key or "",
        base_url=body.base_url or "",
        model=model_override,
    )

    run_id = str(uuid4())
    await signal_repo.create_run(
        db,
        run_id,
        ticker_label,
        body.sector_id,
        agent_id=None,
        agent_name="Sector Strategist",
        user_email=user,
    )
    await runner.launch_run(
        run_id=run_id,
        ticker=ticker_label,
        sector_id=body.sector_id,
        user_email=user,
        agent_id=None,
        agent_name="Sector Strategist",
        agent_identity="",
        max_fetch_retries=body.max_fetch_retries,
        max_validation_retries=body.max_validation_retries,
        model_override=model_override,
        synthesis=True,
        llm_api_key=body.api_key or "",
        llm_base_url=body.base_url or "",
        llm_model=model_override,
    )
    return RunSynthesisResponse(
        run_id=run_id,
        sector_id=body.sector_id,
        sector_label=label,
    )


# ── Trust metrics, health preflight, and retry failed ──────────────


class RetryFailedRunsRequest(BaseModel):
    run_ids: list[str] = Field(default_factory=list)
    limit: int = Field(default=12, ge=1, le=24)
    dry_run: bool = False
    api_key: str | None = None
    base_url: str | None = None
    model: str | None = None


def _apply_user_scope(stmt: Any, col: Any, user_email: str | None) -> Any:
    if not user_email:
        return stmt
    return stmt.where((col == user_email) | (col.is_(None)))


def _apply_market_scope(stmt: Any, ticker_col: Any, market: str | None) -> Any:
    m = (market or "").strip().lower()
    if m == "hk":
        return stmt.where(func.upper(ticker_col).like("%.HK"))
    if m == "us":
        return stmt.where(func.upper(ticker_col).notlike("%.HK"))
    return stmt


@router.get(
    "/trust",
    summary="Unified pipeline trust, judgement, accuracy, and reliability metrics",
    description=(
        "Computes live Judgement Rate %, Verified 5-day Accuracy %, Pipeline Reliability %, "
        "categorized failure reasons, recent failed run IDs, deduplicated recent failed tickers, "
        "and newest failure timestamp scoped to the current user "
        "(and optional market filter 'us' or 'hk')."
    ),
)
async def get_pipeline_trust(
    db: DB,
    user: CurrentUser,
    market: str | None = Query(default=None, description="Optional market filter: 'us' or 'hk'."),
) -> dict:
    from agents.llm_client import classify_llm_error
    from config import settings as cfg_settings

    # 1. Pipeline run status counts
    run_counts_q = select(
        pipeline_runs.c.status,
        func.count(pipeline_runs.c.id).label("cnt"),
    ).group_by(pipeline_runs.c.status)
    run_counts_q = _apply_user_scope(run_counts_q, pipeline_runs.c.user_email, user)
    run_counts_q = _apply_market_scope(run_counts_q, pipeline_runs.c.ticker, market)
    status_rows = (await db.execute(run_counts_q)).mappings().all()
    counts_by_status = {str(r["status"] or "").lower(): int(r["cnt"] or 0) for r in status_rows}

    completed_runs = counts_by_status.get("completed", 0)
    failed_runs = counts_by_status.get("failed", 0)
    active_runs = counts_by_status.get("pending", 0) + counts_by_status.get("running", 0)
    terminal_runs = completed_runs + failed_runs
    reliability_pct = (
        round((completed_runs / terminal_runs) * 100, 1) if terminal_runs > 0 else None
    )

    # 2. Completed runs that produced an actionable published signal card
    judged_q = (
        select(func.count(pipeline_runs.c.id))
        .select_from(
            pipeline_runs.join(
                signal_cards,
                pipeline_runs.c.signal_card_id == signal_cards.c.id,
            )
        )
        .where(pipeline_runs.c.status == "completed")
        .where(pipeline_runs.c.signal_card_id.isnot(None))
        .where(func.coalesce(signal_cards.c.status, "active") != "needs_review")
        .where(
            func.upper(func.coalesce(signal_cards.c.signal, "")).in_(
                ("BULLISH", "BEARISH", "NEUTRAL")
            )
        )
    )
    judged_q = _apply_user_scope(judged_q, pipeline_runs.c.user_email, user)
    judged_q = _apply_market_scope(judged_q, pipeline_runs.c.ticker, market)
    judged_runs = int((await db.execute(judged_q)).scalar_one() or 0)
    judgement_rate_pct = (
        round((judged_runs / completed_runs) * 100, 1) if completed_runs > 0 else None
    )

    # 3. Published actionable signal cards & directional conviction share
    cards_q = (
        select(
            func.count(signal_cards.c.id).label("total_cards"),
            func.count(
                case(
                    (
                        func.upper(func.coalesce(signal_cards.c.signal, "")).in_(
                            ("BULLISH", "BEARISH")
                        ),
                        1,
                    )
                )
            ).label("directional_cards"),
        )
        .select_from(signal_cards)
        .where(func.coalesce(signal_cards.c.status, "active") != "needs_review")
    )
    cards_q = _apply_user_scope(cards_q, signal_cards.c.user_email, user)
    cards_q = _apply_market_scope(cards_q, signal_cards.c.ticker, market)
    cards_row = (await db.execute(cards_q)).mappings().first()
    total_cards = int(cards_row["total_cards"] or 0) if cards_row else 0
    directional_cards = int(cards_row["directional_cards"] or 0) if cards_row else 0
    directional_rate_pct = (
        round((directional_cards / total_cards) * 100, 1) if total_cards > 0 else None
    )

    # 4. Prediction accountability / verified accuracy
    is_scored = predictions.c.prediction_correct.isnot(None)
    is_directional = func.upper(func.coalesce(predictions.c.ai_direction, "")).in_(
        ("BULLISH", "BEARISH")
    )
    is_correct_expr = predictions.c.prediction_correct == True  # noqa: E712

    pred_q = select(
        func.count(case((predictions.c.prediction_correct.is_(None), 1))).label("pending"),
        func.count(case((is_scored & is_directional, 1))).label("dir_scored"),
        func.count(case((is_scored & is_directional & is_correct_expr, 1))).label("dir_correct"),
        func.count(case((is_scored, 1))).label("all_scored"),
        func.count(case((is_scored & is_correct_expr, 1))).label("all_correct"),
        func.avg(case((is_scored, predictions.c.excess_return_5d))).label("avg_excess"),
    ).select_from(predictions)
    pred_q = _apply_user_scope(pred_q, predictions.c.user_email, user)
    pred_q = _apply_market_scope(pred_q, predictions.c.ticker, market)
    pred_row = (await db.execute(pred_q)).mappings().first()

    dir_scored = int(pred_row["dir_scored"] or 0) if pred_row else 0
    dir_correct = int(pred_row["dir_correct"] or 0) if pred_row else 0
    all_scored = int(pred_row["all_scored"] or 0) if pred_row else 0
    all_correct = int(pred_row["all_correct"] or 0) if pred_row else 0
    accuracy_pending = int(pred_row["pending"] or 0) if pred_row else 0

    if dir_scored > 0:
        accuracy_scored = dir_scored
        accuracy_correct = dir_correct
    else:
        accuracy_scored = all_scored
        accuracy_correct = all_correct

    accuracy_pct = (
        round((accuracy_correct / accuracy_scored) * 100, 1) if accuracy_scored > 0 else None
    )
    raw_avg_excess = pred_row["avg_excess"] if pred_row else None
    avg_excess_return_pct = (
        round(float(raw_avg_excess), 2) if raw_avg_excess is not None else None
    )

    # 5. Categorized failure reasons + recent failed run IDs / tickers / last failure timestamp
    failed_q = (
        select(
            pipeline_runs.c.run_id,
            pipeline_runs.c.ticker,
            pipeline_runs.c.error,
            pipeline_runs.c.created_at,
        )
        .where(pipeline_runs.c.status == "failed")
        .order_by(pipeline_runs.c.created_at.desc(), pipeline_runs.c.id.desc())
    )
    failed_q = _apply_user_scope(failed_q, pipeline_runs.c.user_email, user)
    failed_q = _apply_market_scope(failed_q, pipeline_runs.c.ticker, market)
    failed_rows = (await db.execute(failed_q)).mappings().all()

    recent_failed_run_ids = [str(r["run_id"]) for r in failed_rows[:12]]
    recent_failed_tickers: list[str] = []
    seen_failed_tickers: set[str] = set()
    last_failure_at: str | None = None
    failure_buckets: dict[str, dict[str, Any]] = {}
    for row in failed_rows:
        if last_failure_at is None:
            raw_ts = row.get("created_at")
            if isinstance(raw_ts, datetime):
                last_failure_at = raw_ts.isoformat()
            elif raw_ts is not None:
                ts_str = str(raw_ts).strip()
                if ts_str:
                    last_failure_at = ts_str

        if len(recent_failed_tickers) < 5:
            norm_ticker = _normalize_ticker(str(row.get("ticker") or ""))
            if norm_ticker and norm_ticker not in seen_failed_tickers:
                seen_failed_tickers.add(norm_ticker)
                recent_failed_tickers.append(norm_ticker)

        info = classify_llm_error(row.get("error"))
        cat = info["category"]
        if cat not in failure_buckets:
            failure_buckets[cat] = {
                "category": cat,
                "label": info["label"],
                "count": 0,
                "hint": info["hint"],
            }
        failure_buckets[cat]["count"] += 1

    top_failures = sorted(
        failure_buckets.values(),
        key=lambda item: (-item["count"], item["category"]),
    )[:4]

    return {
        "completed_runs": completed_runs,
        "failed_runs": failed_runs,
        "active_runs": active_runs,
        "terminal_runs": terminal_runs,
        "reliability_pct": reliability_pct,
        "judged_runs": judged_runs,
        "judgement_rate_pct": judgement_rate_pct,
        "total_cards": total_cards,
        "directional_cards": directional_cards,
        "directional_rate_pct": directional_rate_pct,
        "accuracy_scored": accuracy_scored,
        "accuracy_correct": accuracy_correct,
        "accuracy_pending": accuracy_pending,
        "accuracy_pct": accuracy_pct,
        "avg_excess_return_pct": avg_excess_return_pct,
        "top_failures": top_failures,
        "recent_failed_run_ids": recent_failed_run_ids,
        "recent_failed_tickers": recent_failed_tickers,
        "last_failure_at": last_failure_at,
        "provider_name": str(getattr(cfg_settings, "LLM_PROVIDER", "")),
        "provider_model": str(getattr(cfg_settings, "REASONING_MODEL", "")),
    }


@router.get(
    "/health",
    summary="Live LLM engine health preflight",
    description=(
        "Probes the configured LLM engine via `check_llm_health(timeout=5, force=force)` "
        "and returns structured readiness JSON with latency and actionable error hints."
    ),
)
async def get_pipeline_health(
    user: CurrentUser,
    force: bool = Query(default=False, description="Bypass the 30s health TTL cache."),
) -> dict:
    del user
    from agents import llm_client
    from config import settings as cfg_settings

    provider = str(getattr(cfg_settings, "LLM_PROVIDER", llm_client.LLM_PROVIDER))
    model = str(getattr(cfg_settings, "FAST_MODEL", llm_client.FAST_MODEL))
    started = time.monotonic()
    try:
        call_kwargs: dict[str, Any] = {"timeout": 5}
        try:
            sig = inspect.signature(llm_client.check_llm_health)
            params = sig.parameters
            accepts_var_kw = any(
                p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values()
            )
            if accepts_var_kw or "force" in params:
                call_kwargs["force"] = force
        except (TypeError, ValueError):
            call_kwargs["force"] = force

        await asyncio.to_thread(llm_client.check_llm_health, **call_kwargs)
        latency_ms = int(round((time.monotonic() - started) * 1000))
        return {
            "ok": True,
            "provider": provider,
            "model": model,
            "latency_ms": latency_ms,
            "category": None,
            "label": "Engine ready",
            "hint": "",
        }
    except Exception as exc:
        latency_ms = int(round((time.monotonic() - started) * 1000))
        info = llm_client.classify_llm_error(exc)
        return {
            "ok": False,
            "provider": provider,
            "model": model,
            "latency_ms": latency_ms,
            "category": info["category"],
            "label": info["label"],
            "hint": info["hint"],
        }


@router.post(
    "/runs/retry-failed",
    status_code=status.HTTP_202_ACCEPTED,
    summary="Retry failed pipeline runs (deduplicated)",
    description=(
        "Finds failed runs for the current user (matching `run_ids` or newest `limit`), "
        "deduplicates by `(ticker, agent_id, sector_id)`, checks quota and LLM readiness, "
        "and launches fresh replacement runs."
    ),
)
async def retry_failed_runs(
    db: DB,
    user: CurrentUser,
    body: RetryFailedRunsRequest = Body(default_factory=RetryFailedRunsRequest),
) -> dict:
    clean_run_ids = [rid.strip() for rid in body.run_ids if rid and rid.strip()]

    q = (
        select(
            pipeline_runs.c.run_id,
            pipeline_runs.c.ticker,
            pipeline_runs.c.sector_id,
            pipeline_runs.c.agent_id,
            pipeline_runs.c.agent_name,
        )
        .where(pipeline_runs.c.status == "failed")
        .order_by(pipeline_runs.c.created_at.desc(), pipeline_runs.c.id.desc())
    )
    q = _apply_user_scope(q, pipeline_runs.c.user_email, user)
    if clean_run_ids:
        q = q.where(pipeline_runs.c.run_id.in_(clean_run_ids))
    else:
        q = q.limit(body.limit)

    rows = (await db.execute(q)).mappings().all()
    if not rows:
        return {"retried_count": 0, "skipped_count": 0, "runs": []}

    seen_keys: set[tuple[str, int | None, str]] = set()
    unique_rows: list[dict[str, Any]] = []
    skipped = 0

    for row in rows:
        ticker = _normalize_ticker(str(row["ticker"] or ""))
        sector_id = str(row["sector_id"] or "general")
        raw_agent_id = int(row["agent_id"]) if row["agent_id"] is not None else None
        dedup_key = (ticker, raw_agent_id, sector_id)
        if not ticker or dedup_key in seen_keys:
            skipped += 1
            continue
        if len(unique_rows) >= body.limit:
            skipped += 1
            continue
        seen_keys.add(dedup_key)
        unique_rows.append(
            {
                "previous_run_id": str(row["run_id"]),
                "ticker": ticker,
                "sector_id": sector_id,
                "agent_id": raw_agent_id,
                "agent_name": str(row["agent_name"] or ""),
            }
        )

    candidates: list[dict[str, Any]] = []
    for item in unique_rows:
        raw_agent_id = item["agent_id"]
        is_synthesis = (
            raw_agent_id is None
            and item["agent_name"].strip().lower() == "sector strategist"
            and _sector_constituents(item["sector_id"]) is not None
        )
        if is_synthesis:
            candidates.append(
                {
                    **item,
                    "agent_id": None,
                    "agent_name": "Sector Strategist",
                    "agent_identity": "",
                    "synthesis": True,
                }
            )
            continue

        if raw_agent_id is None:
            agent = await agent_repo.get_agent_for_run(db, None, user_email=user)
        else:
            agent = await agent_repo.get_agent(db, raw_agent_id, user_email=user)
        if agent is None:
            skipped += 1
            continue
        candidates.append(
            {
                **item,
                "agent_id": agent.id,
                "agent_name": agent.name,
                "agent_identity": agent.identity_layer,
                "synthesis": False,
            }
        )

    if not candidates:
        return {"retried_count": 0, "skipped_count": skipped, "runs": []}

    model_override = _resolve_model_override(body.model, allow_custom=bool(body.api_key))
    await _enforce_run_quota(db, user, additional=len(candidates))
    if not body.dry_run:
        await _ensure_llm_ready(
            api_key=body.api_key or "",
            base_url=body.base_url or "",
            model=model_override,
        )

    created: list[dict[str, Any]] = []
    for item in candidates:
        new_run_id = str(uuid4())
        await signal_repo.create_run(
            db,
            new_run_id,
            item["ticker"],
            item["sector_id"],
            agent_id=item["agent_id"],
            agent_name=item["agent_name"],
            user_email=user,
        )
        if body.dry_run:
            await runner.launch_dry_run(run_id=new_run_id, ticker=item["ticker"])
        else:
            await runner.launch_run(
                run_id=new_run_id,
                ticker=item["ticker"],
                sector_id=item["sector_id"],
                user_email=user,
                agent_id=item["agent_id"],
                agent_name=item["agent_name"],
                agent_identity=item["agent_identity"],
                max_fetch_retries=1,
                max_validation_retries=1,
                model_override=model_override,
                synthesis=bool(item["synthesis"]),
                llm_api_key=body.api_key or "",
                llm_base_url=body.base_url or "",
                llm_model=model_override,
            )
        created.append(
            {
                "run_id": new_run_id,
                "previous_run_id": item["previous_run_id"],
                "ticker": item["ticker"],
                "sector_id": item["sector_id"],
                "agent_id": item["agent_id"],
                "agent_name": item["agent_name"],
                "status": "pending",
            }
        )

    return {
        "retried_count": len(created),
        "skipped_count": skipped,
        "runs": created,
    }


# ── List ───────────────────────────────────────────────────────────

@router.get(
    "/runs",
    response_model=PaginatedResponse[RunSummary],
    summary="List pipeline runs",
    description=(
        "Paginated list of runs, newest first. "
        "Pass `?ticker=NVDA` to filter to one ticker."
    ),
)
async def list_runs(
    db: DB,
    user: CurrentUser,
    ticker: str | None = Query(default=None, description="Filter to a single ticker."),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> PaginatedResponse[RunSummary]:
    clean_ticker = (
        _canonicalize_pipeline_ticker(ticker)
        if ticker and ticker.strip()
        else None
    )
    items, total = await signal_repo.list_runs(
        db, ticker=clean_ticker, user_email=user, page=page, page_size=page_size
    )
    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        has_next=(page * page_size) < total,
    )


# ── Run detail (polling) ───────────────────────────────────────────

@router.get(
    "/runs/{run_id}",
    response_model=PipelineRunSchema,
    summary="Get run status",
    description=(
        "Returns the current state of a pipeline run. "
        "While `status == 'running'`, `current_node` updates after each node. "
        "Prefer the SSE stream for real-time UI updates."
    ),
)
async def get_run(run_id: str, db: DB, user: CurrentUser) -> PipelineRunSchema:
    run = await signal_repo.get_run_for_user(db, run_id, user_email=user)
    if run is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Run {run_id!r} not found.",
        )
    return run


# ── SSE stream ─────────────────────────────────────────────────────

@router.get(
    "/runs/{run_id}/stream",
    summary="Stream run progress (SSE)",
    description=(
        "Server-Sent Events stream for a pipeline run.  "
        "The stream closes after `pipeline_completed` or `pipeline_failed`.  "
        "A `heartbeat` event is sent every ~15 s to keep the HTTP connection alive."
    ),
)
async def stream_run(run_id: str, db: DB, user: CurrentUser) -> EventSourceResponse:
    # Validate the run exists before streaming
    run = await signal_repo.get_run_for_user(db, run_id, user_email=user)
    if run is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Run {run_id!r} not found.",
        )

    # Run already finished — emit a single terminal event and close
    if run.status in ("completed", "failed"):
        terminal_event = "pipeline_completed" if run.status == "completed" else "pipeline_failed"

        async def _finished_stream() -> AsyncGenerator:
            yield {
                "event": terminal_event,
                "data": json.dumps({"run_id": run_id, "status": run.status}),
            }

        return EventSourceResponse(_finished_stream())

    # Run is still live — consume from the in-memory queue
    q = runner.get_queue(run_id)
    if q is None:
        # Race condition: run may have finished between the first DB check and
        # queue lookup. Re-read once so clients still receive a terminal event.
        refreshed = await signal_repo.get_run_for_user(db, run_id, user_email=user)
        if refreshed is not None and refreshed.status in ("completed", "failed"):
            terminal_event = (
                "pipeline_completed"
                if refreshed.status == "completed"
                else "pipeline_failed"
            )

            async def _late_finished_stream() -> AsyncGenerator:
                payload: dict[str, Any] = {
                    "run_id": run_id,
                    "status": refreshed.status,
                }
                if refreshed.signal_card_id is not None:
                    payload["signal_card_id"] = refreshed.signal_card_id
                if refreshed.error:
                    payload["message"] = refreshed.error
                yield {"event": terminal_event, "data": json.dumps(payload)}

            return EventSourceResponse(_late_finished_stream())

        async def _empty_stream() -> AsyncGenerator:
            yield {
                "event": "heartbeat",
                "data": json.dumps({"run_id": run_id}),
            }

        return EventSourceResponse(_empty_stream())

    async def _live_stream() -> AsyncGenerator:
        try:
            while True:
                # 15-second timeout → emit heartbeat, then resume waiting
                try:
                    event = await asyncio.wait_for(q.get(), timeout=15.0)
                except asyncio.TimeoutError:
                    yield {
                        "event": "heartbeat",
                        "data": json.dumps({"run_id": run_id}),
                    }
                    continue

                # None sentinel means the pipeline thread is done
                if event is None:
                    break

                yield {"event": event.event, "data": event.model_dump_json()}
        except asyncio.CancelledError:
            # Client disconnected cleanly — let finally drop the queue.
            return
        finally:
            runner.drop_queue(run_id)

    return EventSourceResponse(_live_stream())


class BatchCreateRequest(BaseModel):
    tickers: list[str] = Field(default_factory=list)
    agent_ids: list[int] | None = None
    skip_if_recent_hours: int = Field(default=12, ge=0, le=168)
    cost_per_run: float | None = None
    api_key: str | None = None
    base_url: str | None = None
    model: str | None = None
    dry_run: bool = False


def _batch_view(record: dict) -> dict:
    from agents.llm_client import classify_llm_error

    items = record.get("items") or []

    def _count(status: str) -> int:
        return sum(1 for item in items if item.get("status") == status)

    running = _count("running")
    queued = _count("queued")
    done = _count("completed") if items else int(record.get("done_count") or 0)
    failed = _count("failed") if items else int(record.get("failed_count") or 0)
    skipped = _count("skipped") if items else int(record.get("skipped_count") or 0)

    terminal = done + failed
    reliability_pct = round((done / terminal) * 100, 1) if terminal > 0 else None

    failed_errors: list[Any] = [
        item.get("error") for item in items if item.get("status") == "failed"
    ]
    if not failed_errors and (record.get("failures") or []):
        failed_errors = [
            f.get("error")
            for f in (record.get("failures") or [])
            if isinstance(f, dict)
        ]
    if not failed_errors and failed > 0:
        failed_errors = [None]

    top_failure_label: str | None = None
    top_failure_hint: str | None = None
    if failed_errors:
        buckets: dict[str, dict[str, Any]] = {}
        for raw_error in failed_errors:
            info = classify_llm_error(raw_error)
            category = info["category"]
            if category not in buckets:
                buckets[category] = {
                    "category": category,
                    "label": info["label"],
                    "hint": info["hint"],
                    "count": 0,
                }
            buckets[category]["count"] += 1
        top_bucket = min(
            buckets.values(),
            key=lambda entry: (
                -entry["count"],
                entry["category"] == "other",
                entry["category"],
            ),
        )
        top_failure_label = str(top_bucket["label"])
        top_failure_hint = str(top_bucket["hint"])

    return {
        "id": record.get("id"),
        "status": record.get("status"),
        "stock_count": record.get("stock_count") or len(items),
        "running_count": running,
        "done_count": done,
        "failed_count": failed,
        "skipped_count": skipped,
        "queued_count": queued,
        "eta_seconds": record.get("eta_seconds"),
        "spend_usd": record.get("spend_usd"),
        "reliability_pct": reliability_pct,
        "top_failure_label": top_failure_label,
        "top_failure_hint": top_failure_hint,
        "preflight": record.get("preflight") or {},
        "digest": record.get("digest") or [],
        "failures": record.get("failures") or [],
        "items": [
            {
                "ticker": item.get("ticker"),
                "status": item.get("status"),
                "error": item.get("error"),
            }
            for item in items
        ],
    }


async def _execute_batch(batch_id: str, user: str, body: dict) -> None:
    """Start every queued stock. Model calls share the LLM pool. Does not apply the daily quota."""
    from app.db.engine import get_engine, run_write_tx
    from app.services import batches as batch_svc

    async with get_engine().begin() as conn:
        record = await batch_svc.get_batch(conn, batch_id)
        agents = await _resolve_fanout_agents(conn, body.get("agent_ids"), user)
    queued = [item for item in (record.get("items") or []) if item.get("status") == "queued"]

    async def cancelled() -> bool:
        async with get_engine().begin() as conn:
            return await batch_svc.cancel_requested(conn, batch_id)

    async def work(item: dict) -> None:
        ticker = str(item["ticker"])
        if await cancelled():
            await run_write_tx(
                lambda conn: batch_svc.mark_item(
                    conn, batch_id, ticker, status="cancelled", error="Cancelled before start"
                )
            )
            return
        try:
            sector_id = _infer_sector_id(ticker) or "general"
            dry_run = bool(body.get("dry_run"))
            model_override = str(body.get("model") or "")
            llm_api_key = str(body.get("api_key") or "")
            llm_base_url = str(body.get("base_url") or "")

            # Commit DB rows BEFORE launching worker threads so SQLite never
            # holds an uncommitted write lock while 12 parallel workers start.
            planned_runs: list[tuple[str, AgentRuntimeSchema]] = [
                (str(uuid4()), agent) for agent in agents
            ]

            async def _create_rows(conn: AsyncConnection) -> None:
                await batch_svc.mark_item(conn, batch_id, ticker, status="running")
                for run_id, agent in planned_runs:
                    await signal_repo.create_run(
                        conn,
                        run_id,
                        ticker,
                        sector_id,
                        agent_id=agent.id,
                        agent_name=agent.name,
                        user_email=user,
                    )

            await run_write_tx(_create_rows)

            for run_id, agent in planned_runs:
                if dry_run:
                    await runner.launch_dry_run(run_id=run_id, ticker=ticker)
                else:
                    await runner.launch_run(
                        run_id=run_id,
                        ticker=ticker,
                        sector_id=sector_id,
                        user_email=user,
                        agent_id=agent.id,
                        agent_name=agent.name,
                        agent_identity=agent.identity_layer,
                        max_fetch_retries=1,
                        max_validation_retries=1,
                        model_override=model_override,
                        llm_api_key=llm_api_key,
                        llm_base_url=llm_base_url,
                        llm_model=model_override,
                    )

            run_ids = [run_id for run_id, _ in planned_runs]
            horizons = await _horizons_after_runs(run_ids)

            async def _finalize_item(conn: AsyncConnection) -> None:
                item_status = "completed"
                item_error: str | None = None
                if run_ids:
                    status_sql = text(
                        "SELECT status, error FROM pipeline_runs WHERE run_id IN :ids ORDER BY id ASC"
                    ).bindparams(bindparam("ids", expanding=True))
                    rows = (await conn.execute(status_sql, {"ids": run_ids})).mappings().all()
                    if rows and all(str(row["status"] or "").lower() == "failed" for row in rows):
                        item_status = "failed"
                        first_err = next(
                            (
                                str(row["error"]).strip()
                                for row in rows
                                if row.get("error") and str(row["error"]).strip()
                            ),
                            "All analyst runs failed.",
                        )
                        item_error = first_err[:300]
                await batch_svc.mark_item(
                    conn,
                    batch_id,
                    ticker,
                    status=item_status,
                    error=item_error,
                    run_ids=run_ids,
                    horizons=horizons,
                )

            await run_write_tx(_finalize_item)
        except Exception as exc:
            await run_write_tx(
                lambda conn: batch_svc.mark_item(
                    conn, batch_id, ticker, status="failed", error=str(exc)[:300],
                )
            )

    await batch_svc.run_bounded(queued, work, limit=max(1, len(queued)), cancelled=cancelled)

    async def _finalize_batch(conn: AsyncConnection) -> None:
        latest = await batch_svc.get_batch(conn, batch_id)
        previous = await batch_svc.previous_stances(conn, user, batch_id)
        current = {
            item["ticker"]: item["horizons"]
            for item in latest.get("items") or []
            if item.get("horizons")
        }
        digest = batch_svc.stance_changes(previous, current)
        status_name = "cancelled" if await batch_svc.cancel_requested(conn, batch_id) else "completed"
        await batch_svc.refresh_counts(conn, batch_id, status=status_name, digest=digest)

    await run_write_tx(_finalize_batch)


async def _horizons_after_runs(run_ids: list[str]) -> dict:
    """Read S/M/L stances once the runs leave the queue. Empty when they are still going."""
    if not run_ids:
        return {}
    from app.db.engine import get_engine

    deadline = asyncio.get_event_loop().time() + 20 * 60
    status_sql = text(
        "SELECT status FROM pipeline_runs WHERE run_id IN :ids"
    ).bindparams(bindparam("ids", expanding=True))
    while True:
        async with get_engine().begin() as conn:
            rows = (await conn.execute(status_sql, {"ids": run_ids})).mappings().all()
        pending = [row for row in rows if row["status"] in {"pending", "running"}]
        if not pending or asyncio.get_event_loop().time() >= deadline:
            break
        await asyncio.sleep(5)
    card_sql = text(
        "SELECT raw_pipeline_state FROM signal_cards WHERE run_id = :run_id ORDER BY id DESC LIMIT 1"
    )
    async with get_engine().begin() as conn:
        for run_id in run_ids:
            raw = (await conn.execute(card_sql, {"run_id": run_id})).scalar()
            if isinstance(raw, str):
                try:
                    raw = json.loads(raw)
                except json.JSONDecodeError:
                    raw = None
            if isinstance(raw, dict) and raw.get("horizons"):
                return raw["horizons"]
    return {}


@router.post("/batches/preview", summary="Time and cost before a batch, without starting it")
async def preview_batch(body: BatchCreateRequest, user: CurrentUser) -> dict:
    del user
    analysts = len(body.agent_ids or []) or 4
    stocks = len(_deduplicate_pipeline_tickers(body.tickers))
    return batch_preflight(stocks, analysts, body.cost_per_run)


def batch_preflight(stocks: int, analysts: int, cost_per_run: float | None) -> dict:
    from app.services.batches import preflight

    return preflight(stocks, analysts, cost_per_run=cost_per_run)


@router.post("/batches", status_code=status.HTTP_202_ACCEPTED, summary="Scan many stocks on the server")
async def create_pipeline_batch(
    body: BatchCreateRequest,
    user: CurrentUser,
    background: BackgroundTasks,
) -> dict:
    """Start a batch. This path does not call the daily quota or the 60-run cap."""
    from app.db.engine import run_write_tx
    from app.services.batches import create_batch

    canonical_tickers = _deduplicate_pipeline_tickers(body.tickers)
    if not canonical_tickers:
        raise HTTPException(status_code=400, detail="Choose at least one stock.")
    model_override = _resolve_model_override(body.model, allow_custom=bool(body.api_key))
    if not body.dry_run:
        await _ensure_llm_ready(
            api_key=body.api_key or "",
            base_url=body.base_url or "",
            model=model_override,
        )
    record = await run_write_tx(
        lambda conn: create_batch(
            conn,
            user_email=user,
            tickers=canonical_tickers,
            agent_ids=body.agent_ids or [],
            skip_hours=body.skip_if_recent_hours,
            cost_per_run=body.cost_per_run,
        )
    )
    payload = body.model_dump()
    payload["tickers"] = canonical_tickers
    background.add_task(_execute_batch, record["id"], user, payload)
    return _batch_view(record)


@router.get("/batches/{batch_id}", summary="Batch progress, failures, spend and digest")
async def get_pipeline_batch(batch_id: str, user: CurrentUser) -> dict:
    from app.db.engine import get_engine
    from app.services.batches import get_batch

    del user
    async with get_engine().begin() as conn:
        record = await get_batch(conn, batch_id)
    if not record:
        raise HTTPException(status_code=404, detail="Batch not found.")
    return _batch_view(record)


@router.post("/batches/{batch_id}/cancel", summary="Stop stocks that have not started")
async def cancel_pipeline_batch(batch_id: str, user: CurrentUser) -> dict:
    from app.db.engine import run_write_tx
    from app.services.batches import get_batch, request_cancel

    del user

    async def _op(conn: AsyncConnection) -> dict:
        await request_cancel(conn, batch_id)
        return await get_batch(conn, batch_id)

    record = await run_write_tx(_op)
    if not record:
        raise HTTPException(status_code=404, detail="Batch not found.")
    return _batch_view(record)


@router.post("/batches/{batch_id}/retry", summary="Queue the failed stocks again")
async def retry_pipeline_batch(
    batch_id: str,
    user: CurrentUser,
    background: BackgroundTasks,
    body: BatchCreateRequest | None = None,
) -> dict:
    from app.db.engine import get_engine, run_write_tx
    from app.services.batches import get_batch, retry_failed

    async with get_engine().begin() as conn:
        existing = await get_batch(conn, batch_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Batch not found.")

    model_override = _resolve_model_override(
        body.model if body else None,
        allow_custom=bool(body and body.api_key),
    )
    if not (body and body.dry_run):
        await _ensure_llm_ready(
            api_key=(body.api_key if body else None) or "",
            base_url=(body.base_url if body else None) or "",
            model=model_override,
        )

    async def _requeue(conn: AsyncConnection) -> dict:
        await retry_failed(conn, batch_id)
        return await get_batch(conn, batch_id)

    record = await run_write_tx(_requeue)
    if not record:
        raise HTTPException(status_code=404, detail="Batch not found.")
    background.add_task(_execute_batch, batch_id, user, (body.model_dump() if body else {}))
    return _batch_view(record)
