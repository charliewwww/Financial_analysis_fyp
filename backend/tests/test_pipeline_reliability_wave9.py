"""Wave 9A — Live Production Pipeline Reliability & Concurrency Hardening Tests.

Deterministic, offline, zero-DeepSeek verification suite covering every P0/P1
failure mode uncovered in the Wave 9A forensic reliability audit:
  1. 12 concurrent runs (3 stocks x 4 specialists) hitting file-backed SQLite
     simultaneously with 0 `OperationalError: database is locked`.
  2. 12 concurrent worker threads hitting legacy `database/reports_db.py` with
     WAL + write lock + retry + strict RFC-8259 JSON sanitization.
  3. `run_write_tx` jittered retry recovery on transient SQLite lock errors.
  4. `_execute_batch` committing DB rows BEFORE spawning 12 workers on file SQLite.
  5. Terminal DB status committed BEFORE emitting SSE `pipeline_completed`/`failed`.
  6. Event-loop-closed safety in `runner` thread-to-loop bridges.
  7. SSE `/runs/{run_id}/stream` late-completion race re-check.
  8. LLM client transient recovery (`429`, `503`, `TimeoutError`, empty choices).
  9. Jittered backoff preservation at `_MAX_RETRY_DELAY` + `Retry-After` handling.
 10. Gemini `RESOURCE_EXHAUSTED`/529/408 retries vs permanent quota fast-fail.
 11. Airtight `DISABLE_DEEPSEEK=1` guard across `check_llm_health`, `call_llm`,
     `call_llm_with_metadata`, and `config/settings.py` fallback defaults.
 12. `max_retries=0` (no double-retry inside `_llm_slots`), BYO client cleanup,
     and `reset_token_meter()` clearing stale `last_model`.
 13. `call_llm_with_metadata` malformed/None response & `aborted` recovery.
 14. End-to-end `NaN`/`Inf` sanitization across `signal_extractor`, `signals` repo,
     and SSE completion events (`allow_nan=False`).
 15. `yahoo_finance.get_stock_snapshot` isolated `stock.info` failure + `NaN`/`Inf`.
 16. `technical_analysis.compute_technicals` `NaN`/`Inf` intraday bars & zero volume.
 17. `fetch_node` resilience against ChromaDB lock + partial source failures.
 18. Shared-fetch deduplication for filings/macro/market_context + `.HK` SEC skip.
 19. `shared_fetch.cached_call` wait timeout fallback (no infinite loop).
 20. `analyze_node` auxiliary formatter & `save_node` legacy DB graceful degradation.
"""

from __future__ import annotations

import asyncio
import importlib
import json
import math
import sqlite3
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from unittest.mock import MagicMock, patch

import numpy as np
import pandas as pd
import pytest
from sqlalchemy import text
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncEngine

from app.api.routes import pipeline as pipeline_routes
from app.db import engine as db_engine
from app.db.repositories import agents as agent_repo
from app.db.repositories import signals as signal_repo
from app.db.tables import create_all_tables
from app.pipeline import runner, signal_extractor
from app.services import batches as batch_svc

import agents.llm_client as llm_client
from data_sources import shared_fetch, technical_analysis, yahoo_finance
from models.state import Article, NodeExecution, PipelineState
from workflows import nodes as wf_nodes


_VALID_ANALYSIS = (
    "## Signal\nBULLISH on NVDA.\n"
    "## Thesis\nData-center demand remains resilient with disciplined execution.\n"
    "## Key Catalyst\nStrong hyperscaler capex guidance.\n"
    "## Key Risk\nExport restriction tightening.\n"
    "Conviction: 4/5\n"
    "```json\n"
    '{"signal":"BULLISH","conviction":4,"probability_up":0.68,'
    '"expected_move_pct":4.5,"catalyst":"Hyperscaler capex",'
    '"risk":"Export curbs","invalidation_price":118.0}\n'
    "```\n"
)


def _strict_json_loads(raw: str) -> Any:
    def _reject_constant(token: str) -> Any:
        raise ValueError(f"Non-RFC-8259 JSON constant encountered: {token}")

    return json.loads(raw, parse_constant=_reject_constant)


def _make_state(
    ticker: str,
    *,
    confidence: Any = 8.0,
    prices: list[dict[str, Any]] | None = None,
    technicals: list[dict[str, Any]] | None = None,
) -> PipelineState:
    state = PipelineState.from_sector(
        "ai_semiconductors",
        {
            "name": "AI & Semiconductors",
            "description": "Test sector",
            "tickers": [ticker],
            "keywords": ["ai", ticker.lower()],
            "supply_chain_map": {},
        },
    )
    state.analysis_text = _VALID_ANALYSIS.replace("NVDA", ticker)
    state.validation_text = "STATUS: PASSED"
    state.validation_status = "PASSED"
    state.data_sufficiency = "sufficient"
    state.confidence_score = confidence
    state.prices = prices if prices is not None else [
        {"ticker": ticker, "price": 130.5, "change_1w_pct": 2.4, "error": None}
    ]
    state.technicals = technicals if technicals is not None else [
        {"ticker": ticker, "rsi_14": 58.2, "error": None}
    ]
    state.articles = [
        Article(
            title=f"{ticker} demand update",
            source="Reuters",
            link=f"https://example.com/{ticker.lower()}",
            published="2026-06-01T00:00:00Z",
            raw_summary=f"{ticker} quarterly momentum remains steady.",
            relevance_tag=f"ticker:{ticker}",
        )
    ]
    state.node_executions = [
        NodeExecution(
            node_name="analyze",
            started_at="2026-06-01T00:00:00+00:00",
            finished_at="2026-06-01T00:00:01+00:00",
            duration_seconds=1.0,
            status="completed",
            llm_model="google/gemma-4-31b-it",
            llm_prompt_tokens=200,
            llm_completion_tokens=120,
        )
    ]
    state.total_duration_seconds = 1.2
    state.total_llm_prompt_tokens = 200
    state.total_llm_completion_tokens = 120
    return state


