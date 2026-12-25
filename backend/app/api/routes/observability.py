"""Operator view of stage time, cost, retrieval and accuracy."""

from __future__ import annotations

import csv
import io
import json
from typing import Annotated, Any

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.core.auth import CurrentUser
from app.db.engine import get_db

router = APIRouter(prefix="/observability", tags=["observability"])
DB = Annotated[AsyncConnection, Depends(get_db)]

_ALLOWED_CSV_TABLES: frozenset[str] = frozenset({"run_stage_metrics", "run_stats"})
_CSV_FORMULA_PREFIXES: tuple[str, ...] = ("=", "+", "-", "@", "\t", "\r")


def _sanitize_csv_cell(value: Any) -> Any:
    """Prefix spreadsheet formula triggers in string cells while leaving numbers intact."""
    if isinstance(value, str) and value.startswith(_CSV_FORMULA_PREFIXES):
        return f"'{value}"
    return value


def _loads(value: Any) -> Any:
    if isinstance(value, (dict, list)):
        return value
    if isinstance(value, str) and value.strip():
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            return None
    return None


@router.get("/summary")
async def observability_summary(db: DB, user: CurrentUser) -> dict[str, Any]:
    del user
    stages = (
        await db.execute(
            text(
                """
                SELECT node_name,
                       COUNT(*) AS n,
                       AVG(duration_seconds) AS avg_seconds,
                       AVG(slot_wait_ms) AS avg_slot_wait_ms,
                       SUM(COALESCE(prompt_tokens, 0)) AS prompt_tokens,
                       SUM(COALESCE(completion_tokens, 0)) AS completion_tokens,
                       SUM(CASE WHEN COALESCE(error_class, '') != '' OR outcome = 'error' THEN 1 ELSE 0 END) AS failures
                FROM run_stage_metrics
                GROUP BY node_name
                ORDER BY avg_seconds DESC
                """
            )
        )
    ).mappings().all()
    stats_rows = (
        await db.execute(text("SELECT * FROM run_stats ORDER BY id DESC LIMIT 300"))
    ).mappings().all()
    refetch = 0
    articles = []
    shares = []
    hits = []
    for row in stats_rows:
        refetch += int(row["refetch_count"] or 0)
        mix = _loads(row["articles_by_source"]) or {}
        if isinstance(mix, dict):
            articles.append(sum(int(v or 0) for v in mix.values()))
        if row["same_ticker_share"] is not None:
            shares.append(float(row["same_ticker_share"]))
        if row["retrieval_hits"] is not None:
            hits.append(int(row["retrieval_hits"]))
    accuracy = (
        await db.execute(
            text(
                """
                SELECT COALESCE(horizon_days, 5) AS horizon_days,
                       ai_direction AS direction,
                       COUNT(*) AS n,
                       SUM(CASE WHEN prediction_correct = 1 THEN 1 ELSE 0 END) AS correct
                FROM predictions
                WHERE prediction_correct IS NOT NULL
                GROUP BY COALESCE(horizon_days, 5), ai_direction
                """
            )
        )
    ).mappings().all()
    stage_dicts = [dict(row) for row in stages]
    total_stage_runs = sum(int(s.get("n") or 0) for s in stage_dicts)
    total_stage_failures = sum(int(s.get("failures") or 0) for s in stage_dicts)
    stage_reliability_pct = (
        round((max(0, total_stage_runs - total_stage_failures) / total_stage_runs) * 100, 1)
        if total_stage_runs > 0
        else None
    )
    top_failing_stage: dict[str, Any] | None = None
    if total_stage_failures > 0:
        failing_candidates: list[dict[str, Any]] = []
        for s in stage_dicts:
            failures = int(s.get("failures") or 0)
            if failures <= 0:
                continue
            n = int(s.get("n") or 0)
            failure_rate_pct = round((failures / n) * 100, 1) if n > 0 else 0.0
            failing_candidates.append(
                {
                    "node_name": str(s.get("node_name") or ""),
                    "failures": failures,
                    "n": n,
                    "failure_rate_pct": failure_rate_pct,
                }
            )
        if failing_candidates:
            failing_candidates.sort(
                key=lambda item: (-item["failures"], -item["failure_rate_pct"], item["node_name"])
            )
            top_failing_stage = failing_candidates[0]

    error_rows = (
        await db.execute(
            text(
                """
                SELECT COALESCE(NULLIF(TRIM(error_class), ''), 'unknown') AS error_class,
                       COUNT(*) AS count
                FROM run_stage_metrics
                WHERE COALESCE(error_class, '') != '' OR outcome = 'error'
                GROUP BY COALESCE(NULLIF(TRIM(error_class), ''), 'unknown')
                ORDER BY count DESC, error_class ASC
                """
            )
        )
    ).mappings().all()
    error_breakdown: list[dict[str, Any]] = [
        {"error_class": str(row["error_class"]), "count": int(row["count"] or 0)}
        for row in error_rows
    ]
    error_breakdown.sort(key=lambda item: (-item["count"], item["error_class"]))

    return {
        "stages": stage_dicts,
        "runs": len(stats_rows),
        "refetch_count": refetch,
        "refetch_rate": round(refetch / len(stats_rows), 4) if stats_rows else None,
        "articles_per_card": round(sum(articles) / len(articles), 2) if articles else None,
        "avg_retrieval_hits": round(sum(hits) / len(hits), 2) if hits else None,
        "avg_same_ticker_share": round(sum(shares) / len(shares), 4) if shares else None,
        "accuracy": [dict(row) for row in accuracy],
        "empty": not stages and not stats_rows,
        "total_stage_runs": total_stage_runs,
        "total_stage_failures": total_stage_failures,
        "stage_reliability_pct": stage_reliability_pct,
        "top_failing_stage": top_failing_stage,
        "error_breakdown": error_breakdown,
    }


async def _csv_response(db: AsyncConnection, table: str, filename: str) -> Response:
    if table not in _ALLOWED_CSV_TABLES:
        raise ValueError(f"Unsupported CSV export table: {table!r}")
    rows = (await db.execute(text(f"SELECT * FROM {table} ORDER BY id"))).mappings().all()
    buffer = io.StringIO()
    fields = list(rows[0].keys()) if rows else ["id"]
    writer = csv.DictWriter(buffer, fieldnames=fields)
    writer.writeheader()
    for row in rows:
        writer.writerow({key: _sanitize_csv_cell(row[key]) for key in fields})
    return Response(
        content=buffer.getvalue(),
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/stage-metrics.csv")
async def stage_metrics_csv(db: DB, user: CurrentUser) -> Response:
    del user
    return await _csv_response(db, "run_stage_metrics", "run_stage_metrics.csv")


@router.get("/run-stats.csv")
async def run_stats_csv(db: DB, user: CurrentUser) -> Response:
    del user
    return await _csv_response(db, "run_stats", "run_stats.csv")
