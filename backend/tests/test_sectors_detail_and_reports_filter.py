"""
Cycle 238 — Track 238A (EXACTLY 5 pytest tests -> 578 / 578):
Backend Sectors Single Detail Endpoint & Reports `sector_id` Normalization:
  1. GET /api/v1/sectors/{us_sector_id} & padded uppercase form return US sector
     with market == "us" and ticker_count == len(tickers).
  2. GET /api/v1/sectors/{hk_sector_id} (first HK sector from /sectors?market=hk,
     tested in canonical & padded uppercase forms) returns HKEX sector with
     market == "hk" and canonical .HK tickers.
  3. GET /api/v1/sectors/nonexistent_sector_xyz returns HTTP 404.
  4. GET /api/v1/reports/?sector_id=%20SEMICONDUCTORS%20 (and padded US key)
     filters cleanly to normalized lowercase sector_id, and ?sector_id=ALL
     normalizes to None returning all reports (not empty).
  5. GET /api/v1/reports/?sector_id=&market=ALL returns all reports cleanly
     across US & HKEX with both sector_id=None and market=None.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.schemas.reports import ReportSummary
from config.sectors import SECTORS  # type: ignore[import]


@pytest.fixture()
def sectors_detail_client():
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


class TestSectorsDetailAndReportsFilter:
    def test_get_us_sector_detail_and_padded_uppercase_normalization(
        self, sectors_detail_client: TestClient
    ) -> None:
        us_sector_id = "ai_semiconductors"
        assert us_sector_id in SECTORS
        expected = SECTORS[us_sector_id]

        resp_exact = sectors_detail_client.get(f"/api/v1/sectors/{us_sector_id}")
        resp_padded = sectors_detail_client.get(
            f"/api/v1/sectors/%20{us_sector_id.upper()}%20"
        )

        assert resp_exact.status_code == 200
        assert resp_padded.status_code == 200

        body = resp_exact.json()
        assert body == resp_padded.json()
        assert {
            "id",
            "name",
            "description",
            "tickers",
            "market",
            "ticker_count",
        }.issubset(body.keys())
        assert body["id"] == us_sector_id
        assert body["name"] == expected["name"]
        assert body["description"] == expected.get("description", "")
        assert body["tickers"] == expected["tickers"]
        assert body["market"] == "us"
        assert body["ticker_count"] == len(body["tickers"])
        assert "NVDA" in body["tickers"]

    def test_get_hk_sector_detail_and_padded_uppercase_returns_canonical_hk_tickers(
        self, sectors_detail_client: TestClient
    ) -> None:
        hk_list_resp = sectors_detail_client.get("/api/v1/sectors?market=hk")
        assert hk_list_resp.status_code == 200
        hk_sectors = hk_list_resp.json()
        assert isinstance(hk_sectors, list) and len(hk_sectors) > 0

        first_hk = hk_sectors[0]
        hk_sector_id = first_hk["id"]

        resp_exact = sectors_detail_client.get(f"/api/v1/sectors/{hk_sector_id}")
        resp_padded = sectors_detail_client.get(
            f"/api/v1/sectors/%20{hk_sector_id.upper()}%20"
        )

        assert resp_exact.status_code == 200
        assert resp_padded.status_code == 200

        body = resp_exact.json()
        assert body == resp_padded.json()
        assert body == first_hk
        assert body["id"] == hk_sector_id
        assert body["market"] == "hk"
        assert isinstance(body["tickers"], list) and len(body["tickers"]) > 0
        assert all(ticker.endswith(".HK") for ticker in body["tickers"])
        assert body["ticker_count"] == len(body["tickers"])

    def test_get_unknown_sector_detail_returns_404(
        self, sectors_detail_client: TestClient
    ) -> None:
        resp = sectors_detail_client.get("/api/v1/sectors/nonexistent_sector_xyz")
        assert resp.status_code == 404
        assert resp.json()["detail"] == "Sector 'nonexistent_sector_xyz' not found."

        resp_padded = sectors_detail_client.get(
            "/api/v1/sectors/%20NONEXISTENT_SECTOR_XYZ%20"
        )
        assert resp_padded.status_code == 404
        assert (
            resp_padded.json()["detail"]
            == "Sector 'nonexistent_sector_xyz' not found."
        )

    def test_reports_sector_id_normalizes_padded_case_and_all_lists_all_reports(
        self, sectors_detail_client: TestClient
    ) -> None:
        semi_report = ReportSummary(
            id=301,
            sector_id="semiconductors",
            sector_name="Semiconductors",
            created_at="2026-12-23T09:00:00+00:00",
        )
        hk_report = ReportSummary(
            id=302,
            sector_id="hk_tech",
            sector_name="Hang Seng TECH",
            created_at="2026-12-24T09:00:00+00:00",
        )

        with patch(
            "app.api.routes.reports.report_repo.list_reports",
            new_callable=AsyncMock,
        ) as mock_filtered:
            mock_filtered.return_value = ([semi_report], 1)
            resp_filtered = sectors_detail_client.get(
                "/api/v1/reports/?sector_id=%20SEMICONDUCTORS%20"
            )

        assert resp_filtered.status_code == 200
        mock_filtered.assert_awaited_once()
        assert mock_filtered.await_args.kwargs["sector_id"] == "semiconductors"
        filtered_body = resp_filtered.json()
        assert filtered_body["total"] == 1
        assert filtered_body["items"][0]["sector_id"] == "semiconductors"

        for all_query in ("?sector_id=ALL", "?sector_id=%20all%20"):
            with patch(
                "app.api.routes.reports.report_repo.list_reports",
                new_callable=AsyncMock,
            ) as mock_all:
                mock_all.return_value = ([semi_report, hk_report], 2)
                resp_all = sectors_detail_client.get(f"/api/v1/reports/{all_query}")

            assert resp_all.status_code == 200
            mock_all.assert_awaited_once()
            assert mock_all.await_args.kwargs["sector_id"] is None
            all_body = resp_all.json()
            assert all_body["total"] == 2
            assert [item["sector_id"] for item in all_body["items"]] == [
                "semiconductors",
                "hk_tech",
            ]

    def test_reports_blank_sector_id_and_market_all_return_us_and_hk_reports(
        self, sectors_detail_client: TestClient
    ) -> None:
        us_report = ReportSummary(
            id=401,
            sector_id="ai_semiconductors",
            sector_name="AI & Semiconductors",
            created_at="2026-12-24T10:00:00+00:00",
        )
        hk_report = ReportSummary(
            id=402,
            sector_id="hk_tech",
            sector_name="Hang Seng TECH",
            created_at="2026-12-24T11:00:00+00:00",
        )

        for query in (
            "?sector_id=&market=ALL",
            "?sector_id=%20%20&market=%20ALL%20",
        ):
            with patch(
                "app.api.routes.reports.report_repo.list_reports",
                new_callable=AsyncMock,
            ) as mock_list:
                mock_list.return_value = ([us_report, hk_report], 2)
                resp = sectors_detail_client.get(f"/api/v1/reports/{query}")

            assert resp.status_code == 200
            mock_list.assert_awaited_once()
            assert mock_list.await_args.kwargs["sector_id"] is None
            assert mock_list.await_args.kwargs["market"] is None
            data = resp.json()
            assert data["total"] == 2
            assert [item["sector_id"] for item in data["items"]] == [
                "ai_semiconductors",
                "hk_tech",
            ]
