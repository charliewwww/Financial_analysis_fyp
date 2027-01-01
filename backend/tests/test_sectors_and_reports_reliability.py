"""
Cycle 229 — Track 229B (EXACTLY 5 pytest tests -> 533 / 533):
Backend Sectors & Reports Market Filtering Reliability:
  1. GET /api/v1/sectors (omitted, ?market=all, ?market=us, whitespace) returns all
     curated US sectors with additive market="us" & ticker_count == len(tickers).
  2. GET /api/v1/sectors?market=hk (and ?market=%20HK%20) returns curated HKEX
     sectors with market="hk", .HK tickers, and accurate ticker_count.
  3. GET /api/v1/sectors?market=invalid returns 200 OK with empty list [].
  4. GET /api/v1/reports/?market=all and ?market=%20%20 normalize to market=None
     and return reports across both US and HKEX.
  5. GET /api/v1/reports/?market=%20HK%20 normalizes cleanly to "hk" before calling
     report_repo.list_reports (and ?market=%20US%20 normalizes cleanly to "us").
"""

from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.schemas.reports import ReportSummary
from config.markets import MARKETS  # type: ignore[import]
from config.sectors import SECTORS  # type: ignore[import]


@pytest.fixture()
def sectors_reports_client():
    """FastAPI TestClient with lifespan hooks stubbed for pure route testing."""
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
    ):
        from app.core.auth import get_current_user, require_admin
        from app.db.engine import get_db
        from app.main import app

        async def _mock_db():
            yield AsyncMock()

        async def _mock_user():
            return "analyst@example.com"

        app.dependency_overrides[get_db] = _mock_db
        app.dependency_overrides[get_current_user] = _mock_user
        app.dependency_overrides[require_admin] = _mock_user

        with TestClient(app, raise_server_exceptions=True) as client:
            yield client

        app.dependency_overrides.clear()


class TestSectorsAndReportsReliability:
    def test_sectors_omitted_all_and_us_return_curated_us_sectors_with_additive_fields(
        self, sectors_reports_client: TestClient
    ) -> None:
        expected_ids = set(SECTORS.keys())
        assert len(expected_ids) >= 3

        for query in (
            "",
            "?market=all",
            "?market=ALL",
            "?market=%20%20",
            "?market=us",
            "?market=%20US%20",
        ):
            resp = sectors_reports_client.get(f"/api/v1/sectors{query}")
            assert resp.status_code == 200
            body = resp.json()
            assert isinstance(body, list)
            assert {item["id"] for item in body} == expected_ids

            for item in body:
                raw = SECTORS[item["id"]]
                assert item["name"] == raw["name"]
                assert item["description"] == raw.get("description", "")
                assert item["tickers"] == raw["tickers"]
                assert item["market"] == "us"
                assert item["ticker_count"] == len(item["tickers"])
                assert item["ticker_count"] == len(raw["tickers"])

    def test_sectors_hk_and_padded_case_return_curated_hkex_sectors(
        self, sectors_reports_client: TestClient
    ) -> None:
        expected_hk_ids = {s["id"] for s in MARKETS["hk"]["sectors"]}
        assert "hk_tech" in expected_hk_ids

        resp_lower = sectors_reports_client.get("/api/v1/sectors?market=hk")
        resp_padded = sectors_reports_client.get("/api/v1/sectors?market=%20HK%20")

        assert resp_lower.status_code == 200
        assert resp_padded.status_code == 200
        body = resp_lower.json()
        assert body == resp_padded.json()
        assert {item["id"] for item in body} == expected_hk_ids

        for item in body:
            assert {"id", "name", "description", "tickers", "market", "ticker_count"}.issubset(
                item.keys()
            )
            assert item["market"] == "hk"
            assert isinstance(item["description"], str) and item["description"]
            assert isinstance(item["tickers"], list) and len(item["tickers"]) > 0
            assert all(t.endswith(".HK") for t in item["tickers"])
            assert item["ticker_count"] == len(item["tickers"])

        hk_tech = next(item for item in body if item["id"] == "hk_tech")
        assert "0700.HK" in hk_tech["tickers"]

    def test_sectors_invalid_market_returns_empty_list_cleanly(
        self, sectors_reports_client: TestClient
    ) -> None:
        resp = sectors_reports_client.get("/api/v1/sectors?market=invalid")
        assert resp.status_code == 200
        assert resp.json() == []

    def test_reports_market_all_and_blank_normalize_to_none_across_us_and_hkex(
        self, sectors_reports_client: TestClient
    ) -> None:
        us_report = ReportSummary(
            id=101,
            sector_id="ai_semiconductors",
            sector_name="AI & Semiconductors",
            created_at="2026-12-20T09:00:00+00:00",
        )
        hk_report = ReportSummary(
            id=102,
            sector_id="hk_tech",
            sector_name="Hang Seng TECH",
            created_at="2026-12-21T09:00:00+00:00",
        )

        for query in ("?market=all", "?market=ALL", "?market=%20%20", "?market="):
            with patch(
                "app.api.routes.reports.report_repo.list_reports",
                new_callable=AsyncMock,
            ) as mock_list:
                mock_list.return_value = ([us_report, hk_report], 2)
                resp = sectors_reports_client.get(f"/api/v1/reports/{query}")

            assert resp.status_code == 200
            mock_list.assert_awaited_once()
            assert mock_list.await_args.kwargs["market"] is None
            data = resp.json()
            assert data["total"] == 2
            assert [item["sector_id"] for item in data["items"]] == [
                "ai_semiconductors",
                "hk_tech",
            ]

    def test_reports_market_padded_uppercase_normalizes_cleanly(
        self, sectors_reports_client: TestClient
    ) -> None:
        hk_report = ReportSummary(
            id=202,
            sector_id="hk_tech",
            sector_name="Hang Seng TECH",
            created_at="2026-12-22T09:00:00+00:00",
        )

        with patch(
            "app.api.routes.reports.report_repo.list_reports",
            new_callable=AsyncMock,
        ) as mock_hk:
            mock_hk.return_value = ([hk_report], 1)
            resp_hk = sectors_reports_client.get("/api/v1/reports/?market=%20HK%20")

        assert resp_hk.status_code == 200
        mock_hk.assert_awaited_once()
        assert mock_hk.await_args.kwargs["market"] == "hk"
        assert resp_hk.json()["total"] == 1
        assert resp_hk.json()["items"][0]["sector_id"] == "hk_tech"

        us_report = ReportSummary(
            id=201,
            sector_id="ai_semiconductors",
            sector_name="AI & Semiconductors",
            created_at="2026-12-22T08:00:00+00:00",
        )
        with patch(
            "app.api.routes.reports.report_repo.list_reports",
            new_callable=AsyncMock,
        ) as mock_us:
            mock_us.return_value = ([us_report], 1)
            resp_us = sectors_reports_client.get("/api/v1/reports/?market=%20US%20")

        assert resp_us.status_code == 200
        mock_us.assert_awaited_once()
        assert mock_us.await_args.kwargs["market"] == "us"
        assert resp_us.json()["total"] == 1
        assert resp_us.json()["items"][0]["sector_id"] == "ai_semiconductors"
