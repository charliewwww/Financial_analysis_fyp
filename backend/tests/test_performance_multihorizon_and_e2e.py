"""
Wave 2 — Backend Multi-Horizon & Performance API Fortress.

End-to-end verification against real async SQLite DB + FastAPI ASGI app:
  1. `GET /api/v1/evaluations/performance` real-DB integration, filter matrix,
     user isolation, and backward-compatible response schema.
  2. `performance.summarize()` & `performance._equity_curve()` backward
     compatibility, Long/Short vs Long-Only friction math (15 bps US / 40 bps HKEX),
     equal-weighted date bucketing, abstention handling, and corrupt-float safety.
  3. Quorum-gated `chief_strategist.generate_verdict(..., strict_quorum=True,
     persist=True)` real-DB integration (abstention on weak/split benches vs
     firing on strong multi-specialist benches, distinct 5d vs 20d `horizons`,
     and `n >= 5` track-record weighting).
  4. `horizon.py` 5d vs 20d `neutral_band` sqrt-time scaling & mathematical
     safety invariants across all scoring primitives.
  5. `predictions.py` true forecast MAE vs legacy fallback, 5d/20d resolution
     grading, HKEX canonicalization, and friction/excess-return consistency.
"""

from __future__ import annotations

import json
import math
from datetime import datetime, timedelta, timezone
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert, select

from app.core.builtin_agents import BUILTIN_AGENTS
from app.db.repositories import predictions as pred_repo
from app.db.tables import agents, chief_verdicts, predictions, signal_cards
from app.services import chief_strategist, horizon, performance
from app.services.chief_strategist import DEFAULT_QUORUM_POLICY


def _assert_all_floats_finite(obj: Any, path: str = "root") -> None:
    if isinstance(obj, bool) or obj is None:
        return
    if isinstance(obj, float):
        assert math.isfinite(obj), f"Non-finite float at {path}: {obj!r}"
        return
    if isinstance(obj, dict):
        for k, v in obj.items():
            _assert_all_floats_finite(v, f"{path}.{k}")
        return
    if isinstance(obj, (list, tuple)):
        for idx, item in enumerate(obj):
            _assert_all_floats_finite(item, f"{path}[{idx}]")


def _build_real_db_client(db_conn, *, user_email: str = "desk@example.com"):
    """Context manager yielding a FastAPI TestClient wired to the real SQLite `db` fixture."""
    from contextlib import contextmanager

    @contextmanager
    def _ctx():
        with (
            patch("app.main.init_engine", return_value=None),
            patch("app.main.create_all_tables", new_callable=AsyncMock),
            patch("app.main.agent_repo.ensure_builtin_agents_for_engine", new_callable=AsyncMock),
            patch("app.main._reconcile_orphaned_runs", new_callable=AsyncMock),
            patch("app.main.dispose_engine", new_callable=AsyncMock),
            patch("app.main.start_scheduler"),
            patch("app.main.stop_scheduler"),
        ):
            from app.core.auth import get_current_user
            from app.db.engine import get_db
            from app.main import app

            async def _yield_real_db():
                yield db_conn

            async def _yield_user():
                return user_email

            app.dependency_overrides[get_db] = _yield_real_db
            app.dependency_overrides[get_current_user] = _yield_user
            try:
                with TestClient(app, raise_server_exceptions=True) as client:
                    yield client
            finally:
                app.dependency_overrides.clear()

    return _ctx()


async def _seed_builtin_agents(db, user_email: str = "desk@example.com") -> list[int]:
    """Insert the 4 built-in specialist analysts into the SQLite DB and return their IDs."""
    now = datetime.now(timezone.utc)
    ids: list[int] = []
    for spec in BUILTIN_AGENTS:
        aid = (
            await db.execute(
                insert(agents)
                .values(
                    name=spec.name,
                    description=spec.description,
                    identity_layer=spec.identity_layer,
                    is_builtin=1,
                    user_email=user_email,
                    created_at=now,
                )
                .returning(agents.c.id)
            )
        ).scalar_one()
        ids.append(int(aid))
    return ids


# ── Test 1: /api/v1/evaluations/performance Real-DB E2E & Schema ───


