"""Zero-DeepSeek enforcement and local Ollama catalog tests for `models_catalog`.

Verifies:
  1. `DISABLE_DEEPSEEK=1` on `openrouter` strips `deepseek/deepseek-chat` and
     rejects DeepSeek via `is_allowed_model`, while keeping Gemini/Claude/Llama/Qwen.
  2. `DISABLE_DEEPSEEK=1` with `reasoning_model="deepseek-chat"` / `provider="deepseek"`
     yields zero DeepSeek options and returns `False` from `is_allowed_model`.
  3. `DISABLE_DEEPSEEK=0` / unset preserves backward-compatible DeepSeek inclusion
     on OpenRouter.
  4. `provider="ollama"` includes `"qwen3.5:9b"` alongside `"llama3.1"` & `"qwen2.5"`
     without duplicating the configured default model.
  5. `GET /api/v1/system/models` dynamically reflects `DISABLE_DEEPSEEK=1` and
     strips DeepSeek entries from `options`.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.core import models_catalog

ADMIN_TEST_USER = "operator@example.com"


@pytest.fixture()
def admin_client():
    """TestClient authenticated as an admin user with mocked DB/lifespan hooks."""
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
            return ADMIN_TEST_USER

        app.dependency_overrides[get_db] = _mock_db
        app.dependency_overrides[get_current_user] = _mock_admin
        app.dependency_overrides[require_admin] = _mock_admin

        with TestClient(app, raise_server_exceptions=True) as client:
            yield client

        app.dependency_overrides.clear()


def test_openrouter_omits_deepseek_when_disabled_and_retains_other_curated_models(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("DISABLE_DEEPSEEK", "1")
    monkeypatch.setattr(models_catalog.settings, "llm_provider", "openrouter")
    monkeypatch.setattr(
        models_catalog.settings, "reasoning_model", "google/gemma-4-31b-it"
    )
    monkeypatch.setattr(
        models_catalog.settings, "fast_model", "google/gemma-4-31b-it"
    )

    options = models_catalog.list_model_options()
    ids = [opt["id"] for opt in options]

    assert "deepseek/deepseek-chat" not in ids
    assert all("deepseek" not in mid.lower() for mid in ids)
    assert models_catalog.is_allowed_model("deepseek/deepseek-chat") is False
    assert models_catalog.is_allowed_model("DeepSeek/DeepSeek-R1") is False

    for expected_id in (
        "google/gemma-4-31b-it",
        "google/gemini-2.0-flash-001",
        "anthropic/claude-3.5-haiku",
        "meta-llama/llama-3.3-70b-instruct",
        "qwen/qwen-2.5-72b-instruct",
    ):
        assert expected_id in ids
        assert models_catalog.is_allowed_model(expected_id) is True


def test_deepseek_provider_and_default_model_blocked_when_disabled(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("DISABLE_DEEPSEEK", "1")
    monkeypatch.setattr(models_catalog.settings, "llm_provider", "deepseek")
    monkeypatch.setattr(models_catalog.settings, "reasoning_model", "deepseek-chat")
    monkeypatch.setattr(models_catalog.settings, "fast_model", "deepseek-chat")

    assert models_catalog.list_model_options() == []
    assert models_catalog.allowed_model_ids() == set()
    assert models_catalog.is_allowed_model("deepseek-chat") is False

    # Even if provider is openrouter while defaults are configured to DeepSeek ids,
    # zero DeepSeek models may leak into the allow-list.
    monkeypatch.setattr(models_catalog.settings, "llm_provider", "openrouter")
    monkeypatch.setattr(models_catalog.settings, "reasoning_model", "deepseek-chat")
    monkeypatch.setattr(models_catalog.settings, "fast_model", "deepseek-reasoner")

    openrouter_ids = [opt["id"] for opt in models_catalog.list_model_options()]
    assert all("deepseek" not in mid.lower() for mid in openrouter_ids)
    assert models_catalog.is_allowed_model("deepseek-chat") is False
    assert models_catalog.is_allowed_model("deepseek-reasoner") is False


def test_openrouter_retains_deepseek_when_disable_flag_unset_or_zero(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(models_catalog.settings, "llm_provider", "openrouter")
    monkeypatch.setattr(
        models_catalog.settings, "reasoning_model", "google/gemma-4-31b-it"
    )
    monkeypatch.setattr(
        models_catalog.settings, "fast_model", "google/gemma-4-31b-it"
    )

    monkeypatch.delenv("DISABLE_DEEPSEEK", raising=False)
    ids_unset = [opt["id"] for opt in models_catalog.list_model_options()]
    assert "deepseek/deepseek-chat" in ids_unset
    assert models_catalog.is_allowed_model("deepseek/deepseek-chat") is True

    monkeypatch.setenv("DISABLE_DEEPSEEK", "0")
    ids_zero = [opt["id"] for opt in models_catalog.list_model_options()]
    assert "deepseek/deepseek-chat" in ids_zero
    assert models_catalog.is_allowed_model("deepseek/deepseek-chat") is True


def test_ollama_catalog_includes_qwen35_9b_without_duplicating_default(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("DISABLE_DEEPSEEK", "1")
    monkeypatch.setattr(models_catalog.settings, "llm_provider", "ollama")
    monkeypatch.setattr(models_catalog.settings, "reasoning_model", "qwen3.5:9b")
    monkeypatch.setattr(models_catalog.settings, "fast_model", "qwen3.5:9b")

    options_default = models_catalog.list_model_options()
    ids_default = [opt["id"] for opt in options_default]
    assert ids_default == ["qwen3.5:9b", "llama3.1", "qwen2.5"]
    assert ids_default.count("qwen3.5:9b") == 1
    assert options_default[0] == {
        "id": "qwen3.5:9b",
        "label": "qwen3.5:9b (default)",
        "provider": "ollama",
    }
    assert models_catalog.is_allowed_model("qwen3.5:9b") is True

    # When a different Ollama default is configured, qwen3.5:9b is included from
    # _OLLAMA_CURATED with its curated local label and zero duplicate entries.
    monkeypatch.setattr(models_catalog.settings, "reasoning_model", "llama3.1")
    monkeypatch.setattr(models_catalog.settings, "fast_model", "qwen2.5")

    options_alt = models_catalog.list_model_options()
    ids_alt = [opt["id"] for opt in options_alt]
    assert set(ids_alt) == {"llama3.1", "qwen2.5", "qwen3.5:9b"}
    assert len(ids_alt) == len(set(ids_alt)) == 3
    qwen_entry = next(opt for opt in options_alt if opt["id"] == "qwen3.5:9b")
    assert qwen_entry == {
        "id": "qwen3.5:9b",
        "label": "Qwen 3.5 9B (local)",
        "provider": "ollama",
    }


def test_system_models_endpoint_dynamically_strips_deepseek_when_disabled(
    admin_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(models_catalog.settings, "llm_provider", "openrouter")
    monkeypatch.setattr(
        models_catalog.settings, "reasoning_model", "google/gemma-4-31b-it"
    )
    monkeypatch.setattr(
        models_catalog.settings, "fast_model", "google/gemma-4-31b-it"
    )

    monkeypatch.setenv("DISABLE_DEEPSEEK", "1")
    resp_disabled = admin_client.get("/api/v1/system/models")
    assert resp_disabled.status_code == 200
    body_disabled = resp_disabled.json()
    disabled_ids = [opt["id"] for opt in body_disabled["options"]]
    assert body_disabled["provider"] == "openrouter"
    assert "deepseek/deepseek-chat" not in disabled_ids
    assert all("deepseek" not in mid.lower() for mid in disabled_ids)
    assert "google/gemini-2.0-flash-001" in disabled_ids
    assert "qwen/qwen-2.5-72b-instruct" in disabled_ids

    # Flipping DISABLE_DEEPSEEK off reflects dynamically on the next request.
    monkeypatch.delenv("DISABLE_DEEPSEEK", raising=False)
    resp_enabled = admin_client.get("/api/v1/system/models")
    assert resp_enabled.status_code == 200
    enabled_ids = [opt["id"] for opt in resp_enabled.json()["options"]]
    assert "deepseek/deepseek-chat" in enabled_ids

    # DeepSeek provider returns empty options when DISABLE_DEEPSEEK=true.
    monkeypatch.setenv("DISABLE_DEEPSEEK", "true")
    monkeypatch.setattr(models_catalog.settings, "llm_provider", "deepseek")
    monkeypatch.setattr(models_catalog.settings, "reasoning_model", "deepseek-chat")
    monkeypatch.setattr(models_catalog.settings, "fast_model", "deepseek-chat")
    resp_deepseek_provider = admin_client.get("/api/v1/system/models")
    assert resp_deepseek_provider.status_code == 200
    assert resp_deepseek_provider.json()["options"] == []
