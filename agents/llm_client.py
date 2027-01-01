"""
LLM Client — talks to GLM-4.7-Flash via OpenRouter (dev) or Ollama (local).

Dual-mode architecture:
    LLM_PROVIDER=openrouter  → OpenRouter API (fast dev iteration, free tier)
    LLM_PROVIDER=ollama      → Local Ollama server (production, $0/month, full privacy)

Both use the OpenAI-compatible API format — zero code changes needed to switch.
Toggle via LLM_PROVIDER in your .env file.

Observability:
    If LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY are set in .env, all LLM
    calls are automatically traced via Langfuse's OpenAI wrapper (drop-in).
    See https://langfuse.com/docs/integrations/openai for details.
"""

from __future__ import annotations

import contextvars
import hashlib
import logging
import os
import threading
import time as _time
import random as _random
from contextlib import contextmanager
from dataclasses import dataclass
from urllib.parse import urlparse

import httpx
from config.settings import (
    LLM_API_KEY, LLM_BASE_URL, REASONING_MODEL, FAST_MODEL, LLM_PROVIDER,
    LANGFUSE_ENABLED, LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY, LANGFUSE_HOST,
    LLM_MAX_CONCURRENCY, LLM_MAX_RETRIES, LLM_RETRY_BASE_DELAY,
)

# ── OpenAI client: auto-instrumented when Langfuse is configured ──
# Langfuse provides a drop-in OpenAI replacement that wraps every
# chat.completions.create() call with automatic tracing (prompt,
# response, tokens, latency, cost).  If Langfuse keys are not set,
# we fall back to the plain OpenAI SDK — zero overhead.
if LANGFUSE_ENABLED:
    from langfuse.openai import OpenAI  # auto-traced client
else:
    from openai import OpenAI  # standard client

try:
    from openai import Timeout as _OpenAITimeout
except ImportError:  # pragma: no cover - legacy SDK fallback
    _OpenAITimeout = httpx.Timeout

logger = logging.getLogger(__name__)

# One model call. Fast steps (summary, coverage) stay inside this.
# The analyst step uses a longer ceiling because high thinking effort
# writes a chain of thought before the answer.
LLM_TIMEOUT = 120
HIGH_THINKING_TIMEOUT = 300
# High effort counts reasoning tokens against max_tokens. 4k is not enough
# for the thought plus the write-up, and an empty answer is what that looks like.
HIGH_THINKING_MIN_TOKENS = 16000
# Kept so older logs and tests can still read it. Waiting for a slot does not
# stop the run after this many seconds. The 20-minute stale-run reaper is the
# backstop when a call never gets a slot.
LLM_SLOT_WAIT_SECONDS = float(os.getenv("LLM_SLOT_WAIT_SECONDS", "90"))
_MAX_RETRY_DELAY = 20.0

# Global provider/GPU gate. Pipeline workers may be high so sector jobs can
# queue in the background, but actual inference must respect the bottleneck.
_llm_slots = threading.BoundedSemaphore(LLM_MAX_CONCURRENCY)

_STAGE_COUNTERS = (
    "slot_wait_ms",
    "prompt_tokens",
    "completion_tokens",
    "reasoning_tokens",
    "retries",
)


# ── Graceful cancellation ──────────────────────────────────────────
# Any thread can call request_cancellation() to stop all in-flight and
# future LLM calls.  The event is checked before every API request and
# during retry sleeps, raising PipelineCancelled immediately.

_cancel_event = threading.Event()


class PipelineCancelled(Exception):
    """Raised when cancellation is requested (Ctrl+C or UI cancel button)."""
    pass


def request_cancellation():
    """Signal all LLM calls to abort as soon as possible."""
    _cancel_event.set()
    logger.warning("Cancellation requested — aborting LLM calls")


def reset_cancellation():
    """Clear the cancellation flag (call before starting a new run)."""
    _cancel_event.clear()


def is_cancelled() -> bool:
    """Check whether cancellation has been requested."""
    return _cancel_event.is_set()


def _check_cancelled():
    """Raise PipelineCancelled if stop was requested."""
    if _cancel_event.is_set():
        raise PipelineCancelled("Pipeline cancelled by user")


def begin_stage_meter() -> None:
    """Start a per-node tally of slot wait, tokens, retries and finish reason."""
    _call_opts.stage = {name: 0 for name in _STAGE_COUNTERS}
    _call_opts.stage.update({
        "model": "",
        "thinking_effort": "",
        "finish_reason": "",
        "outcome": "ok",
        "error_class": "",
    })


def stage_meter() -> dict:
    stage = getattr(_call_opts, "stage", None)
    return dict(stage) if isinstance(stage, dict) else {}


def _stage_add(**kwargs) -> None:
    stage = getattr(_call_opts, "stage", None)
    if not isinstance(stage, dict):
        return
    for key, value in kwargs.items():
        if key in _STAGE_COUNTERS:
            stage[key] = int(stage.get(key) or 0) + int(value or 0)
        elif value not in (None, ""):
            stage[key] = value


def set_slot_wait_reporter(reporter) -> None:
    """Call reporter(True) when this thread starts waiting, reporter(False) when it gets a slot."""
    _call_opts.slot_reporter = reporter


def _report_slot_wait(waiting: bool) -> None:
    reporter = getattr(_call_opts, "slot_reporter", None)
    if reporter is None:
        return
    try:
        reporter(waiting)
    except Exception:
        logger.debug("Slot-wait reporter failed", exc_info=True)


@contextmanager
def _llm_slot(model: str):
    """Wait for one provider slot. Waiting is visible and does not fail the run.

    A high-thinking call can hold a slot for minutes. The fourth analyst used
    to die at 90 seconds. Cancellation still interrupts the wait. A run that
    never gets a slot is stopped by the 20-minute stale-run reaper, not here.
    """
    start = _time.monotonic()
    announced = False
    while True:
        _check_cancelled()
        if _llm_slots.acquire(timeout=1.0):
            break
        if not announced:
            announced = True
            _report_slot_wait(True)
            logger.info(
                "Waiting for LLM slot (%s max concurrent calls via %s)...",
                LLM_MAX_CONCURRENCY,
                LLM_PROVIDER,
            )
    waited_ms = int((_time.monotonic() - start) * 1000)
    if announced:
        _report_slot_wait(False)
    if waited_ms:
        _stage_add(slot_wait_ms=waited_ms)
        logger.info("Acquired LLM slot for %s after %dms", model, waited_ms)
    try:
        yield
    finally:
        _llm_slots.release()

