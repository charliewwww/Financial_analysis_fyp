"""
Ticker research dossiers repository — persistence for Stage-2 institutional reports.

Operations:
    create_dossier(db, values)                      → int (new dossier id)
    get_latest_dossier(db, ticker, user_email=None) → TickerDossierResponse | None
"""

from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import insert, select
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.tables import ticker_dossiers
from app.pipeline.signal_extractor import _safe_http_url
from app.schemas.analysis import (
    DossierAuditClaim,
    DossierEvidenceMathDimension,
    DossierOutcomeReceipt,
    DossierScenario,
    DossierSection,
    SignalSourceSchema,
    TickerDossierResponse,
)
from app.services.prediction_resolver import _canonicalize_ticker


def _safe_conviction(value: Any) -> float:
    """Return a finite conviction score clamped to [0.0, 5.0] (default 0.0)."""
    if value is None or isinstance(value, bool):
        return 0.0
    try:
        numeric = float(value)
    except (TypeError, ValueError):
        return 0.0
    if not math.isfinite(numeric):
        return 0.0
    return max(0.0, min(5.0, numeric))


def _safe_evidence_pct(value: Any) -> int:
    """Return a finite evidence percentage clamped to [0, 100] (default 0)."""
    if value is None or isinstance(value, bool):
        return 0
    try:
        numeric = float(value)
    except (TypeError, ValueError):
        return 0
    if not math.isfinite(numeric):
        return 0
    return max(0, min(100, int(round(numeric))))


def _user_scope(user_email: str | None):
    if not user_email:
        return None
    return (ticker_dossiers.c.user_email == user_email) | (
        ticker_dossiers.c.user_email.is_(None)
    )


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


def _loads_json(value: Any, default: Any) -> Any:
    if isinstance(value, (dict, list)):
        return value
    if isinstance(value, str) and value.strip():
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            return default
    return default


def _row_to_dossier(row: Any) -> TickerDossierResponse:
    d = dict(row)
    raw_sections = _loads_json(d.get("sections"), [])
    raw_scenarios = _loads_json(d.get("scenarios"), [])
    raw_claims = _loads_json(d.get("audit_claims"), [])
    raw_math = _loads_json(d.get("evidence_math"), [])
    raw_locker = _loads_json(d.get("raw_data_locker"), {})
    raw_receipt = _loads_json(d.get("outcome_receipt"), None)
    raw_sources = _loads_json(d.get("sources"), [])
    raw_card_ids = _loads_json(d.get("source_card_ids"), [])

    sections = [
        DossierSection.model_validate(item)
        for item in (raw_sections if isinstance(raw_sections, list) else [])
        if isinstance(item, dict)
    ]
    scenarios = [
        DossierScenario.model_validate(item)
        for item in (raw_scenarios if isinstance(raw_scenarios, list) else [])
        if isinstance(item, dict)
    ]
    audit_claims = [
        DossierAuditClaim.model_validate(item)
        for item in (raw_claims if isinstance(raw_claims, list) else [])
        if isinstance(item, dict)
    ]
    evidence_math = [
        DossierEvidenceMathDimension.model_validate(item)
        for item in (raw_math if isinstance(raw_math, list) else [])
        if isinstance(item, dict)
    ]
    sources: list[SignalSourceSchema] = []
    for item in raw_sources if isinstance(raw_sources, list) else []:
        if not isinstance(item, dict):
            continue
        sanitized_source = dict(item)
        sanitized_source["url"] = _safe_http_url(item.get("url"))
        sources.append(SignalSourceSchema.model_validate(sanitized_source))
    outcome_receipt = (
        DossierOutcomeReceipt.model_validate(raw_receipt)
        if isinstance(raw_receipt, dict)
        else None
    )
    source_card_ids = [
        int(cid)
        for cid in (raw_card_ids if isinstance(raw_card_ids, list) else [])
        if isinstance(cid, (int, float))
        and not isinstance(cid, bool)
        and math.isfinite(cid)
    ]

    return TickerDossierResponse(
        id=int(d["id"]),
        ticker=_canonicalize_ticker(d.get("ticker")),
        consensus_signal=str(d.get("consensus_signal") or "NEUTRAL").strip().upper(),
        conviction=_safe_conviction(d.get("conviction")),
        evidence_score_pct=_safe_evidence_pct(d.get("evidence_score_pct")),
        executive_summary=str(d.get("executive_summary") or ""),
        full_markdown=str(d.get("full_markdown") or ""),
        sections=sections,
        scenarios=scenarios,
        audit_claims=audit_claims,
        evidence_math=evidence_math,
        raw_data_locker=raw_locker if isinstance(raw_locker, dict) else {},
        outcome_receipt=outcome_receipt,
        sources=sources,
        source_card_ids=source_card_ids,
        model_used=str(d.get("model_used") or ""),
        generated_at=_normalize_ts(d.get("generated_at")),
    )


async def create_dossier(db: AsyncConnection, values: dict[str, Any]) -> int:
    """Persist a newly generated Stage-2 ticker dossier; returns the new PK."""
    payload = dict(values)
    payload["ticker"] = _canonicalize_ticker(payload.get("ticker"))
    payload.setdefault("generated_at", datetime.now(timezone.utc))
    result = await db.execute(
        insert(ticker_dossiers).values(**payload).returning(ticker_dossiers.c.id)
    )
    return int(result.scalar_one())


async def get_latest_dossier(
    db: AsyncConnection,
    ticker: str,
    user_email: str | None = None,
) -> TickerDossierResponse | None:
    """Read-only lookup of the newest persisted dossier for a ticker (user-scoped)."""
    symbol = _canonicalize_ticker(ticker)
    if not symbol:
        return None
    query = (
        select(ticker_dossiers)
        .where(ticker_dossiers.c.ticker == symbol)
        .order_by(ticker_dossiers.c.generated_at.desc(), ticker_dossiers.c.id.desc())
        .limit(1)
    )
    scope = _user_scope(user_email)
    if scope is not None:
        query = query.where(scope)
    row = (await db.execute(query)).mappings().first()
    return _row_to_dossier(row) if row else None
