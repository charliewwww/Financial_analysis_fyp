"""The white-box tables accept a stage row and a run-stats row."""

from sqlalchemy import select

from app.db.tables import run_stage_metrics, run_stats
from app.services.run_metrics import persist_run_metrics


async def test_stage_and_stats_round_trip(db):
    await persist_run_metrics(
        db,
        "run-1",
        [{
            "node_name": "analyze",
            "started_at": "2026-12-05T00:00:00+00:00",
            "finished_at": "2026-12-05T00:01:00+00:00",
            "duration_seconds": 60,
            "slot_wait_ms": 1200,
            "prompt_tokens": 10,
            "completion_tokens": 20,
            "model": "deepseek-flash",
            "thinking_effort": "high",
            "finish_reason": "stop",
            "outcome": "ok",
        }],
        {
            "articles_by_source": {"google": 3},
            "relevance_mix": {"ticker": 3},
            "retrieval_hits": 2,
            "retrieval_scores": [0.6],
            "same_ticker_share": 1.0,
            "sufficiency": "sufficient",
            "refetch_count": 0,
            "reanalyze_count": 0,
            "validation_status": "PASSED",
            "signal": "BULLISH",
            "duration_seconds": 60,
            "cost_usd": 0.01,
        },
    )
    stages = (await db.execute(select(run_stage_metrics))).mappings().all()
    stats = (await db.execute(select(run_stats))).mappings().all()
    assert stages[0]["node_name"] == "analyze"
    assert stages[0]["slot_wait_ms"] == 1200
    assert stats[0]["run_id"] == "run-1"
    assert stats[0]["sufficiency"] == "sufficient"
