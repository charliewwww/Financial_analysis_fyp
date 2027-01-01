"""
Cycle 244 — Track 244B (EXACTLY 5 pytest tests):
Defensive numeric & strict RFC 8259 JSON sanitization across
`app.services.run_metrics` (`slim_node`, `stats_from_state`, `persist_run_metrics`).
"""

from __future__ import annotations

import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.services.performance import _estimate_cost
from app.services.run_metrics import persist_run_metrics, slim_node, stats_from_state


class _NodeObj:
    def __init__(self, payload: dict):
        self._payload = payload

    def to_dict(self) -> dict:
        return dict(self._payload)


def _reject_non_rfc8259_constant(token: str) -> None:
    raise AssertionError(f"Non-RFC8259 JSON constant persisted: {token!r}")


def test_slim_node_sanitizes_bool_nan_inf_negatives_and_bad_strings() -> None:
    dirty_bool_and_nan = slim_node(
        {
            "node_name": "validate_reasoning",
            "duration_seconds": float("nan"),
            "slot_wait_ms": True,
            "llm_prompt_tokens": float("inf"),
            "llm_completion_tokens": "not-a-number",
            "retries": False,
            "status": "ok",
        }
    )
    assert dirty_bool_and_nan["duration_seconds"] is None
    assert dirty_bool_and_nan["slot_wait_ms"] == 0
    assert dirty_bool_and_nan["prompt_tokens"] == 0
    assert dirty_bool_and_nan["completion_tokens"] == 0
    assert dirty_bool_and_nan["retries"] == 0

    dirty_inf_and_neg = slim_node(
        _NodeObj(
            {
                "node_name": "synthesize_thesis",
                "duration_seconds": -4.25,
                "slot_wait_ms": -120,
                "prompt_tokens": -50,
                "completion_tokens": float("-inf"),
                "retries": "-3",
                "llm_model": "qwen3.5:9b",
            }
        )
    )
    assert dirty_inf_and_neg["duration_seconds"] == 0.0
    assert dirty_inf_and_neg["slot_wait_ms"] == 0
    assert dirty_inf_and_neg["prompt_tokens"] == 0
    assert dirty_inf_and_neg["completion_tokens"] == 0
    assert dirty_inf_and_neg["retries"] == 0
    assert dirty_inf_and_neg["model"] == "qwen3.5:9b"

    dirty_bool_duration = slim_node(
        {
            "node_name": "fetch_news",
            "duration_seconds": True,
            "slot_wait_ms": "NaN",
            "prompt_tokens": "1250",
            "completion_tokens": "340.9",
            "retries": "2",
        }
    )
    assert dirty_bool_duration["duration_seconds"] is None
    assert dirty_bool_duration["slot_wait_ms"] == 0
    assert dirty_bool_duration["prompt_tokens"] == 1250
    assert dirty_bool_duration["completion_tokens"] == 340
    assert dirty_bool_duration["retries"] == 2

    clean = slim_node(
        {
            "node_name": "fetch_prices",
            "duration_seconds": 1.75,
            "slot_wait_ms": 45,
            "llm_prompt_tokens": 800,
            "llm_completion_tokens": 200,
            "retries": 1,
        }
    )
    assert clean["duration_seconds"] == 1.75
    assert clean["slot_wait_ms"] == 45
    assert clean["prompt_tokens"] == 800
    assert clean["completion_tokens"] == 200
    assert clean["retries"] == 1