@pytest.mark.asyncio
async def test_api_performance_real_db_e2e_filters_and_backward_compatible_schema(db) -> None:
    """GET /api/v1/evaluations/performance runs live against SQLite DB with full filter parity."""
    agent_ids = await _seed_builtin_agents(db, "desk@example.com")
    d1 = datetime(2026, 11, 6, 12, 0, tzinfo=timezone.utc)
    d2 = datetime(2026, 11, 13, 12, 0, tzinfo=timezone.utc)

    c1 = (
        await db.execute(
            insert(signal_cards)
            .values(
                ticker="NVDA", agent_id=agent_ids[0], signal="BULLISH", conviction=4,
                confidence=0.82, signal_type="momentum", validation_score="PASSED",
                created_at=d1, status="active", user_email="desk@example.com",
            )
            .returning(signal_cards.c.id)
        )
    ).scalar_one()
    c2 = (
        await db.execute(
            insert(signal_cards)
            .values(
                ticker="0700.HK", agent_id=agent_ids[1], signal="BEARISH", conviction=4,
                confidence=0.76, signal_type="value", validation_score="PASSED",
                created_at=d2, status="active", user_email="desk@example.com",
            )
            .returning(signal_cards.c.id)
        )
    ).scalar_one()

    await db.execute(
        insert(predictions).values([
            {
                "signal_card_id": c1, "ticker": "NVDA", "price_at_report": 130.0,
                "change_1w_at_report": 3.0, "price_1w_later": 136.5, "actual_change_1w": 5.0,
                "expected_move_pct": 3.5, "probability_up": 0.75, "prediction_correct": True,
                "ai_direction": "BULLISH", "horizon_days": 5, "benchmark_ticker": "SPY",
                "benchmark_return_5d": 1.0, "excess_return_5d": 4.0, "user_email": "desk@example.com",
            },
            {
                "signal_card_id": c2, "ticker": "0700.HK", "price_at_report": 400.0,
                "change_1w_at_report": -2.0, "price_1w_later": 384.0, "actual_change_1w": -4.0,
                "expected_move_pct": -3.0, "probability_up": 0.25, "prediction_correct": True,
                "ai_direction": "BEARISH", "horizon_days": 5, "benchmark_ticker": "2800.HK",
                "benchmark_return_5d": -1.0, "excess_return_5d": -3.0, "user_email": "desk@example.com",
            },
        ])
    )
    await db.execute(
        insert(chief_verdicts).values([
            {
                "ticker": "NVDA", "user_email": "desk@example.com", "action": "BUY", "conviction": 4,
                "actual_change_1w": 5.0, "verdict_correct": True, "horizon_days": 5,
                "probability_up": 0.75, "expected_move_pct": 3.5,
                "benchmark_ticker": "SPY", "benchmark_return_5d": 1.0, "excess_return_5d": 4.0,
                "created_at": d1,
            },
            {
                "ticker": "0700.HK", "user_email": "desk@example.com", "action": "SELL", "conviction": 4,
                "actual_change_1w": -4.0, "verdict_correct": True, "horizon_days": 5,
                "probability_up": 0.25, "expected_move_pct": -3.0,
                "benchmark_ticker": "2800.HK", "benchmark_return_5d": -1.0, "excess_return_5d": -3.0,
                "created_at": d2,
            },
        ])
    )

    with _build_real_db_client(db, user_email="desk@example.com") as client:
        r_all = client.get("/api/v1/evaluations/performance")
        assert r_all.status_code == 200
        body = r_all.json()
        _assert_all_floats_finite(body)

        # Backward-compatible top-level keys preserved 100%
        expected_keys = {
            "horizon_trading_days", "meaningful_min", "meaningful", "effective_n",
            "distinct_decision_dates", "pooled_sources_warning", "statistically_powered",
            "counts", "hit_rate", "directional_hit_rate", "coverage_rate",
            "wilson_low", "wilson_high", "p_value_vs_coin", "p_value_vs_always_up",
            "significant", "avg_followed_return_pct", "avg_excess_followed_pct",
            "baselines", "brier_score", "brier_skill_score", "calibration",
            "by_source", "by_direction", "by_market", "by_agent", "by_conviction",
            "equity_curve", "max_drawdown_pct", "sharpe",
            "long_only_equity_curve", "long_only_sharpe", "long_only_max_drawdown_pct",
            "profit_factor", "payoff_ratio", "avg_cost_bps", "turnover",
            "alerts", "latest", "calls", "filters",
        }
        assert expected_keys.issubset(body.keys())
        assert body["counts"]["scored"] == 4
        assert body["hit_rate"] == 1.0
        assert body["pooled_sources_warning"] is True  # analyst + house on same ticker/dates

        # Filtering to source=house removes pooled-source warning & computes L/S + L/O equity curves
        r_house = client.get("/api/v1/evaluations/performance?source=house&horizon=5")
        assert r_house.status_code == 200
        house = r_house.json()
        assert house["counts"]["scored"] == 2
        assert house["pooled_sources_warning"] is False
        assert house["effective_n"] == 2.0
        assert house["avg_cost_bps"] == 27.5  # avg(15, 40)
        assert len(house["equity_curve"]) == 3  # start + 2 weekly buckets

        # Market filtering isolates US (15 bps) vs HK (40 bps)
        r_us = client.get("/api/v1/evaluations/performance?source=house&market=us")
        assert r_us.status_code == 200
        assert r_us.json()["counts"]["scored"] == 1
        assert r_us.json()["avg_cost_bps"] == 15.0

        r_hk = client.get("/api/v1/evaluations/performance?source=house&market=hk")
        assert r_hk.status_code == 200
        assert r_hk.json()["counts"]["scored"] == 1
        assert r_hk.json()["avg_cost_bps"] == 40.0

        # Date range filter isolates d2 only
        r_date = client.get("/api/v1/evaluations/performance?source=house&date_from=2026-11-10&date_to=2026-11-20")
        assert r_date.status_code == 200
        assert r_date.json()["counts"]["scored"] == 1
        assert r_date.json()["calls"][0]["ticker"] == "0700.HK"


# ── Test 2: performance.summarize() Backward Compat & Corrupt Input Safety ──


