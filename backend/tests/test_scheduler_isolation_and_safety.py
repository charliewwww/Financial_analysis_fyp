"""
Cycle 244 Track 244A — Transaction isolation and shutdown safety tests for
``app.services.scheduler``.

Exactly 5 pytest tests verifying:
  1. ``run_resolution_cycle()`` executes prediction and verdict resolution in
     two separate ``engine.begin()`` transactions and returns ``errors == []``
     on full success.
  2. An exception in ``prediction_resolver.resolve_predictions`` rolls back
     only transaction #1; ``accuracy_resolver.run_resolution`` still executes
     and commits in transaction #2 while recording ``"predictions: RuntimeError"``.
  3. An exception in ``accuracy_resolver.run_resolution`` rolls back only
     transaction #2; already-committed predictions remain counted and committed
     while recording ``"verdicts: ValueError"``.
  4. ``_safe_reap()`` clamps non-positive ``stale_run_timeout_minutes``
     (``0``, ``-5``, ``None``) to ``1`` minute before calling
     ``signal_repo.fail_stale_runs``.
  5. ``stop_scheduler()`` ignores exceptions from ``scheduler.shutdown(wait=False)``,
     still clears ``app.state.scheduler = None`` in ``finally``, and handles
     missing or already-stopped schedulers cleanly.
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.services import scheduler as scheduler_mod


class _TrackingEngine:
    """Minimal async engine double recording every ``begin()`` transaction."""

    def __init__(self) -> None:
        self.transactions: list[dict[str, object]] = []

    @asynccontextmanager
    async def begin(self):
        tx_index = len(self.transactions) + 1
        conn = SimpleNamespace(tx_index=tx_index)
        record: dict[str, object] = {
            "index": tx_index,
            "conn": conn,
            "committed": False,
            "rolled_back": False,
        }
        self.transactions.append(record)
        try:
            yield conn
        except Exception:
            record["rolled_back"] = True
            raise
        else:
            record["committed"] = True


@pytest.mark.asyncio
async def test_run_resolution_cycle_isolates_two_transactions_on_success(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Test 1: Predictions and verdicts run in two separate committed transactions."""
    engine = _TrackingEngine()
    seen_conns: list[object] = []

    async def fake_resolve_predictions(db) -> int:
        seen_conns.append(db)
        return 4

    async def fake_run_resolution(db) -> dict[str, object]:
        seen_conns.append(db)
        return {"resolved": 3, "lessons_updated": True}

    monkeypatch.setattr(scheduler_mod, "get_engine", lambda: engine)
    monkeypatch.setattr(
        scheduler_mod.prediction_resolver,
        "resolve_predictions",
        fake_resolve_predictions,
    )
    monkeypatch.setattr(
        scheduler_mod.accuracy_resolver,
        "run_resolution",
        fake_run_resolution,
    )

    summary = await scheduler_mod.run_resolution_cycle()

    assert len(engine.transactions) == 2
    assert engine.transactions[0]["committed"] is True
    assert engine.transactions[0]["rolled_back"] is False
    assert engine.transactions[1]["committed"] is True
    assert engine.transactions[1]["rolled_back"] is False
    assert seen_conns[0] is not seen_conns[1]
    assert summary == {
        "predictions_resolved": 4,
        "verdicts_resolved": 3,
        "lessons_updated": True,
        "errors": [],
    }