def test_stats_from_state_filters_scores_clamps_share_and_guards_counts() -> None:
    state_over_one = SimpleNamespace(
        articles=[{"source": "sec", "relevance": "ticker_direct"}],
        rag_metadata={
            "total_results": -9,
            "scores": [
                0.91,
                True,
                False,
                float("nan"),
                float("inf"),
                float("-inf"),
                "0.77",
                None,
                {"bad": 1},
                -0.15,
                1,
            ],
            "same_ticker_share": 1.65,
        },
        fetch_metadata={"article_stats": {"kept": 1}},
        ai_predictions=[{"direction": "BULLISH"}],
        total_llm_prompt_tokens=float("nan"),
        total_llm_completion_tokens=-420,
        fetch_retry_count=True,
        validation_retry_count="corrupt",
        total_duration_seconds=float("inf"),
        node_executions=[],
        data_sufficiency="sufficient",
        validation_status="PASSED",
    )
    stats = stats_from_state(state_over_one)
    assert stats["retrieval_hits"] == 0
    assert stats["retrieval_scores"] == [0.91, -0.15, 1.0]
    assert stats["same_ticker_share"] == 1.0
    assert stats["refetch_count"] == 0
    assert stats["reanalyze_count"] == 0
    assert stats["duration_seconds"] == 0.0
    assert stats["cost_usd"] is None

    # Negative share clamps to 0.0; NaN / Inf / bool share becomes None
    neg_share = stats_from_state(
        SimpleNamespace(
            rag_metadata={"same_ticker_share": -0.4, "scores": "not-a-list"},
            total_duration_seconds=-12.5,
            fetch_retry_count=-2,
            validation_retry_count=-1,
        )
    )
    assert neg_share["same_ticker_share"] == 0.0
    assert neg_share["retrieval_scores"] == []
    assert neg_share["duration_seconds"] == 0.0
    assert neg_share["refetch_count"] == 0
    assert neg_share["reanalyze_count"] == 0

    for bad_share in (float("nan"), float("inf"), float("-inf"), True, "bad"):
        bad_stats = stats_from_state(
            SimpleNamespace(rag_metadata={"same_ticker_share": bad_share})
        )
        assert bad_stats["same_ticker_share"] is None


@pytest.mark.asyncio
async def test_persist_run_metrics_writes_strict_rfc8259_json_and_skips_nameless_nodes(
    db: AsyncConnection,
) -> None:
    dirty_nodes = [
        {"node_name": None, "duration_seconds": 1.0},
        {"node_name": "", "duration_seconds": 1.0},
        {"node_name": "   ", "duration_seconds": 1.0},
        {
            "node_name": "  analyze_fundamentals  ",
            "duration_seconds": float("nan"),
            "slot_wait_ms": float("inf"),
            "llm_prompt_tokens": True,
            "llm_completion_tokens": -25,
            "retries": "bad",
            "llm_model": "qwen3.5:9b",
            "outcome": "ok",
        },
        {
            "node_name": "fetch_filings",
            "duration_seconds": 2.5,
            "slot_wait_ms": 120,
            "prompt_tokens": 1000,
            "completion_tokens": 250,
            "retries": 1,
            "outcome": "error",
            "error_class": "TimeoutError",
        },
    ]
    dirty_stats = {
        "articles_by_source": {"sec": 3, "corrupt": float("nan")},
        "relevance_mix": {
            "ticker": 2,
            "other": 1,
            "article_stats": {"mean_score": float("inf"), "min_score": float("-inf")},
        },
        "retrieval_hits": float("nan"),
        "retrieval_scores": [0.88, float("nan"), float("inf"), True, "x", 0.42],
        "same_ticker_share": float("nan"),
        "sufficiency": "sufficient",
        "refetch_count": True,
        "reanalyze_count": -4,
        "validation_status": "PASSED",
        "signal": "BULLISH",
        "duration_seconds": float("inf"),
        "cost_usd": float("nan"),
    }

    await persist_run_metrics(db, "run-sanitize-244b", dirty_nodes, dirty_stats)

    stage_rows = (
        await db.execute(
            text(
                "SELECT node_name, duration_seconds, slot_wait_ms, prompt_tokens, "
                "completion_tokens, retries, error_class "
                "FROM run_stage_metrics WHERE run_id = :rid ORDER BY id"
            ),
            {"rid": "run-sanitize-244b"},
        )
    ).mappings().all()

    assert len(stage_rows) == 2
    assert stage_rows[0]["node_name"] == "analyze_fundamentals"
    assert stage_rows[0]["duration_seconds"] is None
    assert stage_rows[0]["slot_wait_ms"] == 0
    assert stage_rows[0]["prompt_tokens"] == 0
    assert stage_rows[0]["completion_tokens"] == 0
    assert stage_rows[0]["retries"] == 0
    assert stage_rows[1]["node_name"] == "fetch_filings"
    assert stage_rows[1]["duration_seconds"] == 2.5
    assert stage_rows[1]["error_class"] == "TimeoutError"

    stat_row = (
        await db.execute(
            text("SELECT * FROM run_stats WHERE run_id = :rid"),
            {"rid": "run-sanitize-244b"},
        )
    ).mappings().one()

    for json_col in ("articles_by_source", "relevance_mix", "retrieval_scores"):
        raw_text = stat_row[json_col]
        assert isinstance(raw_text, str)
        assert "NaN" not in raw_text
        assert "Infinity" not in raw_text
        # Strict RFC 8259 parse rejects NaN/Infinity/-Infinity
        json.loads(raw_text, parse_constant=_reject_non_rfc8259_constant)

    assert json.loads(stat_row["articles_by_source"]) == {"sec": 3, "corrupt": None}
    assert json.loads(stat_row["relevance_mix"]) == {
        "ticker": 2,
        "other": 1,
        "article_stats": {"mean_score": None, "min_score": None},
    }
    assert json.loads(stat_row["retrieval_scores"]) == [0.88, 0.42]
    assert stat_row["retrieval_hits"] == 0
    assert stat_row["same_ticker_share"] is None
    assert stat_row["refetch_count"] == 0
    assert stat_row["reanalyze_count"] == 0
    assert stat_row["duration_seconds"] is None
    assert stat_row["cost_usd"] is None


