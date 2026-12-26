"""
Cycle 226 — Track 226B (EXACTLY 5 pytest tests):
Evaluations router resilience (`POST /api/v1/evaluations/resolve` isolated
sub-resolver error handling) and market/filter forwarding on
`GET /api/v1/evaluations/performance`.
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


class TestEvaluationsReliability:
    def test_resolve_clean_success_returns_counts_and_empty_errors(
        self, api_client: TestClient
    ) -> None:
        pred_mock = AsyncMock(return_value=4)
        verdict_mock = AsyncMock(
            return_value={"resolved": 2, "lessons_updated": True}
        )

        with (
            patch(
                "app.api.routes.evaluations.prediction_resolver.resolve_predictions",
                pred_mock,
            ),
            patch(
                "app.api.routes.evaluations.accuracy_resolver.run_resolution",
                verdict_mock,
            ),
        ):
            resp = api_client.post("/api/v1/evaluations/resolve")

        assert resp.status_code == 200
        body = resp.json()
        assert body == {
            "predictions_resolved": 4,
            "verdicts_resolved": 2,
            "lessons_updated": True,
            "partial_error": False,
            "errors": [],
        }
        pred_mock.assert_awaited_once()
        verdict_mock.assert_awaited_once()

    def test_resolve_isolates_prediction_resolver_failure_and_still_runs_accuracy_resolver(
        self, api_client: TestClient
    ) -> None:
        pred_mock = AsyncMock(
            side_effect=RuntimeError("yfinance quote timeout\nTraceback: internal")
        )
        verdict_mock = AsyncMock(
            return_value={"resolved": 3, "lessons_updated": True}
        )

        with (
            patch(
                "app.api.routes.evaluations.prediction_resolver.resolve_predictions",
                pred_mock,
            ),
            patch(
                "app.api.routes.evaluations.accuracy_resolver.run_resolution",
                verdict_mock,
            ),
        ):
            resp = api_client.post("/api/v1/evaluations/resolve")

        assert resp.status_code == 200
        body = resp.json()
        assert body["predictions_resolved"] == 0
        assert body["verdicts_resolved"] == 3
        assert body["lessons_updated"] is True
        assert body["partial_error"] is True
        assert isinstance(body["errors"], list)
        assert len(body["errors"]) == 1
        assert body["errors"][0].startswith("Prediction scoring skipped:")
        assert "Traceback" not in body["errors"][0]
        verdict_mock.assert_awaited_once()

    def test_resolve_isolates_accuracy_resolver_failure_and_preserves_predictions_resolved(
        self, api_client: TestClient
    ) -> None:
        pred_mock = AsyncMock(return_value=5)
        verdict_mock = AsyncMock(
            side_effect=ConnectionError("Upstream quote connection reset")
        )

        with (
            patch(
                "app.api.routes.evaluations.prediction_resolver.resolve_predictions",
                pred_mock,
            ),
            patch(
                "app.api.routes.evaluations.accuracy_resolver.run_resolution",
                verdict_mock,
            ),
        ):
            resp = api_client.post("/api/v1/evaluations/resolve")

        assert resp.status_code == 200
        body = resp.json()
        assert body["predictions_resolved"] == 5
        assert body["verdicts_resolved"] == 0
        assert body["lessons_updated"] is False
        assert body["partial_error"] is True
        assert isinstance(body["errors"], list)
        assert len(body["errors"]) == 1
        assert body["errors"][0].startswith("House verdict scoring skipped:")
        assert "Traceback" not in body["errors"][0]
        pred_mock.assert_awaited_once()

    def test_performance_normalizes_market_whitespace_case_and_all_to_none(
        self, api_client: TestClient
    ) -> None:
        build_mock = AsyncMock(
            return_value={
                "horizon_trading_days": 5,
                "counts": {"calls": 0, "scored": 0, "pending": 0, "correct": 0},
                "calls": [],
            }
        )

        with patch("app.api.routes.evaluations.build_performance", build_mock):
            hk_resp = api_client.get("/api/v1/evaluations/performance?market=%20HK%20")
            assert hk_resp.status_code == 200
            assert build_mock.await_args is not None
            assert build_mock.await_args.kwargs["market"] == "hk"

            build_mock.reset_mock()
            all_resp = api_client.get("/api/v1/evaluations/performance?market=all")
            assert all_resp.status_code == 200
            assert build_mock.await_args is not None
            assert build_mock.await_args.kwargs["market"] is None

            build_mock.reset_mock()
            blank_resp = api_client.get("/api/v1/evaluations/performance?market=%20%20")
            assert blank_resp.status_code == 200
            assert build_mock.await_args is not None
            assert build_mock.await_args.kwargs["market"] is None

    def test_performance_forwards_filter_parameters_and_preserves_response_structure(
        self, api_client: TestClient
    ) -> None:
        expected_payload = {
            "horizon_trading_days": 63,
            "meaningful_min": 30,
            "meaningful": False,
            "counts": {
                "calls": 2,
                "scored": 2,
                "pending": 0,
                "correct": 2,
            },
            "hit_rate": 1.0,
            "filters": {
                "market": "us",
                "source": "house",
                "agent": "Supply Chain Analyst",
                "date_from": "2026-11-01",
                "date_to": "2026-12-25",
                "horizon": "63",
            },
            "calls": [
                {
                    "id": 101,
                    "source": "house",
                    "ticker": "NVDA",
                    "direction": "BUY",
                    "correct": True,
                }
            ],
        }
        build_mock = AsyncMock(return_value=expected_payload)

        with patch("app.api.routes.evaluations.build_performance", build_mock):
            resp = api_client.get(
                "/api/v1/evaluations/performance",
                params={
                    "market": " US ",
                    "source": "house",
                    "agent": "Supply Chain Analyst",
                    "date_from": "2026-11-01",
                    "date_to": "2026-12-25",
                    "horizon": "63",
                },
            )

        assert resp.status_code == 200
        assert resp.json() == expected_payload
        assert build_mock.await_args is not None
        kwargs = build_mock.await_args.kwargs
        assert kwargs == {
            "user_email": TEST_USER,
            "market": "us",
            "source": "house",
            "agent": "Supply Chain Analyst",
            "date_from": "2026-11-01",
            "date_to": "2026-12-25",
            "horizon": "63",
        }
