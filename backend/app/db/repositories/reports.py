"""
Reports repository — async equivalents of all operations in database/reports_db.py.

This is the ONLY place in the backend that touches the `reports` table.
All callers use this module; no raw SQL outside of db/.

Operations:
    list_reports(db, *, sector_id, page, page_size)  → (items, total)
    get_report(db, report_id)                         → ReportDetail | None
    create_report_from_state(db, state)               → int (report_id)
"""

from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, insert, select
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.tables import predictions, reports
from app.schemas.reports import PredictionSchema, ReportDetail, ReportSummary

# Columns returned for list views — excludes large JSONB blobs
_LIST_COLS = [
    reports.c.id,
    reports.c.sector_id,
    reports.c.sector_name,
    reports.c.created_at,
    reports.c.confidence_score,
    reports.c.validation_status,
    reports.c.data_sufficiency,
    reports.c.news_used,
    reports.c.status,
]


def _canonicalize_ticker(raw: Any) -> str:
    """Canonicalize ticker symbols via prediction_resolver (deferred to avoid circular import)."""
    from app.services.prediction_resolver import (
        _canonicalize_ticker as _resolve_canonical_ticker,
    )

    return _resolve_canonical_ticker(raw)


def _safe_http_url(raw: Any) -> str:
    """Sanitize URLs via signal_extractor (deferred to avoid circular import)."""
    from app.pipeline.signal_extractor import (
        _safe_http_url as _sanitize_http_url,
    )

    return _sanitize_http_url(raw)


def _normalize_email(email: str | None) -> str:
    """Return canonical trimmed lowercase email address (empty string when blank)."""
    if not isinstance(email, str):
        return ""
    return email.strip().lower()


def _clamp_page(page: Any) -> int:
    """Clamp pagination page index to >= 1, rejecting bool and non-numeric values."""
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
    page_size: Any, *, default: int = 20, max_size: int = 200
) -> int:
    """Clamp pagination page_size into [1, max_size], rejecting bool and non-numeric values."""
    if page_size is None or isinstance(page_size, bool):
        return default
    try:
        number = float(page_size)
    except (TypeError, ValueError, OverflowError):
        return default
    if not math.isfinite(number):
        return default
    return max(1, min(max_size, int(number)))


def _finite_float(value: Any) -> float | None:
    """Return a finite float for real numeric values, rejecting bool/NaN/Inf/invalid."""
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    if not math.isfinite(number):
        return None
    return 0.0 if number == 0.0 else number


def _positive_float(value: Any) -> float | None:
    """Return a finite strictly positive float (> 0), else None."""
    number = _finite_float(value)
    if number is None or number <= 0:
        return None
    return number


def _sanitize_snapshot_urls(items: Any) -> list[Any]:
    """Copy snapshot dict entries and sanitize any 'link'/'url' keys via _safe_http_url."""
    if not isinstance(items, list):
        return []
    sanitized: list[Any] = []
    for item in items:
        if isinstance(item, dict):
            cleaned = dict(item)
            for key in ("link", "url"):
                if key in cleaned:
                    cleaned[key] = _safe_http_url(cleaned.get(key))
            sanitized.append(cleaned)
        else:
            sanitized.append(item)
    return sanitized


def _normalize_ts(value: Any) -> str:
    """Convert a datetime or string timestamp to an ISO string."""
    if value is None:
        return ""
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return str(value)


def _coerce_jsonb(value: Any, default: Any) -> Any:
    """
    asyncpg returns JSONB as Python dicts/lists natively.
    Legacy rows (migrated from SQLite) may still have TEXT — parse those.
    """
    fallback = (
        list(default)
        if isinstance(default, list)
        else (dict(default) if isinstance(default, dict) else default)
    )
    if value is None:
        return fallback
    parsed = value
    if isinstance(value, str):
        stripped = value.strip()
        if not stripped:
            return fallback
        try:
            parsed = json.loads(stripped)
        except (json.JSONDecodeError, ValueError, TypeError):
            return fallback
    if parsed is None:
        return fallback
    if isinstance(default, list) and not isinstance(parsed, list):
        return fallback
    if isinstance(default, dict) and not isinstance(parsed, dict):
        return fallback
    return parsed