def test_stats_from_state_prices_local_ollama_qwen_model_at_zero_usd() -> None:
    expected_local = _estimate_cost("qwen3.5:9b", 3200, 900)
    assert expected_local == 0.0

    state_obj_node = SimpleNamespace(
        articles=[],
        rag_metadata={"total_results": 6, "scores": [0.85, 0.72], "same_ticker_share": 0.9},
        fetch_metadata={},
        ai_predictions=[{"direction": "BULLISH"}],
        total_llm_prompt_tokens=3200,
        total_llm_completion_tokens=900,
        fetch_retry_count=0,
        validation_retry_count=0,
        total_duration_seconds=14.2,
        node_executions=[
            _NodeObj({"node_name": "analyze_signal", "llm_model": "qwen3.5:9b"}),
        ],
    )
    stats_local = stats_from_state(state_obj_node)
    assert stats_local["cost_usd"] == 0.0
    assert stats_local["cost_usd"] is not None

    # Also works cleanly with plain dict nodes in node_executions
    state_dict_node = SimpleNamespace(
        total_llm_prompt_tokens=1500,
        total_llm_completion_tokens=400,
        node_executions=[{"node_name": "analyze_thesis", "llm_model": "qwen3.5:9b"}],
    )
    stats_dict_local = stats_from_state(state_dict_node)
    assert stats_dict_local["cost_usd"] == 0.0

    # Sanity check: cloud model still computes finite positive USD cost
    state_cloud = SimpleNamespace(
        total_llm_prompt_tokens=1_000_000,
        total_llm_completion_tokens=1_000_000,
        node_executions=[{"node_name": "analyze_thesis", "llm_model": "deepseek-v4-pro"}],
    )
    stats_cloud = stats_from_state(state_cloud)
    assert stats_cloud["cost_usd"] == pytest.approx(2.64)


@pytest.mark.asyncio
async def test_persist_run_metrics_handles_empty_nodes_and_none_stats_without_inserts(
    db: AsyncConnection,
) -> None:
    mock_conn = AsyncMock(spec=AsyncConnection)
    await persist_run_metrics(mock_conn, "run-noop-1", [], None)
    await persist_run_metrics(mock_conn, "run-noop-2", [{"node_name": ""}], None)
    await persist_run_metrics(mock_conn, "run-noop-3", [None, {"node_name": "   "}], None)
    mock_conn.execute.assert_not_awaited()

    await persist_run_metrics(db, "run-noop-db", [], None)
    stage_count = (
        await db.execute(text("SELECT COUNT(*) FROM run_stage_metrics"))
    ).scalar_one()
    stats_count = (
        await db.execute(text("SELECT COUNT(*) FROM run_stats"))
    ).scalar_one()
    assert stage_count == 0
    assert stats_count == 0
