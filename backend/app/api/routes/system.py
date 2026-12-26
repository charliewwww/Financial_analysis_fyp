"""System health router — exposes a quick snapshot of the runtime
configuration so the frontend can surface "is everything wired up?" info.
"""

from __future__ import annotations

import asyncio
import os
import time

import httpx
from fastapi import APIRouter, Depends, Response

from app.core.auth import get_current_user, require_admin
from app.core.config import settings
from app.core.models_catalog import list_model_options
from app.pipeline import runner as _runner  # noqa: F401 — sys.path patch

# Operator/system info is admin-only — enforced server-side, not just in the UI.
router = APIRouter(tags=["system"], dependencies=[Depends(require_admin)])

# Authenticated (non-admin) LLM runtime & local Ollama auto-probe routes.
llm_router = APIRouter(tags=["llm"], dependencies=[Depends(get_current_user)])


def _chromadb_doc_count() -> int:
    """Best-effort count of documents in the Chroma store.
    Returns 0 if Chroma is unavailable or empty."""
    try:
        from vectordb.chroma_store import get_store_stats  # type: ignore[import]

        stats = get_store_stats()
        if not stats.get("available"):
            return 0
        return int(stats.get("total_documents", 0) or 0)
    except Exception:
        return 0


def _chromadb_collections() -> list[dict]:
    """Best-effort per-collection document counts for the Chroma store."""
    try:
        from vectordb.chroma_store import get_store_stats  # type: ignore[import]

        stats = get_store_stats()
        if not stats.get("available"):
            return []
        collections: list[dict] = []
        for name, info in (stats.get("collections") or {}).items():
            if isinstance(info, dict) and "count" in info:
                collections.append({"name": name, "count": int(info["count"])})
        return collections
    except Exception:
        return []



def _deepseek_disabled() -> bool:
    """Return True when DISABLE_DEEPSEEK is enabled in the environment."""
    return os.environ.get("DISABLE_DEEPSEEK", "").strip().lower() in (
        "1",
        "true",
        "yes",
    )


def _parse_llm_max_concurrency() -> int:
    """Safely parse LLM_MAX_CONCURRENCY from the environment (default 2)."""
    raw = os.environ.get("LLM_MAX_CONCURRENCY")
    if raw is None or not raw.strip():
        return 2
    try:
        parsed = int(raw.strip())
        return parsed if parsed > 0 else 2
    except ValueError:
        return 2


def _build_recovery_steps(
    provider: str,
    llm_ready: bool,
    deepseek_disabled: bool,
) -> list[str]:
    """Build concise provider-tailored recovery steps when the LLM is offline."""
    if llm_ready:
        return []
    normalized = (provider or "").strip().lower()
    if normalized in ("ollama", "local"):
        return [
            "Start local Ollama (ollama serve).",
            "Verify the active model is installed or switch provider in /settings.",
        ]
    steps: list[str] = []
    if deepseek_disabled and normalized == "deepseek":
        steps.append(
            "DeepSeek is disabled by DISABLE_DEEPSEEK=1 — switch to local Ollama ($0.00) or another provider in /settings."
        )
    steps.extend(
        [
            "Verify your provider API key and quota in /settings.",
            "Or switch to local Ollama ($0.00) in /settings.",
        ]
    )
    return steps


def _pick_recommended_model(
    models: list[dict],
    server_model: str,
) -> str | None:
    """Pick the best available local model, preferring the active server_model."""
    if not models:
        return None
    target = (server_model or "").strip()
    if target:
        for item in models:
            name = str(item.get("name") or "").strip()
            if name == target:
                return name
        target_lower = target.lower()
        for item in models:
            name = str(item.get("name") or "").strip()
            if name.lower() == target_lower:
                return name
    first_name = str(models[0].get("name") or "").strip()
    return first_name or None


def _build_ollama_hint(reachable: bool, models: list[dict]) -> str:
    """Build a concise actionable hint for the local Ollama runtime probe."""
    if reachable and models:
        return ""
    if reachable and not models:
        return (
            "Ollama is reachable, but no models are installed yet "
            "(run: ollama pull qwen3.5:9b)."
        )
    return (
        "Ollama is offline — start it with 'ollama serve' or switch provider "
        "in /settings."
    )


