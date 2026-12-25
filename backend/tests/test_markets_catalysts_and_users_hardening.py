"""
Cycle 231 — Track 231A (EXACTLY 5 pytest tests):
Backend hardening for:
  1. GET /api/v1/markets/catalysts HKEX 4-digit ticker canonicalization & dedup
  2. PATCH /api/v1/users/me + UserUpdateRequest whitespace & sector sanitization
"""

from __future__ import annotations

from datetime import date
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncEngine

from app.api.routes import markets as markets_routes
from app.api.routes.markets import (
    _normalize_calendar_payload,
    _parse_catalyst_tickers,
    clear_catalyst_cache,
    clear_inflight_tasks,
)
from app.schemas.users import UserUpdateRequest

TEST_USER = "charlie@example.com"


@pytest.fixture(autouse=True)
def _clean_catalyst_state():
    clear_catalyst_cache()
    clear_inflight_tasks()
    yield
    clear_catalyst_cache()
    clear_inflight_tasks()


@pytest.fixture
def hardening_client(engine: AsyncEngine):
    """FastAPI TestClient wired to per-test SQLite engine with authenticated user."""
    with (
        patch("app.main.init_engine", return_value=None),
        patch("app.main.create_all_tables", new_callable=AsyncMock),
        patch(
            "app.main.agent_repo.ensure_builtin_agents_for_engine",
            new_callable=AsyncMock,
        ),
        patch("app.main._reconcile_orphaned_runs", new_callable=AsyncMock),
        patch("app.main.dispose_engine", new_callable=AsyncMock),
        patch("app.main.start_scheduler"),
        patch("app.main.stop_scheduler"),
        patch("app.db.engine.get_engine", return_value=engine),
    ):
        from app.core.auth import get_current_user, require_admin
        from app.db.engine import get_db
        from app.main import app

        async def _override_db():
            async with engine.begin() as conn:
                yield conn

        async def _override_user():
            return TEST_USER

        app.dependency_overrides[get_db] = _override_db
        app.dependency_overrides[get_current_user] = _override_user
        app.dependency_overrides[require_admin] = _override_user

        with TestClient(app, raise_server_exceptions=True) as client:
            yield client

        app.dependency_overrides.clear()


class TestMarketsCatalystsAndUsersHardening:
    def test_parse_catalyst_tickers_canonicalizes_hkex_and_deduplicates(self) -> None:
        assert _parse_catalyst_tickers("700.hk, 0700.HK, 5.hk, nvda, NVDA") == [
            "0700.HK",
            "0005.HK",
            "NVDA",
        ]
        assert _parse_catalyst_tickers("9988.hk, 0700.HK, 700.hk, 1.HK, 0001.hk") == [
            "9988.HK",
            "0700.HK",
            "0001.HK",
        ]

    def test_catalysts_endpoint_fetches_canonical_hkex_once_without_duplicate_cache(
        self, hardening_client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        calls: list[str] = []

        def _fake_fetch(sym: str) -> dict:
            calls.append(sym)
            return _normalize_calendar_payload(
                sym,
                {
                    "Earnings Date": [date(2027, 3, 18)],
                    "Earnings Average": 6.45,
                },
                today=date(2026, 12, 25),
            )

        monkeypatch.setattr(markets_routes, "_fetch_ticker_catalyst", _fake_fetch)

        resp = hardening_client.get("/api/v1/markets/catalysts?tickers=700.hk,0700.HK")
        assert resp.status_code == 200
        body = resp.json()
        assert calls == ["0700.HK"]
        assert len(body["items"]) == 1
        assert body["items"][0]["ticker"] == "0700.HK"
        assert list(markets_routes._catalyst_cache.keys()) == ["0700.HK"]

        # Subsequent request with unpadded alias serves warm canonical cache
        warm_resp = hardening_client.get("/api/v1/markets/catalysts?tickers=700.hk")
        assert warm_resp.status_code == 200
        assert calls == ["0700.HK"]
        assert [row["ticker"] for row in warm_resp.json()["items"]] == ["0700.HK"]

    def test_catalysts_endpoint_ignores_invalid_symbols_and_returns_canonical_hkex(
        self, hardening_client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        calls: list[str] = []

        def _fake_fetch(sym: str) -> dict:
            calls.append(sym)
            return _normalize_calendar_payload(sym, None, today=date(2026, 12, 25))

        monkeypatch.setattr(markets_routes, "_fetch_ticker_catalyst", _fake_fetch)

        resp = hardening_client.get("/api/v1/markets/catalysts?tickers=!!!, ,700.hk")
        assert resp.status_code == 200
        body = resp.json()
        assert calls == ["0700.HK"]
        assert len(body["items"]) == 1
        assert body["items"][0]["ticker"] == "0700.HK"

    def test_user_update_request_trims_username_and_deduplicates_saved_sectors(
        self,
    ) -> None:
        req = UserUpdateRequest(
            username="  Charlie Desk  ",
            saved_sectors=[" semiconductors ", "ev_battery", "semiconductors", "  "],
        )
        assert req.username == "Charlie Desk"
        assert req.saved_sectors == ["semiconductors", "ev_battery"]

        blank_name = UserUpdateRequest(username="   ", saved_sectors=["  ", ""])
        assert blank_name.username is None
        assert blank_name.saved_sectors == []

        untouched = UserUpdateRequest(username=None, saved_sectors=None)
        assert untouched.username is None
        assert untouched.saved_sectors is None

    def test_patch_users_me_persists_sanitized_profile_and_handles_whitespace_username(
        self, hardening_client: TestClient
    ) -> None:
        # Whitespace-only username is normalized to None and never stored as blanks
        blank_resp = hardening_client.patch(
            "/api/v1/users/me",
            json={"username": "   "},
        )
        assert blank_resp.status_code == 200
        assert blank_resp.json()["username"] is None

        # Trimmed username and deduplicated saved_sectors persist to SQLite cleanly
        update_resp = hardening_client.patch(
            "/api/v1/users/me",
            json={
                "username": "  Charlie Desk  ",
                "saved_sectors": [
                    " semiconductors ",
                    "ev_battery",
                    "semiconductors",
                    "  ",
                ],
            },
        )
        assert update_resp.status_code == 200
        updated = update_resp.json()
        assert updated["username"] == "Charlie Desk"
        assert updated["saved_sectors"] == ["semiconductors", "ev_battery"]

        # Read back via GET /api/v1/users/me to confirm database persistence
        fetched = hardening_client.get("/api/v1/users/me")
        assert fetched.status_code == 200
        assert fetched.json()["username"] == "Charlie Desk"
        assert fetched.json()["saved_sectors"] == ["semiconductors", "ev_battery"]

        # Sending whitespace-only username again coerces to None and leaves stored name intact
        noop_resp = hardening_client.patch(
            "/api/v1/users/me",
            json={"username": "   "},
        )
        assert noop_resp.status_code == 200
        assert noop_resp.json()["username"] == "Charlie Desk"

        # Existing max_length=64 constraint remains enforced after trimming
        too_long = hardening_client.patch(
            "/api/v1/users/me",
            json={"username": "  " + ("x" * 65) + "  "},
        )
        assert too_long.status_code == 422
