"""Curated catalog of selectable LLM models.

The Stocks control panel lets a user pick which model the NEXT pipeline run
should use. To keep that safe we only allow models from a curated allow-list
rather than accepting an arbitrary model string from the browser.

The catalog always includes the currently-configured default models so the
panel never offers fewer options than the server is already running with.
"""

from __future__ import annotations

import os

from app.core.config import settings


class ModelOption(dict):
    """Lightweight serialisable model option ({id, label, provider})."""


def _is_deepseek_disabled() -> bool:
    """Return True when DISABLE_DEEPSEEK is enabled in the environment."""
    return os.environ.get("DISABLE_DEEPSEEK", "").strip().lower() in {
        "1",
        "true",
        "yes",
    }


def _is_deepseek_model(model_id: str) -> bool:
    """Return True when a model identifier refers to any DeepSeek model."""
    return "deepseek" in (model_id or "").strip().lower()


# Curated extras per provider. Keep this conservative — only well-known,
# generally-available model ids belong here.
_OPENROUTER_CURATED: list[tuple[str, str]] = [
    ("deepseek/deepseek-chat", "DeepSeek Chat"),
    ("google/gemini-2.0-flash-001", "Gemini 2.0 Flash"),
    ("anthropic/claude-3.5-haiku", "Claude 3.5 Haiku"),
    ("meta-llama/llama-3.3-70b-instruct", "Llama 3.3 70B"),
    ("qwen/qwen-2.5-72b-instruct", "Qwen 2.5 72B"),
]

_OLLAMA_CURATED: list[tuple[str, str]] = [
    ("qwen3.5:9b", "Qwen 3.5 9B (local)"),
    ("llama3.1", "Llama 3.1 (local)"),
    ("qwen2.5", "Qwen 2.5 (local)"),
]

# DeepSeek's official API exposes only deepseek-v4-pro / deepseek-v4-flash,
# which are already included via the configured reasoning/fast models. An
# empty list avoids offering ids the official endpoint would reject.
_DEEPSEEK_CURATED: list[tuple[str, str]] = []


def _curated_for_provider(provider: str) -> list[tuple[str, str]]:
    if provider == "ollama":
        return _OLLAMA_CURATED
    if provider == "deepseek":
        return _DEEPSEEK_CURATED
    return _OPENROUTER_CURATED


def list_model_options() -> list[dict]:
    """Return the curated model allow-list for the active provider.

    The configured reasoning/fast models are always included first so the
    default is always selectable. When ``DISABLE_DEEPSEEK`` is enabled,
    DeepSeek models (and the ``deepseek`` provider itself) are omitted.
    """
    provider = settings.llm_provider
    deepseek_disabled = _is_deepseek_disabled()
    if deepseek_disabled and (provider or "").strip().lower() == "deepseek":
        return []

    seen: set[str] = set()
    options: list[dict] = []

    def _add(model_id: str, label: str) -> None:
        model_id = (model_id or "").strip()
        if not model_id or model_id in seen:
            return
        if deepseek_disabled and _is_deepseek_model(model_id):
            return
        seen.add(model_id)
        options.append({"id": model_id, "label": label, "provider": provider})

    _add(settings.reasoning_model, f"{settings.reasoning_model} (default)")
    _add(settings.fast_model, settings.fast_model)
    for model_id, label in _curated_for_provider(provider):
        _add(model_id, label)
    return options


def allowed_model_ids() -> set[str]:
    return {opt["id"] for opt in list_model_options()}


def is_allowed_model(model_id: str) -> bool:
    if not model_id:
        return False
    candidate = model_id.strip()
    if not candidate:
        return False
    if _is_deepseek_disabled() and _is_deepseek_model(candidate):
        return False
    return candidate in allowed_model_ids()