# ── Langfuse setup ────────────────────────────────────────────────
# When LANGFUSE_ENABLED=True the Langfuse OpenAI wrapper automatically
# reads LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY, LANGFUSE_HOST from
# env vars (already loaded by config.settings → python-dotenv).
# We also export a helper so nodes can attach session/trace metadata.
if LANGFUSE_ENABLED:
    import os
    os.environ.setdefault("LANGFUSE_PUBLIC_KEY", LANGFUSE_PUBLIC_KEY)
    os.environ.setdefault("LANGFUSE_SECRET_KEY", LANGFUSE_SECRET_KEY)
    os.environ.setdefault("LANGFUSE_HOST", LANGFUSE_HOST)
    logger.info("Langfuse tracing ENABLED → %s", LANGFUSE_HOST)
else:
    logger.info("Langfuse tracing disabled (no keys configured)")


# ── Structured LLM response ───────────────────────────────────────
# Every LLM call now returns a rich object, not just a string.
# Old callers still work — str(result) or using it in f-strings
# returns the content. But nodes can now inspect .error, .tokens, etc.

@dataclass
class LLMResponse:
    """Structured response from an LLM call."""
    content: str = ""
    error: str | None = None
    model: str = ""
    prompt_tokens: int = 0
    completion_tokens: int = 0

    @property
    def ok(self) -> bool:
        return self.error is None

    def __str__(self) -> str:
        """Backward-compatible: using as string returns the content."""
        return self.content

    def __bool__(self) -> bool:
        return bool(self.content)


# ── Singleton client (connection pooling) ─────────────────────────
_client: OpenAI | None = None
_client_lock = threading.Lock()


def _get_client() -> OpenAI:
    """Return a cached OpenAI client — reuses HTTP connections across calls.

    ``max_retries=0`` disables the OpenAI SDK's hidden internal retry loop so
    retries are controlled exclusively by ``call_llm`` AFTER releasing
    ``_llm_slots`` (preventing slot starvation across concurrent workers).
    """
    global _client
    if _client is None:
        with _client_lock:
            if _client is None:
                _client = OpenAI(
                    api_key=LLM_API_KEY,
                    base_url=LLM_BASE_URL,
                    timeout=LLM_TIMEOUT,
                    max_retries=0,
                )
    return _client


# ── Per-run credential override (browser-supplied keys) ───────────
# Users may bring their own API key / base URL / model from the browser.
# Those credentials are scoped to a single pipeline run via a thread-local:
# the FastAPI runner sets them at the start of the worker thread that drives
# the whole synchronous pipeline, so every LLM call on that thread uses them.
# They are NEVER cached, persisted, or logged — when the run finishes the
# thread-local is cleared, falling back to the server's env credentials.

@dataclass
class _LLMCredentials:
    api_key: str
    base_url: str | None = None
    model: str | None = None


_LLM_CREDS: contextvars.ContextVar[_LLMCredentials | None] = contextvars.ContextVar(
    "_LLM_CREDS", default=None
)
_TEMPERATURE_OVERRIDE: contextvars.ContextVar[float | None] = contextvars.ContextVar(
    "_TEMPERATURE_OVERRIDE", default=None
)


def get_temperature_override() -> float | None:
    """Return the active context-scoped temperature override, or None if unset."""
    return _TEMPERATURE_OVERRIDE.get()


@contextmanager
def temperature_override(temperature: float | None):
    """Force all LLM calls inside this context to use ``temperature`` (if not None)."""
    if temperature is None:
        yield get_temperature_override()
        return
    value = float(temperature)
    token = _TEMPERATURE_OVERRIDE.set(value)
    try:
        yield value
    finally:
        _TEMPERATURE_OVERRIDE.reset(token)


@contextmanager
def llm_credentials_override(
    api_key: str | None,
    base_url: str | None = None,
    model: str | None = None,
):
    """Scope browser-supplied LLM credentials to the current execution context.

    A blank/None api_key clears active credentials inside the block (so the
    server's env key is used instead), and restores the previous credentials on
    exit. Because this uses a ContextVar, credentials also propagate cleanly
    into worker threads submitted via ``contextvars.copy_context().run``.
    """
    if api_key and api_key.strip():
        creds: _LLMCredentials | None = _LLMCredentials(
            api_key=api_key.strip(),
            base_url=(base_url or "").strip() or LLM_BASE_URL,
            model=(model or "").strip() or None,
        )
    else:
        creds = None
    token = _LLM_CREDS.set(creds)
    try:
        yield
    finally:
        _LLM_CREDS.reset(token)


def _active_creds() -> "_LLMCredentials | None":
    return _LLM_CREDS.get()


def _active_client() -> OpenAI:
    """Return the client for the current call — a transient per-key client when
    a browser credential override is active, otherwise the shared singleton."""
    creds = _active_creds()
    if creds and creds.api_key:
        return OpenAI(
            api_key=creds.api_key,
            base_url=creds.base_url or LLM_BASE_URL,
            timeout=LLM_TIMEOUT,
            max_retries=0,
        )
    return _get_client()


def _is_deepseek_disabled() -> bool:
    """Return True when the DISABLE_DEEPSEEK safety kill-switch is active."""
    return os.getenv("DISABLE_DEEPSEEK", "").strip().lower() in {"1", "true", "yes"}


def _enforce_deepseek_guard(
    *,
    model: str,
    base_url: str,
    provider: str = "",
    raise_health_error: bool = False,
) -> None:
    """Block any DeepSeek model, endpoint, or provider when DISABLE_DEEPSEEK is active."""
    if not _is_deepseek_disabled():
        return
    base_l = str(base_url or "").lower()
    model_l = str(model or "").lower()
    provider_l = str(provider or "").lower()
    if "deepseek" in base_l or "deepseek" in model_l or provider_l == "deepseek":
        msg = "DeepSeek LLM calls are blocked because DISABLE_DEEPSEEK is enabled."
        if raise_health_error:
            raise LLMHealthCheckError(msg)
        raise RuntimeError(msg)


