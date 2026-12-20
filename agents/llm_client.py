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

import logging
import os
import threading
import time as _time
import random as _random
from contextlib import contextmanager
from dataclasses import dataclass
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
    """Return a cached OpenAI client — reuses HTTP connections across calls."""
    global _client
    if _client is None:
        with _client_lock:
            if _client is None:
                _client = OpenAI(
                    api_key=LLM_API_KEY,
                    base_url=LLM_BASE_URL,
                    timeout=LLM_TIMEOUT,
                )
    return _client


# ── Per-run credential override (browser-supplied keys) ───────────
# Users may bring their own API key / base URL / model from the browser.
# Those credentials are scoped to a single pipeline run via a thread-local:
# the FastAPI runner sets them at the start of the worker thread that drives
# the whole synchronous pipeline, so every LLM call on that thread uses them.
# They are NEVER cached, persisted, or logged — when the run finishes the
# thread-local is cleared, falling back to the server's env credentials.

_cred_local = threading.local()


@dataclass
class _LLMCredentials:
    api_key: str
    base_url: str | None = None
    model: str | None = None


@contextmanager
def llm_credentials_override(
    api_key: str | None,
    base_url: str | None = None,
    model: str | None = None,
):
    """Scope browser-supplied LLM credentials to the current thread.

    A blank/None api_key is a no-op (the server's env key is used instead),
    so callers can pass through optional credentials unconditionally.
    """
    prev = getattr(_cred_local, "creds", None)
    if api_key and api_key.strip():
        _cred_local.creds = _LLMCredentials(
            api_key=api_key.strip(),
            base_url=(base_url or "").strip() or LLM_BASE_URL,
            model=(model or "").strip() or None,
        )
    else:
        _cred_local.creds = None
    try:
        yield
    finally:
        _cred_local.creds = prev


def _active_creds() -> "_LLMCredentials | None":
    return getattr(_cred_local, "creds", None)


def _active_client() -> OpenAI:
    """Return the client for the current call — a transient per-key client when
    a browser credential override is active, otherwise the shared singleton."""
    creds = _active_creds()
    if creds and creds.api_key:
        return OpenAI(
            api_key=creds.api_key,
            base_url=creds.base_url or LLM_BASE_URL,
            timeout=LLM_TIMEOUT,
        )
    return _get_client()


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
_RETRYABLE_ERRORS = (
    "rate_limit",
    "rate-limit",         # hyphenated variant (OpenRouter uses this)
    "rate limit",         # space-separated variant
    "429",                # HTTP 429 status code in error string
    "timeout",
    "timed out",
    "502",
    "503",
    "504",
    "overloaded",
    "connection",
    "empty choices",
    "empty answer",
    "has no len",
    "expecting value",    # malformed JSON from API (transient)
    "json",               # JSONDecodeError variants
)


def _is_retryable(exc: Exception) -> bool:
    """Check if an exception is transient and worth retrying."""
    msg = str(exc).lower()
    return any(kw in msg for kw in _RETRYABLE_ERRORS)


def _retry_delay(attempt: int, exc: Exception | None = None) -> float:
    """Exponential backoff with jitter: base * 2^attempt ± 25%.

    Rate-limit errors (429) use a longer base delay because the upstream
    provider needs cooldown time before accepting new requests.
    """
    base = LLM_RETRY_BASE_DELAY
    # Rate-limit errors need much longer backoff (upstream provider cooldown)
    if exc and any(kw in str(exc).lower() for kw in ("429", "rate")):
        base = max(base, 15.0)  # At least 15s for rate limits
        logger.info("Rate-limit detected — using extended backoff (base=%.0fs)", base)
    delay = base * (2 ** attempt)
    jitter = delay * 0.25 * (2 * _random.random() - 1)  # ±25%
    # A rate-limit pause used to grow to a minute and look like a frozen stage.
    return max(0.0, min(_MAX_RETRY_DELAY, delay + jitter))


# ── Health check ──────────────────────────────────────────────────

class LLMHealthCheckError(Exception):
    """Raised when the LLM is unreachable — fails fast before data fetch."""
    pass