def test_performance_summarize_backward_compat_abstentions_and_corrupt_guards() -> None:
    """summarize() stays backward-compatible on sparse legacy calls, tracks NO_EDGE cleanly,
    and never emits NaN/Inf on corrupt floats or booleans."""
    calls = [
        # Minimal legacy call (no market, no probability_up, no benchmark_return)
        {"id": 1, "source": "house", "ticker": "NVDA", "direction": "BUY", "change_pct": 3.0, "correct": True, "created_at": "2026-11-02T10:00:00Z"},
        # Explicit HOLD flat hit
        {"id": 2, "source": "house", "ticker": "MSFT", "direction": "HOLD", "change_pct": 0.6, "correct": True, "created_at": "2026-11-09T10:00:00Z"},
        # Explicit NO_EDGE abstention (must NOT count in scored hits, MUST count in abstained & coverage)
        {"id": 3, "source": "house", "ticker": "TSLA", "direction": "NO_EDGE", "change_pct": -5.0, "correct": None, "created_at": "2026-11-16T10:00:00Z"},
        # Corrupt NaN/Inf/bool payloads ignored safely
        {
            "id": 4, "source": "house", "ticker": "LLY", "direction": "BUY",
            "change_pct": float("nan"), "benchmark_return": float("inf"),
            "probability_up": True, "expected_move_pct": float("-inf"),
            "correct": True, "created_at": "2026-11-23T10:00:00Z",
        },
        # Pending call (no change_pct yet)
        {"id": 5, "source": "house", "ticker": "AAPL", "direction": "BUY", "change_pct": None, "correct": None, "created_at": "2026-11-30T10:00:00Z"},
    ]
    rep = performance.summarize(calls)
    _assert_all_floats_finite(rep)
    assert rep["counts"]["scored"] == 2
    assert rep["counts"]["correct"] == 2
    assert rep["counts"]["directional_scored"] == 1
    assert rep["counts"]["neutral_scored"] == 1
    assert rep["counts"]["abstained"] == 1
    assert rep["counts"]["pending"] == 1
    assert rep["hit_rate"] == 1.0
    assert rep["directional_hit_rate"] == 1.0
    assert rep["coverage_rate"] == round(1 / 3, 4)


# ── Test 3: performance._equity_curve() L/S vs L/O & Exact Friction Math ──


def test_performance_equity_curve_ls_vs_lo_frictions_and_no_edge_exclusion() -> None:
    """_equity_curve equal-weights same-day calls, skips NO_EDGE cleanly, applies 15/40 bps
    frictions to L/S (including AVOID) and 0 bps cash to L/O non-longs."""
    house_calls = [
        # Day 1 (2026-11-02): US BUY (+5% -> +0.0485), HK AVOID (-4% -> L/S +0.0360, L/O 0.0), NO_EDGE (ignored!)
        {"id": 1, "source": "house", "ticker": "NVDA", "direction": "BUY", "change_pct": 5.0, "created_at": "2026-11-02T10:00:00Z", "market": "us"},
        {"id": 2, "source": "house", "ticker": "0700.HK", "direction": "AVOID", "change_pct": -4.0, "created_at": "2026-11-02T15:00:00Z", "market": "hk"},
        {"id": 3, "source": "house", "ticker": "TSLA", "direction": "NO_EDGE", "change_pct": -9.0, "created_at": "2026-11-02T16:00:00Z", "market": "us"},
        # Day 2 (2026-11-09): US BUY (-2% -> -0.0215), HK HOLD (+1% -> 0.0 in both)
        {"id": 4, "source": "house", "ticker": "MSFT", "direction": "BUY", "change_pct": -2.0, "created_at": "2026-11-09T10:00:00Z", "market": "us"},
        {"id": 5, "source": "house", "ticker": "9988.HK", "direction": "HOLD", "change_pct": 1.0, "created_at": "2026-11-09T11:00:00Z", "market": "hk"},
        # Day 3 (2026-11-16): HK SELL (+3% wrong short -> L/S -0.0340, L/O 0.0)
        {"id": 6, "source": "house", "ticker": "1299.HK", "direction": "SELL", "change_pct": 3.0, "created_at": "2026-11-16T10:00:00Z", "market": "hk"},
    ]
    curve = performance._equity_curve(house_calls)
    _assert_all_floats_finite(curve)

    # Exact period returns:
    # Day 1: L/S = (0.0485 + 0.0360) / 2 = +0.04225; L/O = (0.0485 + 0.0) / 2 = +0.02425
    # Day 2: L/S = (-0.0215 + 0.0) / 2 = -0.01075;   L/O = (-0.0215 + 0.0) / 2 = -0.01075
    # Day 3: L/S = -0.0340;                           L/O = 0.0
    ls_eq = 1.0 * (1.0 + 0.04225) * (1.0 - 0.01075) * (1.0 - 0.0340)
    lo_eq = 1.0 * (1.0 + 0.02425) * (1.0 - 0.01075) * 1.0
    assert len(curve["points"]) == 4
    assert curve["points"][-1]["equity"] == round(ls_eq, 4)
    assert curve["long_only_points"][-1]["equity"] == round(lo_eq, 4)
    # Active directional trades = 4 (NVDA BUY, 0700.HK AVOID, MSFT BUY, 1299.HK SELL); NO_EDGE & HOLD excluded
    assert curve["trades"] == 4
    assert curve["avg_cost_bps"] == round((15.0 + 40.0 + 15.0 + 40.0) / 4, 2)
    # L/O avoided the Day 3 HK short loss, so L/O drawdown < L/S drawdown
    assert curve["long_only_max_drawdown_pct"] < curve["max_drawdown_pct"]
    assert curve["profit_factor"] is not None and curve["payoff_ratio"] is not None


# ── Test 4: build_performance() Multi-Horizon Expansion & Isolation ──