def _close_if_transient(client: OpenAI | None, *, is_transient: bool) -> None:
    """Close a per-call BYO OpenAI client without closing the shared singleton."""
    if not is_transient or client is None or client is _client:
        return
    if hasattr(client, "close"):
        try:
            client.close()
        except Exception:
            logger.debug("Failed to close transient BYO LLM client", exc_info=True)


def _forced_model() -> str | None:
    """The override model to use when the user brought their own credentials."""
    creds = _active_creds()
    return creds.model if creds else None


# ── Per-thread call instrumentation ───────────────────────────────
# A caller can still inject provider options. Live DeepSeek calls disable
# thinking unless that caller already set an extra body. Token totals can
# be reported as each call returns so the run screen shows a price.
_call_opts = threading.local()


def set_call_extra_body(extra_body: dict | None) -> None:
    _call_opts.extra_body = extra_body


def get_call_extra_body() -> dict | None:
    return getattr(_call_opts, "extra_body", None)


def model_call_options(model: str | None, thinking_effort: str | None = None) -> dict:
    """Provider options for one chat completion.

    A caller that set an extra body (the backtest turns thinking off) wins.
    Local Qwen3 / Qwen3.5 models default to `reasoning_effort="none"` so
    Ollama never exhausts `max_tokens` on hidden chain-of-thought and returns
    an empty answer. DeepSeek thinking stays off unless this call asks for an
    effort (`high` is the analyst step; summaries stay off so they stay fast).
    """
    caller = get_call_extra_body()
    if caller:
        return {"extra_body": caller}
    model_l = (model or "").lower()
    if "qwen3" in model_l:
        return {"reasoning_effort": "none"}
    if "deepseek" not in model_l:
        return {}
    if thinking_effort in ("low", "high", "max"):
        return {
            "reasoning_effort": thinking_effort,
            "extra_body": {"thinking": {"type": "enabled"}},
        }
    return {"extra_body": {"thinking": {"type": "disabled"}}}


def _thinking_enabled(options: dict) -> bool:
    body = options.get("extra_body") or {}
    thinking = body.get("thinking") if isinstance(body, dict) else None
    return isinstance(thinking, dict) and thinking.get("type") == "enabled"


def set_spend_reporter(reporter) -> None:
    """Call reporter(prompt_tokens, completion_tokens, model) after each call.

    The reporter is thread-local. Pass None to clear it when the run ends.
    """
    _call_opts.reporter = reporter


def reset_token_meter() -> None:
    _call_opts.prompt_tokens = 0
    _call_opts.completion_tokens = 0
    _call_opts.last_model = ""


def add_to_token_meter(prompt_tokens: int, completion_tokens: int) -> None:
    _call_opts.prompt_tokens = getattr(_call_opts, "prompt_tokens", 0) + (prompt_tokens or 0)
    _call_opts.completion_tokens = getattr(_call_opts, "completion_tokens", 0) + (completion_tokens or 0)
    reporter = getattr(_call_opts, "reporter", None)
    if reporter is None:
        return
    try:
        reporter(
            getattr(_call_opts, "prompt_tokens", 0),
            getattr(_call_opts, "completion_tokens", 0),
            get_last_model(),
        )
    except Exception:
        logger.debug("Token spend reporter failed", exc_info=True)


def remember_model(model: str | None) -> None:
    if model:
        _call_opts.last_model = model


def get_token_meter() -> tuple[int, int]:
    return getattr(_call_opts, "prompt_tokens", 0), getattr(_call_opts, "completion_tokens", 0)


def get_last_model() -> str:
    return str(getattr(_call_opts, "last_model", "") or "")



# ── Retryable exceptions ──────────────────────────────────────────
_NON_RETRYABLE_ERRORS = (
    "key limit exceeded",
    "insufficient_quota",
    "billing_hard_limit",
    "invalid_api_key",
    "invalid api key",
    "account_deactivated",
    "disable_deepseek",
)

_RETRYABLE_ERRORS = (
    "rate_limit",
    "rate-limit",         # hyphenated variant (OpenRouter uses this)
    "rate limit",         # space-separated variant
    "too many requests",
    "resource_exhausted", # Google Gemini transient quota/rate limit
    "resource exhausted",
    "429",                # HTTP 429 status code in error string
    "408",                # HTTP 408 Request Timeout
    "timeout",
    "timed out",
    "500",
    "internal server error",
    "502",
    "bad gateway",
    "bad_gateway",
    "503",
    "service unavailable",
    "service_unavailable",
    "504",
    "gateway timeout",
    "520",
    "522",
    "524",
    "529",
    "overloaded",
    "try again",
    "connection",
    "read error",
    "remoteprotocolerror",
    "connecterror",
    "apiconnectionerror",
    "reset by peer",
    "broken pipe",
    "temporarily unavailable",
    "peer closed connection",
    "eof",
    "empty choices",
    "empty answer",
    "has no len",
    "expecting value",    # malformed JSON from API (transient)
    "json",               # JSONDecodeError variants
)


def _has_type_error(exc: BaseException | None) -> bool:
    """Return True when ``exc`` or its explicit ``__cause__`` chain is a TypeError."""
    seen: set[int] = set()
    current = exc
    while isinstance(current, BaseException) and id(current) not in seen:
        seen.add(id(current))
        if isinstance(current, TypeError):
            return True
        current = current.__cause__
    return False


