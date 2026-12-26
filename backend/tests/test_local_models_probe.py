"""Tests for the non-admin local Ollama auto-probe endpoint (`GET /api/v1/llm/local-models`).

Verifies:
  * Reachable Ollama daemon returns sorted model metadata (`name`, `size_gb`, `family`),
    `reachable: True`, and active server runtime configuration (`llm_max_concurrency`,
    `deepseek_disabled`, `server_provider`, `server_model`, `base_url`).
  * Unreachable / connection-error Ollama daemon returns HTTP 200 with graceful
    `reachable: False` and `models: []`.
  * Accessible to standard authenticated (non-admin) users while `/api/v1/system/*`
    remains admin-protected.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
from fastapi import HTTPException, status
from fastapi.testclient import TestClient

TEST_USER = "analyst@example.com"


@pytest.fixture()
def non_admin_client():
    """TestClient authenticated as a non-admin user (require_admin raises 403)."""
    with (
        patch("app.main.init_engine", return_value=None),
        patch("app.main.create_all_tables", new_callable=AsyncMock),
        patch("app.main.agent_repo.ensure_builtin_agents_for_engine", new_callable=AsyncMock),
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
            return TEST_USER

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


def _mock_async_http_client(*, response: MagicMock | None = None, side_effect: Exception | None = None):
    """Build a mock `httpx.AsyncClient` context manager whose `.get` returns or raises."""
    inner_client = AsyncMock()
    if side_effect is not None:
        inner_client.get = AsyncMock(side_effect=side_effect)
    else:
        inner_client.get = AsyncMock(return_value=response)

    cm = MagicMock()
    cm.__aenter__ = AsyncMock(return_value=inner_client)
    cm.__aexit__ = AsyncMock(return_value=False)
    return cm, inner_client


def test_local_models_probe_reachable_returns_sorted_models_and_runtime(
    non_admin_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434/v1/")
    monkeypatch.setenv("LLM_MAX_CONCURRENCY", "4")
    monkeypatch.setenv("DISABLE_DEEPSEEK", "true")

    fake_resp = MagicMock()
    fake_resp.status_code = 200
    fake_resp.json.return_value = {
        "models": [
            {
                "name": "qwen3.5:9b",
                "size": int(6.1 * (1024**3)),
                "details": {"family": "qwen3"},
            },
            {
                "name": "llama3.2:8b",
                "size": int(4.7 * (1024**3)),
                "details": {"family": "llama"},
            },
        ]
    }
    mock_cm, inner_client = _mock_async_http_client(response=fake_resp)

    with (
        patch("app.api.routes.system.httpx.AsyncClient", return_value=mock_cm) as client_cls,
        patch("app.api.routes.system.settings.llm_provider", "ollama"),
        patch("app.api.routes.system.settings.reasoning_model", "qwen3.5:9b"),
    ):
        resp = non_admin_client.get("/api/v1/llm/local-models")

    assert resp.status_code == 200
    body = resp.json()

    assert body["reachable"] is True
    assert body["base_url"] == "http://127.0.0.1:11434/v1/"
    assert body["server_provider"] == "ollama"
    assert body["server_model"] == "qwen3.5:9b"
    assert body["llm_max_concurrency"] == 4
    assert body["deepseek_disabled"] is True
    assert body["models"] == [
        {"name": "llama3.2:8b", "size_gb": 4.7, "family": "llama"},
        {"name": "qwen3.5:9b", "size_gb": 6.1, "family": "qwen3"},
    ]

    client_cls.assert_called_once_with(timeout=1.5)
    inner_client.get.assert_awaited_once_with("http://127.0.0.1:11434/api/tags")

    # Confirm admin-only /system/health remains protected for this same non-admin user.
    admin_resp = non_admin_client.get("/api/v1/system/health")
    assert admin_resp.status_code == 403


def test_local_models_probe_unreachable_returns_graceful_200(
    non_admin_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434/v1")
    monkeypatch.setenv("LLM_MAX_CONCURRENCY", "not-a-number")
    monkeypatch.delenv("DISABLE_DEEPSEEK", raising=False)

    mock_cm, inner_client = _mock_async_http_client(
        side_effect=httpx.ConnectError("Connection refused")
    )

    with (
        patch("app.api.routes.system.httpx.AsyncClient", return_value=mock_cm),
        patch("app.api.routes.system.settings.llm_provider", "openrouter"),
        patch("app.api.routes.system.settings.reasoning_model", "google/gemma-4-31b-it"),
    ):
        resp = non_admin_client.get("/api/v1/llm/local-models")

    assert resp.status_code == 200
    body = resp.json()

    assert body == {
        "reachable": False,
        "base_url": "http://127.0.0.1:11434/v1",
        "server_provider": "openrouter",
        "server_model": "google/gemma-4-31b-it",
        "llm_max_concurrency": 2,
        "deepseek_disabled": False,
        "models": [],
        "recommended_model": None,
        "ollama_hint": (
            "Ollama is offline — start it with 'ollama serve' or switch "
            "provider in /settings."
        ),
    }
    inner_client.get.assert_awaited_once_with("http://127.0.0.1:11434/api/tags")
