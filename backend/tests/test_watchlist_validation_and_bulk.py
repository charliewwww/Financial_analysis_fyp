"""
Cycle 239 — Track 239A (EXACTLY 5 pytest tests -> 583 / 583):
Watchlist ticker validation (`_VALID_TICKER_RE`), `notes`/`sector_id`
normalization, strict `GET /api/v1/watchlist?market=` filter guard,
and idempotent `POST /api/v1/watchlist/bulk` endpoint:
  1. `POST /api/v1/watchlist` rejects invalid tickers (`"!!!"`, `"   "`,
     `"WAY_TOO_LONG_TICKER_SYMBOL_12345"`) with HTTP 400.
  2. `POST /api/v1/watchlist` trims `notes` & normalizes `sector_id`
     (`"  AI_Semiconductors "` -> `"ai_semiconductors"`, `"   "` -> `None`).
  3. `GET /api/v1/watchlist?market=invalid` returns HTTP 400 while
     `?market=ALL`, `?market=us`, and `?market=hk` succeed cleanly.
  4. `POST /api/v1/watchlist/bulk` with `["700.hk", "0700.HK", "5.hk", "nvda"]`
     canonicalizes & deduplicates to 3 items (`0700.HK`, `0005.HK`, `NVDA`)
     and persists them idempotently.
  5. `POST /api/v1/watchlist/bulk` rejects empty list or invalid symbol inside
     list with HTTP 400 without persisting partial junk.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncEngine

TEST_USER = "watchlist-validation@example.com"


@pytest.fixture
def watchlist_client(engine: AsyncEngine):
    """FastAPI TestClient backed by the per-test in-memory SQLite engine."""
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


class TestWatchlistValidationAndBulk:
    def test_post_watchlist_rejects_invalid_tickers_with_400(
        self, watchlist_client: TestClient
    ) -> None:
        for bad_ticker in ("!!!", "   ", "WAY_TOO_LONG_TICKER_SYMBOL_12345"):
            resp = watchlist_client.post(
                "/api/v1/watchlist",
                json={"ticker": bad_ticker},
            )
            assert resp.status_code == 400, f"Expected 400 for {bad_ticker!r}"
            assert resp.json()["detail"] == "Invalid ticker symbol."

        assert watchlist_client.get("/api/v1/watchlist").json() == []

    def test_post_watchlist_trims_notes_and_normalizes_sector_id(
        self, watchlist_client: TestClient
    ) -> None:
        resp_norm = watchlist_client.post(
            "/api/v1/watchlist",
            json={
                "ticker": " nvda ",
                "notes": "  Core AI foundry beneficiary  ",
                "sector_id": "  AI_Semiconductors ",
            },
        )
        assert resp_norm.status_code == 201
        body_norm = resp_norm.json()
        assert body_norm["ticker"] == "NVDA"
        assert body_norm["notes"] == "Core AI foundry beneficiary"
        assert body_norm["sector_id"] == "ai_semiconductors"

        resp_blank = watchlist_client.post(
            "/api/v1/watchlist",
            json={
                "ticker": "700.hk",
                "notes": "   ",
                "sector_id": "   ",
            },
        )
        assert resp_blank.status_code == 201
        body_blank = resp_blank.json()
        assert body_blank["ticker"] == "0700.HK"
        assert body_blank["notes"] is None
        assert body_blank["sector_id"] is None

    def test_get_watchlist_rejects_invalid_market_and_accepts_all_us_hk(
        self, watchlist_client: TestClient
    ) -> None:
        for ticker in ("nvda", "700.hk"):
            add_resp = watchlist_client.post(
                "/api/v1/watchlist",
                json={"ticker": ticker},
            )
            assert add_resp.status_code == 201

        bad_resp = watchlist_client.get("/api/v1/watchlist?market=invalid")
        assert bad_resp.status_code == 400
        assert (
            bad_resp.json()["detail"]
            == "Invalid market filter. Use 'us', 'hk', or 'all'."
        )

        all_resp = watchlist_client.get("/api/v1/watchlist?market=ALL")
        assert all_resp.status_code == 200
        assert {item["ticker"] for item in all_resp.json()} == {"NVDA", "0700.HK"}

        us_resp = watchlist_client.get("/api/v1/watchlist?market=us")
        assert us_resp.status_code == 200
        assert [item["ticker"] for item in us_resp.json()] == ["NVDA"]

        hk_resp = watchlist_client.get("/api/v1/watchlist?market=hk")
        assert hk_resp.status_code == 200
        assert [item["ticker"] for item in hk_resp.json()] == ["0700.HK"]

    def test_bulk_add_canonicalizes_deduplicates_and_persists_idempotently(
        self, watchlist_client: TestClient
    ) -> None:
        payload = {
            "tickers": ["700.hk", "0700.HK", "5.hk", "nvda"],
            "sector_id": "  Global_Core ",
        }
        first_resp = watchlist_client.post("/api/v1/watchlist/bulk", json=payload)
        assert first_resp.status_code == 201
        first_body = first_resp.json()
        assert first_body["added_count"] == 3
        assert [item["ticker"] for item in first_body["items"]] == [
            "0700.HK",
            "0005.HK",
            "NVDA",
        ]
        assert all(item["sector_id"] == "global_core" for item in first_body["items"])

        # Re-posting the same bulk payload is idempotent and preserves existing row IDs
        second_resp = watchlist_client.post("/api/v1/watchlist/bulk", json=payload)
        assert second_resp.status_code == 201
        second_body = second_resp.json()
        assert second_body["added_count"] == 3
        assert [item["id"] for item in second_body["items"]] == [
            item["id"] for item in first_body["items"]
        ]

        listed = watchlist_client.get("/api/v1/watchlist").json()
        assert len(listed) == 3
        assert {item["ticker"] for item in listed} == {"0700.HK", "0005.HK", "NVDA"}

    def test_bulk_add_rejects_empty_or_invalid_symbol_without_partial_writes(
        self, watchlist_client: TestClient
    ) -> None:
        empty_resp = watchlist_client.post(
            "/api/v1/watchlist/bulk",
            json={"tickers": []},
        )
        assert empty_resp.status_code == 400
        assert watchlist_client.get("/api/v1/watchlist").json() == []

        mixed_bad_resp = watchlist_client.post(
            "/api/v1/watchlist/bulk",
            json={"tickers": ["nvda", "700.hk", "INVALID$$$"]},
        )
        assert mixed_bad_resp.status_code == 400
        assert mixed_bad_resp.json()["detail"] == "Invalid ticker symbol."
        # Strict atomicity: neither NVDA nor 0700.HK was persisted before rejection
        assert watchlist_client.get("/api/v1/watchlist").json() == []