def classify_llm_error(
    error: str | Exception | None,
    *,
    is_loopback: bool = False,
) -> dict[str, str]:
    """Classify a raw pipeline/LLM error into a user-actionable category."""
    if isinstance(error, BaseException) and _has_type_error(error):
        return {
            "category": "other",
            "label": "Pipeline error",
            "hint": "Retry failed runs or check engine health.",
        }

    effective_loopback = bool(is_loopback) or (
        isinstance(error, BaseException) and _exception_targets_loopback(error)
    )

    if (
        isinstance(error, BaseException)
        and effective_loopback
        and _is_connect_timeout_error(error)
    ):
        return {
            "category": "provider_offline",
            "label": "Engine offline",
            "hint": "Start Ollama or switch provider in Settings.",
        }

    if isinstance(error, BaseException) and _is_connect_error(error):
        return {
            "category": "provider_offline",
            "label": "Engine offline",
            "hint": "Start Ollama or switch provider in Settings.",
        }

    if isinstance(error, BaseException) and error.__cause__ is not None:
        cause_info = classify_llm_error(
            error.__cause__, is_loopback=effective_loopback
        )
        if cause_info["category"] != "other":
            return cause_info

    if isinstance(error, BaseException):
        msg = f"{type(error).__name__} {error}".strip().lower()
    else:
        msg = str(error or "").strip().lower()

    if not msg or any(
        kw in msg
        for kw in (
            "typeerror",
            "invalid type for timeout",
            "invalid timeout",
        )
    ):
        return {
            "category": "other",
            "label": "Pipeline error",
            "hint": "Retry failed runs or check engine health.",
        }

    if "cannot connect to local engine" in msg:
        return {
            "category": "provider_offline",
            "label": "Engine offline",
            "hint": "Start Ollama or switch provider in Settings.",
        }

    if any(
        kw in msg
        for kw in (
            "yfinance",
            "yahoo",
            "edgar",
            "sec filing",
            "market data",
            "fetch failed",
        )
    ):
        return {
            "category": "data_fetch",
            "label": "Market data fetch",
            "hint": "Upstream quote or news feed timed out; retry.",
        }

    if any(
        kw in msg
        for kw in (
            "validation failed",
            "needs_review",
            "claim check",
        )
    ):
        return {
            "category": "validation",
            "label": "Claim validation",
            "hint": "Verification flagged numbers; rerun to refresh.",
        }

    if any(
        kw in msg
        for kw in (
            "429",
            "rate limit",
            "rate-limit",
            "rate_limit",
            "ratelimit",
            "quota",
            "key limit exceeded",
            "credit",
            "overloaded",
        )
    ):
        return {
            "category": "rate_limit",
            "label": "Rate limit / quota",
            "hint": "Wait 30s or switch to a free/local model.",
        }

    if any(
        kw in msg
        for kw in (
            "401",
            "403",
            "unauthorized",
            "api key",
            "api_key",
            "invalid key",
            "authentication",
        )
    ):
        return {
            "category": "auth",
            "label": "Auth / API key",
            "hint": "Verify your API key in Settings.",
        }

    if any(kw in msg for kw in ("timeout", "timed out", "deadline")):
        return {
            "category": "timeout",
            "label": "Model timeout",
            "hint": "Retry or choose a faster model.",
        }

    if any(
        kw in msg
        for kw in (
            "connection refused",
            "winerror 10061",
            "cannot reach",
            "connecterror",
            "connection error",
            "name resolution",
            "ollama",
        )
    ):
        return {
            "category": "provider_offline",
            "label": "Engine offline",
            "hint": "Start Ollama or switch provider in Settings.",
        }

    return {
        "category": "other",
        "label": "Pipeline error",
        "hint": "Retry failed runs or check engine health.",
    }


def _is_retryable(exc: Exception) -> bool:
    """Check if an exception is transient and worth retrying."""
    if isinstance(exc, TypeError):
        return False
    msg = f"{type(exc).__name__} {exc}".lower()
    if any(kw in msg for kw in _NON_RETRYABLE_ERRORS):
        return False
    return any(kw in msg for kw in _RETRYABLE_ERRORS)


def _extract_retry_after_seconds(exc: Exception | None) -> float | None:
    """Parse a numeric HTTP Retry-After header from an upstream error, if present."""
    if exc is None:
        return None
    resp = getattr(exc, "response", None)
    headers = getattr(resp, "headers", None) if resp is not None else None
    if not headers or not hasattr(headers, "get"):
        return None
    raw = headers.get("retry-after") or headers.get("Retry-After")
    if raw is None:
        return None
    try:
        parsed = float(str(raw).strip())
    except (TypeError, ValueError):
        return None
    if parsed <= 0 or parsed != parsed:
        return None
    return min(_MAX_RETRY_DELAY, parsed)


def _retry_delay(attempt: int, exc: Exception | None = None) -> float:
    """Jittered exponential backoff that preserves spread even at the cap.

    Rate-limit errors (429 / resource_exhausted) use an extended base delay,
    and honor a bounded ``Retry-After`` header when provided. Capping before
    jitter avoids a thundering herd where all concurrent workers clamp to the
    exact same ``_MAX_RETRY_DELAY`` timestamp.
    """
    retry_after = _extract_retry_after_seconds(exc)
    if retry_after is not None:
        # Spread slightly around Retry-After within [0.85x, 1.0x] bounded by cap.
        spread = retry_after * (0.85 + 0.15 * _random.random())
        return max(0.0, min(_MAX_RETRY_DELAY, spread))

    base = LLM_RETRY_BASE_DELAY
    err_lower = str(exc).lower() if exc else ""
    if exc and any(kw in err_lower for kw in ("429", "rate", "resource_exhausted", "resource exhausted", "too many requests")):
        base = max(base, 15.0)  # At least 15s for rate limits
        logger.info("Rate-limit detected — using extended backoff (base=%.0fs)", base)

    raw_delay = base * (2 ** attempt)
    if raw_delay >= _MAX_RETRY_DELAY:
        # Preserve ±25% spread below the cap so concurrent retries never stampede.
        return max(0.0, _MAX_RETRY_DELAY * (0.75 + 0.25 * _random.random()))
    jitter = raw_delay * 0.25 * (2 * _random.random() - 1)  # ±25%
    return max(0.0, min(_MAX_RETRY_DELAY, raw_delay + jitter))


# ── Health check ──────────────────────────────────────────────────