@router.get(
    "/system/health",
    summary="Detailed runtime health snapshot",
)
async def system_health(response: Response) -> dict:
    response.headers["Cache-Control"] = "no-store"
    started = time.monotonic()
    try:
        from agents import llm_client

        await asyncio.to_thread(llm_client.check_llm_health, timeout=3)
        llm_ready = True
        llm_hint = ""
    except Exception as exc:
        llm_ready = False
        try:
            from agents import llm_client

            info = llm_client.classify_llm_error(exc)
            llm_hint = (
                str((info or {}).get("hint") or "").strip()
                or "Check LLM provider settings."
            )
        except Exception:
            llm_hint = "Check LLM provider settings."
    llm_latency_ms = int(round((time.monotonic() - started) * 1000))
    deepseek_disabled = _deepseek_disabled()
    llm_max_concurrency = _parse_llm_max_concurrency()
    recovery_steps = _build_recovery_steps(
        settings.llm_provider, llm_ready, deepseek_disabled
    )
    chromadb_docs = await asyncio.to_thread(_chromadb_doc_count)

    return {
        "llm_provider": settings.llm_provider,
        "llm_model": settings.reasoning_model,
        "llm_ready": llm_ready,
        "llm_latency_ms": llm_latency_ms,
        "llm_hint": llm_hint,
        "deepseek_disabled": deepseek_disabled,
        "llm_max_concurrency": llm_max_concurrency,
        "recovery_steps": recovery_steps,
        "langgraph_ok": True,  # legacy graph imports at startup; absence would crash
        "chromadb_docs": chromadb_docs,
        "fred_key_set": bool(settings.fred_api_key or os.environ.get("FRED_API_KEY")),
        "sec_edgar_configured": bool(
            settings.sec_edgar_email or os.environ.get("SEC_EDGAR_EMAIL")
        ),
    }


@router.get(
    "/system/vectordb",
    summary="Vector store statistics",
)
async def system_vectordb(response: Response) -> dict:
    """Per-collection document counts in the vector store, so the Stocks
    control panel can show how much news/evidence is currently indexed."""
    response.headers["Cache-Control"] = "no-store"
    collections = await asyncio.to_thread(_chromadb_collections)
    by_name = {c["name"]: c["count"] for c in collections}
    # Friendly aliases for the collections the product cares about most.
    news_count = by_name.get("news_articles", 0)
    return {
        "total_docs": sum(c["count"] for c in collections),
        "news_articles": news_count,
        "collections": collections,
    }


@router.get(
    "/system/models",
    summary="Curated model allow-list",
)
async def system_models() -> dict:
    """The models a user may pick for the next pipeline run."""
    options = list_model_options()
    return {
        "provider": settings.llm_provider,
        "default": settings.reasoning_model,
        "options": options,
    }


def _ollama_base_and_tags_url() -> tuple[str, str]:
    """Resolve the configured Ollama OpenAI-compat base URL and its `/api/tags` URL."""
    base_url = (
        (os.environ.get("OLLAMA_BASE_URL") or "").strip()
        or (getattr(settings, "ollama_base_url", None) or "").strip()
        or "http://127.0.0.1:11434/v1"
    )
    root = base_url.rstrip("/")
    if root.endswith("/v1"):
        root = root[:-3].rstrip("/")
    return base_url, f"{root}/api/tags"


def _parse_ollama_models(payload: object) -> list[dict]:
    """Normalise and sort Ollama `/api/tags` model entries."""
    raw_models = payload.get("models", []) if isinstance(payload, dict) else []
    if not isinstance(raw_models, list):
        return []

    models: list[dict] = []
    for entry in raw_models:
        if not isinstance(entry, dict):
            continue
        name = str(entry.get("name") or entry.get("model") or "").strip()
        if not name:
            continue
        size_raw = entry.get("size")
        size_bytes = (
            size_raw
            if isinstance(size_raw, (int, float))
            and not isinstance(size_raw, bool)
            and size_raw > 0
            else 0
        )
        size_gb = round(size_bytes / (1024**3), 1) if size_bytes else None
        details = entry.get("details")
        family_raw = (
            details.get("family")
            if isinstance(details, dict) and details.get("family")
            else entry.get("family")
        )
        family = str(family_raw).strip() if family_raw else None
        models.append(
            {
                "name": name,
                "size_gb": size_gb,
                "family": family,
            }
        )

    return sorted(models, key=lambda item: item["name"].lower())


@llm_router.get(
    "/llm/local-models",
    summary="Probe local Ollama models and active LLM runtime snapshot",
)
async def llm_local_models(response: Response) -> dict:
    """Non-admin probe of the local Ollama daemon and active server LLM runtime.

    Gracefully returns ``reachable: False`` with an empty ``models`` list when
    Ollama is offline, slow, or unreachable (e.g., cloud/CI environments).
    """
    response.headers["Cache-Control"] = "no-store"
    base_url, tags_url = _ollama_base_and_tags_url()
    reachable = False
    models: list[dict] = []

    try:
        async with httpx.AsyncClient(timeout=1.5) as client:
            resp = await client.get(tags_url)
            if resp.status_code == 200:
                payload = resp.json()
                reachable = True
                models = _parse_ollama_models(payload)
    except Exception:
        reachable = False
        models = []

    llm_max_concurrency = _parse_llm_max_concurrency()
    deepseek_disabled = _deepseek_disabled()
    recommended_model = _pick_recommended_model(models, settings.reasoning_model)
    ollama_hint = _build_ollama_hint(reachable, models)

    return {
        "reachable": reachable,
        "base_url": base_url,
        "server_provider": settings.llm_provider,
        "server_model": settings.reasoning_model,
        "llm_max_concurrency": llm_max_concurrency,
        "deepseek_disabled": deepseek_disabled,
        "models": models,
        "recommended_model": recommended_model,
        "ollama_hint": ollama_hint,
    }