@pytest.mark.asyncio
async def test_run_resolution_cycle_runs_verdicts_when_predictions_fail(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Test 2: RuntimeError in prediction_resolver never blocks accuracy_resolver."""
    engine = _TrackingEngine()

    async def failing_predictions(db) -> int:
        raise RuntimeError("price feed unreachable")

    async def succeeding_verdicts(db) -> dict[str, object]:
        return {"resolved": 2, "lessons_updated": True}

    monkeypatch.setattr(scheduler_mod, "get_engine", lambda: engine)
    monkeypatch.setattr(
        scheduler_mod.prediction_resolver,
        "resolve_predictions",
        failing_predictions,
    )
    monkeypatch.setattr(
        scheduler_mod.accuracy_resolver,
        "run_resolution",
        succeeding_verdicts,
    )

    summary = await scheduler_mod.run_resolution_cycle()

    assert len(engine.transactions) == 2
    assert engine.transactions[0]["committed"] is False
    assert engine.transactions[0]["rolled_back"] is True
    assert engine.transactions[1]["committed"] is True
    assert engine.transactions[1]["rolled_back"] is False
    assert summary == {
        "predictions_resolved": 0,
        "verdicts_resolved": 2,
        "lessons_updated": True,
        "errors": ["predictions: RuntimeError"],
    }


@pytest.mark.asyncio
async def test_run_resolution_cycle_keeps_committed_predictions_when_verdicts_fail(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Test 3: ValueError in accuracy_resolver never rolls back committed predictions."""
    engine = _TrackingEngine()

    async def succeeding_predictions(db) -> int:
        return 6

    async def failing_verdicts(db) -> dict[str, object]:
        raise ValueError("malformed verdict row")

    monkeypatch.setattr(scheduler_mod, "get_engine", lambda: engine)
    monkeypatch.setattr(
        scheduler_mod.prediction_resolver,
        "resolve_predictions",
        succeeding_predictions,
    )
    monkeypatch.setattr(
        scheduler_mod.accuracy_resolver,
        "run_resolution",
        failing_verdicts,
    )

    summary = await scheduler_mod.run_resolution_cycle()

    assert len(engine.transactions) == 2
    assert engine.transactions[0]["committed"] is True
    assert engine.transactions[0]["rolled_back"] is False
    assert engine.transactions[1]["committed"] is False
    assert engine.transactions[1]["rolled_back"] is True
    assert summary == {
        "predictions_resolved": 6,
        "verdicts_resolved": 0,
        "lessons_updated": False,
        "errors": ["verdicts: ValueError"],
    }


@pytest.mark.asyncio
async def test_safe_reap_clamps_non_positive_timeout_to_one_minute(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Test 4: _safe_reap clamps 0 and negative timeout config to at least 1 minute."""
    engine = _TrackingEngine()
    fail_mock = AsyncMock(return_value=1)

    monkeypatch.setattr(scheduler_mod, "get_engine", lambda: engine)
    monkeypatch.setattr(scheduler_mod.signal_repo, "fail_stale_runs", fail_mock)

    for configured, expected in ((0, 1), (-5, 1), (None, 1), (20, 20)):
        fail_mock.reset_mock()
        monkeypatch.setattr(
            scheduler_mod.settings,
            "stale_run_timeout_minutes",
            configured,
        )

        await scheduler_mod._safe_reap()

        fail_mock.assert_awaited_once()
        kwargs = fail_mock.await_args.kwargs
        assert kwargs["older_than_minutes"] == expected
        assert f"{expected} minutes" in kwargs["reason"]


def test_stop_scheduler_ignores_shutdown_exception_and_clears_state() -> None:
    """Test 5: stop_scheduler tolerates shutdown errors, double-stop, and missing state."""
    failing_sched = MagicMock()
    failing_sched.shutdown.side_effect = RuntimeError("already stopped")
    app = SimpleNamespace(state=SimpleNamespace(scheduler=failing_sched))

    scheduler_mod.stop_scheduler(app)  # type: ignore[arg-type]

    failing_sched.shutdown.assert_called_once_with(wait=False)
    assert app.state.scheduler is None

    # Second call (double-stop) is a safe no-op
    scheduler_mod.stop_scheduler(app)  # type: ignore[arg-type]
    assert app.state.scheduler is None

    # App with no scheduler attribute on state does not raise
    bare_app = SimpleNamespace(state=SimpleNamespace())
    scheduler_mod.stop_scheduler(bare_app)  # type: ignore[arg-type]
    assert getattr(bare_app.state, "scheduler", None) is None