_HEALTH_CACHE_TTL = 30.0
_HEALTH_NEGATIVE_CACHE_TTL = 10.0
_LOOPBACK_HOSTS = frozenset({"127.0.0.1", "localhost", "::1", "0.0.0.0"})
_HTTP_CLIENT_MODULES = ("httpx", "httpx2", "httpcore", "httpcore2")


def _collect_exception_types(
    module_names: tuple[str, ...],
    attr_names: tuple[str, ...],
    extra: tuple[type[BaseException], ...] = (),
) -> tuple[type[BaseException], ...]:
    types: list[type[BaseException]] = list(extra)
    for mod_name in module_names:
        try:
            mod = __import__(mod_name)
        except ImportError:
            continue
        for attr in attr_names:
            exc_cls = getattr(mod, attr, None)
            if (
                isinstance(exc_cls, type)
                and issubclass(exc_cls, BaseException)
                and exc_cls not in types
            ):
                types.append(exc_cls)
    return tuple(types)


_NON_CONNECT_TIMEOUT_TYPES = _collect_exception_types(
    _HTTP_CLIENT_MODULES, ("ReadTimeout", "WriteTimeout", "PoolTimeout")
)
_CONNECT_TIMEOUT_TYPES = _collect_exception_types(
    _HTTP_CLIENT_MODULES, ("ConnectTimeout",)
)
_NON_CONNECT_TIMEOUT_NAMES = frozenset({"ReadTimeout", "WriteTimeout", "PoolTimeout"})
_CONNECT_ERROR_TYPES = _collect_exception_types(
    _HTTP_CLIENT_MODULES, ("ConnectError",), extra=(ConnectionRefusedError,)
)
_CONNECT_ERROR_NAMES = frozenset({"ConnectError", "ConnectionRefusedError"})
_health_cache_lock = threading.Lock()
_health_cache: dict[tuple[str, str, str], float] = {}
_health_error_cache: dict[tuple[str, str, str], tuple[float, str]] = {}
_health_cache_client_id: dict[tuple[str, str, str], int] = {}


def _is_loopback_url(base_url: str | None) -> bool:
    """Return True when ``base_url`` targets a local loopback host."""
    host = (urlparse(str(base_url or "")).hostname or "").lower()
    return host in _LOOPBACK_HOSTS


def _is_connect_timeout_error(exc: BaseException | None) -> bool:
    """Return True when ``exc`` (or its cause/context chain) is a TCP connect timeout.

    Strictly returns False for read/write/pool timeouts where TCP already
    connected and the upstream model was slow to finish generating, and
    False for programming errors such as ``TypeError``.
    """
    if not isinstance(exc, BaseException) or isinstance(exc, TypeError):
        return False

    seen: set[int] = set()
    stack: list[BaseException] = [exc]
    found_connect_timeout = False

    while stack:
        current = stack.pop()
        obj_id = id(current)
        if obj_id in seen:
            continue
        seen.add(obj_id)

        if isinstance(current, TypeError):
            return False

        cls_name = type(current).__name__
        if (
            isinstance(current, _NON_CONNECT_TIMEOUT_TYPES)
            or cls_name in _NON_CONNECT_TIMEOUT_NAMES
        ):
            return False

        msg_lower = str(current).lower()
        if (
            isinstance(current, _CONNECT_TIMEOUT_TYPES)
            or cls_name == "ConnectTimeout"
            or "connect timeout" in msg_lower
            or "connection timed out" in msg_lower
        ):
            found_connect_timeout = True

        if current.__cause__ is not None:
            stack.append(current.__cause__)
        if current.__context__ is not None:
            stack.append(current.__context__)

    return found_connect_timeout


def _is_connect_error(exc: BaseException | None) -> bool:
    """Return True when ``exc`` (or its cause/context chain) is a TCP connect failure."""
    if not isinstance(exc, BaseException) or isinstance(exc, TypeError):
        return False

    seen: set[int] = set()
    stack: list[BaseException] = [exc]
    while stack:
        current = stack.pop()
        obj_id = id(current)
        if obj_id in seen:
            continue
        seen.add(obj_id)
        cls_name = type(current).__name__
        msg_lower = str(current).lower()
        if (
            isinstance(current, _CONNECT_ERROR_TYPES)
            or cls_name in _CONNECT_ERROR_NAMES
            or "winerror 10061" in msg_lower
            or "connection refused" in msg_lower
            or "all connection attempts failed" in msg_lower
        ):
            return True
        if current.__cause__ is not None:
            stack.append(current.__cause__)
        if current.__context__ is not None:
            stack.append(current.__context__)
    return False


def _exception_targets_loopback(exc: BaseException | None) -> bool:
    """Return True when an exception chain references a local loopback endpoint."""
    if not isinstance(exc, BaseException):
        return False

    seen: set[int] = set()
    stack: list[BaseException] = [exc]
    while stack:
        current = stack.pop()
        obj_id = id(current)
        if obj_id in seen:
            continue
        seen.add(obj_id)

        if getattr(current, "is_loopback", False):
            return True
        req = getattr(current, "request", None)
        req_url = getattr(req, "url", None) if req is not None else None
        if req_url is not None and _is_loopback_url(str(req_url)):
            return True
        if "cannot connect to local engine" in str(current).lower():
            return True

        if current.__cause__ is not None:
            stack.append(current.__cause__)
        if current.__context__ is not None:
            stack.append(current.__context__)
    return False


def _health_probe_timeout(base_url: str, total_timeout: float):
    """Return an SDK-compatible Timeout with a tight TCP connect cap for loopback hosts.

    Uses ``openai.Timeout`` (``httpx2.Timeout`` on OpenAI SDK v3+, falling back
    to ``httpx.Timeout`` on older SDKs) so ``OpenAI(timeout=...)`` never rejects
    the timeout object during client initialization.

    On Windows, connecting to a stopped localhost port hits a ~2s TCP SYN
    retransmission timeout unless the connect phase is capped tightly.
    """
    total = float(total_timeout)
    connect_cap = 0.75 if _is_loopback_url(base_url) else 3.0
    return _OpenAITimeout(total, connect=min(total, connect_cap))


def clear_llm_health_cache() -> None:
    """Clear the thread-safe LLM health check positive & negative TTL caches."""
    with _health_cache_lock:
        _health_cache.clear()
        _health_error_cache.clear()
        _health_cache_client_id.clear()


