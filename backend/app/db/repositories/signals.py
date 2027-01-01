"""
Signals repository — CRUD for signal_cards and pipeline_runs.

signal_cards is the Phase 1+ primary output (one structured JSON signal per
ticker per run).  pipeline_runs tracks live execution status for SSE streaming.

Operations:
    create_run(db, run_id, ticker, sector_id)           → int (run.id)
    update_run_status(db, run_id, ...)                  → None
    get_run(db, run_id)                                 → PipelineRunSchema | None
    list_runs(db, *, ticker, page, page_size)           → (items, total)

    create_signal_card(db, data)                        → int (card.id)
    get_signal_card(db, card_id)                        → SignalCardSchema | None
    get_latest_signal(db, ticker, agent_id)             → SignalCardSchema | None
    list_signal_cards(db, *, ticker, signal, signal_type, agent_id, page, page_size)
                                                        → (items, total)
"""

from __future__ import annotations

import json
import math
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from sqlalchemy import func, insert, select, update
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.tables import pipeline_runs, signal_cards
from app.schemas.analysis import (
    NumericalClaimSchema,
    SignalCardSchema,
    SignalSourceSchema,
    SupplyChainImpactSchema,
)
from app.schemas.pipeline import PipelineRunSchema, RunSummary


# ── Helpers ────────────────────────────────────────────────────────

_PADDED_HKEX_RE = re.compile(r"^(\d{4})\.HK$")


def _canonicalize_ticker(raw: Any) -> str:
    """Canonicalize ticker symbols via prediction_resolver (deferred to avoid circular import)."""
    from app.services.prediction_resolver import (
        _canonicalize_ticker as _resolve_canonical_ticker,
    )

    return _resolve_canonical_ticker(raw)


def _safe_http_url(raw: Any) -> str:
    """Sanitize URLs to strict http(s) via signal_extractor (deferred to avoid circular import)."""
    from app.pipeline.signal_extractor import (
        _safe_http_url as _sanitize_http_url,
    )

    return _sanitize_http_url(raw)


def _normalize_email(email: str | None) -> str:
    """Return canonical trimmed lowercase email address (empty string when blank)."""
    if not isinstance(email, str):
        return ""
    return email.strip().lower()


def _legacy_hkex_alias(symbol: str) -> str | None:
    """
    For a 4-digit leading-zero HKEX ticker (e.g. ``0700.HK``, ``0005.HK``),
    return its legacy unpadded alias (``700.HK``, ``5.HK``); otherwise None.
    """
    cleaned = str(symbol or "").strip().upper()
    match = _PADDED_HKEX_RE.match(cleaned)
    if not match:
        return None
    digits = match.group(1)
    if not digits.startswith("0"):
        return None
    stripped = digits.lstrip("0")
    if not stripped:
        return None
    return f"{stripped}.HK"


def _ticker_candidates(ticker: str) -> tuple[str, list[str]]:
    """Return canonical symbol and deduplicated ``[canonical, legacy_alias]`` lookup list."""
    canonical = _canonicalize_ticker(ticker)
    if not canonical:
        return "", []
    candidates = [canonical]
    legacy = _legacy_hkex_alias(canonical)
    if legacy and legacy not in candidates:
        candidates.append(legacy)
    return canonical, candidates


def _clamp_page(page: Any) -> int:
    """Clamp a 1-indexed page number to ``>= 1``, rejecting bool and non-finite inputs."""
    if page is None or isinstance(page, bool):
        return 1
    try:
        number = float(page)
    except (TypeError, ValueError, OverflowError):
        return 1
    if not math.isfinite(number):
        return 1
    return max(1, int(number))


def _clamp_page_size(
    page_size: Any,
    *,
    default: int = 20,
    max_size: int = 200,
) -> int:
    """Clamp a query page size into ``[1, max_size]``, rejecting bool and non-finite inputs."""
    if page_size is None or isinstance(page_size, bool):
        return default
    try:
        number = float(page_size)
    except (TypeError, ValueError, OverflowError):
        return default
    if not math.isfinite(number):
        return default
    return max(1, min(max_size, int(number)))