# ── List ───────────────────────────────────────────────────────────

async def list_reports(
    db: AsyncConnection,
    *,
    sector_id: str | None = None,
    market: str | None = None,
    user_email: str | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[ReportSummary], int]:
    """
    Paginated list of reports for the Reports page.
    Returns only lightweight columns — no snapshot blobs.
    Scoped to the requesting user; legacy rows (user_email IS NULL) are shared.

    `market` ('us' | 'hk') keeps a Hong Kong session free of US reports and
    vice-versa. HK sectors are prefixed 'hk_'; everything else counts as US
    (so legacy, non-prefixed sector ids stay visible in the US view).
    """
    safe_page = _clamp_page(page)
    safe_page_size = _clamp_page_size(page_size, default=20, max_size=200)

    base = select(*_LIST_COLS).order_by(reports.c.created_at.desc())
    count_q = select(func.count()).select_from(reports)

    norm_email = _normalize_email(user_email)
    if norm_email:
        user_filter = (
            (func.lower(func.trim(reports.c.user_email)) == norm_email)
            | (reports.c.user_email.is_(None))
        )
        base = base.where(user_filter)
        count_q = count_q.where(user_filter)

    norm_sector = sector_id.strip().lower() if isinstance(sector_id, str) else ""
    if norm_sector:
        sector_filter = func.lower(func.trim(reports.c.sector_id)) == norm_sector
        base = base.where(sector_filter)
        count_q = count_q.where(sector_filter)

    if isinstance(market, str):
        m = market.strip().lower()
        if m == "hk":
            hk_filter = func.lower(func.trim(reports.c.sector_id)).like("hk_%")
            base = base.where(hk_filter)
            count_q = count_q.where(hk_filter)
        elif m == "us":
            us_filter = func.lower(func.trim(reports.c.sector_id)).notlike("hk_%")
            base = base.where(us_filter)
            count_q = count_q.where(us_filter)

    total: int = (await db.execute(count_q)).scalar_one()
    rows = (
        await db.execute(
            base.limit(safe_page_size).offset((safe_page - 1) * safe_page_size)
        )
    ).mappings().all()

    items = []
    for r in rows:
        d = dict(r)
        d["created_at"] = _normalize_ts(d.get("created_at"))
        d["confidence_score"] = _finite_float(d.get("confidence_score"))
        items.append(ReportSummary.model_validate(d))

    return items, total


# ── Detail ─────────────────────────────────────────────────────────

async def get_report(
    db: AsyncConnection,
    report_id: int,
    user_email: str | None = None,
) -> ReportDetail | None:
    """
    Full report detail including deserialized snapshot columns and predictions.
    Used by GET /api/reports/{id}.
    When user_email is provided the row must belong to that user or be legacy.
    """
    q = select(reports).where(reports.c.id == report_id)
    norm_email = _normalize_email(user_email)
    if norm_email:
        q = q.where(
            (func.lower(func.trim(reports.c.user_email)) == norm_email)
            | (reports.c.user_email.is_(None))
        )
    row = (await db.execute(q)).mappings().first()

    if row is None:
        return None

    data = dict(row)
    data["created_at"] = _normalize_ts(data.get("created_at"))
    data["confidence_score"] = _finite_float(data.get("confidence_score"))

    # Normalize JSONB / legacy TEXT snapshot columns
    for col in ("prices_snapshot", "technicals_snapshot", "news_snapshot", "filings_snapshot"):
        coerced = _coerce_jsonb(data.get(col), [])
        data[col] = [item for item in coerced if isinstance(item, dict)]
    data["news_snapshot"] = _sanitize_snapshot_urls(data["news_snapshot"])
    data["filings_snapshot"] = _sanitize_snapshot_urls(data["filings_snapshot"])
    data["timing_snapshot"] = _coerce_jsonb(data.get("timing_snapshot"), {})

    # Fetch associated predictions
    pred_rows = (
        await db.execute(
            select(predictions)
            .where(predictions.c.report_id == report_id)
            .order_by(predictions.c.ticker)
        )
    ).mappings().all()

    parsed_predictions: list[PredictionSchema] = []
    for r in pred_rows:
        pred_dict = dict(r)
        raw_ticker = pred_dict.get("ticker")
        if raw_ticker:
            canonical_ticker = _canonicalize_ticker(raw_ticker)
            if canonical_ticker:
                pred_dict["ticker"] = canonical_ticker
        checked_at_str = _normalize_ts(pred_dict.get("checked_at")).strip()
        pred_dict["checked_at"] = checked_at_str or None
        parsed_predictions.append(PredictionSchema.model_validate(pred_dict))
    data["predictions"] = parsed_predictions

    return ReportDetail.model_validate(data)