clear_health_cache = clear_llm_health_cache


class LLMHealthCheckError(Exception):
    """Raised when the LLM is unreachable — fails fast before data fetch."""
    pass


def check_llm_health(
    timeout: int | float = 15,
    *,
    api_key: str = "",
    base_url: str = "",
    model: str = "",
    force: bool = False,
) -> bool:
    """
    Quick pre-flight check: can we reach the LLM?

    Sends a trivial prompt with a short timeout. If it fails, the
    pipeline should abort immediately instead of spending 3+ minutes
    fetching data that can never be analyzed.

    Respects per-request BYO credentials (api_key/base_url/model), avoids
    acquiring the global inference semaphore (preventing slot deadlocks while
    analyst jobs are active), disables OpenAI SDK automatic retry/backoff loops
    (``max_retries=0``) with a fast loopback connect timeout (0.75s loopback /
    3.0s remote), caches healthy responses for 30s, and caches failures for
    10s unless ``force=True``.

    Returns True if healthy. Raises LLMHealthCheckError if not.
    """
    byo_key = (api_key or "").strip()
    byo_base_url = (base_url or "").strip()
    effective_base_url = byo_base_url or LLM_BASE_URL
    loopback_target = _is_loopback_url(effective_base_url)
    effective_api_key = byo_key or LLM_API_KEY or ("ollama" if loopback_target else "")
    effective_model = (model or "").strip() or FAST_MODEL
    effective_provider = (
        "custom"
        if byo_key
        else ("ollama" if byo_base_url and loopback_target else LLM_PROVIDER)
    )

    _enforce_deepseek_guard(
        model=effective_model,
        base_url=effective_base_url,
        provider=effective_provider,
        raise_health_error=True,
    )

    if (
        not byo_key
        and not (byo_base_url and loopback_target)
        and LLM_PROVIDER == "openrouter"
        and not LLM_API_KEY
    ):
        raise LLMHealthCheckError(
            "OPENROUTER_API_KEY is not set. Add it to your .env file.\n"
            "  Get a free key at: https://openrouter.ai/keys\n"
            "  Or switch to local Ollama: set LLM_PROVIDER=ollama in .env"
        )

    key_hash = hashlib.sha256((effective_api_key or "").encode("utf-8")).hexdigest()[:12]
    cache_key = (effective_base_url, effective_model, key_hash)

    client_cls_id = id(OpenAI)
    if not force:
        now_mono = _time.monotonic()
        with _health_cache_lock:
            cached_ts = _health_cache.get(cache_key)
            cached_err = _health_error_cache.get(cache_key)
            cached_cls_id = _health_cache_client_id.get(cache_key)
        if cached_cls_id is None or cached_cls_id == client_cls_id:
            if cached_ts is not None and (now_mono - cached_ts) < _HEALTH_CACHE_TTL:
                return True
            if cached_err is not None:
                err_ts, err_msg = cached_err
                if (now_mono - err_ts) < _HEALTH_NEGATIVE_CACHE_TTL:
                    raise LLMHealthCheckError(err_msg)

    client = None
    try:
        client = OpenAI(
            api_key=effective_api_key,
            base_url=effective_base_url,
            timeout=_health_probe_timeout(effective_base_url, timeout),
            max_retries=0,
        )
        # GLM-4.7-Flash (and similar reasoning models) consume "reasoning
        # tokens" from the max_tokens budget before producing visible output.
        # A trivial prompt may use ~70-100 reasoning tokens, so we need
        # max_tokens >> expected content length.
        health_kwargs: dict = dict(
            model=effective_model,
            messages=[{"role": "user", "content": "Reply with exactly: OK"}],
            max_tokens=300,
            temperature=0,
        )
        health_kwargs.update(model_call_options(effective_model))
        response = client.chat.completions.create(**health_kwargs)
        choices = getattr(response, "choices", None) or []
        content = (choices[0].message.content or "").strip() if choices else ""
        if not content:
            # One retry — sometimes the model needs a nudge
            retry_kwargs: dict = dict(
                model=effective_model,
                messages=[{"role": "user", "content": "Say hello"}],
                max_tokens=500,
                temperature=0.5,
            )
            retry_kwargs.update(model_call_options(effective_model))
            response = client.chat.completions.create(**retry_kwargs)
            choices = getattr(response, "choices", None) or []
            content = (choices[0].message.content or "").strip() if choices else ""
        if not content:
            raise LLMHealthCheckError(
                f"LLM returned empty response during health check.\n"
                f"  Provider: {effective_provider} | Model: {effective_model}\n"
                f"  The model may be overloaded or quota exceeded.\n"
                f"  Try again in a moment."
            )
        with _health_cache_lock:
            _health_cache[cache_key] = _time.monotonic()
            _health_error_cache.pop(cache_key, None)
            _health_cache_client_id[cache_key] = client_cls_id
        logger.info("LLM health check passed (%s via %s)", effective_model, effective_provider)
        return True
    except LLMHealthCheckError as err:
        with _health_cache_lock:
            _health_cache.pop(cache_key, None)
            _health_error_cache[cache_key] = (_time.monotonic(), str(err))
            _health_cache_client_id[cache_key] = client_cls_id
        raise
    except Exception as e:
        loopback = _is_loopback_url(effective_base_url)
        classified = classify_llm_error(e, is_loopback=loopback)
        if loopback and (
            _is_connect_timeout_error(e)
            or _is_connect_error(e)
            or isinstance(e, _CONNECT_ERROR_TYPES)
        ):
            err_msg = (
                f"Cannot connect to local engine at {effective_base_url}.\n"
                f"  Provider: {effective_provider} | Model: {effective_model}\n"
                f"  Error: {e}\n"
                f"  Hint: Start Ollama or switch provider in Settings."
            )
        else:
            err_msg = (
                f"Cannot reach LLM at {effective_base_url}.\n"
                f"  Provider: {effective_provider} | Model: {effective_model}\n"
                f"  Error: {e}\n"
                f"  Hint: {classified['hint']}"
            )
        with _health_cache_lock:
            _health_cache.pop(cache_key, None)
            _health_error_cache[cache_key] = (_time.monotonic(), err_msg)
            _health_cache_client_id[cache_key] = client_cls_id
        raise LLMHealthCheckError(err_msg) from e
    finally:
        if client is not None and hasattr(client, "close"):
            try:
                client.close()
            except Exception:
                logger.debug("Failed to close transient LLM health client", exc_info=True)