def _clamp_conviction(value: Any, *, default: int = 3) -> int:
    """Return a finite conviction integer clamped to ``[1, 5]``, rejecting bool/NaN/Inf."""
    if value is None or isinstance(value, bool):
        return default
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return default
    if not math.isfinite(number):
        return default
    return max(1, min(5, int(round(number))))


def _finite_confidence(value: Any) -> float:
    """Return a finite confidence float clamped to ``[0.0, 1.0]``, rejecting bool/NaN/Inf."""
    if value is None or isinstance(value, bool):
        return 0.0
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return 0.0
    if not math.isfinite(number):
        return 0.0
    clamped = max(0.0, min(1.0, number))
    return 0.0 if clamped == 0.0 else clamped


def _clamp_stale_minutes(value: Any, *, default: int = 1) -> int:
    """Clamp stale-run reaper cutoff minutes to ``>= 1``, rejecting bool/NaN/Inf."""
    if isinstance(value, bool):
        return default
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return default
    if not math.isfinite(number):
        return default
    return max(1, int(number))


def _nonneg_int(value: Any, *, default: int = 0) -> int:
    """Return a finite non-negative integer, rejecting bool/NaN/Inf."""
    if value is None or isinstance(value, bool):
        return default
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return default
    if not math.isfinite(number):
        return default
    parsed = int(number)
    return parsed if parsed >= 0 else default


