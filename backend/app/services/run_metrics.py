"""Persist per-stage timing and one stats row for a finished run."""

from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.tables import run_stage_metrics, run_stats


def _safe_nonneg_int(value: Any, default: int = 0) -> int:
    """Return a finite non-negative int, rejecting bool, None, NaN, +/-Inf, and bad strings."""
    if value is None or isinstance(value, bool):
        return default
    if isinstance(value, int):
        return value if value >= 0 else 0
    if isinstance(value, float):
        if not math.isfinite(value):
            return default
        return int(value) if value >= 0 else 0
    if isinstance(value, str):
        stripped = value.strip()
        if not stripped:
            return default
        try:
            parsed_int = int(stripped)
            return parsed_int if parsed_int >= 0 else 0
        except ValueError:
            pass
        try:
            parsed_float = float(stripped)
        except ValueError:
            return default
        if not math.isfinite(parsed_float):
            return default
        return int(parsed_float) if parsed_float >= 0 else 0
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return default
    if not math.isfinite(parsed):
        return default
    return int(parsed) if parsed >= 0 else 0


def _safe_nonneg_float(value: Any, default: float | None = None) -> float | None:
    """Return a finite non-negative float, rejecting bool, None, NaN, +/-Inf, and bad strings."""
    if value is None or isinstance(value, bool):
        return default
    if isinstance(value, (int, float)):
        num = float(value)
    elif isinstance(value, str):
        stripped = value.strip()
        if not stripped:
            return default
        try:
            num = float(stripped)
        except ValueError:
            return default
    else:
        try:
            num = float(value)
        except (TypeError, ValueError):
            return default
    if not math.isfinite(num):
        return default
    return 0.0 if num <= 0 else num


def _safe_unit_float(value: Any) -> float | None:
    """Return a finite float clamped to [0.0, 1.0], or None if invalid/non-finite."""
    num = _safe_nonneg_float(value, default=None)
    if num is None:
        return None
    return min(1.0, num)


def _sanitize_scores(values: Any) -> list[float]:
    """Filter retrieval scores to finite real floats (dropping bool, NaN, Inf, non-numbers)."""
    if not isinstance(values, (list, tuple)):
        return []
    cleaned: list[float] = []
    for item in values:
        if isinstance(item, bool):
            continue
        if isinstance(item, (int, float)):
            num = float(item)
            if math.isfinite(num):
                cleaned.append(0.0 if num == 0.0 else num)
    return cleaned