@pytest.mark.asyncio
async def test_build_performance_multi_horizon_expansion_never_leaks_5d_returns_to_long_windows(db) -> None:
    """When chief_verdicts carries horizons JSON, 5d scored returns stay strictly on horizon=5
    while medium (63d) and long (252d) legs remain pending (never stamped with 5d change_pct)."""
    now_dt = datetime(2026, 11, 6, 12, 0, tzinfo=timezone.utc)
    horizons_json = json.dumps({
        "short": {"window": "5 trading days", "stance": "BUY", "conviction": 4},
        "medium": {"window": "20 trading days", "stance": "AVOID", "conviction": 4},
        "long": {"window": "6-12 months", "stance": "HOLD", "conviction": 3},
    })
    await db.execute(
        insert(chief_verdicts).values({
            "ticker": "NVDA",
            "user_email": "multi@example.com",
            "action": "BUY",
            "conviction": 4,
            "actual_change_1w": 6.5,
            "verdict_correct": True,
            "horizon_days": 5,
            "probability_up": 0.72,
            "expected_move_pct": 4.0,
            "benchmark_return_5d": 1.2,
            "excess_return_5d": 5.3,
            "horizons": horizons_json,
            "created_at": now_dt,
        })
    )

    h5 = await performance.build_performance(db, user_email="multi@example.com", source="house", horizon="5")
    h63 = await performance.build_performance(db, user_email="multi@example.com", source="house", horizon="63")
    h252 = await performance.build_performance(db, user_email="multi@example.com", source="house", horizon="252")

    assert h5["counts"]["scored"] == 1
    assert h5["counts"]["correct"] == 1
    assert h5["calls"][0]["direction"] == "BUY"
    assert h5["calls"][0]["change_pct"] == 6.5

    assert h63["counts"]["scored"] == 0
    assert h63["counts"]["pending"] == 1
    assert h63["calls"][0]["direction"] == "AVOID"
    assert h63["calls"][0]["change_pct"] is None
    assert h63["calls"][0]["correct"] is None

    assert h252["counts"]["scored"] == 0
    assert h252["counts"]["pending"] == 1
    assert h252["calls"][0]["direction"] == "HOLD"
    assert h252["calls"][0]["change_pct"] is None


# ── Test 5: Quorum-Gated chief_strategist Real-DB E2E (Abstention) ──


@pytest.mark.asyncio
async def test_quorum_gated_chief_strategist_real_db_abstains_and_persists_no_edge(db) -> None:
    """Real SQLite DB integration: split 2v2 signal_cards under strict_quorum=True persist
    action='NO_EDGE' with cleared forecasts, and build_performance tracks it as abstained."""
    agent_ids = await _seed_builtin_agents(db, "quorum@example.com")
    now_dt = datetime.now(timezone.utc)

    # 2 BULLISH vs 2 BEARISH -> split desk MUST abstain under strict_quorum=True!
    signals_data = [
        (agent_ids[0], "BULLISH", 4, "BUY"),
        (agent_ids[1], "BULLISH", 4, "BUY"),
        (agent_ids[2], "BEARISH", 4, "AVOID"),
        (agent_ids[3], "BEARISH", 4, "AVOID"),
    ]
    for aid, sig, conv, stance in signals_data:
        await db.execute(
            insert(signal_cards).values(
                ticker="NVDA",
                agent_id=aid,
                signal=sig,
                conviction=conv,
                confidence=0.85,
                one_line=f"Specialist {aid} is {sig}.",
                validation_score="PASSED",
                raw_pipeline_state=json.dumps({
                    "horizons": {
                        "short": {"window": "5 trading days", "stance": stance, "conviction": conv},
                        "medium": {"window": "20 trading days", "stance": stance, "conviction": conv},
                    }
                }),
                created_at=now_dt,
                status="active",
                user_email="quorum@example.com",
            )
        )

    # Even if an aggressive LLM tries to return BUY, strict_quorum=True MUST gate it to NO_EDGE!
    aggressive_llm = json.dumps({
        "action": "BUY", "conviction": 4, "probability_up": 0.71, "expected_move_pct": 3.2,
        "target_price": 155.0, "stop_price": 125.0,
        "deciding_reason": "Forced call.", "summary": "Forced.", "agreement": "split",
    })
    with patch.object(chief_strategist, "call_llm", new=MagicMock(return_value=aggressive_llm)):
        verdict = await chief_strategist.generate_verdict(
            db=db,
            ticker="NVDA",
            user_email="quorum@example.com",
            persist=True,
            use_lessons=False,
            strict_quorum=True,
            quorum_policy=DEFAULT_QUORUM_POLICY,
        )

    assert verdict is not None
    assert verdict.action == "NO_EDGE"
    assert verdict.conviction == 1
    assert verdict.probability_up is None
    assert verdict.expected_move_pct is None
    assert verdict.target_price is None
    assert verdict.stop_price is None

    # Verify DB row persisted cleanly
    row = (
        await db.execute(
            select(chief_verdicts).where(chief_verdicts.c.user_email == "quorum@example.com")
        )
    ).mappings().one()
    assert row["action"] == "NO_EDGE"
    assert row["conviction"] == 1
    assert row["probability_up"] is None
    assert row["expected_move_pct"] is None

    # Verify build_performance counts it as abstained (0 scored hits/misses)
    perf = await performance.build_performance(db, user_email="quorum@example.com", source="house", horizon="5")
    assert perf["counts"]["abstained"] == 1
    assert perf["counts"]["scored"] == 0


# ── Test 6: Quorum-Gated chief_strategist Real-DB E2E (Strong 3v0 + 5d/20d) ──


