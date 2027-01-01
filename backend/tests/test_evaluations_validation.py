"""
Cycle 240 — Track 240A (EXACTLY 5 pytest tests):
Evaluations query & range validation (`GET /api/v1/evaluations/performance`
market/source/horizon/date validation + normalization, and
`GET /api/v1/evaluations/ablation` `max_reports` 1..500 Query bounds).
"""

from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

TEST_USER = "analyst@example.com"


@pytest.fixture()
def api_client():
    """TestClient authenticated as a desk user with mocked DB dependency."""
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
        from app.core.auth import get_current_user
        from app.db.engine import get_db
        from app.main import app

        async def _mock_db():
            yield AsyncMock()

        async def _mock_user():
            return TEST_USER

        app.dependency_overrides[get_db] = _mock_db
        app.dependency_overrides[get_current_user] = _mock_user

        with TestClient(app, raise_server_exceptions=True) as client:
            yield client

        app.dependency_overrides.clear()


class TestEvaluationsValidation:
    def test_performance_rejects_invalid_market_and_accepts_all_us_hk(
        self, api_client: TestClient
    ) -> None:
        build_mock = AsyncMock(
            return_value={
                "horizon_trading_days": None,
                "counts": {"calls": 0, "scored": 0, "pending": 0, "correct": 0},
                "calls": [],
            }
        )

        with patch("app.api.routes.evaluations.build_performance", build_mock):
            bad_resp = api_client.get("/api/v1/evaluations/performance?market=invalid")
            assert bad_resp.status_code == 400
            assert (
                bad_resp.json()["detail"]
                == "Invalid market filter. Use 'us', 'hk', or 'all'."
            )
            build_mock.assert_not_awaited()

            all_resp = api_client.get("/api/v1/evaluations/performance?market=ALL")
            assert all_resp.status_code == 200
            assert build_mock.await_args is not None
            assert build_mock.await_args.kwargs["market"] is None

            build_mock.reset_mock()
            us_resp = api_client.get("/api/v1/evaluations/performance?market=US")
            assert us_resp.status_code == 200
            assert build_mock.await_args is not None
            assert build_mock.await_args.kwargs["market"] == "us"

            build_mock.reset_mock()
            hk_resp = api_client.get("/api/v1/evaluations/performance?market=hk")
            assert hk_resp.status_code == 200
            assert build_mock.await_args is not None
            assert build_mock.await_args.kwargs["market"] == "hk"

    def test_performance_rejects_unknown_source_and_unknown_horizon(
        self, api_client: TestClient
    ) -> None:
        build_mock = AsyncMock(return_value={"calls": []})

        with patch("app.api.routes.evaluations.build_performance", build_mock):
            bad_source = api_client.get("/api/v1/evaluations/performance?source=bogus")
            assert bad_source.status_code == 400
            assert (
                bad_source.json()["detail"]
                == "Invalid source filter. Use 'all', 'analyst', or 'house'."
            )

            bad_horizon = api_client.get("/api/v1/evaluations/performance?horizon=999")
            assert bad_horizon.status_code == 400
            assert (
                bad_horizon.json()["detail"]
                == "Invalid horizon filter. Use 'all', '5', '63', or '252'."
            )
            build_mock.assert_not_awaited()

    def test_performance_rejects_invalid_date_and_inverted_date_range(
        self, api_client: TestClient
    ) -> None:
        build_mock = AsyncMock(return_value={"calls": []})

        with patch("app.api.routes.evaluations.build_performance", build_mock):
            bad_date = api_client.get(
                "/api/v1/evaluations/performance?date_from=not-a-date"
            )
            assert bad_date.status_code == 400
            assert bad_date.json()["detail"] == "Invalid date format. Use YYYY-MM-DD."

            inverted = api_client.get(
                "/api/v1/evaluations/performance?date_from=2026-12-20&date_to=2026-12-01"
            )
            assert inverted.status_code == 400
            assert (
                inverted.json()["detail"]
                == "date_from cannot be later than date_to."
            )
            build_mock.assert_not_awaited()

    def test_performance_normalizes_case_and_forwards_validated_filters_to_build_performance(
        self, api_client: TestClient
    ) -> None:
        expected = {
            "horizon_trading_days": 5,
            "counts": {"calls": 1, "scored": 1, "pending": 0, "correct": 1},
            "filters": {
                "market": "us",
                "source": "house",
                "agent": "",
                "date_from": "2026-12-01",
                "date_to": "2026-12-20",
                "horizon": "5",
            },
            "calls": [],
        }
        build_mock = AsyncMock(return_value=expected)

        with patch("app.api.routes.evaluations.build_performance", build_mock):
            resp = api_client.get(
                "/api/v1/evaluations/performance"
                "?market=US&source=HOUSE&horizon=5"
                "&date_from=2026-12-01&date_to=2026-12-20"
            )

        assert resp.status_code == 200
        assert resp.json() == expected
        assert build_mock.await_args is not None
        assert build_mock.await_args.kwargs == {
            "user_email": TEST_USER,
            "market": "us",
            "source": "house",
            "agent": None,
            "date_from": "2026-12-01",
            "date_to": "2026-12-20",
            "horizon": "5",
        }

    def test_ablation_enforces_max_reports_bounds_1_to_500(
        self, api_client: TestClient
    ) -> None:
        low_resp = api_client.get("/api/v1/evaluations/ablation?max_reports=0")
        assert low_resp.status_code == 422

        high_resp = api_client.get("/api/v1/evaluations/ablation?max_reports=9999")
        assert high_resp.status_code == 422