async def _init_file_sqlite_engine(tmp_path: Path, filename: str, monkeypatch: pytest.MonkeyPatch) -> AsyncEngine:
    db_file = tmp_path / filename
    url = f"sqlite+aiosqlite:///{db_file.as_posix()}"
    monkeypatch.setattr(db_engine.settings, "database_url", url)
    eng = db_engine.init_engine()
    await create_all_tables(eng)
    return eng


# ══════════════════════════════════════════════════════════════════
# 1–4. Concurrent 12-Run SQLite Hardening (3 Stocks x 4 Specialists)
# ══════════════════════════════════════════════════════════════════


@pytest.mark.asyncio
async def test_twelve_concurrent_pipeline_runs_on_file_sqlite_zero_locks(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """12 simultaneous workers (3 stocks x 4 specialists) on file-backed SQLite complete 12/12 with 0 lock errors."""
    import workflows.weekly_analysis as weekly_analysis

    eng = await _init_file_sqlite_engine(tmp_path, "concurrent_12.db", monkeypatch)
    try:
        # Confirm WAL + busy_timeout + synchronous=NORMAL PRAGMAs are active on file SQLite.
        async with eng.connect() as conn:
            journal = (await conn.execute(text("PRAGMA journal_mode"))).scalar_one()
            busy = (await conn.execute(text("PRAGMA busy_timeout"))).scalar_one()
            sync = (await conn.execute(text("PRAGMA synchronous"))).scalar_one()
        assert str(journal).lower() == "wal"
        assert int(busy) >= 30000
        assert int(sync) == 1  # NORMAL

        tickers = ["NVDA", "AMD", "0700.HK"]
        specialists = [
            (1, "Supply Chain Analyst"),
            (2, "Value Analyst"),
            (3, "Momentum Analyst"),
            (4, "Risk Analyst"),
        ]
        planned: list[tuple[str, str, int, str]] = []
        async with eng.begin() as conn:
            for t in tickers:
                for aid, aname in specialists:
                    rid = f"run-{t.replace('.', '_')}-a{aid}"
                    await signal_repo.create_run(
                        conn,
                        rid,
                        t,
                        "ai_semiconductors",
                        agent_id=aid,
                        agent_name=aname,
                        user_email="desk@example.com",
                    )
                    planned.append((rid, t, aid, aname))

        barrier = threading.Barrier(len(planned))

        def fake_run_sector_analysis(
            *,
            sector: dict[str, Any],
            progress_fn: Any = None,
            **_: Any,
        ) -> dict[str, Any]:
            tk = sector["tickers"][0]
            # Force all 12 threads to hammer SQLite progress/card/metrics/completion together!
            barrier.wait(timeout=10.0)
            if progress_fn:
                progress_fn("node", "📡 Fetching data (news, prices, SEC filings, macro)…")
                progress_fn("node", "🧠 Running deep analysis (RAG + LLM)…")
                progress_fn("node", "💾 Saving report…")
            st = _make_state(tk)
            return {
                "pipeline_state": st,
                "report_id": 101,
                "confidence": 8.0,
            }

        async def noop_verdict(*_args: Any, **_kwargs: Any) -> None:
            return None

        monkeypatch.setattr(weekly_analysis, "run_sector_analysis", fake_run_sector_analysis)
        monkeypatch.setattr(runner, "_maybe_autogenerate_verdict", noop_verdict)

        loop = asyncio.get_running_loop()
        queues = {rid: runner._register_queue(rid) for rid, _, _, _ in planned}
        try:
            # Explicit pool sized to len(planned) prevents deadlocking threading.Barrier(12)
            # on low-vCPU CI runners where asyncio's default executor caps at cpu_count + 4.
            with ThreadPoolExecutor(max_workers=len(planned)) as pool:
                tasks = [
                    loop.run_in_executor(
                        pool,
                        runner._execute_pipeline,
                        rid,
                        tk,
                        "ai_semiconductors",
                        "desk@example.com",
                        aid,
                        aname,
                        "Focused lens",
                        1,
                        1,
                        "google/gemma-4-31b-it",
                        loop,
                    )
                    for rid, tk, aid, aname in planned
                ]
                await asyncio.gather(*tasks)

            # Verify all 12 SSE queues received pipeline_completed + None sentinel.
            for rid, q in queues.items():
                events = []
                while True:
                    ev = await asyncio.wait_for(q.get(), timeout=2.0)
                    if ev is None:
                        break
                    events.append(ev)
                assert any(e.event == "pipeline_completed" for e in events), f"{rid} missing completed event"
        finally:
            for rid in queues:
                runner.drop_queue(rid)

        async with eng.connect() as conn:
            rows = (
                await conn.execute(text("SELECT run_id, status, error, signal_card_id FROM pipeline_runs"))
            ).mappings().all()
            card_count = (await conn.execute(text("SELECT COUNT(*) FROM signal_cards"))).scalar_one()
            stats_count = (await conn.execute(text("SELECT COUNT(*) FROM run_stats"))).scalar_one()

        assert len(rows) == 12
        assert all(r["status"] == "completed" for r in rows), rows
        assert all(r["error"] is None for r in rows)
        assert all(r["signal_card_id"] is not None for r in rows)
        assert int(card_count) == 12
        assert int(stats_count) == 12
    finally:
        await db_engine.dispose_engine()


def test_twelve_concurrent_threads_reports_db_zero_locks_and_strict_json(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """12 threads writing simultaneously to legacy reports.db succeed with 0 lock errors & strict JSON."""
    import database.reports_db as reports_db

    db_file = str(tmp_path / "concurrent_reports.db")
    monkeypatch.setattr(reports_db, "DATABASE_PATH", db_file)
    reports_db._db_initialized = False

    barrier = threading.Barrier(12)

    def _worker(idx: int) -> int:
        st = _make_state(
            f"STK{idx}",
            confidence=float("nan") if idx % 3 == 0 else 7.5,
            prices=[{"ticker": f"STK{idx}", "price": 100.0 + idx, "change_1w_pct": float("inf")}],
            technicals=[{"ticker": f"STK{idx}", "rsi_14": float("nan"), "macd_line": 0.42}],
        )
        # Include a malformed ai_predictions entry missing ticker to prove defensive handling.
        st.ai_predictions = [{"direction": "BULLISH"}, {"ticker": f"STK{idx}", "direction": "BULLISH"}]
        barrier.wait(timeout=10.0)
        rid = reports_db.save_report_from_state(st)
        reports_db.purge_old_reports(max_reports=50)
        return rid

    with ThreadPoolExecutor(max_workers=12) as pool:
        futs = [pool.submit(_worker, i) for i in range(12)]
        ids = [f.result(timeout=30.0) for f in futs]

    assert len(set(ids)) == 12
    assert reports_db.get_report_count() == 12

    # Verify WAL mode + strictly valid RFC-8259 JSON stored (zero NaN/Infinity tokens).
    conn = sqlite3.connect(db_file)
    try:
        journal = conn.execute("PRAGMA journal_mode").fetchone()[0]
        assert str(journal).lower() == "wal"
        rows = conn.execute(
            "SELECT prices_snapshot, technicals_snapshot, pipeline_state FROM reports"
        ).fetchall()
        assert len(rows) == 12
        for prices_raw, tech_raw, state_raw in rows:
            _strict_json_loads(prices_raw)
            _strict_json_loads(tech_raw)
            _strict_json_loads(state_raw)
    finally:
        conn.close()


@pytest.mark.asyncio
async def test_run_write_tx_retries_transient_sqlite_locked_error_and_succeeds(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """run_write_tx retries transient SQLite `database is locked` errors and propagates non-lock errors."""
    eng = await _init_file_sqlite_engine(tmp_path, "retry_lock.db", monkeypatch)
    try:
        attempts = {"n": 0}

        async def flaky_write(conn: Any) -> str:
            attempts["n"] += 1
            if attempts["n"] <= 2:
                raise OperationalError(
                    "UPDATE pipeline_runs",
                    {},
                    sqlite3.OperationalError("database is locked"),
                )
            await conn.execute(text("SELECT 1"))
            return "recovered"

        result = await db_engine.run_write_tx(
            flaky_write,
            engine=eng,
            max_retries=4,
            base_delay=0.005,
        )
        assert result == "recovered"
        assert attempts["n"] == 3

        # Non-lock error propagates immediately on attempt 1 (no pointless retries).
        bad_attempts = {"n": 0}

        async def permanent_error(_conn: Any) -> None:
            bad_attempts["n"] += 1
            raise ValueError("schema invariant broken")

        with pytest.raises(ValueError, match="schema invariant"):
            await db_engine.run_write_tx(permanent_error, engine=eng, max_retries=4, base_delay=0.005)
        assert bad_attempts["n"] == 1
    finally:
        await db_engine.dispose_engine()


@pytest.mark.asyncio
async def test_execute_batch_three_stocks_four_specialists_commits_before_launch_on_file_sqlite(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """_execute_batch commits all 12 run rows BEFORE launching workers on real file SQLite."""
    eng = await _init_file_sqlite_engine(tmp_path, "batch_12.db", monkeypatch)
    try:
        async with eng.begin() as conn:
            await agent_repo.ensure_builtin_agents(conn)
            agents = await agent_repo.list_agents(conn, user_email="batch@example.com")
            agent_ids = [a.id for a in agents[:4]]
            assert len(agent_ids) == 4
            record = await batch_svc.create_batch(
                conn,
                user_email="batch@example.com",
                tickers=["NVDA", "AMD", "0700.HK"],
                agent_ids=agent_ids,
                skip_hours=0,
            )

        observed_visible_on_launch: list[bool] = []

        async def fake_launch_run(run_id: str, **_: Any) -> None:
            # Independent connection MUST already see the committed run row (zero uncommitted lock!).
            async with eng.connect() as check_conn:
                row = (
                    await check_conn.execute(
                        text("SELECT status FROM pipeline_runs WHERE run_id = :rid"),
                        {"rid": run_id},
                    )
                ).first()
                observed_visible_on_launch.append(row is not None and row[0] == "pending")

            async def _mark_done(conn: Any) -> None:
                await signal_repo.update_run_status(
                    conn,
                    run_id,
                    status="completed",
                    finished_at=datetime.now(timezone.utc),
                )

            await db_engine.run_write_tx(_mark_done, engine=eng)

        monkeypatch.setattr(pipeline_routes.runner, "launch_run", fake_launch_run)

        await pipeline_routes._execute_batch(
            record["id"],
            "batch@example.com",
            {"agent_ids": agent_ids, "dry_run": False},
        )

        assert len(observed_visible_on_launch) == 12
        assert all(observed_visible_on_launch)

        async with eng.connect() as conn:
            final_batch = await batch_svc.get_batch(conn, record["id"])

        assert final_batch["status"] == "completed"
        assert final_batch["done_count"] == 3
        assert final_batch["failed_count"] == 0
    finally:
        await db_engine.dispose_engine()


# ══════════════════════════════════════════════════════════════════
# 5–7. Runner Ordering, Closed-Loop Safety & SSE Race Resilience
# ══════════════════════════════════════════════════════════════════


@pytest.mark.asyncio
async def test_terminal_status_persisted_before_sse_completed_and_failed_events(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Terminal DB status is committed BEFORE emitting pipeline_completed / pipeline_failed SSE."""
    import workflows.weekly_analysis as weekly_analysis

    timeline: list[str] = []

    async def spy_db_update(run_id: str, **kwargs: Any) -> None:
        if kwargs.get("status") in ("completed", "failed"):
            await asyncio.sleep(0.02)
            timeline.append(f"db:{kwargs['status']}:{run_id}")

    async def spy_persist_card(_draft: Any, _state: Any = None) -> int:
        timeline.append("db:card")
        return 77

    async def noop_metrics(*_args: Any, **_kwargs: Any) -> None:
        return None

    async def noop_verdict(*_args: Any, **_kwargs: Any) -> None:
        return None

    monkeypatch.setattr(runner, "_db_update", spy_db_update)
    monkeypatch.setattr(runner, "_persist_card", spy_persist_card)
    monkeypatch.setattr(runner, "_persist_metrics", noop_metrics)
    monkeypatch.setattr(runner, "_maybe_autogenerate_verdict", noop_verdict)

    orig_offer = runner._offer

    async def spy_offer(q: asyncio.Queue, event: Any) -> None:
        if event is not None and event.event in ("pipeline_completed", "pipeline_failed"):
            timeline.append(f"sse:{event.event}:{event.run_id}")
        await orig_offer(q, event)

    monkeypatch.setattr(runner, "_offer", spy_offer)

    loop = asyncio.get_running_loop()

    # 1. Success path: db:completed must happen BEFORE sse:pipeline_completed.
    monkeypatch.setattr(
        weekly_analysis,
        "run_sector_analysis",
        lambda **_: {"pipeline_state": _make_state("NVDA"), "report_id": 1, "confidence": 8.0},
    )
    runner._register_queue("run-ok")
    try:
        await asyncio.to_thread(
            runner._execute_pipeline,
            "run-ok", "NVDA", "ai_semiconductors", "u@x.com", 1, "Analyst", "", 1, 1, "", loop,
        )
        await asyncio.sleep(0.02)
    finally:
        runner.drop_queue("run-ok")

    assert timeline.index("db:completed:run-ok") < timeline.index("sse:pipeline_completed:run-ok")

    # 2. Failure path: db:failed must happen BEFORE sse:pipeline_failed.
    timeline.clear()
    monkeypatch.setattr(
        weekly_analysis,
        "run_sector_analysis",
        lambda **_: {"error": "Upstream provider failed"},
    )
    runner._register_queue("run-fail")
    try:
        await asyncio.to_thread(
            runner._execute_pipeline,
            "run-fail", "NVDA", "ai_semiconductors", "u@x.com", 1, "Analyst", "", 1, 1, "", loop,
        )
        await asyncio.sleep(0.02)
    finally:
        runner.drop_queue("run-fail")

    assert timeline.index("db:failed:run-fail") < timeline.index("sse:pipeline_failed:run-fail")


def test_runner_handles_closed_event_loop_gracefully_without_crashing() -> None:
    """Thread-to-loop helpers safely close coroutines and never raise on a closed event loop."""
    closed_loop = asyncio.new_event_loop()
    closed_loop.close()

    async def _dummy() -> str:
        return "ok"

    # Must not raise RuntimeError("Event loop is closed") and must close coroutine cleanly.
    runner._offer_threadsafe("missing-or-closed", None, closed_loop)
    runner._schedule_coro(_dummy(), closed_loop, label="closed_test")
    assert runner._run_coro_sync(_dummy(), closed_loop, label="closed_sync_test") is None


@pytest.mark.asyncio
async def test_sse_stream_race_rechecks_db_and_emits_terminal_event_when_queue_gone(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """If a run completes between initial DB check and queue lookup, stream_run emits pipeline_completed."""
    running_row = SimpleNamespace(status="running", signal_card_id=None, error=None)
    completed_row = SimpleNamespace(status="completed", signal_card_id=55, error=None)
    reads = [running_row, completed_row]

    async def fake_get_run_for_user(_db: Any, _run_id: str, user_email: str | None = None) -> Any:
        return reads.pop(0)

    monkeypatch.setattr(signal_repo, "get_run_for_user", fake_get_run_for_user)
    monkeypatch.setattr(runner, "get_queue", lambda _rid: None)

    resp = await pipeline_routes.stream_run("run-race", db=MagicMock(), user="u@example.com")
    chunks = [chunk async for chunk in resp.body_iterator]
    assert len(chunks) == 1
    assert chunks[0]["event"] == "pipeline_completed"
    payload = _strict_json_loads(chunks[0]["data"])
    assert payload == {"run_id": "run-race", "status": "completed", "signal_card_id": 55}


# ══════════════════════════════════════════════════════════════════
# 8–13. LLM Client Reliability, Retry/Backoff & DISABLE_DEEPSEEK
# ══════════════════════════════════════════════════════════════════


def test_llm_call_recovers_from_transient_429_503_timeout_and_empty_response(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """call_llm recovers across transient 429, 503, TimeoutError, and empty choices while releasing slots."""
    slot_events: list[str] = []

    class TrackingSlot:
        def acquire(self, timeout: float = 1.0) -> bool:
            slot_events.append("acquire")
            return True

        def release(self) -> None:
            slot_events.append("release")

    empty_resp = MagicMock()
    empty_resp.choices = []

    ok_choice = MagicMock()
    ok_choice.message.content = "Recovered thesis"
    ok_choice.finish_reason = "stop"
    ok_resp = MagicMock()
    ok_resp.choices = [ok_choice]
    ok_resp.usage.prompt_tokens = 120
    ok_resp.usage.completion_tokens = 45
    ok_resp.usage.completion_tokens_details = None

    mock_client = MagicMock()
    mock_client.chat.completions.create.side_effect = [
        RuntimeError("Error code: 429 - Too Many Requests"),
        RuntimeError("503 Service Unavailable"),
        TimeoutError("Read timed out"),
        empty_resp,
        ok_resp,
    ]

    monkeypatch.setattr(llm_client, "_get_client", lambda: mock_client)
    monkeypatch.setattr(llm_client, "_llm_slots", TrackingSlot())
    monkeypatch.setattr(llm_client, "LLM_MAX_RETRIES", 4)
    monkeypatch.setattr(llm_client, "_retry_delay", lambda attempt, exc=None: 0.0)

    llm_client.begin_stage_meter()
    out = llm_client.call_llm("analyze NVDA", model="google/gemma-4-31b-it")
    meter = llm_client.stage_meter()

    assert out == "Recovered thesis"
    assert mock_client.chat.completions.create.call_count == 5
    assert meter["retries"] == 4
    assert meter["outcome"] == "ok"
    # Slot acquired & released cleanly on every attempt (never held across sleep!).
    assert slot_events == ["acquire", "release"] * 5


def test_llm_retry_delay_preserves_jitter_at_cap_and_honors_retry_after(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Rate-limit retries stay jittered below _MAX_RETRY_DELAY (no 20.0s thundering herd) and honor Retry-After."""
    monkeypatch.setattr(llm_client, "LLM_RETRY_BASE_DELAY", 2.0)

    rate_err = RuntimeError("429 Too Many Requests")
    # Sample multiple draws at attempt=2 (where uncapped 15 * 4 = 60s >> 20s cap).
    draws = [llm_client._retry_delay(2, rate_err) for _ in range(25)]
    assert all(15.0 <= d <= llm_client._MAX_RETRY_DELAY for d in draws)
    assert len(set(round(d, 4) for d in draws)) > 1  # Not collapsed to flat 20.0!

    # Numeric Retry-After header is respected and bounded by _MAX_RETRY_DELAY.
    exc_with_header = RuntimeError("429 rate limited")
    exc_with_header.response = SimpleNamespace(headers={"Retry-After": "8"})  # type: ignore[attr-defined]
    ra_delay = llm_client._retry_delay(0, exc_with_header)
    assert 6.5 <= ra_delay <= 8.0

    # Oversized Retry-After is still capped at _MAX_RETRY_DELAY.
    exc_huge = RuntimeError("429 rate limited")
    exc_huge.response = SimpleNamespace(headers={"Retry-After": "120"})  # type: ignore[attr-defined]
    assert llm_client._retry_delay(0, exc_huge) <= llm_client._MAX_RETRY_DELAY


def test_llm_gemini_resource_exhausted_retries_while_permanent_quota_fails_fast(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Gemini RESOURCE_EXHAUSTED / 529 / 408 retry, while permanent key/billing limits fail fast."""
    assert llm_client._is_retryable(RuntimeError("429 RESOURCE_EXHAUSTED: quota burst")) is True
    assert llm_client._is_retryable(RuntimeError("HTTP 529 Overloaded")) is True
    assert llm_client._is_retryable(RuntimeError("HTTP 408 Request Timeout")) is True

    # Permanent errors must NOT retry (avoid burning 60s per dead worker).
    assert llm_client._is_retryable(RuntimeError("403 Key limit exceeded")) is False
    assert llm_client._is_retryable(RuntimeError("429 insufficient_quota")) is False
    assert llm_client._is_retryable(RuntimeError("401 invalid_api_key")) is False

    mock_client = MagicMock()
    mock_client.chat.completions.create.side_effect = RuntimeError("403 Key limit exceeded")
    monkeypatch.setattr(llm_client, "_get_client", lambda: mock_client)
    monkeypatch.setattr(llm_client, "LLM_MAX_RETRIES", 3)

    with pytest.raises(RuntimeError, match="Key limit exceeded"):
        llm_client.call_llm("prompt", model="google/gemini-2.5-flash")
    assert mock_client.chat.completions.create.call_count == 1


def test_llm_disable_deepseek_blocks_health_check_call_llm_and_metadata_with_zero_network(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """DISABLE_DEEPSEEK=1 hard-blocks DeepSeek across check_llm_health, call_llm, call_llm_with_metadata, and settings."""
    monkeypatch.setenv("DISABLE_DEEPSEEK", "1")
    llm_client.clear_llm_health_cache()

    openai_spy = MagicMock(side_effect=AssertionError("OpenAI client must NEVER be instantiated for DeepSeek"))
    monkeypatch.setattr(llm_client, "OpenAI", openai_spy)

    # 1. check_llm_health blocks DeepSeek model, DeepSeek base URL, and DeepSeek provider.
    with pytest.raises(llm_client.LLMHealthCheckError, match="DISABLE_DEEPSEEK"):
        llm_client.check_llm_health(model="deepseek/deepseek-v4-flash", force=True)

    with pytest.raises(llm_client.LLMHealthCheckError, match="DISABLE_DEEPSEEK"):
        llm_client.check_llm_health(
            base_url="https://api.deepseek.com",
            model="custom-alias",
            force=True,
        )

    monkeypatch.setattr(llm_client, "LLM_PROVIDER", "deepseek")
    monkeypatch.setattr(llm_client, "LLM_BASE_URL", "https://proxy.internal/v1")
    with pytest.raises(llm_client.LLMHealthCheckError, match="DISABLE_DEEPSEEK"):
        llm_client.check_llm_health(model="alias-model", force=True)

    # 2. call_llm and call_llm_with_metadata block DeepSeek provider even with alias model name.
    with pytest.raises(RuntimeError, match="DISABLE_DEEPSEEK"):
        llm_client.call_llm("hello", model="alias-model")

    with pytest.raises(RuntimeError, match="DISABLE_DEEPSEEK"):
        llm_client.call_llm_with_metadata("hello", model="alias-model")

    openai_spy.assert_not_called()

    # 3. config/settings.py OpenRouter fallback avoids DeepSeek when DISABLE_DEEPSEEK=1.
    import config.settings as cfg_settings

    monkeypatch.delenv("REASONING_MODEL", raising=False)
    monkeypatch.delenv("FAST_MODEL", raising=False)
    monkeypatch.setenv("LLM_PROVIDER", "openrouter")
    reloaded = importlib.reload(cfg_settings)
    assert "deepseek" not in reloaded.REASONING_MODEL.lower()
    assert "deepseek" not in reloaded.FAST_MODEL.lower()


def test_llm_client_disables_sdk_double_retry_and_closes_byo_client_and_resets_last_model(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """OpenAI clients set max_retries=0, transient BYO clients close on exit, and reset_token_meter clears last_model."""
    created_clients: list[tuple[dict[str, Any], MagicMock]] = []

    def _fake_openai(**kwargs: Any) -> MagicMock:
        client = MagicMock()
        choice = MagicMock()
        choice.message.content = "BYO answer"
        choice.finish_reason = "stop"
        resp = MagicMock()
        resp.choices = [choice]
        resp.usage.prompt_tokens = 10
        resp.usage.completion_tokens = 5
        resp.usage.completion_tokens_details = None
        client.chat.completions.create.return_value = resp
        created_clients.append((kwargs, client))
        return client

    monkeypatch.setattr(llm_client, "OpenAI", _fake_openai)
    monkeypatch.setattr(llm_client, "_client", None)
    monkeypatch.setattr(llm_client, "LLM_PROVIDER", "openrouter")
    monkeypatch.setattr(llm_client, "LLM_BASE_URL", "https://openrouter.ai/api/v1")

    # 1. Singleton _get_client disables SDK hidden retry loop (max_retries=0).
    llm_client._get_client()
    assert created_clients[0][0]["max_retries"] == 0

    # 2. Transient BYO client sets max_retries=0 and closes cleanly after call_llm.
    with llm_client.llm_credentials_override(
        api_key="sk-byo-test",
        base_url="https://openrouter.ai/api/v1",
        model="google/gemma-4-31b-it",
    ):
        ans = llm_client.call_llm("hello")
    assert ans == "BYO answer"
    assert created_clients[1][0]["max_retries"] == 0
    created_clients[1][1].close.assert_called_once()

    # 3. reset_token_meter clears stale last_model on pooled threads.
    assert llm_client.get_last_model() == "google/gemma-4-31b-it"
    llm_client.reset_token_meter()
    assert llm_client.get_last_model() == ""
    assert llm_client.get_token_meter() == (0, 0)


def test_llm_call_with_metadata_guards_malformed_none_response_and_recovers(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """call_llm_with_metadata retries None response, missing message, and finish_reason='aborted'."""
    bad_msg_choice = SimpleNamespace(message=None, finish_reason="stop")
    aborted_choice = SimpleNamespace(
        message=SimpleNamespace(content="partial"),
        finish_reason="aborted",
    )
    ok_choice = SimpleNamespace(
        message=SimpleNamespace(content="Clean structured reply"),
        finish_reason="stop",
    )
    ok_usage = SimpleNamespace(prompt_tokens=80, completion_tokens=30, completion_tokens_details=None)

    mock_client = MagicMock()
    mock_client.chat.completions.create.side_effect = [
        None,
        SimpleNamespace(choices=[bad_msg_choice], usage=None),
        SimpleNamespace(choices=[aborted_choice], usage=ok_usage),
        SimpleNamespace(choices=[ok_choice], usage=ok_usage),
    ]

    monkeypatch.setattr(llm_client, "_get_client", lambda: mock_client)
    monkeypatch.setattr(llm_client, "LLM_MAX_RETRIES", 3)
    monkeypatch.setattr(llm_client, "_retry_delay", lambda attempt, exc=None: 0.0)

    res = llm_client.call_llm_with_metadata("analyze", model="google/gemma-4-31b-it")
    assert res.ok is True
    assert res.content == "Clean structured reply"
    assert res.prompt_tokens == 80
    assert res.completion_tokens == 30
    assert mock_client.chat.completions.create.call_count == 4


# ══════════════════════════════════════════════════════════════════
# 14–16. NaN/Inf Sanitization & Market Data Partial-Failure Resilience
# ══════════════════════════════════════════════════════════════════


@pytest.mark.asyncio
async def test_nan_inf_sanitization_end_to_end_signal_card_and_sse(
    engine: AsyncEngine,
) -> None:
    """NaN/Inf in PipelineState telemetry are sanitized to None across DB persist, API schema, and SSE."""
    corrupt_state = _make_state(
        "NVDA",
        confidence=float("nan"),
        prices=[
            {
                "ticker": "NVDA",
                "price": 130.5,
                "change_1w_pct": float("nan"),
                "pe_ratio": float("inf"),
                "profit_margin": float("-inf"),
                "error": None,
            }
        ],
        technicals=[
            {
                "ticker": "NVDA",
                "rsi_14": float("nan"),
                "volatility_20d": float("inf"),
                "macd_line": 1.25,
                "error": None,
            }
        ],
    )
    corrupt_state.rag_metadata = {"scores": [0.85, float("nan")], "same_ticker_share": float("inf")}
    corrupt_state.confidence_breakdown = {"price_data": 2.0, "macro_data": float("nan")}

    draft = signal_extractor.from_pipeline_state(
        state=corrupt_state,
        run_id="run-nan-1",
        ticker="NVDA",
        user_email="u@example.com",
        agent_id=1,
    )

    # Raw draft payload must already be strict RFC-8259 JSON serializable!
    json.dumps(draft.model_dump(mode="json"), allow_nan=False)

    async with engine.begin() as conn:
        card_id = await signal_repo.create_signal_card(
            conn,
            **draft.model_dump(exclude={"created_at"}),
        )
        loaded = await signal_repo.get_signal_card(conn, card_id, user_email="u@example.com")

    assert loaded is not None
    # FastAPI / Pydantic serialization must emit strict JSON with zero NaN/Inf.
    serialized = loaded.model_dump_json()
    parsed = _strict_json_loads(serialized)
    assert parsed["price_snapshot"][0]["pe_ratio"] is None
    assert parsed["price_snapshot"][0]["change_1w_pct"] is None
    assert parsed["technical_snapshot"][0]["rsi_14"] is None
    assert parsed["technical_snapshot"][0]["macd_line"] == 1.25

    # SSE completion event also sanitizes NaN confidence cleanly.
    loop = asyncio.get_running_loop()
    q = runner._register_queue("run-nan-sse")
    try:
        bridge = runner._ProgressBridge("run-nan-sse", loop)
        bridge.finalize_success({"report_id": 1, "confidence": float("nan")}, signal_card_id=card_id)
        ev = await asyncio.wait_for(q.get(), timeout=1.0)
        assert ev is not None
        assert ev.data["confidence"] is None
        _strict_json_loads(ev.model_dump_json())
    finally:
        runner.drop_queue("run-nan-sse")


def test_yahoo_finance_info_failure_and_nan_close_degrade_gracefully(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """stock.info rate-limit failure or NaN/Inf bars/ratios degrade cleanly instead of killing the ticker."""
    dates = pd.date_range("2026-01-01", periods=30, freq="B")
    closes = [100.0 + i for i in range(29)] + [float("nan")]  # Trailing intraday NaN bar!
    hist = pd.DataFrame(
        {
            "Open": closes,
            "High": closes,
            "Low": closes,
            "Close": closes,
            "Volume": [1_000_000.0] * 29 + [float("nan")],
        },
        index=dates,
    )

    # Case 1: stock.info raises HTTP 429, hist has trailing NaN bar -> still returns last valid price!
    class RateLimitedTicker:
        @property
        def info(self) -> dict[str, Any]:
            raise RuntimeError("429 Too Many Requests from Yahoo quoteSummary")

        def history(self, **_kwargs: Any) -> pd.DataFrame:
            return hist

    monkeypatch.setattr(yahoo_finance.yf, "Ticker", lambda _t: RateLimitedTicker())
    snap = yahoo_finance.get_stock_snapshot("0700.HK")
    assert snap["error"] is None
    assert snap["price"] == 128.0
    assert snap["change_1w_pct"] is not None
    assert snap["volume"] == 1_000_000
    json.dumps(snap, allow_nan=False)

    # Case 2: stock.info returns Infinity / NaN ratios -> sanitized to None!
    class CorruptInfoTicker:
        info = {
            "trailingPE": float("inf"),
            "profitMargins": float("nan"),
            "marketCap": 2.5e12,
            "currency": "HKD",
        }

        def history(self, **_kwargs: Any) -> pd.DataFrame:
            return hist

    monkeypatch.setattr(yahoo_finance.yf, "Ticker", lambda _t: CorruptInfoTicker())
    snap2 = yahoo_finance.get_stock_snapshot("0700.HK")
    assert snap2["error"] is None
    assert snap2["pe_ratio"] is None
    assert snap2["profit_margin"] is None
    assert snap2["market_cap"] == 2.5e12
    json.dumps(snap2, allow_nan=False)


def test_technical_analysis_handles_nan_inf_intraday_bars_and_zero_volume(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """compute_technicals strips NaN/Inf intraday rows and emits 100% finite JSON-safe indicators."""
    dates = pd.date_range("2025-06-01", periods=65, freq="B")
    rng = np.random.default_rng(7)
    base_close = 100.0 + np.cumsum(rng.normal(0.0, 1.0, size=65))
    base_close[-1] = np.nan
    base_close[-2] = np.inf
    vols = np.zeros(65, dtype=float)
    vols[-3] = np.nan

    hist = pd.DataFrame(
        {
            "Open": base_close,
            "High": base_close + 1.0,
            "Low": base_close - 1.0,
            "Close": base_close,
            "Volume": vols,
        },
        index=dates,
    )

    monkeypatch.setattr(technical_analysis, "get_price_history", lambda _t, period="1y": hist)
    monkeypatch.setattr(technical_analysis, "_cached_history", lambda *_a, **_kw: pd.DataFrame())

    ta = technical_analysis.compute_technicals("NVDA")
    assert ta["error"] is None
    assert ta["current_price"] is not None and math.isfinite(ta["current_price"])
    assert ta["volume_ratio"] is None  # Zero 20d avg volume -> None, not Inf/NaN
    # Strict RFC-8259 check across ALL computed indicator keys!
    json.dumps(ta, allow_nan=False)


# ══════════════════════════════════════════════════════════════════
# 17–20. Nodes Partial-Failure Resilience & Shared Fetch Deduplication
# ══════════════════════════════════════════════════════════════════


def test_fetch_node_survives_chromadb_lock_and_partial_source_failures(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """ChromaDB SQLite lock or failing macro/filings/context never crashes fetch_node."""
    state = _make_state("NVDA", prices=[], technicals=[])
    state.articles = []

    monkeypatch.setattr(
        wf_nodes,
        "_fetch_news",
        lambda _s: [
            {
                "title": "NVDA headline",
                "source": "Reuters",
                "link": "https://example.com/1",
                "published": "2026-06-01",
                "summary": "Summary",
                "relevance": "ticker:NVDA",
            }
        ],
    )
    monkeypatch.setattr(
        wf_nodes,
        "_fetch_prices",
        lambda _t: [{"ticker": "NVDA", "price": 130.0, "error": None}],
    )
    monkeypatch.setattr(
        wf_nodes,
        "_fetch_technicals",
        lambda _t: [{"ticker": "NVDA", "rsi_14": 55.0, "error": None}],
    )
    monkeypatch.setattr(wf_nodes, "_fetch_filings", lambda _t: (_ for _ in ()).throw(RuntimeError("SEC 429")))
    monkeypatch.setattr(wf_nodes, "_fetch_macro", lambda: (_ for _ in ()).throw(TimeoutError("FRED timeout")))
    monkeypatch.setattr(wf_nodes, "_fetch_market_context", lambda _t: None)
    monkeypatch.setattr(wf_nodes, "rag_is_available", lambda: True)
    monkeypatch.setattr(
        wf_nodes,
        "rag_ingest_articles",
        lambda *_a, **_kw: (_ for _ in ()).throw(sqlite3.OperationalError("database is locked")),
    )

    out = wf_nodes.fetch_node(state)
    assert len(out.prices) == 1
    assert len(out.articles) == 1
    assert out.filings == []
    assert out.macro_data == {}
    assert out.market_context == []
    ingest_exec = next(n for n in out.node_executions if n.node_name == "ingest_vectordb")
    assert ingest_exec.decision == "error_skipped"


def test_fetch_node_caches_filings_macro_and_market_context_across_four_specialists(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """4 parallel specialists for the same ticker hit macro, filings, and market_context only ONCE; .HK skips SEC."""
    shared_fetch.clear_shared_fetch_cache()
    monkeypatch.setattr(shared_fetch, "_FORCE", True)

    counts = {"filings": 0, "macro": 0, "context": 0}
    barrier = threading.Barrier(4)

    def fake_filings(ticker: str, **_kwargs: Any) -> list[dict[str, Any]]:
        counts["filings"] += 1
        time.sleep(0.03)
        return [{"ticker": ticker, "type": "10-K", "date": "2026-02-20", "text_total_chars": 1200}]

    def fake_macro() -> dict[str, Any]:
        counts["macro"] += 1
        time.sleep(0.03)
        return {"_meta": {"api_status": "ok", "indicators_fetched": 6}, "DGS10": {"value": 4.2}}

    def fake_context(tickers: list[str]) -> list[dict[str, Any]]:
        counts["context"] += 1
        time.sleep(0.03)
        return [{"ticker": t, "next_earnings": "2026-08-26"} for t in tickers]

    monkeypatch.setattr(wf_nodes, "get_filings_with_text", fake_filings)
    monkeypatch.setattr(wf_nodes, "get_macro_snapshot", fake_macro)
    monkeypatch.setattr("data_sources.market_context.context_for_tickers", fake_context)

    def _specialist_fetch() -> tuple[list[dict], dict, list[dict]]:
        barrier.wait(timeout=5.0)
        return (
            wf_nodes._fetch_filings(["NVDA"]),
            wf_nodes._fetch_macro(),
            wf_nodes._fetch_market_context(["NVDA"]),
        )

    try:
        with ThreadPoolExecutor(max_workers=4) as pool:
            results = [f.result(timeout=10.0) for f in [pool.submit(_specialist_fetch) for _ in range(4)]]

        assert len(results) == 4
        assert counts == {"filings": 1, "macro": 1, "context": 1}

        # HKEX tickers skip US SEC EDGAR entirely (0 extra calls).
        assert wf_nodes._fetch_filings(["0700.HK"]) == []
        assert counts["filings"] == 1
    finally:
        shared_fetch.clear_shared_fetch_cache()


def test_shared_fetch_timeout_breaks_out_instead_of_infinite_loop(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """When an in-flight shared_fetch owner hangs past timeout, waiters break out and fetch directly."""
    shared_fetch.clear_shared_fetch_cache()
    monkeypatch.setattr(shared_fetch, "_FORCE", True)
    monkeypatch.setattr(shared_fetch, "INFLIGHT_WAIT_TIMEOUT_SECONDS", 0.05)

    release_owner = threading.Event()
    owner_started = threading.Event()

    def slow_loader() -> list[str]:
        owner_started.set()
        release_owner.wait(timeout=5.0)
        return ["owner-result"]

    def fast_fallback_loader() -> list[str]:
        return ["fallback-result"]

    try:
        owner_thread = threading.Thread(
            target=lambda: shared_fetch.cached_call("test_hang", ("NVDA",), slow_loader),
            daemon=True,
        )
        owner_thread.start()
        assert owner_started.wait(timeout=2.0)

        started = time.monotonic()
        res = shared_fetch.cached_call("test_hang", ("NVDA",), fast_fallback_loader)
        elapsed = time.monotonic() - started

        assert res == ["fallback-result"]
        assert elapsed < 1.0  # Returned promptly after 50ms timeout instead of looping forever!
    finally:
        release_owner.set()
        owner_thread.join(timeout=2.0)
        shared_fetch.clear_shared_fetch_cache()


def test_analyze_and_save_nodes_degrade_gracefully_on_auxiliary_and_legacy_db_errors(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """analyze_node tolerates auxiliary formatter errors, and save_node tolerates legacy reports.db errors."""
    state = _make_state("NVDA")

    monkeypatch.setattr(wf_nodes, "rag_is_available", lambda: False)
    monkeypatch.setattr(
        wf_nodes,
        "format_macro_for_prompt",
        lambda _m: (_ for _ in ()).throw(ValueError("bad macro format")),
    )
    monkeypatch.setattr(
        "data_sources.market_context.format_market_context",
        lambda _c: (_ for _ in ()).throw(KeyError("bad context")),
    )
    monkeypatch.setattr(
        wf_nodes,
        "detect_anomalies",
        lambda _t: (_ for _ in ()).throw(ZeroDivisionError("bad technical")),
    )
    monkeypatch.setattr(wf_nodes, "call_llm", lambda *_a, **_kw: _VALID_ANALYSIS)

    analyzed = wf_nodes.analyze_node(state)
    assert "BULLISH on NVDA" in analyzed.analysis_text

    # Legacy reports.db failure must NOT abort save_node (FastAPI persists signal_cards next).
    monkeypatch.setattr(
        wf_nodes,
        "save_report_from_state",
        lambda _s: (_ for _ in ()).throw(sqlite3.OperationalError("attempt to write a readonly database")),
    )
    saved = wf_nodes.save_node(analyzed)
    assert saved.report_id is None
    save_exec = next(n for n in saved.node_executions if n.node_name == "save_to_db")
    assert save_exec.decision == "legacy_db_error"
