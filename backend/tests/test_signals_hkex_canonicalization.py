"""
Cycle 232 — Track 232A (EXACTLY 5 pytest tests -> 548 / 548):
Backend Signals Full HKEX Canonicalization & `?market=all` Normalization:
  1. `_canonicalize_signal_ticker` maps `700.hk -> 0700.HK`, `5.hk -> 0005.HK`,
     ` 9988.hk  -> 9988.HK`, `nvda -> NVDA`, `brk-b -> BRK-B`.
  2. `GET /api/v1/signals/latest/700.hk` resolves a persisted `"0700.HK"` signal
     card (HTTP 200, `ticker == "0700.HK"`).
  3. `GET /api/v1/signals/?ticker=700.hk&market=all` returns the persisted
     `"0700.HK"` signal card (`total == 1`), and `?market=ALL` returns both US
     & HK cards cleanly.
  4. `GET /api/v1/signals/dossier/700.hk` queries with canonical `"0700.HK"`
     (verified against persisted `"0700.HK"` dossier + POST dossier & verdict
     canonicalization).
  5. `GET /api/v1/signals/verdicts/stored/latest/700.hk` resolves a persisted
     `"0700.HK"` stored verdict (HTTP 200, `ticker == "0700.HK"`).
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.api.routes.signals import _canonicalize_signal_ticker
from app.core.auth import get_current_user
from app.db.engine import get_db
from app.db.repositories import chief_verdicts as verdict_repo
from app.db.repositories import dossiers as dossier_repo
from app.db.repositories import signals as signal_repo

TEST_USER = "hkex-desk@example.com"


def _make_app_client(
    db: AsyncConnection,
    *,
    user_email: str = TEST_USER,
) -> httpx.AsyncClient:
    from app.main import app

    async def _override_db():
        yield db

    async def _override_user():
        return user_email

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_current_user] = _override_user
    transport = httpx.ASGITransport(app=app)
    return httpx.AsyncClient(transport=transport, base_url="http://test")


async def _ensure_ticker_dossiers_table(db: AsyncConnection) -> None:
    await db.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS ticker_dossiers (
                id                 INTEGER PRIMARY KEY AUTOINCREMENT,
                ticker             TEXT NOT NULL,
                user_email         TEXT,
                consensus_signal   TEXT NOT NULL,
                conviction         REAL NOT NULL,
                evidence_score_pct INTEGER NOT NULL,
                executive_summary  TEXT NOT NULL,
                full_markdown      TEXT NOT NULL,
                sections           TEXT NOT NULL,
                scenarios          TEXT NOT NULL,
                audit_claims       TEXT NOT NULL,
                evidence_math      TEXT NOT NULL,
                raw_data_locker    TEXT NOT NULL,
                outcome_receipt    TEXT,
                sources            TEXT NOT NULL,
                source_card_ids    TEXT NOT NULL,
                model_used         TEXT NOT NULL,
                generated_at       TEXT NOT NULL
            )
            """
        )
    )


def test_canonicalize_signal_ticker_pads_hkex_and_preserves_us_symbols() -> None:
    assert _canonicalize_signal_ticker("700.hk") == "0700.HK"
    assert _canonicalize_signal_ticker("5.hk") == "0005.HK"
    assert _canonicalize_signal_ticker(" 9988.hk ") == "9988.HK"
    assert _canonicalize_signal_ticker("nvda") == "NVDA"
    assert _canonicalize_signal_ticker("brk-b") == "BRK-B"
    assert _canonicalize_signal_ticker(" 0700.HK ") == "0700.HK"


@pytest.mark.asyncio
async def test_latest_signal_resolves_short_lowercase_hkex_ticker(
    db: AsyncConnection,
) -> None:
    from app.main import app

    await signal_repo.create_signal_card(
        db,
        ticker="0700.HK",
        signal="BULLISH",
        conviction=4,
        one_line="Tencent buyback pace and WeChat Video Accounts ads expand margins.",
        key_catalyst="Evergreen gaming monetization and HKEX share repurchase support.",
        key_risk="Macro consumer ad-spend softness.",
        confidence=0.88,
        signal_type="FUNDAMENTAL_SHIFT",
        user_email=TEST_USER,
    )

    try:
        async with _make_app_client(db) as client:
            resp = await client.get("/api/v1/signals/latest/700.hk")
            missing_resp = await client.get("/api/v1/signals/latest/5.hk")
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 200
    body = resp.json()
    assert body["ticker"] == "0700.HK"
    assert body["signal"] == "BULLISH"
    assert body["conviction"] == 4

    assert missing_resp.status_code == 404
    assert "0005.HK" in missing_resp.json()["detail"]