def check_llm_health(timeout: int = 15) -> bool:
    """
    Quick pre-flight check: can we reach the LLM?

    Sends a trivial prompt with a short timeout. If it fails, the
    pipeline should abort immediately instead of spending 3+ minutes
    fetching data that can never be analyzed.

    Returns True if healthy. Raises LLMHealthCheckError if not.
    """
    if LLM_PROVIDER == "openrouter" and not LLM_API_KEY:
        raise LLMHealthCheckError(
            "OPENROUTER_API_KEY is not set. Add it to your .env file.\n"
            "  Get a free key at: https://openrouter.ai/keys\n"
            "  Or switch to local Ollama: set LLM_PROVIDER=ollama in .env"
        )

    try:
        client = OpenAI(
            api_key=LLM_API_KEY,
            base_url=LLM_BASE_URL,
            timeout=timeout,
        )
        # GLM-4.7-Flash (and similar reasoning models) consume "reasoning
        # tokens" from the max_tokens budget before producing visible output.
        # A trivial prompt may use ~70-100 reasoning tokens, so we need
        # max_tokens >> expected content length.
        health_kwargs: dict = dict(
            model=FAST_MODEL,
            messages=[{"role": "user", "content": "Reply with exactly: OK"}],
            max_tokens=300,
            temperature=0,
        )
        health_kwargs.update(model_call_options(FAST_MODEL))
        with _llm_slot(FAST_MODEL):
            response = client.chat.completions.create(**health_kwargs)
        content = (response.choices[0].message.content or "").strip()
        if not content:
            # One retry — sometimes the model needs a nudge
            retry_kwargs: dict = dict(
                model=FAST_MODEL,
                messages=[{"role": "user", "content": "Say hello"}],
                max_tokens=500,
                temperature=0.5,
            )
            retry_kwargs.update(model_call_options(FAST_MODEL))
            with _llm_slot(FAST_MODEL):
                response = client.chat.completions.create(**retry_kwargs)
            content = (response.choices[0].message.content or "").strip()
        if not content:
            raise LLMHealthCheckError(
                f"LLM returned empty response during health check.\n"
                f"  Provider: {LLM_PROVIDER} | Model: {FAST_MODEL}\n"
                f"  The model may be overloaded or quota exceeded.\n"
                f"  Try again in a moment."
            )
        logger.info("LLM health check passed (%s via %s)", FAST_MODEL, LLM_PROVIDER)
        return True
    except LLMHealthCheckError:
        raise
    except Exception as e:
        raise LLMHealthCheckError(
            f"Cannot reach LLM at {LLM_BASE_URL}.\n"
            f"  Provider: {LLM_PROVIDER} | Model: {FAST_MODEL}\n"
            f"  Error: {e}\n"
            f"  {'Check your API key and internet connection.' if LLM_PROVIDER == 'openrouter' else 'Is Ollama running? Start with: ollama serve'}"
        ) from e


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

    # Safety kill-switch: allow tests / offline runs to guarantee zero DeepSeek spend.
    if os.getenv("DISABLE_DEEPSEEK", "").strip().lower() in {"1", "true", "yes"}:
        creds = _active_creds()
        active_base = str((creds.base_url if creds and creds.base_url else LLM_BASE_URL) or "").lower()
        if "deepseek" in active_base or "deepseek" in str(model).lower():
            raise RuntimeError(
                "DeepSeek LLM calls are blocked because DISABLE_DEEPSEEK is enabled."
            )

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
            # Guard against None choices (some models / Langfuse wrapper)
            if not response.choices:
                raise RuntimeError("Model returned empty choices — possibly overloaded")
            message = response.choices[0].message
            content = message.content or ""
            finish = getattr(response.choices[0], "finish_reason", None)
            remember_model(model)
            reasoning_tokens = 0
            if response.usage:
                add_to_token_meter(response.usage.prompt_tokens, response.usage.completion_tokens)
                reasoning = ""
                if hasattr(response.usage, "completion_tokens_details") and response.usage.completion_tokens_details:
                    rt = getattr(response.usage.completion_tokens_details, "reasoning_tokens", 0) or 0
                    reasoning_tokens = int(rt)
                    if rt:
                        reasoning = f" (reasoning: {rt})"
                _stage_add(
                    prompt_tokens=response.usage.prompt_tokens or 0,
                    completion_tokens=response.usage.completion_tokens or 0,
                    reasoning_tokens=reasoning_tokens,
                    finish_reason=str(finish or ""),
                    model=model,
                    outcome="ok",
                )
                logger.info(
                    "Tokens: %d in → %d out%s",
                    response.usage.prompt_tokens,
                    response.usage.completion_tokens,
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

    # Safety kill-switch: allow tests / offline runs to guarantee zero DeepSeek spend.
    if os.getenv("DISABLE_DEEPSEEK", "").strip().lower() in {"1", "true", "yes"}:
        creds = _active_creds()
        active_base = str((creds.base_url if creds and creds.base_url else LLM_BASE_URL) or "").lower()
        if "deepseek" in active_base or "deepseek" in str(model).lower():
            raise RuntimeError(
                "DeepSeek LLM calls are blocked because DISABLE_DEEPSEEK is enabled."
            )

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

    last_exc: Exception | None = None
    for attempt in range(LLM_MAX_RETRIES + 1):
        _check_cancelled()
        try:
            logger.info("Calling %s (%s) [with metadata]...%s", model, LLM_PROVIDER,
                        f" (retry {attempt})" if attempt else "")
            meta_kwargs: dict = dict(
                model=model,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens,
                **lf_kwargs,
            )
            meta_kwargs.update(model_call_options(model, thinking_effort))
            with _llm_slot(model):
                response = client.chat.completions.create(**meta_kwargs)
            _check_cancelled()
            if not response.choices:
                raise RuntimeError("Model returned empty choices — possibly overloaded")
            content = response.choices[0].message.content or ""
            remember_model(model)
            prompt_tokens = response.usage.prompt_tokens if response.usage else 0
            completion_tokens = response.usage.completion_tokens if response.usage else 0
            if response.usage:
                add_to_token_meter(prompt_tokens, completion_tokens)
            if not content.strip():
                raise RuntimeError("Model returned an empty answer")
            if response.usage:
                reasoning = ""
                if hasattr(response.usage, 'completion_tokens_details') and response.usage.completion_tokens_details:
                    rt = getattr(response.usage.completion_tokens_details, 'reasoning_tokens', 0)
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
            if attempt < LLM_MAX_RETRIES and _is_retryable(e):
                delay = _retry_delay(attempt, e)
                logger.warning("LLM call [metadata] failed (attempt %d/%d): %s — retrying in %.1fs",
                               attempt + 1, LLM_MAX_RETRIES + 1, e, delay)
                if _cancel_event.wait(timeout=delay):
                    raise PipelineCancelled("Pipeline cancelled during retry wait") from e
            else:
                break
    return LLMResponse(
        content="",
        error=str(last_exc),
        model=model,
    )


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
