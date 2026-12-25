"""
Cycle 227 — Track 227C (EXACTLY 5 pytest tests):
Watchlist HKEX canonicalization (`700.hk` -> `0700.HK`, `5.HK` -> `0005.HK`),
idempotent upsert, legacy-fallback DELETE, optional `?market=us|hk|all`
scoping, and strict per-user isolation.
"""

from __future__ import annotations

from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

USER_A = "alice@example.com"
USER_B = "bob@example.com"


@pytest.fixture
def watchlist_client(engine: AsyncEngine):
    """FastAPI TestClient backed by the per-test SQLite engine with switchable user."""
    active_user = {"email": USER_A}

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
            return active_user["email"]

        app.dependency_overrides[get_db] = _override_db
        app.dependency_overrides[get_current_user] = _override_user
        app.dependency_overrides[require_admin] = _override_user

        with TestClient(app, raise_server_exceptions=True) as client:
            yield client, active_user

        app.dependency_overrides.clear()


class TestWatchlistCanonicalization:
    def test_post_canonicalizes_hkex_and_us_tickers_and_updates_idempotently(
        self, watchlist_client
    ) -> None:
        client, _ = watchlist_client

        r_tencent = client.post(
            "/api/v1/watchlist",
            json={"ticker": " 700.hk ", "notes": "Initial Tencent thesis", "sector_id": "hk_tech"},
        )
        assert r_tencent.status_code == 201
        tencent = r_tencent.json()
        assert tencent["ticker"] == "0700.HK"
        assert tencent["notes"] == "Initial Tencent thesis"

        r_hsbc = client.post(
            "/api/v1/watchlist",
            json={"ticker": "5.HK", "notes": "Dividend anchor"},
        )
        assert r_hsbc.status_code == 201
        assert r_hsbc.json()["ticker"] == "0005.HK"

        r_us = client.post(
            "/api/v1/watchlist",
            json={"ticker": " brk.b ", "notes": "Compounder"},
        )
        assert r_us.status_code == 201
        assert r_us.json()["ticker"] == "BRK.B"

        # Idempotent re-add with canonical 0700.HK updates notes in place instead of duplicating
        r_update = client.post(
            "/api/v1/watchlist",
            json={"ticker": "0700.HK", "notes": "Updated Tencent thesis", "sector_id": "hk_tech"},
        )
        assert r_update.status_code == 201
        updated = r_update.json()
        assert updated["id"] == tencent["id"]
        assert updated["ticker"] == "0700.HK"
        assert updated["notes"] == "Updated Tencent thesis"

        listed = client.get("/api/v1/watchlist").json()
        tickers = [row["ticker"] for row in listed]
        assert len(listed) == 3
        assert set(tickers) == {"0700.HK", "0005.HK", "BRK.B"}

    @pytest.mark.asyncio
    async def test_delete_unpadded_hkex_removes_canonical_and_legacy_and_returns_canonical_404(
        self, engine: AsyncEngine, watchlist_client
    ) -> None:
        client, _ = watchlist_client

        added = client.post("/api/v1/watchlist", json={"ticker": "700.hk"})
        assert added.status_code == 201
        assert added.json()["ticker"] == "0700.HK"

        # Deleting with unpadded lowercase path deletes canonical 0700.HK cleanly
        del_resp = client.delete("/api/v1/watchlist/700.hk")
        assert del_resp.status_code == 204
        assert client.get("/api/v1/watchlist").json() == []

        # Deleting again returns 404 citing canonical 0700.HK
        missing_resp = client.delete("/api/v1/watchlist/700.hk")
        assert missing_resp.status_code == 404
        assert missing_resp.json()["detail"] == "'0700.HK' is not in your favourites."

        # Legacy unpadded row fallback: raw '5.HK' row is cleaned up via DELETE /5.hk
        async with engine.begin() as conn:
            await conn.execute(
                text(
                    """
                    INSERT INTO watchlist (user_email, ticker, added_at, notes, sector_id)
                    VALUES (:email, :ticker, :added_at, NULL, NULL)
                    """
                ),
                {
                    "email": USER_A,
                    "ticker": "5.HK",
                    "added_at": datetime.now(timezone.utc).isoformat(),
                },
            )

        legacy_del = client.delete("/api/v1/watchlist/5.hk")
        assert legacy_del.status_code == 204
        assert client.get("/api/v1/watchlist").json() == []

    def test_get_watchlist_market_filter_scopes_hk_and_us_cleanly(
        self, watchlist_client
    ) -> None:
        client, _ = watchlist_client

        for raw in ("700.hk", "5.HK", "nvda", "msft"):
            resp = client.post("/api/v1/watchlist", json={"ticker": raw})
            assert resp.status_code == 201

        hk_resp = client.get("/api/v1/watchlist?market=hk")
        assert hk_resp.status_code == 200
        assert {row["ticker"] for row in hk_resp.json()} == {"0700.HK", "0005.HK"}

        hk_upper_resp = client.get("/api/v1/watchlist?market=HK")
        assert hk_upper_resp.status_code == 200
        assert {row["ticker"] for row in hk_upper_resp.json()} == {"0700.HK", "0005.HK"}

        us_resp = client.get("/api/v1/watchlist?market=us")
        assert us_resp.status_code == 200
        assert {row["ticker"] for row in us_resp.json()} == {"NVDA", "MSFT"}

        us_upper_resp = client.get("/api/v1/watchlist?market=US")
        assert us_upper_resp.status_code == 200
        assert {row["ticker"] for row in us_upper_resp.json()} == {"NVDA", "MSFT"}

    def test_get_watchlist_omitted_all_and_blank_market_returns_all_items(
        self, watchlist_client
    ) -> None:
        client, _ = watchlist_client

        for raw in ("700.hk", "5.HK", "nvda", "msft"):
            resp = client.post("/api/v1/watchlist", json={"ticker": raw})
            assert resp.status_code == 201

        expected = {"0700.HK", "0005.HK", "NVDA", "MSFT"}
        for query in ("", "?market=all", "?market=ALL", "?market="):
            resp = client.get(f"/api/v1/watchlist{query}")
            assert resp.status_code == 200
            assert {row["ticker"] for row in resp.json()} == expected

    def test_watchlist_user_scoping_prevents_cross_user_read_or_delete(
        self, watchlist_client
    ) -> None:
        client, active_user = watchlist_client

        active_user["email"] = USER_A
        add_resp = client.post(
            "/api/v1/watchlist",
            json={"ticker": "700.hk", "notes": "User A private favourite"},
        )
        assert add_resp.status_code == 201
        assert add_resp.json()["ticker"] == "0700.HK"

        # Switch to User B: cannot see or delete User A's canonical 0700.HK row
        active_user["email"] = USER_B
        assert client.get("/api/v1/watchlist").json() == []
        assert client.get("/api/v1/watchlist?market=hk").json() == []

        del_unpadded = client.delete("/api/v1/watchlist/700.hk")
        assert del_unpadded.status_code == 404
        assert del_unpadded.json()["detail"] == "'0700.HK' is not in your favourites."

        del_canonical = client.delete("/api/v1/watchlist/0700.HK")
        assert del_canonical.status_code == 404

        # Switch back to User A: favourite remains intact
        active_user["email"] = USER_A
        user_a_hk = client.get("/api/v1/watchlist?market=hk").json()
        assert [row["ticker"] for row in user_a_hk] == ["0700.HK"]