@pytest.mark.asyncio
async def test_list_signals_canonicalizes_hkex_ticker_and_normalizes_market_all(
    db: AsyncConnection,
) -> None:
    from app.main import app

    await signal_repo.create_signal_card(
        db,
        ticker="0700.HK",
        signal="BULLISH",
        conviction=4,
        one_line="Tencent HKEX core gaming and fintech stability.",
        confidence=0.86,
        user_email=TEST_USER,
    )
    await signal_repo.create_signal_card(
        db,
        ticker="NVDA",
        signal="BULLISH",
        conviction=5,
        one_line="Blackwell rack shipments drive US hyperscaler spend.",
        confidence=0.92,
        user_email=TEST_USER,
    )

    try:
        async with _make_app_client(db) as client:
            filtered_resp = await client.get(
                "/api/v1/signals/?ticker=700.hk&market=all"
            )
            all_upper_resp = await client.get("/api/v1/signals/?market=ALL")
            blank_market_resp = await client.get("/api/v1/signals/?market=")
            hk_only_resp = await client.get("/api/v1/signals/?market=%20HK%20")
            us_only_resp = await client.get("/api/v1/signals/?market=%20US%20")
    finally:
        app.dependency_overrides.clear()

    assert filtered_resp.status_code == 200
    filtered_data = filtered_resp.json()
    assert filtered_data["total"] == 1
    assert len(filtered_data["items"]) == 1
    assert filtered_data["items"][0]["ticker"] == "0700.HK"

    for resp in (all_upper_resp, blank_market_resp):
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] == 2
        assert {item["ticker"] for item in data["items"]} == {"0700.HK", "NVDA"}

    assert hk_only_resp.status_code == 200
    assert [item["ticker"] for item in hk_only_resp.json()["items"]] == ["0700.HK"]

    assert us_only_resp.status_code == 200
    assert [item["ticker"] for item in us_only_resp.json()["items"]] == ["NVDA"]


@pytest.mark.asyncio
async def test_dossier_and_verdict_routes_query_with_canonical_hkex_ticker(
    db: AsyncConnection,
) -> None:
    from app.main import app

    await _ensure_ticker_dossiers_table(db)
    await dossier_repo.create_dossier(
        db,
        {
            "ticker": "0700.HK",
            "user_email": TEST_USER,
            "consensus_signal": "BULLISH",
            "conviction": 4.2,
            "evidence_score_pct": 89,
            "executive_summary": "Tencent HKEX thesis supported by buybacks and high-margin ads.",
            "full_markdown": "# 0700.HK Institutional Research Dossier",
            "sections": [],
            "scenarios": [],
            "audit_claims": [],
            "evidence_math": [],
            "raw_data_locker": {},
            "outcome_receipt": None,
            "sources": [],
            "source_card_ids": [1],
            "model_used": "test-model",
            "generated_at": datetime.now(timezone.utc),
        },
    )

    try:
        async with _make_app_client(db) as client:
            get_dossier_resp = await client.get("/api/v1/signals/dossier/700.hk")

            with patch(
                "app.api.routes.signals.dossier_service.generate_ticker_dossier",
                new_callable=AsyncMock,
                return_value=None,
            ) as mock_gen_dossier:
                post_dossier_resp = await client.post("/api/v1/signals/dossier/700.hk")
                mock_gen_dossier.assert_awaited_once()
                assert mock_gen_dossier.await_args.args[1] == "0700.HK"

            with patch(
                "app.api.routes.signals.chief_strategist_service.generate_verdict",
                new_callable=AsyncMock,
                return_value=None,
            ) as mock_gen_verdict:
                verdict_resp = await client.get("/api/v1/signals/verdict/700.hk")
                mock_gen_verdict.assert_awaited_once()
                assert mock_gen_verdict.await_args.args[1] == "0700.HK"
    finally:
        app.dependency_overrides.clear()

    assert get_dossier_resp.status_code == 200
    payload = get_dossier_resp.json()
    assert payload["exists"] is True
    assert payload["dossier"]["ticker"] == "0700.HK"
    assert payload["dossier"]["consensus_signal"] == "BULLISH"

    assert post_dossier_resp.status_code == 404
    assert "0700.HK" in post_dossier_resp.json()["detail"]

    assert verdict_resp.status_code == 404
    assert "0700.HK" in verdict_resp.json()["detail"]


@pytest.mark.asyncio
async def test_stored_latest_verdict_resolves_short_lowercase_hkex_ticker(
    db: AsyncConnection,
) -> None:
    from app.main import app

    await verdict_repo.create(
        db,
        {
            "ticker": "0700.HK",
            "user_email": TEST_USER,
            "action": "BUY",
            "conviction": 4,
            "deciding_reason": "WeChat ad load expansion and buyback cadence anchor HKEX downside.",
            "summary": "Constructive multi-desk HKEX consensus.",
            "agreement": "aligned",
            "dissent": "Monitor China macro discretionary spending.",
            "risk_assessment": "Strong net cash buffer mitigates volatility.",
            "analyst_count": 2,
            "analyst_snapshot": [
                {
                    "agent_id": 1,
                    "agent_name": "Supply Chain Analyst",
                    "signal": "BULLISH",
                    "conviction": 4,
                    "one_line": "Cloud AI demand accelerates domestic GPU utilization.",
                },
                {
                    "agent_id": 2,
                    "agent_name": "Value Analyst",
                    "signal": "BULLISH",
                    "conviction": 4,
                    "one_line": "Discounted forward multiple paired with 3% buyback yield.",
                },
            ],
            "created_at": datetime.now(timezone.utc) - timedelta(days=2),
        },
    )

    try:
        async with _make_app_client(db) as client:
            with patch(
                "app.api.routes.signals.chief_strategist_service.generate_verdict",
                new_callable=AsyncMock,
            ) as mock_gen_verdict:
                resp = await client.get(
                    "/api/v1/signals/verdicts/stored/latest/700.hk"
                )
                mock_gen_verdict.assert_not_awaited()
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 200
    body = resp.json()
    assert body["ticker"] == "0700.HK"
    assert body["action"] == "BUY"
    assert body["conviction"] == 4
    assert len(body["analysts"]) == 2
