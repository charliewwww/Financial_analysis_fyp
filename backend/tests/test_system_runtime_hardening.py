"""
Cycle 241 — Track 241A (EXACTLY 5 pytest tests):
Runtime probe hardening for `/api/v1/system/health`, `/api/v1/system/vectordb`,
and `/api/v1/llm/local-models`:
  1. `GET /api/v1/system/health` sets `Cache-Control: no-store`, returns
     `deepseek_disabled`, `llm_max_concurrency`, and `recovery_steps == []`
     when `llm_ready=True`.
  2. `GET /api/v1/system/health` returns provider-tailored `recovery_steps`
     when `llm_ready=False` (Ollama offline, `DISABLE_DEEPSEEK=1` + DeepSeek,
     and standard cloud provider).
  3. `GET /api/v1/llm/local-models` sets `Cache-Control: no-store`, picks
     `recommended_model` preferring `server_model` (or falling back to the
     first sorted installed model), and returns empty `ollama_hint` when
     reachable with models.
  4. `GET /api/v1/llm/local-models` returns empty-models `ollama_hint` +
     `recommended_model is None` when reachable with `models: []`, and
     offline `ollama_hint` + `recommended_model is None` when unreachable.
  5. `GET /api/v1/system/vectordb` sets `Cache-Control: no-store` and handles
     both populated and empty/unavailable vector store states cleanly.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient

ADMIN_USER = "operator@example.com"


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


def _mock_async_http_client(
    *,
    response: MagicMock | None = None,
    side_effect: Exception | None = None,
):
    """Build a mock `httpx.AsyncClient` context manager."""
    inner_client = AsyncMock()
    if side_effect is not None:
        inner_client.get = AsyncMock(side_effect=side_effect)
    else:
        inner_client.get = AsyncMock(return_value=response)

    cm = MagicMock()
    cm.__aenter__ = AsyncMock(return_value=inner_client)
    cm.__aexit__ = AsyncMock(return_value=False)
    return cm, inner_client


class TestSystemRuntimeHardening:
    def test_system_health_ready_returns_no_store_and_runtime_fields(
        self,
        admin_client: TestClient,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        monkeypatch.setenv("DISABLE_DEEPSEEK", "1")
        monkeypatch.setenv("LLM_MAX_CONCURRENCY", "4")

        with (
            patch("agents.llm_client.check_llm_health", return_value=True),
            patch("app.api.routes.system._chromadb_doc_count", return_value=256),
            patch("app.api.routes.system.settings.llm_provider", "ollama"),
            patch("app.api.routes.system.settings.reasoning_model", "qwen3.5:9b"),
        ):
            resp = admin_client.get("/api/v1/system/health")

        assert resp.status_code == 200
        assert resp.headers.get("cache-control") == "no-store"

        body = resp.json()
        assert body["llm_ready"] is True
        assert body["deepseek_disabled"] is True
        assert body["llm_max_concurrency"] == 4
        assert body["recovery_steps"] == []
        assert body["chromadb_docs"] == 256
        for legacy_key in (
            "llm_provider",
            "llm_model",
            "llm_latency_ms",
            "llm_hint",
            "langgraph_ok",
            "fred_key_set",
            "sec_edgar_configured",
        ):
            assert legacy_key in body

    def test_system_health_offline_returns_provider_tailored_recovery_steps(
        self,
        admin_client: TestClient,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        # Case 1: Ollama offline
        monkeypatch.setenv("DISABLE_DEEPSEEK", "1")
        with (
            patch(
                "agents.llm_client.check_llm_health",
                side_effect=ConnectionError("Ollama unreachable"),
            ),
            patch("app.api.routes.system._chromadb_doc_count", return_value=0),
            patch("app.api.routes.system.settings.llm_provider", "ollama"),
        ):
            ollama_resp = admin_client.get("/api/v1/system/health")

        assert ollama_resp.status_code == 200
        assert ollama_resp.headers.get("cache-control") == "no-store"
        ollama_body = ollama_resp.json()
        assert ollama_body["llm_ready"] is False
        assert ollama_body["recovery_steps"] == [
            "Start local Ollama (ollama serve).",
            "Verify the active model is installed or switch provider in /settings.",
        ]

        # Case 2: DeepSeek provider while DISABLE_DEEPSEEK=1
        with (
            patch(
                "agents.llm_client.check_llm_health",
                side_effect=RuntimeError("DeepSeek disabled"),
            ),
            patch("app.api.routes.system._chromadb_doc_count", return_value=0),
            patch("app.api.routes.system.settings.llm_provider", "deepseek"),
        ):
            ds_resp = admin_client.get("/api/v1/system/health")

        assert ds_resp.status_code == 200
        assert ds_resp.headers.get("cache-control") == "no-store"
        ds_body = ds_resp.json()
        assert ds_body["llm_ready"] is False
        assert ds_body["deepseek_disabled"] is True
        assert ds_body["recovery_steps"] == [
            "DeepSeek is disabled by DISABLE_DEEPSEEK=1 — switch to local Ollama ($0.00) or another provider in /settings.",
            "Verify your provider API key and quota in /settings.",
            "Or switch to local Ollama ($0.00) in /settings.",
        ]

        # Case 3: Standard cloud provider (e.g. openrouter)
        monkeypatch.delenv("DISABLE_DEEPSEEK", raising=False)
        with (
            patch(
                "agents.llm_client.check_llm_health",
                side_effect=RuntimeError("401 unauthorized"),
            ),
            patch("app.api.routes.system._chromadb_doc_count", return_value=0),
            patch("app.api.routes.system.settings.llm_provider", "openrouter"),
        ):
            cloud_resp = admin_client.get("/api/v1/system/health")

        assert cloud_resp.status_code == 200
        cloud_body = cloud_resp.json()
        assert cloud_body["llm_ready"] is False
        assert cloud_body["deepseek_disabled"] is False
        assert cloud_body["recovery_steps"] == [
            "Verify your provider API key and quota in /settings.",
            "Or switch to local Ollama ($0.00) in /settings.",
        ]

    def test_local_models_reachable_returns_no_store_recommended_model_and_empty_hint(
        self,
        admin_client: TestClient,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        monkeypatch.setenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434/v1")

        fake_resp = MagicMock()
        fake_resp.status_code = 200
        fake_resp.json.return_value = {
            "models": [
                {"name": "qwen3.5:9b", "size": int(6.1 * (1024**3))},
                {"name": "llama3.2:8b", "size": int(4.7 * (1024**3))},
            ]
        }

        # Case 1: server_model matches installed model (case-insensitively)
        mock_cm, _ = _mock_async_http_client(response=fake_resp)
        with (
            patch("app.api.routes.system.httpx.AsyncClient", return_value=mock_cm),
            patch("app.api.routes.system.settings.llm_provider", "ollama"),
            patch("app.api.routes.system.settings.reasoning_model", "QWEN3.5:9B"),
        ):
            resp = admin_client.get("/api/v1/llm/local-models")

        assert resp.status_code == 200
        assert resp.headers.get("cache-control") == "no-store"
        body = resp.json()
        assert body["reachable"] is True
        assert body["recommended_model"] == "qwen3.5:9b"
        assert body["ollama_hint"] == ""

        # Case 2: server_model is not installed -> falls back to first sorted model
        mock_cm_fallback, _ = _mock_async_http_client(response=fake_resp)
        with (
            patch(
                "app.api.routes.system.httpx.AsyncClient",
                return_value=mock_cm_fallback,
            ),
            patch("app.api.routes.system.settings.llm_provider", "ollama"),
            patch("app.api.routes.system.settings.reasoning_model", "mistral:7b"),
        ):
            fallback_resp = admin_client.get("/api/v1/llm/local-models")

        assert fallback_resp.status_code == 200
        assert fallback_resp.headers.get("cache-control") == "no-store"
        fallback_body = fallback_resp.json()
        assert fallback_body["reachable"] is True
        assert fallback_body["recommended_model"] == "llama3.2:8b"
        assert fallback_body["ollama_hint"] == ""

    def test_local_models_empty_and_offline_return_actionable_ollama_hints(
        self,
        admin_client: TestClient,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        monkeypatch.setenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434/v1")

        # Case 1: reachable with empty models list
        empty_resp_mock = MagicMock()
        empty_resp_mock.status_code = 200
        empty_resp_mock.json.return_value = {"models": []}
        mock_cm_empty, _ = _mock_async_http_client(response=empty_resp_mock)

        with (
            patch(
                "app.api.routes.system.httpx.AsyncClient",
                return_value=mock_cm_empty,
            ),
            patch("app.api.routes.system.settings.reasoning_model", "qwen3.5:9b"),
        ):
            empty_resp = admin_client.get("/api/v1/llm/local-models")

        assert empty_resp.status_code == 200
        assert empty_resp.headers.get("cache-control") == "no-store"
        empty_body = empty_resp.json()
        assert empty_body["reachable"] is True
        assert empty_body["models"] == []
        assert empty_body["recommended_model"] is None
        assert empty_body["ollama_hint"] == (
            "Ollama is reachable, but no models are installed yet "
            "(run: ollama pull qwen3.5:9b)."
        )

        # Case 2: unreachable / offline daemon
        mock_cm_offline, _ = _mock_async_http_client(
            side_effect=httpx.ConnectError("Connection refused")
        )
        with (
            patch(
                "app.api.routes.system.httpx.AsyncClient",
                return_value=mock_cm_offline,
            ),
            patch("app.api.routes.system.settings.reasoning_model", "qwen3.5:9b"),
        ):
            offline_resp = admin_client.get("/api/v1/llm/local-models")

        assert offline_resp.status_code == 200
        assert offline_resp.headers.get("cache-control") == "no-store"
        offline_body = offline_resp.json()
        assert offline_body["reachable"] is False
        assert offline_body["models"] == []
        assert offline_body["recommended_model"] is None
        assert offline_body["ollama_hint"] == (
            "Ollama is offline — start it with 'ollama serve' or switch provider "
            "in /settings."
        )

    def test_system_vectordb_returns_no_store_and_handles_empty_or_populated_store(
        self,
        admin_client: TestClient,
    ) -> None:
        # Empty / unavailable vector store
        with patch("app.api.routes.system._chromadb_collections", return_value=[]):
            empty_resp = admin_client.get("/api/v1/system/vectordb")

        assert empty_resp.status_code == 200
        assert empty_resp.headers.get("cache-control") == "no-store"
        assert empty_resp.json() == {
            "total_docs": 0,
            "news_articles": 0,
            "collections": [],
        }

        # Populated vector store
        populated = [
            {"name": "news_articles", "count": 420},
            {"name": "sec_filings", "count": 80},
        ]
        with patch(
            "app.api.routes.system._chromadb_collections", return_value=populated
        ):
            pop_resp = admin_client.get("/api/v1/system/vectordb")

        assert pop_resp.status_code == 200
        assert pop_resp.headers.get("cache-control") == "no-store"
        assert pop_resp.json() == {
            "total_docs": 500,
            "news_articles": 420,
            "collections": populated,
        }