# ── Main LLM call ─────────────────────────────────────────────────

def call_llm(
    prompt: str,
    system_prompt: str = "",
    model: str | None = None,
    temperature: float = 0.3,
    max_tokens: int = 4096,
    *,
    langfuse_name: str | None = None,
    langfuse_metadata: dict | None = None,
    langfuse_trace_id: str | None = None,
    thinking_effort: str | None = None,
) -> str:
    """
    Send a prompt to the LLM and return the response text.

    Args:
        prompt: The user message / main prompt
        system_prompt: System-level instructions (role, constraints)
        model: Which model to use (defaults to REASONING_MODEL)
        temperature: Creativity (0 = deterministic, 1 = creative)
        max_tokens: Max response length
        langfuse_name: Generation name in Langfuse (e.g. "summarize — AI & Semiconductors")
        langfuse_metadata: Extra key/value pairs attached to the generation
        langfuse_trace_id: Parent trace ID — groups this call under a sector-level trace

    Returns:
        The LLM's response as a string.
        On error, raises an exception instead of silently returning
        an error string (which would get saved as the "analysis").
    """
    model = model or _forced_model() or REASONING_MODEL
    temp_override = get_temperature_override()
    if temp_override is not None:
        temperature = float(temp_override)

    # Safety kill-switch: allow tests / offline runs to guarantee zero DeepSeek spend.
    creds = _active_creds()
    active_base = str((creds.base_url if creds and creds.base_url else LLM_BASE_URL) or "")
    active_provider = "custom" if (creds and creds.api_key) else LLM_PROVIDER
    _enforce_deepseek_guard(
        model=str(model or ""),
        base_url=active_base,
        provider=active_provider,
    )

    is_transient_client = bool(creds and creds.api_key)
    client = _active_client()

    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": prompt})

    # Langfuse kwargs — the OpenAiArgsExtractor in langfuse.openai extracts
    # these before passing remaining kwargs to the real OpenAI SDK.
    lf_kwargs: dict = {}
    if LANGFUSE_ENABLED:
        if langfuse_name:
            lf_kwargs["name"] = langfuse_name
        if langfuse_metadata:
            lf_kwargs["metadata"] = langfuse_metadata
        if langfuse_trace_id:
            lf_kwargs["trace_id"] = langfuse_trace_id

    options = model_call_options(model, thinking_effort)
    thinking_on = _thinking_enabled(options)
    budget = max(max_tokens, HIGH_THINKING_MIN_TOKENS) if thinking_on else max_tokens
    # Two tries when the model is thinking. More than that looks like a stuck stage.
    max_attempts = 2 if thinking_on else LLM_MAX_RETRIES + 1
    effort_label = thinking_effort if thinking_on else ""
    _stage_add(model=model, thinking_effort=effort_label or "off")

    last_exc: Exception | None = None
    try:
        for attempt in range(max_attempts):
            _check_cancelled()  # bail out before making the API call
            try:
                logger.info(
                    "Calling %s%s...%s",
                    model,
                    " (thinking high)" if thinking_on else "",
                    f" (retry {attempt})" if attempt else "",
                )
                _create_kwargs = dict(
                    model=model,
                    messages=messages,
                    temperature=temperature,
                    max_tokens=budget,
                    **lf_kwargs,
                    **options,
                )
                if thinking_on:
                    _create_kwargs["timeout"] = HIGH_THINKING_TIMEOUT
                with _llm_slot(model):
                    response = client.chat.completions.create(**_create_kwargs)
                _check_cancelled()  # bail out if cancelled while waiting
                # Guard against None response/choices/message (some models / proxies)
                choices = getattr(response, "choices", None) if response is not None else None
                if not choices:
                    raise RuntimeError("Model returned empty choices — possibly overloaded")
                message = getattr(choices[0], "message", None)
                if message is None:
                    raise RuntimeError("Model returned empty choices — possibly overloaded")
                content = getattr(message, "content", None) or ""
                finish = getattr(choices[0], "finish_reason", None)
                remember_model(model)
                reasoning_tokens = 0
                usage = getattr(response, "usage", None)
                if usage:
                    add_to_token_meter(usage.prompt_tokens, usage.completion_tokens)
                    reasoning = ""
                    if hasattr(usage, "completion_tokens_details") and usage.completion_tokens_details:
                        rt = getattr(usage.completion_tokens_details, "reasoning_tokens", 0) or 0
                        reasoning_tokens = int(rt)
                        if rt:
                            reasoning = f" (reasoning: {rt})"
                    _stage_add(
                        prompt_tokens=usage.prompt_tokens or 0,
                        completion_tokens=usage.completion_tokens or 0,
                        reasoning_tokens=reasoning_tokens,
                        finish_reason=str(finish or ""),
                        model=model,
                        outcome="ok",
                    )
                    logger.info(
                        "Tokens: %d in → %d out%s",
                        usage.prompt_tokens,
                        usage.completion_tokens,
                        reasoning,
                    )
                else:
                    _stage_add(finish_reason=str(finish or ""), model=model, outcome="ok")
                if finish in ("insufficient_system_resource", "aborted"):
                    raise RuntimeError(f"Model overloaded ({finish})")
                if not content.strip():
                    # Reasoning used the whole budget and no answer was left.
                    if finish == "length" and budget < 32000:
                        budget = min(32000, budget * 2)
                    raise RuntimeError("Model returned an empty answer")
                return content
            except PipelineCancelled:
                raise
            except Exception as e:
                last_exc = e
                _stage_add(outcome="error", error_class=type(e).__name__)
                if attempt < max_attempts - 1 and _is_retryable(e):
                    _stage_add(retries=1)
                    delay = _retry_delay(attempt, e)
                    logger.warning("LLM call failed (attempt %d/%d): %s — retrying in %.1fs",
                                   attempt + 1, max_attempts, e, delay)
                    # Interruptible sleep — wakes up if cancellation is requested
                    if _cancel_event.wait(timeout=delay):
                        raise PipelineCancelled("Pipeline cancelled during retry wait") from e
                else:
                    break
        raise RuntimeError(f"LLM call failed ({model} via {LLM_PROVIDER}): {last_exc}") from last_exc
    finally:
        _close_if_transient(client, is_transient=is_transient_client)