def _sanitize_json_value(value: Any) -> Any:
    """Recursively replace non-finite floats so RFC 8259 strict JSON never fails."""
    if value is None or isinstance(value, (bool, int, str)):
        return value
    if isinstance(value, float):
        if not math.isfinite(value):
            return None
        return 0.0 if value == 0.0 else value
    if isinstance(value, dict):
        return {str(k): _sanitize_json_value(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_sanitize_json_value(item) for item in value]
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return str(value)


def _safe_json_dumps(value: Any) -> str:
    """Serialize value as strict RFC 8259 JSON with allow_nan=False."""
    return json.dumps(_sanitize_json_value(value), allow_nan=False)


def slim_node(node: Any) -> dict[str, Any]:
    raw = node.to_dict() if hasattr(node, "to_dict") else node
    data = dict(raw) if isinstance(raw, dict) else {}
    raw_prompt = (
        data.get("llm_prompt_tokens")
        if data.get("llm_prompt_tokens") is not None
        else data.get("prompt_tokens")
    )
    raw_completion = (
        data.get("llm_completion_tokens")
        if data.get("llm_completion_tokens") is not None
        else data.get("completion_tokens")
    )
    return {
        "node_name": data.get("node_name"),
        "started_at": data.get("started_at"),
        "finished_at": data.get("finished_at"),
        "duration_seconds": _safe_nonneg_float(data.get("duration_seconds"), default=None),
        "status": data.get("status"),
        "error": data.get("error"),
        "slot_wait_ms": _safe_nonneg_int(data.get("slot_wait_ms"), default=0),
        "prompt_tokens": _safe_nonneg_int(raw_prompt, default=0),
        "completion_tokens": _safe_nonneg_int(raw_completion, default=0),
        "retries": _safe_nonneg_int(data.get("retries"), default=0),
        "model": data.get("llm_model") or data.get("model") or "",
        "thinking_effort": data.get("thinking_effort") or "",
        "finish_reason": data.get("finish_reason") or "",
        "outcome": data.get("outcome") or data.get("status") or "",
        "error_class": data.get("error_class") or "",
        "decision": data.get("decision"),
    }


def stats_from_state(state: Any) -> dict[str, Any]:
    articles = list(getattr(state, "articles", None) or [])
    by_source: dict[str, int] = {}
    ticker_tagged = 0
    for article in articles:
        source = getattr(article, "source", None) or (article.get("source") if isinstance(article, dict) else "") or "unknown"
        by_source[str(source)] = by_source.get(str(source), 0) + 1
        tag = getattr(article, "relevance_tag", None) or (article.get("relevance") if isinstance(article, dict) else "") or ""
        if "ticker" in str(tag):
            ticker_tagged += 1
    raw_rag = getattr(state, "rag_metadata", None)
    rag = raw_rag if isinstance(raw_rag, dict) else {}
    raw_meta = getattr(state, "fetch_metadata", None)
    meta = raw_meta if isinstance(raw_meta, dict) else {}
    signal = ""
    predictions = getattr(state, "ai_predictions", None) or []
    if predictions and isinstance(predictions[0], dict):
        signal = str(predictions[0].get("direction") or "")
    prompt = _safe_nonneg_int(getattr(state, "total_llm_prompt_tokens", 0), default=0)
    completion = _safe_nonneg_int(getattr(state, "total_llm_completion_tokens", 0), default=0)
    model = ""
    for node in getattr(state, "node_executions", None) or []:
        raw_node = node.to_dict() if hasattr(node, "to_dict") else node
        data = raw_node if isinstance(raw_node, dict) else {}
        node_model = data.get("llm_model") or data.get("model")
        if node_model:
            model = str(node_model)
            if "analy" in str(data.get("node_name") or "").lower():
                break
    if not model:
        model = str(getattr(state, "llm_model", "") or "")
    cost = None
    try:
        from app.services.performance import _estimate_cost

        cost = _safe_nonneg_float(_estimate_cost(model, prompt, completion), default=None)
    except Exception:
        cost = None
    article_stats = meta.get("article_stats")
    return {
        "articles_by_source": by_source,
        "relevance_mix": {
            "ticker": ticker_tagged,
            "other": max(0, len(articles) - ticker_tagged),
            "article_stats": article_stats if isinstance(article_stats, dict) else {},
        },
        "retrieval_hits": _safe_nonneg_int(rag.get("total_results"), default=0),
        "retrieval_scores": _sanitize_scores(rag.get("scores")),
        "same_ticker_share": _safe_unit_float(rag.get("same_ticker_share")),
        "sufficiency": getattr(state, "data_sufficiency", "") or "",
        "refetch_count": _safe_nonneg_int(getattr(state, "fetch_retry_count", 0), default=0),
        "reanalyze_count": _safe_nonneg_int(getattr(state, "validation_retry_count", 0), default=0),
        "validation_status": getattr(state, "validation_status", "") or "",
        "signal": signal,
        "duration_seconds": _safe_nonneg_float(
            getattr(state, "total_duration_seconds", 0), default=0.0
        ),
        "cost_usd": cost,
    }


async def persist_run_metrics(
    conn: AsyncConnection,
    run_id: str,
    nodes: list[Any],
    stats: dict[str, Any] | None = None,
) -> None:
    rows = []
    for node in nodes or []:
        slim = slim_node(node)
        node_name = slim.get("node_name")
        if not isinstance(node_name, str) or not node_name.strip():
            continue
        rows.append({
            "run_id": run_id,
            "node_name": node_name.strip(),
            "started_at": slim.get("started_at"),
            "finished_at": slim.get("finished_at"),
            "duration_seconds": _safe_nonneg_float(slim.get("duration_seconds"), default=None),
            "slot_wait_ms": _safe_nonneg_int(slim.get("slot_wait_ms"), default=0),
            "prompt_tokens": _safe_nonneg_int(slim.get("prompt_tokens"), default=0),
            "completion_tokens": _safe_nonneg_int(slim.get("completion_tokens"), default=0),
            "retries": _safe_nonneg_int(slim.get("retries"), default=0),
            "model": slim.get("model") or None,
            "thinking_effort": slim.get("thinking_effort") or None,
            "finish_reason": slim.get("finish_reason") or None,
            "outcome": slim.get("outcome") or None,
            "error_class": slim.get("error_class") or None,
        })
    if rows:
        await conn.execute(run_stage_metrics.insert(), rows)
    if stats is None:
        return
    raw_by_source = stats.get("articles_by_source")
    articles_by_source = raw_by_source if isinstance(raw_by_source, dict) else {}
    raw_relevance = stats.get("relevance_mix")
    relevance_mix = raw_relevance if isinstance(raw_relevance, dict) else {}
    raw_hits = stats.get("retrieval_hits")
    retrieval_hits = None if raw_hits is None else _safe_nonneg_int(raw_hits, default=0)
    raw_refetch = stats.get("refetch_count")
    refetch_count = None if raw_refetch is None else _safe_nonneg_int(raw_refetch, default=0)
    raw_reanalyze = stats.get("reanalyze_count")
    reanalyze_count = (
        None if raw_reanalyze is None else _safe_nonneg_int(raw_reanalyze, default=0)
    )
    await conn.execute(
        run_stats.insert().values(
            run_id=run_id,
            articles_by_source=_safe_json_dumps(articles_by_source),
            relevance_mix=_safe_json_dumps(relevance_mix),
            retrieval_hits=retrieval_hits,
            retrieval_scores=_safe_json_dumps(
                _sanitize_scores(stats.get("retrieval_scores"))
            ),
            same_ticker_share=_safe_unit_float(stats.get("same_ticker_share")),
            sufficiency=stats.get("sufficiency"),
            refetch_count=refetch_count,
            reanalyze_count=reanalyze_count,
            validation_status=stats.get("validation_status"),
            signal=stats.get("signal"),
            duration_seconds=_safe_nonneg_float(
                stats.get("duration_seconds"), default=None
            ),
            cost_usd=_safe_nonneg_float(stats.get("cost_usd"), default=None),
            created_at=datetime.now(timezone.utc).isoformat(),
        )
    )
