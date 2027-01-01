"""
Cycle 224 — Track 224A (EXACTLY 5 pytest tests):
Live LLM readiness probe reliability & admin gating for `GET /api/v1/system/health`.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException, status
from fastapi.testclient import TestClient

ADMIN_USER = "operator@example.com"
REGULAR_USER = "analyst@example.com"


@pytest.fixture()
def admin_client():
    """TestClient authenticated as an admin operator."""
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

        async def _mock_admin():
            return ADMIN_USER

        app.dependency_overrides[get_db] = _mock_db
        app.dependency_overrides[get_current_user] = _mock_admin
        app.dependency_overrides[require_admin] = _mock_admin

        with TestClient(app, raise_server_exceptions=True) as client:
            yield client

        app.dependency_overrides.clear()


@pytest.fixture()
def non_admin_client():
    """TestClient authenticated as a standard non-admin user (require_admin -> 403)."""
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
            return REGULAR_USER

        async def _deny_admin():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Operator access required.",
            )

        app.dependency_overrides[get_db] = _mock_db
        app.dependency_overrides[get_current_user] = _mock_user
        app.dependency_overrides[require_admin] = _deny_admin

        with TestClient(app, raise_server_exceptions=True) as client:
            yield client

        app.dependency_overrides.clear()


class TestSystemHealthReliability:
    def test_system_health_ready_returns_live_fields_and_all_legacy_keys(
        self, admin_client: TestClient
    ) -> None:
        with (
            patch("agents.llm_client.check_llm_health", return_value=True),
            patch("app.api.routes.system._chromadb_doc_count", return_value=128),
        ):
            resp = admin_client.get("/api/v1/system/health")

        assert resp.status_code == 200
        body = resp.json()
        assert body["llm_ready"] is True
        assert body["llm_hint"] == ""
        assert isinstance(body["llm_latency_ms"], int)
        assert not isinstance(body["llm_latency_ms"], bool)
        assert body["llm_latency_ms"] >= 0

        for legacy_key in (
            "llm_provider",
            "llm_model",
            "langgraph_ok",
            "chromadb_docs",
            "fred_key_set",
            "sec_edgar_configured",
        ):
            assert legacy_key in body
        assert body["langgraph_ok"] is True
        assert body["chromadb_docs"] == 128

    def test_system_health_offline_connection_error_returns_200_with_hint(
        self, admin_client: TestClient
    ) -> None:
        with (
            patch(
                "agents.llm_client.check_llm_health",
                side_effect=ConnectionError("ECONNREFUSED"),
            ),
            patch("app.api.routes.system._chromadb_doc_count", return_value=0),
        ):
            resp = admin_client.get("/api/v1/system/health")

        assert resp.status_code == 200
        body = resp.json()
        assert body["llm_ready"] is False
        assert isinstance(body["llm_hint"], str)
        assert len(body["llm_hint"].strip()) > 0
        assert "Traceback" not in body["llm_hint"]
        assert "ECONNREFUSED" not in body["llm_hint"]
        assert isinstance(body["llm_latency_ms"], int)
        assert body["llm_latency_ms"] >= 0
        assert body["langgraph_ok"] is True

    def test_system_health_auth_401_and_rate_limit_429_return_classified_human_hints(
        self, admin_client: TestClient
    ) -> None:
        with (
            patch(
                "agents.llm_client.check_llm_health",
                side_effect=RuntimeError("Error code: 401 - Unauthorized invalid api_key"),
            ),
            patch("app.api.routes.system._chromadb_doc_count", return_value=0),
        ):
            auth_resp = admin_client.get("/api/v1/system/health")

        assert auth_resp.status_code == 200
        auth_body = auth_resp.json()
        assert auth_body["llm_ready"] is False
        assert auth_body["llm_hint"] == "Verify your API key in Settings."
        assert "Traceback" not in auth_body["llm_hint"]
        assert "401" not in auth_body["llm_hint"]

        with (
            patch(
                "agents.llm_client.check_llm_health",
                side_effect=RuntimeError("Error code: 429 - Rate limit exceeded"),
            ),
            patch("app.api.routes.system._chromadb_doc_count", return_value=0),
        ):
            rate_resp = admin_client.get("/api/v1/system/health")

        assert rate_resp.status_code == 200
        rate_body = rate_resp.json()
        assert rate_body["llm_ready"] is False
        assert rate_body["llm_hint"] == "Wait 30s or switch to a free/local model."
        assert "Traceback" not in rate_body["llm_hint"]
        assert "429" not in rate_body["llm_hint"]

    def test_system_health_passes_timeout_3_to_check_llm_health(
        self, admin_client: TestClient
    ) -> None:
        probe = MagicMock(return_value=True)
        with (
            patch("agents.llm_client.check_llm_health", probe),
            patch("app.api.routes.system._chromadb_doc_count", return_value=0),
        ):
            resp = admin_client.get("/api/v1/system/health")

        assert resp.status_code == 200
        probe.assert_called_once_with(timeout=3)

    def test_system_health_rejects_non_admin_user_with_403(
        self, non_admin_client: TestClient
    ) -> None:
        probe = MagicMock(return_value=True)
        with patch("agents.llm_client.check_llm_health", probe):
            resp = non_admin_client.get("/api/v1/system/health")

        assert resp.status_code == 403
        probe.assert_not_called()
