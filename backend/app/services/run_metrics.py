"""Persist per-stage timing and one stats row for a finished run."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.tables import run_stage_metrics, run_stats


def slim_node(node: Any) -> dict[str, Any]:
    data = node.to_dict() if hasattr(node, "to_dict") else dict(node or {})
    return {
        "node_name": data.get("node_name"),
        "started_at": data.get("started_at"),
        "finished_at": data.get("finished_at"),
        "duration_seconds": data.get("duration_seconds"),
        "status": data.get("status"),
        "error": data.get("error"),
        "slot_wait_ms": data.get("slot_wait_ms") or 0,
        "prompt_tokens": data.get("llm_prompt_tokens") or data.get("prompt_tokens") or 0,
        "completion_tokens": data.get("llm_completion_tokens") or data.get("completion_tokens") or 0,
        "retries": data.get("retries") or 0,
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
    rag = getattr(state, "rag_metadata", None) or {}
    meta = getattr(state, "fetch_metadata", None) or {}
    signal = ""
    predictions = getattr(state, "ai_predictions", None) or []
    if predictions and isinstance(predictions[0], dict):
        signal = str(predictions[0].get("direction") or "")
    prompt = int(getattr(state, "total_llm_prompt_tokens", 0) or 0)
    completion = int(getattr(state, "total_llm_completion_tokens", 0) or 0)
    model = ""
    for node in getattr(state, "node_executions", None) or []:
        data = node.to_dict() if hasattr(node, "to_dict") else {}
        if data.get("llm_model"):
            model = str(data["llm_model"])
            if "analy" in str(data.get("node_name") or "").lower():
                break
    cost = None
    try:
        from app.services.performance import _estimate_cost

        cost = _estimate_cost(model, prompt, completion)
    except Exception:
        cost = None
    return {
        "articles_by_source": by_source,
        "relevance_mix": {
            "ticker": ticker_tagged,
            "other": max(0, len(articles) - ticker_tagged),
            "article_stats": meta.get("article_stats") or {},
        },
        "retrieval_hits": int(rag.get("total_results") or 0),
        "retrieval_scores": rag.get("scores") or [],
        "same_ticker_share": rag.get("same_ticker_share"),
        "sufficiency": getattr(state, "data_sufficiency", "") or "",
        "refetch_count": int(getattr(state, "fetch_retry_count", 0) or 0),
        "reanalyze_count": int(getattr(state, "validation_retry_count", 0) or 0),
        "validation_status": getattr(state, "validation_status", "") or "",
        "signal": signal,
        "duration_seconds": float(getattr(state, "total_duration_seconds", 0) or 0),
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
        if not slim.get("node_name"):
            continue
        rows.append({
            "run_id": run_id,
            "node_name": slim["node_name"],
            "started_at": slim.get("started_at"),
            "finished_at": slim.get("finished_at"),
            "duration_seconds": slim.get("duration_seconds"),
            "slot_wait_ms": slim.get("slot_wait_ms") or 0,
            "prompt_tokens": slim.get("prompt_tokens") or 0,
            "completion_tokens": slim.get("completion_tokens") or 0,
            "retries": slim.get("retries") or 0,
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
    await conn.execute(
        run_stats.insert().values(
            run_id=run_id,
            articles_by_source=json.dumps(stats.get("articles_by_source") or {}),
            relevance_mix=json.dumps(stats.get("relevance_mix") or {}),
            retrieval_hits=stats.get("retrieval_hits"),
            retrieval_scores=json.dumps(stats.get("retrieval_scores") or []),
            same_ticker_share=stats.get("same_ticker_share"),
            sufficiency=stats.get("sufficiency"),
            refetch_count=stats.get("refetch_count"),
            reanalyze_count=stats.get("reanalyze_count"),
            validation_status=stats.get("validation_status"),
            signal=stats.get("signal"),
            duration_seconds=stats.get("duration_seconds"),
            cost_usd=stats.get("cost_usd"),
            created_at=datetime.now(timezone.utc).isoformat(),
        )
    )