@pytest.mark.asyncio
async def test_quorum_gated_chief_strategist_real_db_fires_and_persists_distinct_5d_vs_20d(db) -> None:
    """Real SQLite DB integration: 3v0 BULLISH on 5d + 3v0 AVOID on 20d under strict_quorum=True
    persists BUY primary verdict AND distinct 5d BUY / 20d AVOID horizons into chief_verdicts."""
    agent_ids = await _seed_builtin_agents(db, "quorum_fire@example.com")
    now_dt = datetime.now(timezone.utc)

    for idx, aid in enumerate(agent_ids):
        active = idx < 3
        await db.execute(
            insert(signal_cards).values(
                ticker="0700.HK",
                agent_id=aid,
                signal="BULLISH" if active else "NEUTRAL",
                conviction=4 if active else 2,
                confidence=0.88,
                one_line=f"Agent {idx} thesis.",
                validation_score="PASSED",
                raw_pipeline_state=json.dumps({
                    "horizons": {
                        "short": {"window": "5 trading days", "stance": "BUY" if active else "NO_EDGE", "conviction": 4 if active else 1, "probability_up": 0.70 if active else None, "expected_move_pct": 2.4 if active else None},
                        "medium": {"window": "20 trading days", "stance": "AVOID" if active else "NO_EDGE", "conviction": 4 if active else 1, "probability_up": 0.30 if active else None, "expected_move_pct": -5.5 if active else None},
                    }
                }),
                created_at=now_dt,
                status="active",
                user_email="quorum_fire@example.com",
            )
        )

    # Simulate offline LLM so deterministic calibrated_rule_based_verdict runs end-to-end
    with patch.object(chief_strategist, "_is_verdict_llm_ready", new=AsyncMock(return_value=False)):
        verdict = await chief_strategist.generate_verdict(
            db=db,
            ticker="700.HK",  # verify HKEX canonicalization 700.HK -> 0700.HK!
            user_email="quorum_fire@example.com",
            persist=True,
            use_lessons=False,
            strict_quorum=True,
            quorum_policy=DEFAULT_QUORUM_POLICY,
        )

    assert verdict is not None
    assert verdict.ticker == "0700.HK"
    assert verdict.action == "BUY"
    assert verdict.conviction == 4
    assert verdict.horizons["short"]["stance"] == "BUY"
    assert verdict.horizons["short"]["horizon_days"] == 5
    assert verdict.horizons["medium"]["stance"] == "AVOID"
    assert verdict.horizons["medium"]["horizon_days"] == 20
    assert verdict.horizons["medium"]["probability_up"] == pytest.approx(0.30, abs=1e-4)
    assert verdict.horizons["medium"]["expected_move_pct"] == pytest.approx(-5.5, abs=1e-4)

    # Verify DB persistence
    row = (
        await db.execute(
            select(chief_verdicts).where(chief_verdicts.c.user_email == "quorum_fire@example.com")
        )
    ).mappings().one()
    assert row["ticker"] == "0700.HK"
    assert row["action"] == "BUY"
    stored_h = json.loads(row["horizons"]) if isinstance(row["horizons"], str) else row["horizons"]
    assert stored_h["short"]["stance"] == "BUY"
    assert stored_h["medium"]["stance"] == "AVOID"


# ── Test 7: Real-DB Track-Record Weighting & n >= 5 Guard ──────────


@pytest.mark.asyncio
async def test_chief_strategist_db_hit_rates_by_agent_horizon_and_n_ge_5_guard(db) -> None:
    """pred_repo.hit_rates_by_agent_horizon isolates 5d vs 20d track records in DB, and
    generate_verdict(..., strict_quorum=True) ignores noisy n < 5 samples while weighting n >= 5."""
    agent_ids = await _seed_builtin_agents(db, "weights@example.com")
    now_dt = datetime.now(timezone.utc)

    # Agent 0: 6 scored 5d rows (5/6 = 0.8333) + 6 scored 20d rows (4/6 = 0.6667) -> qualifies (n >= 5)
    # Agent 1: only 3 scored 5d rows (0/3 = 0.0) -> below n=5 guard, MUST NOT penalize to 0.5x!
    card_a0 = (
        await db.execute(
            insert(signal_cards)
            .values(
                ticker="NVDA", agent_id=agent_ids[0], signal="BULLISH", conviction=4,
                confidence=0.85, validation_score="PASSED",
                raw_pipeline_state=json.dumps({
                    "horizons": {
                        "short": {"stance": "BUY", "conviction": 4},
                        "medium": {"stance": "BUY", "conviction": 4},
                    }
                }),
                created_at=now_dt, status="active", user_email="weights@example.com",
            )
            .returning(signal_cards.c.id)
        )
    ).scalar_one()
    card_a1 = (
        await db.execute(
            insert(signal_cards)
            .values(
                ticker="NVDA", agent_id=agent_ids[1], signal="BULLISH", conviction=3,
                confidence=0.85, validation_score="PASSED",
                raw_pipeline_state=json.dumps({
                    "horizons": {
                        "short": {"stance": "BUY", "conviction": 3},
                        "medium": {"stance": "BUY", "conviction": 3},
                    }
                }),
                created_at=now_dt, status="active", user_email="weights@example.com",
            )
            .returning(signal_cards.c.id)
        )
    ).scalar_one()

    pred_rows = []
    for i in range(6):
        pred_rows.append({
            "signal_card_id": card_a0, "ticker": "NVDA", "price_at_report": 100.0,
            "price_1w_later": 104.0 if i < 5 else 97.0, "actual_change_1w": 4.0 if i < 5 else -3.0,
            "prediction_correct": i < 5, "ai_direction": "BULLISH", "horizon_days": 5, "user_email": "weights@example.com",
        })
        pred_rows.append({
            "signal_card_id": card_a0, "ticker": "NVDA", "price_at_report": 100.0,
            "price_1w_later": 108.0 if i < 4 else 94.0, "actual_change_1w": 8.0 if i < 4 else -6.0,
            "prediction_correct": i < 4, "ai_direction": "BULLISH", "horizon_days": 20, "user_email": "weights@example.com",
        })
    for i in range(3):
        pred_rows.append({
            "signal_card_id": card_a1, "ticker": "NVDA", "price_at_report": 100.0,
            "price_1w_later": 96.0, "actual_change_1w": -4.0,
            "prediction_correct": False, "ai_direction": "BULLISH", "horizon_days": 5, "user_email": "weights@example.com",
        })
    await db.execute(insert(predictions).values(pred_rows))

    by_h = await pred_repo.hit_rates_by_agent_horizon(db, user_email="weights@example.com")
    assert by_h[agent_ids[0]][5]["n"] == 6
    assert by_h[agent_ids[0]][5]["hit_rate"] == round(5 / 6, 4)
    assert by_h[agent_ids[0]][20]["n"] == 6
    assert by_h[agent_ids[0]][20]["hit_rate"] == round(4 / 6, 4)
    assert by_h[agent_ids[1]][5]["n"] == 3
    assert by_h[agent_ids[1]][5]["hit_rate"] == 0.0

    # Because Agent 1 has n=3 < 5, its 0.0 hit_rate is ignored (weight stays 1.0, conv 3.0),
    # so 2v0 (Agent 0 conv 4 + Agent 1 conv 3) passes strict_quorum cleanly!
    with patch.object(chief_strategist, "_is_verdict_llm_ready", new=AsyncMock(return_value=False)):
        verdict = await chief_strategist.generate_verdict(
            db=db,
            ticker="NVDA",
            user_email="weights@example.com",
            persist=False,
            use_lessons=False,
            strict_quorum=True,
        )
    assert verdict is not None
    assert verdict.action == "BUY"
    assert verdict.horizons["medium"]["stance"] == "BUY"