def _normalize_ts(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, datetime):
        dt = value
    elif isinstance(value, str):
        raw = value.strip()
        if not raw:
            return ""
        candidate = raw.replace("Z", "+00:00")
        if "T" not in candidate and " " in candidate:
            candidate = candidate.replace(" ", "T", 1)
        try:
            dt = datetime.fromisoformat(candidate)
        except ValueError:
            return raw
    else:
        return str(value)

    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _sanitize_json_payload(value: Any) -> Any:
    """Recursively replace NaN/Inf floats with None so JSON/JSONB columns never fail."""
    if value is None or isinstance(value, (bool, int, str)):
        return value
    if isinstance(value, float):
        if not math.isfinite(value):
            return None
        return 0.0 if value == 0.0 else value
    if isinstance(value, dict):
        return {str(k): _sanitize_json_payload(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_sanitize_json_payload(item) for item in value]
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return value


def _coerce_mapping(value: Any) -> dict[str, Any]:
    if isinstance(value, dict):
        return _sanitize_json_payload(value)
    if isinstance(value, str) and value.strip():
        try:
            parsed = json.loads(value)
        except json.JSONDecodeError:
            return {}
        return _sanitize_json_payload(parsed) if isinstance(parsed, dict) else {}
    return {}


def _coerce_list(value: Any) -> list[Any]:
    if isinstance(value, list):
        return _sanitize_json_payload(value)
    if isinstance(value, str) and value.strip():
        try:
            parsed = json.loads(value)
        except json.JSONDecodeError:
            return []
        return _sanitize_json_payload(parsed) if isinstance(parsed, list) else []
    return []


def _sanitize_sources(sources: list[dict] | None) -> list[dict]:
    """Sanitize every cited source's ``url`` via ``_safe_http_url`` (write & read)."""
    items = _coerce_list(sources)
    sanitized: list[dict] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        copy = dict(item)
        copy["url"] = _safe_http_url(copy.get("url"))
        sanitized.append(copy)
    return sanitized


def _sanitize_articles(articles: list[Any] | None) -> list[Any]:
    """Sanitize ``link`` and ``url`` fields on dict articles from ``raw_pipeline_state``."""
    items = _coerce_list(articles)
    sanitized: list[Any] = []
    for item in items:
        if isinstance(item, dict):
            copy = dict(item)
            if "link" in copy:
                copy["link"] = _safe_http_url(copy.get("link"))
            if "url" in copy:
                copy["url"] = _safe_http_url(copy.get("url"))
            sanitized.append(copy)
        else:
            sanitized.append(item)
    return sanitized


def _row_to_signal_card(r: Any, *, include_rich_state: bool = True) -> SignalCardSchema:
    d = dict(r)
    raw_ticker = str(d.get("ticker") or "").strip().upper()
    d["ticker"] = _canonicalize_ticker(raw_ticker) or raw_ticker
    d["conviction"] = _clamp_conviction(d.get("conviction"))
    d["confidence"] = _finite_confidence(d.get("confidence"))
    d["one_line"] = str(d.get("one_line") or "")
    d["key_catalyst"] = str(d.get("key_catalyst") or "")
    d["key_risk"] = str(d.get("key_risk") or "")
    d["validation_score"] = str(d.get("validation_score") or "")
    d["created_at"] = _normalize_ts(d.get("created_at"))
    raw_state = _coerce_mapping(d.get("raw_pipeline_state"))
    if include_rich_state:
        d["analysis_text"] = str(raw_state.get("analysis_text") or "")
        d["news_summary"] = str(raw_state.get("news_summary") or "")
        d["data_sufficiency"] = str(raw_state.get("data_sufficiency") or "")
        d["sufficiency_reasoning"] = str(raw_state.get("sufficiency_reasoning") or "")
        raw_anomalies = raw_state.get("anomaly_alerts")
        d["anomaly_alerts"] = (
            [a for a in raw_anomalies if isinstance(a, dict)]
            if isinstance(raw_anomalies, list)
            else []
        )
        d["article_evidence"] = [
            article
            for article in _sanitize_articles(raw_state.get("articles"))
            if isinstance(article, dict)
        ]
        raw_prices = raw_state.get("prices")
        d["price_snapshot"] = (
            [p for p in raw_prices if isinstance(p, dict)]
            if isinstance(raw_prices, list)
            else []
        )
        raw_technicals = raw_state.get("technicals")
        d["technical_snapshot"] = (
            [t for t in raw_technicals if isinstance(t, dict)]
            if isinstance(raw_technicals, list)
            else []
        )
        raw_reasoning = raw_state.get("reasoning_scores")
        d["reasoning_scores"] = raw_reasoning if isinstance(raw_reasoning, dict) else {}
        raw_conf_breakdown = raw_state.get("confidence_breakdown")
        d["confidence_breakdown"] = (
            raw_conf_breakdown if isinstance(raw_conf_breakdown, dict) else {}
        )
        raw_rag = raw_state.get("rag_metadata")
        d["rag_metadata"] = raw_rag if isinstance(raw_rag, dict) else {}
    # Legacy rows lack this flag → default True (treat their conviction as stated).
    d["conviction_stated"] = bool(raw_state.get("conviction_stated", True))
    horizons = raw_state.get("horizons")
    d["horizons"] = horizons if isinstance(horizons, dict) else {}
    # Lightweight LLM token & model accounting is required on list payloads (e.g. /spend).
    d["llm_prompt_tokens"] = _nonneg_int(raw_state.get("total_llm_prompt_tokens"))
    d["llm_completion_tokens"] = _nonneg_int(raw_state.get("total_llm_completion_tokens"))
    d["llm_model"] = str(raw_state.get("llm_model") or "")

    # Deserialize JSONB → typed sub-schemas (sanitizing source URLs on read)
    d["numerical_claims"] = [
        NumericalClaimSchema.model_validate(c)
        for c in _coerce_list(d.get("numerical_claims"))
        if isinstance(c, dict)
    ]
    d["sources"] = [
        SignalSourceSchema.model_validate(s)
        for s in _sanitize_sources(d.get("sources"))
    ]
    d["supply_chain_impact"] = [
        SupplyChainImpactSchema.model_validate(i)
        for i in _coerce_list(d.get("supply_chain_impact"))
        if isinstance(i, dict)
    ]

    # Exclude internal-only JSONB blobs from the API response
    d.pop("sector_context", None)
    d.pop("raw_pipeline_state", None)

    return SignalCardSchema.model_validate(d)


def _row_to_run(r: Any) -> PipelineRunSchema:
    d = dict(r)
    raw_ticker = str(d.get("ticker") or "").strip().upper()
    d["ticker"] = _canonicalize_ticker(raw_ticker) or raw_ticker
    d["created_at"] = _normalize_ts(d.get("created_at"))
    d["started_at"] = _normalize_ts(d.get("started_at")) or None
    d["finished_at"] = _normalize_ts(d.get("finished_at")) or None
    d["node_executions"] = _coerce_list(d.get("node_executions"))
    return PipelineRunSchema.model_validate(d)


# ══════════════════════════════════════════════════════════════════
# pipeline_runs — live execution tracking
# ══════════════════════════════════════════════════════════════════

async def create_run(
    db: AsyncConnection,
    run_id: str,
    ticker: str,
    sector_id: str,
    agent_id: int | None = None,
    agent_name: str | None = None,
    user_email: str | None = None,
) -> int:
    """Insert a new pipeline_runs row.  Returns the integer PK."""
    canonical_ticker = _canonicalize_ticker(ticker) or str(ticker or "").strip().upper()
    norm_email = _normalize_email(user_email) or None
    result = await db.execute(
        insert(pipeline_runs)
        .values(
            run_id=run_id,
            ticker=canonical_ticker,
            sector_id=sector_id,
            agent_id=agent_id,
            agent_name=agent_name,
            status="pending",
            user_email=norm_email,
            created_at=datetime.now(timezone.utc),
        )
        .returning(pipeline_runs.c.id)
    )
    return result.scalar_one()


async def update_run_status(
    db: AsyncConnection,
    run_id: str,
    *,
    status: Literal["pending", "running", "completed", "failed"],
    current_node: str | None = None,
    error: str | None = None,
    signal_card_id: int | None = None,
    node_executions: list[dict] | None = None,
    started_at: datetime | None = None,
    finished_at: datetime | None = None,
    llm_prompt_tokens: int | None = None,
    llm_completion_tokens: int | None = None,
    llm_model: str | None = None,
) -> None:
    """
    Update a pipeline run's status and optional metadata fields.

    Called by the pipeline orchestrator after each node completes,
    and once more when the full run finishes or fails.
    """
    values: dict[str, Any] = {"status": status}
    if current_node is not None:
        values["current_node"] = current_node
    if error is not None:
        values["error"] = error
    if signal_card_id is not None:
        values["signal_card_id"] = signal_card_id
    if node_executions is not None:
        values["node_executions"] = _sanitize_json_payload(node_executions)
    if started_at is not None:
        values["started_at"] = started_at
    if finished_at is not None:
        values["finished_at"] = finished_at
    if llm_prompt_tokens is not None:
        values["llm_prompt_tokens"] = llm_prompt_tokens
    if llm_completion_tokens is not None:
        values["llm_completion_tokens"] = llm_completion_tokens
    if llm_model:
        values["llm_model"] = llm_model

    stmt = update(pipeline_runs).where(pipeline_runs.c.run_id == run_id)
    if status in ("pending", "running"):
        stmt = stmt.where(pipeline_runs.c.status.notin_(["completed", "failed"]))

    await db.execute(stmt.values(**values))


async def get_run(db: AsyncConnection, run_id: str) -> PipelineRunSchema | None:
    """Fetch a single pipeline run by its UUID string."""
    row = (
        await db.execute(
            select(pipeline_runs).where(pipeline_runs.c.run_id == run_id)
        )
    ).mappings().first()

    return _row_to_run(row) if row else None


async def get_run_for_user(
    db: AsyncConnection,
    run_id: str,
    user_email: str | None = None,
) -> PipelineRunSchema | None:
    """Fetch one run, scoped to the requesting user when available."""
    q = select(pipeline_runs).where(pipeline_runs.c.run_id == run_id)
    norm_email = _normalize_email(user_email)
    if norm_email:
        q = q.where(
            (func.lower(func.trim(pipeline_runs.c.user_email)) == norm_email)
            | (pipeline_runs.c.user_email.is_(None))
        )
    row = (await db.execute(q)).mappings().first()
    return _row_to_run(row) if row else None


async def list_runs(
    db: AsyncConnection,
    *,
    ticker: str | None = None,
    user_email: str | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[RunSummary], int]:
    """Paginated list of pipeline runs, scoped to the requesting user."""
    safe_page = _clamp_page(page)
    safe_page_size = _clamp_page_size(page_size, default=20, max_size=200)

    q = select(
        pipeline_runs.c.run_id,
        pipeline_runs.c.ticker,
        pipeline_runs.c.sector_id,
        pipeline_runs.c.agent_id,
        pipeline_runs.c.agent_name,
        pipeline_runs.c.status,
        pipeline_runs.c.created_at,
        pipeline_runs.c.started_at,
        pipeline_runs.c.finished_at,
        pipeline_runs.c.current_node,
        pipeline_runs.c.error,
        pipeline_runs.c.signal_card_id,
        pipeline_runs.c.llm_prompt_tokens,
        pipeline_runs.c.llm_completion_tokens,
        pipeline_runs.c.llm_model,
    ).order_by(pipeline_runs.c.created_at.desc(), pipeline_runs.c.id.desc())

    count_q = select(func.count()).select_from(pipeline_runs)

    # Scope to the user.  Legacy rows (user_email IS NULL) are shared.
    norm_email = _normalize_email(user_email)
    if norm_email:
        user_filter = (
            (func.lower(func.trim(pipeline_runs.c.user_email)) == norm_email)
            | (pipeline_runs.c.user_email.is_(None))
        )
        q = q.where(user_filter)
        count_q = count_q.where(user_filter)

    if ticker:
        _, candidates = _ticker_candidates(ticker)
        if candidates:
            ticker_filter = func.upper(func.trim(pipeline_runs.c.ticker)).in_(candidates)
            q = q.where(ticker_filter)
            count_q = count_q.where(ticker_filter)

    total: int = (await db.execute(count_q)).scalar_one()
    rows = (
        await db.execute(
            q.limit(safe_page_size).offset((safe_page - 1) * safe_page_size)
        )
    ).mappings().all()

    items = []
    for r in rows:
        d = dict(r)
        raw_ticker = str(d.get("ticker") or "").strip().upper()
        d["ticker"] = _canonicalize_ticker(raw_ticker) or raw_ticker
        if d.get("error") and d.get("status") != "completed":
            d["status"] = "failed"
        d["created_at"] = _normalize_ts(d.get("created_at"))
        d["started_at"] = _normalize_ts(d.get("started_at")) or None
        d["finished_at"] = _normalize_ts(d.get("finished_at")) or None
        items.append(RunSummary.model_validate(d))

    return items, total


async def count_active_runs(
    db: AsyncConnection,
    *,
    user_email: str | None = None,
) -> int:
    """
    Number of runs currently pending or running for a user.

    Used to enforce a per-user concurrency cap on the trigger endpoints so a
    single client cannot flood the thread pool with hundreds of queued runs.
    """
    count_q = (
        select(func.count())
        .select_from(pipeline_runs)
        .where(pipeline_runs.c.status.in_(("pending", "running")))
    )
    norm_email = _normalize_email(user_email)
    if norm_email:
        count_q = count_q.where(
            func.lower(func.trim(pipeline_runs.c.user_email)) == norm_email
        )
    return int((await db.execute(count_q)).scalar_one())


async def count_runs_since(
    db: AsyncConnection,
    *,
    user_email: str,
    since: datetime,
) -> int:
    """
    Number of runs a user has started since a given UTC instant.

    Backs the per-user daily free-analysis quota (which resets at 00:00 UTC).
    """
    norm_email = _normalize_email(user_email)
    if not norm_email:
        return 0
    count_q = (
        select(func.count())
        .select_from(pipeline_runs)
        .where(func.lower(func.trim(pipeline_runs.c.user_email)) == norm_email)
        .where(pipeline_runs.c.created_at >= since)
    )
    return int((await db.execute(count_q)).scalar_one())


async def fail_stale_runs(
    db: AsyncConnection,
    *,
    older_than_minutes: int | None = None,
    reason: str = "Run was interrupted (server restart) and did not finish.",
) -> int:
    """
    Mark pending/running runs as failed so they can't appear "stuck" forever.

    The pipeline executes in an in-process thread pool, so any run still marked
    pending/running after a restart is an orphan that can never complete. Two
    modes:

      * ``older_than_minutes=None`` — fail ALL in-flight runs. Used once at
        startup to reconcile orphans left by the previous process.
      * ``older_than_minutes=N``    — fail only runs created more than N minutes
        ago (clamped to ``>= 1`` minute so non-positive or invalid values can
        never fail brand-new healthy runs). Used by the periodic reaper to clear
        genuine zombies without touching healthy, recently-started runs.

    Returns the number of runs updated.
    """
    now = datetime.now(timezone.utc)
    stmt = update(pipeline_runs).where(
        pipeline_runs.c.status.in_(("pending", "running"))
    )
    if older_than_minutes is not None:
        safe_minutes = _clamp_stale_minutes(older_than_minutes, default=1)
        cutoff = now - timedelta(minutes=safe_minutes)
        stmt = stmt.where(pipeline_runs.c.created_at <= cutoff)
    result = await db.execute(
        stmt.values(status="failed", error=reason, finished_at=now)
    )
    return int(result.rowcount or 0)


# ══════════════════════════════════════════════════════════════════
# signal_cards — Phase 1+ primary output
# ══════════════════════════════════════════════════════════════════

async def create_signal_card(
    db: AsyncConnection,
    *,
    ticker: str,
    run_id: str | None = None,
    agent_id: int | None = None,
    signal: Literal["BULLISH", "BEARISH", "NEUTRAL"],
    conviction: int,
    one_line: str,
    key_catalyst: str = "",
    key_risk: str = "",
    confidence: float = 0.0,
    signal_type: str | None = None,
    validation_score: str = "",
    numerical_claims: list[dict] | None = None,
    sources: list[dict] | None = None,
    supply_chain_impact: list[dict] | None = None,
    sector_context: dict | None = None,
    raw_pipeline_state: dict | None = None,
    user_email: str | None = None,
    status: str = "active",
) -> int:
    """
    Insert a signal card row.  Returns the new card's integer PK.

    Called by the pipeline save node after a successful analysis run.
    """
    canonical_ticker = _canonicalize_ticker(ticker) or str(ticker or "").strip().upper()
    norm_email = _normalize_email(user_email) or None
    safe_conviction = _clamp_conviction(conviction)
    safe_confidence = _finite_confidence(confidence)
    safe_sources = _sanitize_sources(sources)

    result = await db.execute(
        insert(signal_cards)
        .values(
            ticker=canonical_ticker,
            run_id=run_id,
            agent_id=agent_id,
            signal=signal,
            conviction=safe_conviction,
            one_line=one_line,
            key_catalyst=key_catalyst,
            key_risk=key_risk,
            confidence=safe_confidence,
            signal_type=signal_type,
            validation_score=validation_score,
            numerical_claims=_sanitize_json_payload(numerical_claims or []),
            sources=_sanitize_json_payload(safe_sources),
            supply_chain_impact=_sanitize_json_payload(supply_chain_impact or []),
            sector_context=_sanitize_json_payload(sector_context) if sector_context is not None else None,
            raw_pipeline_state=(
                _sanitize_json_payload(raw_pipeline_state)
                if raw_pipeline_state is not None
                else None
            ),
            user_email=norm_email,
            status=status,
            created_at=datetime.now(timezone.utc),
        )
        .returning(signal_cards.c.id)
    )
    return result.scalar_one()


async def get_signal_card(
    db: AsyncConnection,
    card_id: int,
    user_email: str | None = None,
) -> SignalCardSchema | None:
    """
    Fetch a single signal card by PK.

    When user_email is provided the row must belong to that user OR be a
    legacy row (user_email IS NULL).  Returns None if the card exists but
    belongs to a different user — the router translates this to a 404.
    """
    q = select(signal_cards).where(signal_cards.c.id == card_id)
    norm_email = _normalize_email(user_email)
    if norm_email:
        q = q.where(
            (func.lower(func.trim(signal_cards.c.user_email)) == norm_email)
            | (signal_cards.c.user_email.is_(None))
        )
    row = (await db.execute(q)).mappings().first()
    return _row_to_signal_card(row) if row else None


async def get_latest_signal(
    db: AsyncConnection,
    ticker: str,
    agent_id: int | None = None,
    user_email: str | None = None,
) -> SignalCardSchema | None:
    """
    Return the most recent signal card for a ticker (optionally for a specific agent).

    Scoped to user_email when provided; legacy rows (NULL) are always visible.
    Matches both canonical and legacy unpadded HKEX aliases seamlessly.
    """
    canonical, candidates = _ticker_candidates(ticker)
    if not canonical:
        return None
    q = (
        select(signal_cards)
        .where(func.upper(func.trim(signal_cards.c.ticker)).in_(candidates))
        .order_by(signal_cards.c.created_at.desc(), signal_cards.c.id.desc())
        .limit(1)
    )
    if agent_id is not None:
        q = q.where(signal_cards.c.agent_id == agent_id)
    norm_email = _normalize_email(user_email)
    if norm_email:
        q = q.where(
            (func.lower(func.trim(signal_cards.c.user_email)) == norm_email)
            | (signal_cards.c.user_email.is_(None))
        )

    row = (await db.execute(q)).mappings().first()
    return _row_to_signal_card(row) if row else None


async def list_signal_cards(
    db: AsyncConnection,
    *,
    ticker: str | None = None,
    signal: str | None = None,
    signal_type: str | None = None,
    agent_id: int | None = None,
    market: str | None = None,
    user_email: str | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[SignalCardSchema], int]:
    """
    Paginated list of signal cards with optional filters.

    Supports the Morning Brief filters (Phase 2 — User Insight Explorer):
        ticker      → "show me all signals for NVDA"
        signal      → "show me only BULLISH signals"
        signal_type → "show me only FUNDAMENTAL_SHIFT signals"
        agent_id    → "show me signals from the Supply Chain Analyst agent"
        market      → "show me only HK (or US) tickers" (hk = '*.HK' suffix)
    """
    safe_page = _clamp_page(page)
    safe_page_size = _clamp_page_size(page_size, default=20, max_size=200)

    # Select raw_pipeline_state solely to extract lightweight horizons,
    # conviction_stated, and LLM token/model accounting; heavy blobs remain
    # omitted on list payloads.
    list_cols = [
        signal_cards.c.id,
        signal_cards.c.ticker,
        signal_cards.c.run_id,
        signal_cards.c.agent_id,
        signal_cards.c.signal,
        signal_cards.c.conviction,
        signal_cards.c.one_line,
        signal_cards.c.key_catalyst,
        signal_cards.c.key_risk,
        signal_cards.c.confidence,
        signal_cards.c.signal_type,
        signal_cards.c.validation_score,
        signal_cards.c.numerical_claims,
        signal_cards.c.sources,
        signal_cards.c.supply_chain_impact,
        signal_cards.c.raw_pipeline_state,
        signal_cards.c.created_at,
        signal_cards.c.status,
    ]

    q = select(*list_cols).order_by(
        signal_cards.c.created_at.desc(), signal_cards.c.id.desc()
    )
    count_q = select(func.count()).select_from(signal_cards)

    # Scope to the requesting user; legacy rows (user_email IS NULL) are shared.
    norm_email = _normalize_email(user_email)
    if norm_email:
        user_filter = (
            (func.lower(func.trim(signal_cards.c.user_email)) == norm_email)
            | (signal_cards.c.user_email.is_(None))
        )
        q = q.where(user_filter)
        count_q = count_q.where(user_filter)

    if ticker:
        _, candidates = _ticker_candidates(ticker)
        if candidates:
            ticker_filter = func.upper(func.trim(signal_cards.c.ticker)).in_(candidates)
            q = q.where(ticker_filter)
            count_q = count_q.where(ticker_filter)
    if signal and signal.strip():
        sig_norm = signal.strip().upper()
        q = q.where(signal_cards.c.signal == sig_norm)
        count_q = count_q.where(signal_cards.c.signal == sig_norm)
    if signal_type and signal_type.strip():
        st_norm = signal_type.strip().upper()
        q = q.where(signal_cards.c.signal_type == st_norm)
        count_q = count_q.where(signal_cards.c.signal_type == st_norm)
    if agent_id is not None:
        q = q.where(signal_cards.c.agent_id == agent_id)
        count_q = count_q.where(signal_cards.c.agent_id == agent_id)
    if market:
        m = market.strip().lower()
        if m == "hk":
            hk_filter = func.upper(func.trim(signal_cards.c.ticker)).like("%.HK")
            q = q.where(hk_filter)
            count_q = count_q.where(hk_filter)
        elif m == "us":
            us_filter = func.upper(func.trim(signal_cards.c.ticker)).notlike("%.HK")
            q = q.where(us_filter)
            count_q = count_q.where(us_filter)

    total: int = (await db.execute(count_q)).scalar_one()
    rows = (
        await db.execute(
            q.limit(safe_page_size).offset((safe_page - 1) * safe_page_size)
        )
    ).mappings().all()

    return [_row_to_signal_card(r, include_rich_state=False) for r in rows], total
