"""
Tests for read-only stored House Verdict endpoints and performance verdict_id binding.

Guards against the Cycle 12 P1 regression where inspecting a historical House
verdict called GET /api/v1/signals/verdict/{ticker}, re-running the Chief
Strategist over >7d-old analyst cards and polluting `chief_verdicts` with new
NO_EDGE abstentions.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from sqlalchemy import func, insert, select, text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.core.auth import get_current_user
from app.db.engine import get_db
from app.db.repositories import chief_verdicts as verdict_repo
from app.db.tables import chief_verdicts, predictions
from app.services.performance import build_performance

TEST_USER = "alice@example.com"

_FOUR_DESKS = [
    {
        "agent_id": 1,
        "agent_name": "Supply Chain Analyst",
        "signal": "BULLISH",
        "conviction": 5,
        "one_line": "TSMC CoWoS-L ramp and GB200 rack bookings accelerate.",
    },
    {
        "agent_id": 2,
        "agent_name": "Momentum Analyst",
        "signal": "BULLISH",
        "conviction": 4,
        "one_line": "Relative strength leads semis on expanding volume.",
    },
    {
        "agent_id": 3,
        "agent_name": "Value Analyst",
        "signal": "NEUTRAL",
        "conviction": 3,
        "one_line": "Forward multiple prices in near-term earnings revisions.",
    },
    {
        "agent_id": 4,
        "agent_name": "Risk Analyst",
        "signal": "BEARISH",
        "conviction": 2,
        "one_line": "Export licensing review remains an overhang.",
    },
]

_THREE_HORIZONS = {
    "short": {
        "stance": "BUY",
        "conviction": 4,
        "why": "5-day earnings revision momentum stays constructive.",
        "window": "5d",
    },
    "medium": {
        "stance": "BUY",
        "conviction": 4,
        "why": "Blackwell shipments expand gross profit dollars over 1-3m.",
        "window": "1-3m",
    },
    "long": {
        "stance": "HOLD",
        "conviction": 3,
        "why": "Custom ASIC competition tempers out-year multiple expansion.",
        "window": "6-12m",
    },
}


async def _verdict_row_count(db: AsyncConnection) -> int:
    result = await db.execute(select(func.count()).select_from(chief_verdicts))
    return int(result.scalar_one())


async def _seed_historical_nvda_verdict(
    db: AsyncConnection,
    *,
    user_email: str | None = TEST_USER,
    days_ago: int = 9,
    action: str = "BUY",
    conviction: int = 4,
    horizons: dict | None = _THREE_HORIZONS,
) -> int:
    created_at = datetime.now(timezone.utc) - timedelta(days=days_ago)
    return await verdict_repo.create(
        db,
        {
            "ticker": "NVDA",
            "run_id": "run-hist-nvda-1",
            "user_email": user_email,
            "action": action,
            "conviction": conviction,
            "deciding_reason": "Hyperscaler GB200 rack demand outweighs export noise.",
            "summary": "Three constructive/neutral desks outweigh bounded export risk.",
            "agreement": "mixed",
            "dissent": "Risk Analyst flags sovereign licensing slippage.",
            "risk_assessment": "Tail risk capped by multi-quarter backlog.",
            "analyst_count": len(_FOUR_DESKS),
            "analyst_snapshot": _FOUR_DESKS,
            "price_at_verdict": 185.0,
            "price_1w_later": 192.95,
            "actual_change_1w": 4.3,
            "verdict_correct": True,
            "horizon_days": 5,
            "probability_up": 0.72,
            "expected_move_pct": 3.8,
            "target_price": 198.0,
            "stop_price": 176.0,
            "horizons": horizons if horizons is not None else {},
            "resolution_status": "resolved",
            "created_at": created_at,
        },
    )


def _make_app_client(db: AsyncConnection, *, user_email: str = TEST_USER) -> httpx.AsyncClient:
    from app.main import app

    async def _override_db():
        yield db

    async def _override_user():
        return user_email

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_current_user] = _override_user
    transport = httpx.ASGITransport(app=app)
    return httpx.AsyncClient(transport=transport, base_url="http://test")


@pytest.mark.asyncio
async def test_stored_verdict_endpoints_are_readonly_and_preserve_historical_buy(
    db: AsyncConnection,
) -> None:
    """
    Seed a 9-day-old historical BUY verdict with 4 desks and 3 horizons.
    Both GET /verdicts/stored/{id} and GET /verdicts/stored/latest/NVDA must:
      1. Return the exact stored BUY verdict with all 4 desks & 3 horizons,
      2. Make ZERO calls to chief_strategist_service.generate_verdict, and
      3. Leave the chief_verdicts row count unchanged at 1 (no NO_EDGE pollution).
    """
    from app.main import app

    verdict_id = await _seed_historical_nvda_verdict(db, days_ago=9)
    assert await _verdict_row_count(db) == 1

    try:
        async with _make_app_client(db) as client:
            with patch(
                "app.api.routes.signals.chief_strategist_service.generate_verdict",
                new_callable=AsyncMock,
            ) as gen_mock:
                by_id_resp = await client.get(
                    f"/api/v1/signals/verdicts/stored/{verdict_id}"
                )
                latest_resp = await client.get(
                    "/api/v1/signals/verdicts/stored/latest/nvda"
                )
                gen_mock.assert_not_awaited()
    finally:
        app.dependency_overrides.clear()

    assert by_id_resp.status_code == 200
    assert latest_resp.status_code == 200

    for payload in (by_id_resp.json(), latest_resp.json()):
        assert payload["ticker"] == "NVDA"
        assert payload["action"] == "BUY"
        assert payload["conviction"] == 4
        assert payload["agreement"] == "mixed"
        assert payload["horizon_days"] == 5
        assert payload["probability_up"] == pytest.approx(0.72)
        assert payload["expected_move_pct"] == pytest.approx(3.8)
        assert payload["target_price"] == pytest.approx(198.0)
        assert payload["stop_price"] == pytest.approx(176.0)
        assert "GB200 rack demand" in payload["deciding_reason"]
        assert "Three constructive" in payload["summary"]
        assert "Risk Analyst" in payload["dissent"]
        assert "backlog" in payload["risk_assessment"]
        assert payload["generated_at"]

        assert len(payload["analysts"]) == 4
        by_name = {a["agent_name"]: a for a in payload["analysts"]}
        assert by_name["Supply Chain Analyst"]["signal"] == "BULLISH"
        assert by_name["Supply Chain Analyst"]["conviction"] == 5
        assert by_name["Momentum Analyst"]["conviction"] == 4
        assert by_name["Value Analyst"]["signal"] == "NEUTRAL"
        assert by_name["Value Analyst"]["conviction"] == 3
        assert by_name["Risk Analyst"]["signal"] == "BEARISH"
        assert by_name["Risk Analyst"]["conviction"] == 2

        assert payload["horizons"]["short"]["stance"] == "BUY"
        assert payload["horizons"]["medium"]["stance"] == "BUY"
        assert payload["horizons"]["long"]["stance"] == "HOLD"

    # Critical assertion: read-only inspect NEVER writes a NO_EDGE duplicate row.
    assert await _verdict_row_count(db) == 1


@pytest.mark.asyncio
async def test_stored_verdict_endpoints_enforce_user_scope_and_404s(
    db: AsyncConnection,
) -> None:
    from app.main import app

    bob_id = await _seed_historical_nvda_verdict(
        db, user_email="bob@example.com", days_ago=9
    )

    try:
        async with _make_app_client(db, user_email="alice@example.com") as client:
            r_other_id = await client.get(f"/api/v1/signals/verdicts/stored/{bob_id}")
            r_other_latest = await client.get(
                "/api/v1/signals/verdicts/stored/latest/NVDA"
            )
            r_missing_id = await client.get("/api/v1/signals/verdicts/stored/999999")
            r_missing_ticker = await client.get(
                "/api/v1/signals/verdicts/stored/latest/UNKNOWN"
            )
    finally:
        app.dependency_overrides.clear()

    assert r_other_id.status_code == 404
    assert r_other_latest.status_code == 404
    assert r_missing_id.status_code == 404
    assert r_missing_ticker.status_code == 404
    assert await _verdict_row_count(db) == 1


@pytest.mark.asyncio
async def test_latest_stored_verdict_returns_newest_row_and_supports_hk_tickers(
    db: AsyncConnection,
) -> None:
    older_id = await _seed_historical_nvda_verdict(
        db, days_ago=14, action="HOLD", conviction=2
    )
    newer_id = await _seed_historical_nvda_verdict(
        db, days_ago=9, action="BUY", conviction=4
    )
    hk_id = await verdict_repo.create(
        db,
        {
            "ticker": "0700.HK",
            "user_email": TEST_USER,
            "action": "BUY",
            "conviction": 4,
            "deciding_reason": "Gaming and WeChat ads beat expectations.",
            "summary": "Constructive HK bench.",
            "agreement": "aligned",
            "analyst_count": 2,
            "analyst_snapshot": _FOUR_DESKS[:2],
            "created_at": datetime.now(timezone.utc) - timedelta(days=10),
        },
    )

    latest_nvda = await verdict_repo.latest_response_for_ticker(
        db, "nvda", user_email=TEST_USER
    )
    assert latest_nvda is not None
    assert latest_nvda.action == "BUY"
    assert latest_nvda.conviction == 4

    older_nvda = await verdict_repo.get_response_by_id(
        db, older_id, user_email=TEST_USER
    )
    assert older_nvda is not None
    assert older_nvda.action == "HOLD"
    assert older_nvda.conviction == 2

    newer_nvda = await verdict_repo.get_response_by_id(
        db, newer_id, user_email=TEST_USER
    )
    assert newer_nvda is not None
    assert newer_nvda.action == "BUY"

    hk_verdict = await verdict_repo.get_response_by_id(
        db, hk_id, user_email=TEST_USER
    )
    assert hk_verdict is not None
    assert hk_verdict.ticker == "0700.HK"
    assert len(hk_verdict.analysts) == 2


@pytest.mark.asyncio
async def test_build_performance_includes_verdict_id_on_house_calls(
    db: AsyncConnection,
) -> None:
    house_with_horizons_id = await _seed_historical_nvda_verdict(
        db, days_ago=9, horizons=_THREE_HORIZONS
    )
    house_plain_id = await verdict_repo.create(
        db,
        {
            "ticker": "MSFT",
            "user_email": TEST_USER,
            "action": "HOLD",
            "conviction": 3,
            "deciding_reason": "Balanced cloud growth vs capex.",
            "summary": "Neutral house stance.",
            "agreement": "mixed",
            "analyst_count": 4,
            "analyst_snapshot": _FOUR_DESKS,
            "price_at_verdict": 440.0,
            "price_1w_later": 442.0,
            "actual_change_1w": 0.45,
            "verdict_correct": True,
            "horizon_days": 5,
            "horizons": {},
            "created_at": datetime.now(timezone.utc) - timedelta(days=8),
        },
    )
    await db.execute(
        insert(predictions).values(
            ticker="NVDA",
            ai_direction="BULLISH",
            price_at_report=185.0,
            price_1w_later=192.95,
            actual_change_1w=4.3,
            prediction_correct=True,
            horizon_days=5,
            user_email=TEST_USER,
            signal_card_id=501,
        )
    )

    report = await build_performance(db, user_email=TEST_USER)
    calls = report["calls"]

    nvda_house_calls = [
        c for c in calls if c["source"] == "house" and c["ticker"] == "NVDA"
    ]
    msft_house_calls = [
        c for c in calls if c["source"] == "house" and c["ticker"] == "MSFT"
    ]
    analyst_calls = [c for c in calls if c["source"] == "analyst"]

    assert len(nvda_house_calls) == 3  # short / medium / long horizon rows
    assert all(c["verdict_id"] == house_with_horizons_id for c in nvda_house_calls)

    assert len(msft_house_calls) == 1
    assert msft_house_calls[0]["verdict_id"] == house_plain_id

    assert len(analyst_calls) == 1
    assert analyst_calls[0]["verdict_id"] is None
    assert analyst_calls[0]["signal_card_id"] == 501


@pytest.mark.asyncio
async def test_row_to_verdict_response_handles_raw_json_strings_without_optional_fields(
    db: AsyncConnection,
) -> None:
    """Seeded SQLite rows with JSON text blobs and minimal analyst_snapshot entries hydrate cleanly."""
    created_at = (datetime.now(timezone.utc) - timedelta(days=9)).isoformat()
    raw_snapshot = json.dumps(
        [
            {"agent_name": "Supply Chain Analyst", "signal": "BULLISH", "conviction": 4},
            {"agent_name": "Value Analyst", "signal": "NEUTRAL", "conviction": 3},
            {"agent_name": "Momentum Analyst", "signal": "BULLISH", "conviction": 4},
            {"agent_name": "Risk Analyst", "signal": "BEARISH", "conviction": 2},
        ]
    )
    raw_horizons = json.dumps(_THREE_HORIZONS)
    res = await db.execute(
        text(
            """
            INSERT INTO chief_verdicts (
                ticker, user_email, action, conviction, deciding_reason,
                summary, agreement, dissent, risk_assessment,
                analyst_count, analyst_snapshot, horizon_days, horizons, created_at
            ) VALUES (
                :ticker, :user_email, :action, :conviction, :deciding_reason,
                :summary, :agreement, :dissent, :risk_assessment,
                :analyst_count, :analyst_snapshot, :horizon_days, :horizons, :created_at
            ) RETURNING id
            """
        ),
        {
            "ticker": "NVDA",
            "user_email": TEST_USER,
            "action": "BUY",
            "conviction": 4,
            "deciding_reason": "Raw SQL seeded Dec 11 BUY.",
            "summary": "Seeded synthesis.",
            "agreement": "mixed",
            "dissent": "Risk desk flags export controls.",
            "risk_assessment": "Contained downside.",
            "analyst_count": 4,
            "analyst_snapshot": raw_snapshot,
            "horizon_days": 5,
            "horizons": raw_horizons,
            "created_at": created_at,
        },
    )
    verdict_id = int(res.scalar_one())

    verdict = await verdict_repo.get_response_by_id(
        db, verdict_id, user_email=TEST_USER
    )
    assert verdict is not None
    assert verdict.action == "BUY"
    assert verdict.conviction == 4
    assert len(verdict.analysts) == 4
    assert [a.conviction for a in verdict.analysts] == [4, 3, 4, 2]
    assert verdict.horizons["short"]["stance"] == "BUY"
    assert verdict.horizons["long"]["stance"] == "HOLD"