# ── Test 8: horizon.py 5d vs 20d neutral_band & Math Safety ────────


def test_horizon_5d_vs_20d_neutral_band_sqrt_scaling_and_math_safety() -> None:
    """neutral_band scales cap by sqrt(horizon_days / 5), guards non-finite inputs,
    and grades NEUTRAL/HOLD accurately across 5d vs 20d horizons."""
    # Exact sqrt(20/5) = 2.0 cap scaling: 5d cap=3.0, 20d cap=6.0
    assert horizon.neutral_band(20.0, horizon_days=5) == 3.0
    assert horizon.neutral_band(20.0, horizon_days=20) == 6.0
    # Uncapped middle regime: 0.5 * 8.0 = 4.0 -> capped at 3.0 for 5d, stays 4.0 for 20d!
    assert horizon.neutral_band(8.0, horizon_days=5) == 3.0
    assert horizon.neutral_band(8.0, horizon_days=20) == 4.0
    # Low volatility floor: min band 0.5%
    assert horizon.neutral_band(0.4, horizon_days=5) == 0.5
    assert horizon.neutral_band(0.4, horizon_days=20) == 0.5

    # Corrupt/missing inputs fall back safely without raising or returning NaN
    for bad_vol in (None, 0.0, -5.0, float("nan"), float("inf"), True, False):
        b5 = horizon.neutral_band(bad_vol, horizon_days=5)  # type: ignore[arg-type]
        b20 = horizon.neutral_band(bad_vol, horizon_days=20)  # type: ignore[arg-type]
        assert b5 == 2.0 and b20 == 2.0
    for bad_days in (0, -10, float("nan"), float("inf"), True, False):
        b = horizon.neutral_band(10.0, horizon_days=bad_days)  # type: ignore[arg-type]
        assert b == 3.0

    # A +3.5% move is OUTSIDE 5d cap (3.0) so 5d HOLD misses, but INSIDE 20d band (4.0) so 20d HOLD hits!
    band_5 = horizon.neutral_band(8.0, horizon_days=5)
    band_20 = horizon.neutral_band(8.0, horizon_days=20)
    assert horizon.is_correct("HOLD", 3.5, band=band_5) is False
    assert horizon.is_correct("HOLD", 3.5, band=band_20) is True
    assert horizon.is_correct("BUY", 3.5, band=band_20) is True
    assert horizon.is_correct("NO_EDGE", 3.5, band=band_20) is None
    assert horizon.is_correct("BUY", float("nan"), band=band_5) is None


# ── Test 9: horizon.py Statistical Primitives Edge-Case Fortress ───