def call_llm_with_metadata(
    prompt: str,
    system_prompt: str = "",
    model: str | None = None,
    temperature: float = 0.3,
    max_tokens: int = 4096,
    *,
    langfuse_name: str | None = None,
    langfuse_metadata: dict | None = None,
    langfuse_trace_id: str | None = None,
    thinking_effort: str | None = None,
) -> LLMResponse:
    """
    Same as call_llm but returns a structured LLMResponse with metadata.
    Use this when you need token counts, error info, or model name.

    Langfuse kwargs (optional):
        langfuse_name, langfuse_metadata, langfuse_trace_id
    """
    model = model or _forced_model() or REASONING_MODEL
    temp_override = get_temperature_override()
    if temp_override is not None:
        temperature = float(temp_override)

    # Safety kill-switch: allow tests / offline runs to guarantee zero DeepSeek spend.
    creds = _active_creds()
    active_base = str((creds.base_url if creds and creds.base_url else LLM_BASE_URL) or "")
    active_provider = "custom" if (creds and creds.api_key) else LLM_PROVIDER
    _enforce_deepseek_guard(
        model=str(model or ""),
        base_url=active_base,
        provider=active_provider,
    )

    is_transient_client = bool(creds and creds.api_key)
    client = _active_client()

    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": prompt})

    lf_kwargs: dict = {}
    if LANGFUSE_ENABLED:
        if langfuse_name:
            lf_kwargs["name"] = langfuse_name
        if langfuse_metadata:
            lf_kwargs["metadata"] = langfuse_metadata
        if langfuse_trace_id:
            lf_kwargs["trace_id"] = langfuse_trace_id

    options = model_call_options(model, thinking_effort)
    thinking_on = _thinking_enabled(options)
    budget = max(max_tokens, HIGH_THINKING_MIN_TOKENS) if thinking_on else max_tokens
    max_attempts = 2 if thinking_on else LLM_MAX_RETRIES + 1

    last_exc: Exception | None = None
    try:
        for attempt in range(max_attempts):
            _check_cancelled()
            try:
                logger.info("Calling %s (%s) [with metadata]...%s", model, LLM_PROVIDER,
                            f" (retry {attempt})" if attempt else "")
                meta_kwargs: dict = dict(
                    model=model,
                    messages=messages,
                    temperature=temperature,
                    max_tokens=budget,
                    **lf_kwargs,
                    **options,
                )
                if thinking_on:
                    meta_kwargs["timeout"] = HIGH_THINKING_TIMEOUT
                with _llm_slot(model):
                    response = client.chat.completions.create(**meta_kwargs)
                _check_cancelled()
                choices = getattr(response, "choices", None) if response is not None else None
                if not choices:
                    raise RuntimeError("Model returned empty choices — possibly overloaded")
                message = getattr(choices[0], "message", None)
                if message is None:
                    raise RuntimeError("Model returned empty choices — possibly overloaded")
                content = getattr(message, "content", None) or ""
                finish = getattr(choices[0], "finish_reason", None)
                remember_model(model)
                usage = getattr(response, "usage", None)
                prompt_tokens = usage.prompt_tokens if usage else 0
                completion_tokens = usage.completion_tokens if usage else 0
                if usage:
                    add_to_token_meter(prompt_tokens, completion_tokens)
                if finish in ("insufficient_system_resource", "aborted"):
                    raise RuntimeError(f"Model overloaded ({finish})")
                if not content.strip():
                    if finish == "length" and budget < 32000:
                        budget = min(32000, budget * 2)
                    raise RuntimeError("Model returned an empty answer")
                if usage:
                    reasoning = ""
                    if hasattr(usage, 'completion_tokens_details') and usage.completion_tokens_details:
                        rt = getattr(usage.completion_tokens_details, 'reasoning_tokens', 0)
                        if rt:
                            reasoning = f" (reasoning: {rt})"
                    logger.info("Tokens: %d in → %d out%s", prompt_tokens, completion_tokens, reasoning)
                return LLMResponse(
                    content=content,
                    model=model,
                    prompt_tokens=prompt_tokens,
                    completion_tokens=completion_tokens,
                )
            except PipelineCancelled:
                raise
            except Exception as e:
                last_exc = e
                if attempt < max_attempts - 1 and _is_retryable(e):
                    delay = _retry_delay(attempt, e)
                    logger.warning("LLM call [metadata] failed (attempt %d/%d): %s — retrying in %.1fs",
                                   attempt + 1, max_attempts, e, delay)
                    if _cancel_event.wait(timeout=delay):
                        raise PipelineCancelled("Pipeline cancelled during retry wait") from e
                else:
                    break
        return LLMResponse(
            content="",
            error=str(last_exc),
            model=model,
        )
    finally:
        _close_if_transient(client, is_transient=is_transient_client)


def call_llm_fast(
    prompt: str,
    system_prompt: str = "",
    *,
    temperature: float = 0.1,
    max_tokens: int = 2048,
    langfuse_name: str | None = None,
    langfuse_metadata: dict | None = None,
    langfuse_trace_id: str | None = None,
) -> str:
    """
    Use the faster/lighter model for simple tasks like summarization
    or data extraction. Cheaper and faster than the reasoning model.
    """
    return call_llm(
        prompt=prompt,
        system_prompt=system_prompt,
        model=_forced_model() or FAST_MODEL,
        temperature=temperature,
        max_tokens=max_tokens,
        langfuse_name=langfuse_name,
        langfuse_metadata=langfuse_metadata,
        langfuse_trace_id=langfuse_trace_id,
        thinking_effort="disabled",
    )