# ── Create ─────────────────────────────────────────────────────────

async def create_report_from_state(
    db: AsyncConnection,
    state: Any,
    user_email: str | None = None,
) -> int:
    """
    Async equivalent of reports_db.save_report_from_state().

    Inserts a report row + prediction rows from a completed PipelineState.
    Returns the new report ID.

    NOTE: In Phase 1, the pipeline primarily produces signal_cards.
    This function is kept for backward compatibility and the legacy sector
    analysis flow.  Use signals.create_signal_card() for the new output path.
    """
    now = datetime.now(timezone.utc)
    norm_email = _normalize_email(user_email) or None

    articles = getattr(state, "articles", None) or []
    news_dicts = [
        {
            "title": getattr(a, "title", ""),
            "source": getattr(a, "source", ""),
            "link": _safe_http_url(getattr(a, "link", "")),
            "published": getattr(a, "published", ""),
            "summary": getattr(a, "raw_summary", ""),
            "condensed_summary": getattr(a, "condensed_summary", ""),
            "relevance": getattr(a, "relevance_tag", ""),
            "used_in_analysis": getattr(a, "used_in_analysis", False),
        }
        for a in articles
    ]

    sanitized_filings = _sanitize_snapshot_urls(getattr(state, "filings", None) or [])
    clean_confidence = _finite_float(getattr(state, "confidence_score", None))

    timing = {
        "total_seconds": state.total_duration_seconds,
        "steps": [
            {"name": n.node_name, "seconds": n.duration_seconds}
            for n in state.node_executions
        ],
    }

    result = await db.execute(
        insert(reports)
        .values(
            sector_id=state.sector_id,
            sector_name=state.sector_name,
            created_at=now,
            analysis=state.analysis_text,
            validation=state.validation_text,
            confidence_score=clean_confidence,
            prices_snapshot=state.prices,
            technicals_snapshot=state.technicals,
            news_snapshot=news_dicts,
            filings_snapshot=sanitized_filings,
            timing_snapshot=timing,
            news_used=len(articles),
            pipeline_state=state.to_dict(),
            news_summary=state.news_summary,
            data_sufficiency=state.data_sufficiency,
            validation_status=state.validation_status,
            user_email=norm_email,
        )
        .returning(reports.c.id)
    )
    report_id: int = result.scalar_one()

    ai_pred_map: dict[str, dict[str, Any]] = {}
    for item in getattr(state, "ai_predictions", None) or []:
        if not isinstance(item, dict):
            continue
        ai_ticker = _canonicalize_ticker(item.get("ticker"))
        if ai_ticker:
            ai_pred_map[ai_ticker] = item

    for p in getattr(state, "prices", None) or []:
        if not isinstance(p, dict) or p.get("error"):
            continue
        ticker = _canonicalize_ticker(p.get("ticker"))
        if not ticker:
            continue
        clean_price = _positive_float(p.get("price"))
        if clean_price is None:
            continue
        ai = ai_pred_map.get(ticker, {})
        raw_dir = ai.get("direction")
        ai_direction = (
            raw_dir.strip().upper() or None
            if isinstance(raw_dir, str)
            else None
        )
        await db.execute(
            insert(predictions).values(
                report_id=report_id,
                ticker=ticker,
                price_at_report=clean_price,
                change_1w_at_report=_finite_float(p.get("change_1w_pct")),
                ai_direction=ai_direction,
                ai_predicted_change=ai.get("predicted_change"),
                ai_reasoning=ai.get("reasoning"),
                ai_risk=ai.get("key_risk"),
                user_email=norm_email,
            )
        )

    return report_id