def test_horizon_statistical_primitives_bounds_and_edge_case_safety() -> None:
    """Verify wilson_interval, brier_skill_score, information_coefficient, strategy_return,
    excess_strategy_return, and effective_sample_size invariants on edge cases."""
    # Wilson bounds & corrupt inputs
    assert horizon.wilson_interval(0, 0) == (0.0, 0.0)
    lo, hi = horizon.wilson_interval(15, 20)
    assert 0.0 <= lo < 0.75 < hi <= 1.0
    assert horizon.wilson_interval(True, False) == (0.0, 0.0)  # type: ignore[arg-type]

    # Brier skill score rejects constant outcomes and corrupt values
    assert horizon.brier_skill_score([(0.7, 1), (0.6, 1)]) is None
    assert horizon.brier_skill_score([(float("nan"), 1), (0.5, 0)]) is None
    assert horizon.brier_skill_score([(0.9, 1), (0.1, 0)]) == pytest.approx(0.96, abs=1e-4)

    # Spearman IC handles ties & short inputs cleanly
    assert horizon.information_coefficient([1.0, 2.0], [1.0, 2.0]) is None
    assert horizon.information_coefficient([1.0, 1.0, 1.0], [1.0, 2.0, 3.0]) is None
    assert horizon.information_coefficient([1.0, 2.0, 3.0, 4.0], [4.0, 3.0, 2.0, 1.0]) == -1.0

    # strategy_return & excess_strategy_return reject NaN/Inf/bool/abstain
    for bad in (float("nan"), float("inf"), True, False):
        assert horizon.strategy_return("BUY", bad) is None  # type: ignore[arg-type]
        assert horizon.excess_strategy_return("SELL", -2.0, bad) is None  # type: ignore[arg-type]
    assert horizon.strategy_return("NO_EDGE", 5.0) is None
    assert horizon.strategy_return("HOLD", 5.0) == 0.0
    assert horizon.excess_strategy_return("HOLD", 5.0, 2.0) is None

    # effective_sample_size clamps extreme rho into [0.0, 0.99]
    same_day = [
        {"ticker": f"T{i}", "created_at": "2026-11-06", "change_pct": 1.0, "correct": True}
        for i in range(5)
    ]
    e_zero = horizon.effective_sample_size(same_day, assumed_rho=-5.0)
    e_high = horizon.effective_sample_size(same_day, assumed_rho=99.0)
    assert e_zero["effective_n"] == 5.0
    assert 1.0 <= e_high["effective_n"] <= 1.05


# ── Test 10: predictions.py Multi-Horizon Resolution, MAE & Guards ─


@pytest.mark.asyncio
async def test_predictions_repo_multi_horizon_resolution_canonicalization_and_true_mae(db) -> None:
    """create_for_signal_card + update_actual_price canonicalize .HK tickers, honor 20d neutral
    bands, compute excess_return_5d & true forecast MAE, and reject invalid actual prices."""
    d1 = datetime(2026, 11, 6, 10, 0, tzinfo=timezone.utc)
    card_us = (
        await db.execute(
            insert(signal_cards)
            .values(ticker="NVDA", signal="BULLISH", conviction=4, signal_type="momentum", created_at=d1, status="active", user_email="pred@example.com")
            .returning(signal_cards.c.id)
        )
    ).scalar_one()
    card_hk = (
        await db.execute(
            insert(signal_cards)
            .values(ticker="0700.HK", signal="NEUTRAL", conviction=3, signal_type="value", created_at=d1, status="active", user_email="pred@example.com")
            .returning(signal_cards.c.id)
        )
    ).scalar_one()

    ids_us = await pred_repo.create_for_signal_card(
        db, card_us,
        [{"ticker": "nvda", "price_at_report": 100.0, "ai_direction": "BULLISH", "expected_move_pct": 4.0, "probability_up": 0.72, "horizon_days": 5}],
        user_email="pred@example.com",
    )
    ids_hk = await pred_repo.create_for_signal_card(
        db, card_hk,
        [{"ticker": "700.hk", "price_at_report": 400.0, "ai_direction": "NEUTRAL", "expected_move_pct": 1.0, "probability_up": 0.50, "horizon_days": 20}],
        user_email="pred@example.com",
    )

    # Reject non-positive / NaN / bool actual_price
    for bad_px in (0.0, -10.0, float("nan"), float("inf"), True):
        with pytest.raises(ValueError):
            await pred_repo.update_actual_price(db, ids_us[0], bad_px)  # type: ignore[arg-type]

    # Resolve NVDA (+6.0% vs SPY +1.5% -> excess +4.5%, |6.0 - 4.0| = 2.0)
    await pred_repo.update_actual_price(
        db, ids_us[0], 106.0,
        extras={"benchmark_ticker": "SPY", "benchmark_return_5d": 1.5, "realized_vol_5d": 4.0, "horizon_days": 5},
    )
    # Resolve 0700.HK (+3.5% over 20d with vol=8.0% -> 20d band = 4.0% -> NEUTRAL HIT!; |3.5 - 1.0| = 2.5)
    await pred_repo.update_actual_price(
        db, ids_hk[0], 414.0,
        extras={"benchmark_ticker": "2800.HK", "benchmark_return_5d": 2.0, "realized_vol_5d": 8.0, "horizon_days": 20},
    )

    hk_preds = await pred_repo.list_for_signal_card(db, card_hk)
    assert len(hk_preds) == 1
    assert hk_preds[0].ticker == "0700.HK"
    assert hk_preds[0].actual_change_1w == 3.5
    assert hk_preds[0].prediction_correct is True  # +3.5% < 4.0% 20d band!

    # Verify DB-level benchmark & excess return persistence directly
    hk_row = (
        await db.execute(select(predictions).where(predictions.c.id == ids_hk[0]))
    ).mappings().one()
    assert hk_row["benchmark_ticker"] == "2800.HK"
    assert hk_row["benchmark_return_5d"] == 2.0
    assert hk_row["excess_return_5d"] == 1.5
    assert hk_row["horizon_days"] == 20

    stats = await pred_repo.get_accuracy_stats(db, user_email="pred@example.com")
    assert stats.total == 2
    assert stats.checked == 2
    assert stats.direction_correct == 2
    assert stats.direction_accuracy_pct == 100.0
    # True MAE = avg(|6.0 - 4.0|, |3.5 - 1.0|) = avg(2.0, 2.5) = 2.25 (NOT legacy avg(6.0, 3.5) = 4.75!)
    assert stats.avg_absolute_error_pct == 2.25


# ── Test 11: End-to-End Friction & Excess Consistency DB -> API ────


@pytest.mark.asyncio
async def test_e2e_db_friction_and_short_excess_sign_consistency_through_api(db) -> None:
    """Verify short-side excess sign (bench - delta), House momentum inheritance, and 15/40 bps
    frictions match identically between direct performance.build_performance() and HTTP API."""
    d1 = datetime(2026, 11, 2, 10, 0, tzinfo=timezone.utc)
    d2 = datetime(2026, 11, 9, 10, 0, tzinfo=timezone.utc)

    # Seed same-day predictions carrying change_1w_at_report so House inherits momentum baseline
    c1 = (await db.execute(insert(signal_cards).values(ticker="NVDA", signal="BULLISH", conviction=4, created_at=d1, status="active", user_email="consist@example.com").returning(signal_cards.c.id))).scalar_one()
    c2 = (await db.execute(insert(signal_cards).values(ticker="0700.HK", signal="BEARISH", conviction=4, created_at=d2, status="active", user_email="consist@example.com").returning(signal_cards.c.id))).scalar_one()
    await db.execute(insert(predictions).values([
        {"signal_card_id": c1, "ticker": "NVDA", "price_at_report": 100.0, "change_1w_at_report": 2.5, "user_email": "consist@example.com"},
        {"signal_card_id": c2, "ticker": "0700.HK", "price_at_report": 400.0, "change_1w_at_report": 3.0, "user_email": "consist@example.com"},
    ]))

    # House verdicts:
    # W1 NVDA BUY +4.0% vs SPY +1.0% -> excess = +3.0% (momentum +2.5 -> +4.0 HIT)
    # W2 0700.HK SELL -3.0% vs 2800.HK -4.0% -> short excess = -( -3 - (-4) ) = -1.0% (momentum +3.0 -> -3.0 MISS)
    await db.execute(insert(chief_verdicts).values([
        {
            "ticker": "NVDA", "user_email": "consist@example.com", "action": "BUY", "conviction": 4,
            "actual_change_1w": 4.0, "verdict_correct": True, "horizon_days": 5,
            "benchmark_return_5d": 1.0, "excess_return_5d": 3.0, "created_at": d1,
        },
        {
            "ticker": "0700.HK", "user_email": "consist@example.com", "action": "SELL", "conviction": 4,
            "actual_change_1w": -3.0, "verdict_correct": True, "horizon_days": 5,
            "benchmark_return_5d": -4.0, "excess_return_5d": 1.0, "created_at": d2,
        },
    ]))

    direct = await performance.build_performance(db, user_email="consist@example.com", source="house")
    with _build_real_db_client(db, user_email="consist@example.com") as client:
        resp = client.get("/api/v1/evaluations/performance?source=house")
        assert resp.status_code == 200
        api_body = resp.json()

    assert api_body == direct
    # avg_excess_followed_pct = avg(+3.0, -1.0) = +1.0% (proving short excess sign fix!)
    assert api_body["avg_excess_followed_pct"] == 1.0
    assert api_body["baselines"]["momentum"] == 0.5
    assert api_body["avg_cost_bps"] == 27.5
    # L/S compounded: (1 + 0.0385) * (1 + 0.0260) = 1.0655; L/O compounded: (1 + 0.0385) * 1.0 = 1.0385
    assert api_body["equity_curve"][-1]["equity"] == round(1.0385 * 1.0260, 4)
    assert api_body["long_only_equity_curve"][-1]["equity"] == round(1.0385, 4)


# ── Test 12: /api/v1/evaluations/performance User Isolation & 400 Guards ──


@pytest.mark.asyncio
async def test_api_performance_user_isolation_and_query_validation_on_real_db(db) -> None:
    """User A sees only User A + shared rows (never User B's verdicts), and invalid filters fail with 400."""
    now_dt = datetime(2026, 11, 6, 12, 0, tzinfo=timezone.utc)
    await db.execute(insert(chief_verdicts).values([
        {"ticker": "NVDA", "user_email": "alice@example.com", "action": "BUY", "conviction": 4, "actual_change_1w": 4.0, "verdict_correct": True, "horizon_days": 5, "created_at": now_dt},
        {"ticker": "MSFT", "user_email": None, "action": "BUY", "conviction": 4, "actual_change_1w": 2.0, "verdict_correct": True, "horizon_days": 5, "created_at": now_dt},
        {"ticker": "TSLA", "user_email": "bob@example.com", "action": "SELL", "conviction": 5, "actual_change_1w": -8.0, "verdict_correct": True, "horizon_days": 5, "created_at": now_dt},
    ]))

    with _build_real_db_client(db, user_email="alice@example.com") as client:
        ok = client.get("/api/v1/evaluations/performance?source=house")
        assert ok.status_code == 200
        tickers = {c["ticker"] for c in ok.json()["calls"]}
        assert tickers == {"NVDA", "MSFT"}
        assert "TSLA" not in tickers

        # Invalid query parameters rejected cleanly with HTTP 400
        assert client.get("/api/v1/evaluations/performance?market=eu").status_code == 400
        assert client.get("/api/v1/evaluations/performance?source=magic").status_code == 400
        assert client.get("/api/v1/evaluations/performance?horizon=20").status_code == 400
        assert client.get("/api/v1/evaluations/performance?date_from=2026-12-10&date_to=2026-12-01").status_code == 400
