"""
Tests for Cycle 194A — Backend pipeline reliability hardening + unified
/api/v1/pipeline/trust, /api/v1/pipeline/health, and /api/v1/pipeline/runs/retry-failed APIs.

Covers:
  - agents.llm_client.classify_llm_error across all 7 categories + cause unwrapping
  - agents.llm_client._RETRYABLE_ERRORS / _is_retryable transient network/HTTP coverage
  - agents.llm_client.check_llm_health BYO creds, no _llm_slot deadlock, 30s TTL cache, eviction, force
  - pipeline._ensure_llm_ready BYO credential forwarding + signature compatibility
  - pipeline._execute_batch terminal failure status propagation (300-char truncation)
  - GET /api/v1/pipeline/trust aggregates, user scoping, US/HK market filtering, fallback accuracy
  - GET /api/v1/pipeline/health OK & failure structured HTTP 200 payloads
  - POST /api/v1/pipeline/runs/retry-failed deduplication, run_ids filtering, dry_run, quota, BYO creds
"""

from __future__ import annotations

import threading
from datetime import datetime, timedelta, timezone
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
import pytest_asyncio
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

import agents.llm_client as llm_client
from agents.llm_client import (
    LLMHealthCheckError,
    check_llm_health,
    classify_llm_error,
    clear_health_cache,
    clear_llm_health_cache,
)
from app.api.routes import pipeline as pipeline_routes
from app.db.repositories import agents as agent_repo
from app.services import batches as batch_svc

TEST_USER = "analyst@example.com"
OTHER_USER = "other@example.com"


def _mock_chat_response(content: str = "OK") -> MagicMock:
    choice = MagicMock()
    choice.message.content = content
    resp = MagicMock()
    resp.choices = [choice]
    return resp


# ══════════════════════════════════════════════════════════════════
# 1. classify_llm_error & _RETRYABLE_ERRORS
# ══════════════════════════════════════════════════════════════════


class TestClassifyLlmError:
    @pytest.mark.parametrize(
        "raw",
        [
            "Connection refused to http://localhost:11434/v1",
            "[WinError 10061] No connection could be made",
            "Cannot reach LLM endpoint",
            "httpx.ConnectError: All connection attempts failed",
            "Connection error while contacting provider",
            "Temporary failure in name resolution",
            "ollama daemon not running",
        ],
    )
    def test_provider_offline(self, raw: str) -> None:
        info = classify_llm_error(raw)
        assert info == {
            "category": "provider_offline",
            "label": "Engine offline",
            "hint": "Start Ollama or switch provider in Settings.",
        }

    @pytest.mark.parametrize(
        "raw",
        [
            "Error code: 429 - Too Many Requests",
            "Rate limit exceeded for model",
            "OpenRouter rate-limit hit",
            "Monthly quota reached",
            "Error code: 403 - Key limit exceeded",
            "Insufficient credit balance",
            "Model overloaded right now",
        ],
    )
    def test_rate_limit(self, raw: str) -> None:
        info = classify_llm_error(raw)
        assert info == {
            "category": "rate_limit",
            "label": "Rate limit / quota",
            "hint": "Wait 30s or switch to a free/local model.",
        }

    @pytest.mark.parametrize(
        "raw",
        [
            "Error code: 401 - Unauthorized",
            "HTTP 403 Forbidden",
            "Invalid API key supplied",
            "OPENROUTER_API_KEY is not set",
            "Invalid key provided",
            "Authentication failed against upstream",
        ],
    )
    def test_auth(self, raw: str) -> None:
        info = classify_llm_error(raw)
        assert info == {
            "category": "auth",
            "label": "Auth / API key",
            "hint": "Verify your API key in Settings.",
        }

    @pytest.mark.parametrize(
        "raw",
        [
            "APITimeoutError: Request timed out",
            "Read timeout waiting for completion",
            "Deadline exceeded on inference call",
            "LLM call failed (qwen3 via ollama): timed out after 120s",
        ],
    )
    def test_timeout(self, raw: str) -> None:
        info = classify_llm_error(raw)
        assert info == {
            "category": "timeout",
            "label": "Model timeout",
            "hint": "Retry or choose a faster model.",
        }

    def test_data_fetch_validation_and_fallback(self) -> None:
        for raw in (
            "yfinance download timed out for NVDA",
            "Yahoo Finance returned empty history",
            "SEC EDGAR request failed",
            "SEC filing parse error",
            "Market data unavailable",
            "Fetch failed for ticker 0700.HK",
        ):
            assert classify_llm_error(raw) == {
                "category": "data_fetch",
                "label": "Market data fetch",
                "hint": "Upstream quote or news feed timed out; retry.",
            }

        for raw in (
            "Validation failed on 3 numerical claims",
            "Card held as needs_review",
            "Claim check rejected inconsistent EPS figure",
        ):
            assert classify_llm_error(raw) == {
                "category": "validation",
                "label": "Claim validation",
                "hint": "Verification flagged numbers; rerun to refresh.",
            }

        for raw in (None, "", "Unexpected KeyError: 'foo'"):
            assert classify_llm_error(raw) == {
                "category": "other",
                "label": "Pipeline error",
                "hint": "Retry failed runs or check engine health.",
            }

    def test_unwraps_chained_exception_cause(self) -> None:
        root = TimeoutError("Read timed out after 8s")
        wrapped = LLMHealthCheckError("Cannot reach LLM at http://localhost:11434/v1")
        wrapped.__cause__ = root
        info = classify_llm_error(wrapped)
        assert info["category"] == "timeout"
        assert info["label"] == "Model timeout"

    def test_loopback_connect_timeout_and_openai_wrapper_classify_as_provider_offline(
        self,
    ) -> None:
        from openai import APITimeoutError

        loopback_req = httpx.Request("POST", "http://127.0.0.1:11434/v1/chat/completions")
        direct_ct = httpx.ConnectTimeout("timed out", request=loopback_req)
        assert llm_client._is_connect_timeout_error(direct_ct) is True

        # Explicit is_loopback=True (even without a request URL) classifies as provider_offline
        bare_ct = httpx.ConnectTimeout("timed out")
        assert classify_llm_error(bare_ct, is_loopback=True) == {
            "category": "provider_offline",
            "label": "Engine offline",
            "hint": "Start Ollama or switch provider in Settings.",
        }

        # OpenAI APITimeoutError wrapping httpx.ConnectTimeout on loopback classifies as provider_offline
        wrapped_api_timeout = APITimeoutError(request=loopback_req)
        wrapped_api_timeout.__cause__ = direct_ct
        assert llm_client._is_connect_timeout_error(wrapped_api_timeout) is True
        assert classify_llm_error(wrapped_api_timeout, is_loopback=True) == {
            "category": "provider_offline",
            "label": "Engine offline",
            "hint": "Start Ollama or switch provider in Settings.",
        }
        assert classify_llm_error(wrapped_api_timeout) == {
            "category": "provider_offline",
            "label": "Engine offline",
            "hint": "Start Ollama or switch provider in Settings.",
        }

    def test_loopback_read_timeout_still_classifies_as_model_timeout(self) -> None:
        from openai import APITimeoutError

        loopback_req = httpx.Request("POST", "http://127.0.0.1:11434/v1/chat/completions")
        read_timeout = httpx.ReadTimeout("timed out reading response", request=loopback_req)
        assert llm_client._is_connect_timeout_error(read_timeout) is False
        assert llm_client._is_connect_timeout_error(httpx.WriteTimeout("timed out")) is False
        assert llm_client._is_connect_timeout_error(httpx.PoolTimeout("timed out")) is False

        assert classify_llm_error(read_timeout, is_loopback=True) == {
            "category": "timeout",
            "label": "Model timeout",
            "hint": "Retry or choose a faster model.",
        }

        wrapped_read = APITimeoutError(request=loopback_req)
        wrapped_read.__cause__ = read_timeout
        assert llm_client._is_connect_timeout_error(wrapped_read) is False
        assert classify_llm_error(wrapped_read, is_loopback=True) == {
            "category": "timeout",
            "label": "Model timeout",
            "hint": "Retry or choose a faster model.",
        }

    def test_remote_cloud_connect_timeout_does_not_misreport_local_ollama(
        self,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        from openai import APITimeoutError

        remote_req = httpx.Request("POST", "https://openrouter.ai/api/v1/chat/completions")
        remote_ct = httpx.ConnectTimeout("timed out", request=remote_req)
        wrapped_remote = APITimeoutError(request=remote_req)
        wrapped_remote.__cause__ = remote_ct

        for exc in (remote_ct, wrapped_remote):
            info = classify_llm_error(exc, is_loopback=False)
            assert info["category"] == "timeout"
            assert info["label"] == "Model timeout"
            assert "Start Ollama" not in info["hint"]

        # check_llm_health against a remote endpoint hitting ConnectTimeout also avoids Ollama wording
        clear_llm_health_cache()
        monkeypatch.setattr(llm_client, "LLM_PROVIDER", "openrouter")
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "sk-remote-test")
        monkeypatch.setattr(llm_client, "LLM_BASE_URL", "https://openrouter.ai/api/v1")
        monkeypatch.setattr(llm_client, "FAST_MODEL", "google/gemini-2.5-flash")

        mock_client = MagicMock()
        mock_client.chat.completions.create.side_effect = wrapped_remote
        with patch("agents.llm_client.OpenAI", return_value=mock_client):
            with pytest.raises(LLMHealthCheckError) as exc_info:
                check_llm_health(timeout=8, force=True)

        assert "Start Ollama" not in str(exc_info.value)
        assert "Cannot connect to local engine" not in str(exc_info.value)
        classified = classify_llm_error(exc_info.value)
        assert classified["category"] == "timeout"
        assert classified["label"] == "Model timeout"
        assert "Start Ollama" not in classified["hint"]
        clear_llm_health_cache()


class TestRetryableErrors:
    @pytest.mark.parametrize(
        "msg",
        [
            "HTTP 500 error",
            "Internal Server Error from gateway",
            "502 Bad Gateway",
            "Service Unavailable",
            "SSL read error on socket",
            "httpx.RemoteProtocolError: incomplete chunked read",
            "ConnectError: failed to establish connection",
            "APIConnectionError during request",
            "Connection reset by peer",
            "Broken pipe while streaming",
            "Resource temporarily unavailable",
            "Peer closed connection without sending complete message body",
            "Unexpected EOF occurred in violation of protocol",
        ],
    )
    def test_transient_errors_are_retryable(self, msg: str) -> None:
        assert llm_client._is_retryable(RuntimeError(msg)) is True

    def test_retryable_matches_exception_class_name_and_rejects_auth(self) -> None:
        class RemoteProtocolError(Exception):
            pass

        assert llm_client._is_retryable(RemoteProtocolError("")) is True
        assert llm_client._is_retryable(RuntimeError("401 Unauthorized: invalid api key")) is False


# ══════════════════════════════════════════════════════════════════
# 2. check_llm_health hardening (BYO creds, no slot deadlock, 30s TTL)
# ══════════════════════════════════════════════════════════════════


class TestCheckLlmHealthHardening:
    @pytest.fixture(autouse=True)
    def _clear_cache(self) -> None:
        clear_llm_health_cache()
        yield
        clear_llm_health_cache()

    @patch("agents.llm_client.OpenAI")
    def test_byo_credentials_bypass_openrouter_env_guard(
        self,
        mock_openai_cls: MagicMock,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        monkeypatch.setattr(llm_client, "LLM_PROVIDER", "openrouter")
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "")
        monkeypatch.setattr(llm_client, "LLM_BASE_URL", "https://openrouter.ai/api/v1")
        monkeypatch.setattr(llm_client, "FAST_MODEL", "server/default-fast")

        # Without BYO key, openrouter guard fails immediately.
        with pytest.raises(LLMHealthCheckError, match="OPENROUTER_API_KEY"):
            check_llm_health()

        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = _mock_chat_response("OK")
        mock_openai_cls.return_value = mock_client

        # With BYO credentials, guard is skipped and BYO key/url/model are used.
        assert (
            check_llm_health(
                timeout=7,
                api_key="sk-byo-secret",
                base_url="https://custom.provider.example/v1",
                model="custom/fast-v1",
            )
            is True
        )
        mock_openai_cls.assert_called_once_with(
            api_key="sk-byo-secret",
            base_url="https://custom.provider.example/v1",
            timeout=llm_client._OpenAITimeout(7.0, connect=3.0),
            max_retries=0,
        )
        assert mock_client.chat.completions.create.call_args.kwargs["model"] == "custom/fast-v1"

    @patch("agents.llm_client.OpenAI")
    def test_does_not_acquire_llm_slot_preventing_deadlock(
        self,
        mock_openai_cls: MagicMock,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "sk-test-noslot")
        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = _mock_chat_response("OK")
        mock_openai_cls.return_value = mock_client

        class ExhaustedSlot:
            def acquire(self, timeout: float = 0.0) -> bool:
                raise AssertionError("check_llm_health must not acquire _llm_slots")

            def release(self) -> None:
                raise AssertionError("check_llm_health must not release _llm_slots")

        monkeypatch.setattr(llm_client, "_llm_slots", ExhaustedSlot())
        assert check_llm_health(timeout=5) is True

    @patch("agents.llm_client.OpenAI")
    def test_ttl_cache_hit_force_bypass_key_isolation_and_eviction(
        self,
        mock_openai_cls: MagicMock,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "sk-server-key")
        monkeypatch.setattr(llm_client, "LLM_BASE_URL", "https://openrouter.ai/api/v1")
        monkeypatch.setattr(llm_client, "FAST_MODEL", "fast-model")

        now = [1000.0]
        monkeypatch.setattr(llm_client._time, "monotonic", lambda: now[0])

        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = _mock_chat_response("OK")
        mock_openai_cls.return_value = mock_client

        # 1. Cold call -> hits network
        assert check_llm_health() is True
        assert mock_client.chat.completions.create.call_count == 1

        # 2. Within 30s -> served from cache (no network call)
        now[0] += 10.0
        assert check_llm_health() is True
        assert mock_client.chat.completions.create.call_count == 1

        # 3. force=True -> bypasses cache and refreshes timestamp
        assert check_llm_health(force=True) is True
        assert mock_client.chat.completions.create.call_count == 2

        # 4. Different BYO credential tuple -> distinct cache key
        assert check_llm_health(api_key="sk-user-byo", model="other-model") is True
        assert mock_client.chat.completions.create.call_count == 3

        # 5. Advancing past 30s TTL expires original server cache key
        now[0] += 31.0
        assert check_llm_health() is True
        assert mock_client.chat.completions.create.call_count == 4

        # 6. Failure on force=True evicts positive cache & caches negative error for 10s,
        # then once the 10s negative TTL expires, non-forced call retries network cleanly.
        mock_client.chat.completions.create.side_effect = RuntimeError("Connection refused")
        with pytest.raises(LLMHealthCheckError):
            check_llm_health(force=True)
        assert mock_client.chat.completions.create.call_count == 5

        mock_client.chat.completions.create.side_effect = None
        mock_client.chat.completions.create.return_value = _mock_chat_response("OK")
        with pytest.raises(LLMHealthCheckError):
            check_llm_health(force=False)
        assert mock_client.chat.completions.create.call_count == 5

        now[0] += 10.5
        assert check_llm_health(force=False) is True
        assert mock_client.chat.completions.create.call_count == 6

    @patch("agents.llm_client.OpenAI")
    def test_health_client_sets_max_retries_zero_for_instant_fail_fast(
        self,
        mock_openai_cls: MagicMock,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        """Default server health probe must pass max_retries=0 to skip OpenAI SDK backoff."""
        monkeypatch.setattr(llm_client, "LLM_PROVIDER", "ollama")
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "ollama")
        monkeypatch.setattr(llm_client, "LLM_BASE_URL", "http://localhost:11434/v1")
        monkeypatch.setattr(llm_client, "FAST_MODEL", "qwen3.5:9b")

        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = _mock_chat_response("OK")
        mock_openai_cls.return_value = mock_client

        assert check_llm_health(timeout=8, force=True) is True
        mock_openai_cls.assert_called_once_with(
            api_key="ollama",
            base_url="http://localhost:11434/v1",
            timeout=llm_client._OpenAITimeout(8.0, connect=0.75),
            max_retries=0,
        )

    @patch("agents.llm_client.OpenAI")
    def test_connection_refused_fails_fast_without_retry_loop(
        self,
        mock_openai_cls: MagicMock,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        """Connection-refused error must fail on attempt 1 with provider_offline classification."""
        monkeypatch.setattr(llm_client, "LLM_PROVIDER", "ollama")
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "ollama")
        monkeypatch.setattr(llm_client, "LLM_BASE_URL", "http://localhost:11434/v1")
        monkeypatch.setattr(llm_client, "FAST_MODEL", "qwen3.5:9b")

        mock_client = MagicMock()
        root_exc = ConnectionRefusedError("[WinError 10061] Connection refused")
        mock_client.chat.completions.create.side_effect = root_exc
        mock_openai_cls.return_value = mock_client

        with pytest.raises(LLMHealthCheckError) as exc_info:
            check_llm_health(timeout=8, force=True)

        assert mock_openai_cls.call_args.kwargs["max_retries"] == 0
        assert mock_client.chat.completions.create.call_count == 1
        assert exc_info.value.__cause__ is root_exc
        assert classify_llm_error(exc_info.value)["category"] == "provider_offline"
        assert "Start Ollama" in str(exc_info.value)

    @patch("agents.llm_client.OpenAI")
    def test_empty_content_retains_single_nudge_retry_with_max_retries_zero(
        self,
        mock_openai_cls: MagicMock,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        """When the model connects and returns blank content, the single nudge retry still runs."""
        monkeypatch.setattr(llm_client, "LLM_PROVIDER", "ollama")
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "ollama")
        monkeypatch.setattr(llm_client, "LLM_BASE_URL", "http://localhost:11434/v1")
        monkeypatch.setattr(llm_client, "FAST_MODEL", "qwen3.5:9b")

        mock_client = MagicMock()
        mock_client.chat.completions.create.side_effect = [
            _mock_chat_response(""),
            _mock_chat_response("hello"),
        ]
        mock_openai_cls.return_value = mock_client

        assert check_llm_health(timeout=6, force=True) is True
        assert mock_openai_cls.call_args.kwargs["max_retries"] == 0
        assert mock_client.chat.completions.create.call_count == 2
        assert mock_client.chat.completions.create.call_args_list[1].kwargs["messages"] == [
            {"role": "user", "content": "Say hello"}
        ]

        # Both empty -> raises LLMHealthCheckError after exactly 2 calls
        mock_client.chat.completions.create.reset_mock()
        mock_client.chat.completions.create.side_effect = [
            _mock_chat_response("   "),
            _mock_chat_response(""),
        ]
        with pytest.raises(LLMHealthCheckError, match="empty response"):
            check_llm_health(timeout=6, force=True)
        assert mock_client.chat.completions.create.call_count == 2

    def test_real_openai_sdk_client_makes_single_attempt_without_sdk_backoff(
        self,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        """End-to-end with the real OpenAI SDK client: max_retries=0 guarantees 1 attempt and <500ms failure."""
        import time

        import httpx
        from openai import OpenAI as RealOpenAI

        monkeypatch.setattr(llm_client, "LLM_PROVIDER", "ollama")
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "ollama")
        monkeypatch.setattr(llm_client, "LLM_BASE_URL", "http://127.0.0.1:11434/v1")
        monkeypatch.setattr(llm_client, "FAST_MODEL", "qwen3.5:9b")

        attempts = 0

        def _refuse_transport(request: httpx.Request) -> httpx.Response:
            nonlocal attempts
            attempts += 1
            raise httpx.ConnectError(
                "[WinError 10061] No connection could be made because the target machine actively refused it",
                request=request,
            )

        captured_max_retries: list[int | None] = []

        def _client_factory(**kwargs: Any) -> RealOpenAI:
            captured_max_retries.append(kwargs.get("max_retries"))
            return RealOpenAI(
                http_client=httpx.Client(transport=httpx.MockTransport(_refuse_transport)),
                **kwargs,
            )

        monkeypatch.setattr(llm_client, "OpenAI", _client_factory)

        started = time.monotonic()
        with pytest.raises(LLMHealthCheckError) as exc_info:
            check_llm_health(timeout=8, force=True)
        elapsed_ms = (time.monotonic() - started) * 1000

        assert captured_max_retries == [0]
        assert attempts == 1
        assert elapsed_ms < 500
        assert classify_llm_error(exc_info.value)["category"] == "provider_offline"

    @patch("agents.llm_client.OpenAI")
    def test_fast_connect_timeout_for_loopback_and_remote_hosts(
        self,
        mock_openai_cls: MagicMock,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        """Loopback hosts cap TCP connect timeout <= 0.75s; remote hosts cap <= 3.0s."""
        monkeypatch.setattr(llm_client, "LLM_PROVIDER", "ollama")
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "sk-timeout-test")
        monkeypatch.setattr(llm_client, "FAST_MODEL", "qwen3.5:9b")

        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = _mock_chat_response("OK")
        mock_openai_cls.return_value = mock_client

        for loopback_url in (
            "http://127.0.0.1:11434/v1",
            "http://localhost:11434/v1",
            "http://[::1]:11434/v1",
            "http://0.0.0.0:11434/v1",
        ):
            mock_openai_cls.reset_mock()
            assert check_llm_health(timeout=15, base_url=loopback_url, force=True) is True
            passed_timeout = mock_openai_cls.call_args.kwargs["timeout"]
            assert isinstance(passed_timeout, llm_client._OpenAITimeout)
            assert passed_timeout.connect is not None and passed_timeout.connect <= 0.75
            assert passed_timeout.connect == pytest.approx(0.75)
            assert passed_timeout.read == pytest.approx(15.0)

        # Remote cloud endpoints receive connect cap <= 3.0s
        for remote_url in (
            "https://openrouter.ai/api/v1",
            "https://api.openai.com/v1",
        ):
            mock_openai_cls.reset_mock()
            assert check_llm_health(timeout=15, base_url=remote_url, force=True) is True
            passed_timeout = mock_openai_cls.call_args.kwargs["timeout"]
            assert isinstance(passed_timeout, llm_client._OpenAITimeout)
            assert passed_timeout.connect is not None and passed_timeout.connect <= 3.0
            assert passed_timeout.connect == pytest.approx(3.0)
            assert passed_timeout.read == pytest.approx(15.0)

        # Respects tighter caller total_timeout below cap
        assert llm_client._health_probe_timeout("http://127.0.0.1:11434/v1", 0.4).connect == pytest.approx(0.4)
        assert llm_client._health_probe_timeout("https://openrouter.ai/api/v1", 1.5).connect == pytest.approx(1.5)

    @patch("agents.llm_client.OpenAI")
    def test_negative_health_cache_short_circuits_failures_within_10s(
        self,
        mock_openai_cls: MagicMock,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        """Offline failures are cached for 10s so non-forced polls fail in <1ms without re-probing."""
        monkeypatch.setattr(llm_client, "LLM_PROVIDER", "ollama")
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "ollama")
        monkeypatch.setattr(llm_client, "LLM_BASE_URL", "http://127.0.0.1:11434/v1")
        monkeypatch.setattr(llm_client, "FAST_MODEL", "qwen3.5:9b")

        now = [5000.0]
        monkeypatch.setattr(llm_client._time, "monotonic", lambda: now[0])

        mock_client = MagicMock()
        mock_client.chat.completions.create.side_effect = ConnectionRefusedError(
            "[WinError 10061] Connection refused"
        )
        mock_openai_cls.return_value = mock_client

        # 1. Cold failure invokes OpenAI once and stores error in negative cache
        with pytest.raises(LLMHealthCheckError) as first_err:
            check_llm_health(timeout=8, force=False)
        assert mock_openai_cls.call_count == 1
        assert classify_llm_error(first_err.value)["category"] == "provider_offline"

        # 2. Second non-forced call within 10s raises cached error without instantiating OpenAI
        now[0] += 4.5
        with pytest.raises(LLMHealthCheckError) as second_err:
            check_llm_health(timeout=8, force=False)
        assert mock_openai_cls.call_count == 1
        assert str(second_err.value) == str(first_err.value)
        assert classify_llm_error(second_err.value)["category"] == "provider_offline"

        # 3. Past 10s negative TTL -> performs fresh network probe
        now[0] += 6.0  # total elapsed 10.5s >= 10.0s
        with pytest.raises(LLMHealthCheckError):
            check_llm_health(timeout=8, force=False)
        assert mock_openai_cls.call_count == 2

    @patch("agents.llm_client.OpenAI")
    def test_force_true_bypasses_negative_cache_and_recovers_immediately(
        self,
        mock_openai_cls: MagicMock,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        """check_llm_health(force=True) bypasses 10s negative cache and succeeds when engine returns."""
        monkeypatch.setattr(llm_client, "LLM_PROVIDER", "ollama")
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "ollama")
        monkeypatch.setattr(llm_client, "LLM_BASE_URL", "http://127.0.0.1:11434/v1")
        monkeypatch.setattr(llm_client, "FAST_MODEL", "qwen3.5:9b")

        now = [6000.0]
        monkeypatch.setattr(llm_client._time, "monotonic", lambda: now[0])

        mock_client = MagicMock()
        mock_client.chat.completions.create.side_effect = ConnectionRefusedError("Connection refused")
        mock_openai_cls.return_value = mock_client

        with pytest.raises(LLMHealthCheckError):
            check_llm_health(timeout=8, force=False)
        assert mock_openai_cls.call_count == 1

        # Engine comes back online within the 10s window
        mock_client.chat.completions.create.side_effect = None
        mock_client.chat.completions.create.return_value = _mock_chat_response("OK")
        now[0] += 2.0

        # Non-forced call still returns cached failure without probing
        with pytest.raises(LLMHealthCheckError):
            check_llm_health(timeout=8, force=False)
        assert mock_openai_cls.call_count == 1

        # force=True bypasses negative cache, succeeds immediately, and promotes positive cache
        assert check_llm_health(timeout=8, force=True) is True
        assert mock_openai_cls.call_count == 2

        # Next non-forced call hits positive cache (no extra OpenAI call)
        now[0] += 1.0
        assert check_llm_health(timeout=8, force=False) is True
        assert mock_openai_cls.call_count == 2

    def test_clear_health_cache_and_monkeypatched_openai_invalidate_negative_cache(
        self,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        """Both clear_health_cache() and swapping OpenAI invalidate negative health cache entries."""
        monkeypatch.setattr(llm_client, "LLM_PROVIDER", "ollama")
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "ollama")
        monkeypatch.setattr(llm_client, "LLM_BASE_URL", "http://127.0.0.1:11434/v1")
        monkeypatch.setattr(llm_client, "FAST_MODEL", "qwen3.5:9b")

        now = [7000.0]
        monkeypatch.setattr(llm_client._time, "monotonic", lambda: now[0])

        calls_a = 0
        fail_a = True

        class ClientA:
            def __init__(self, **_kwargs: Any) -> None:
                nonlocal calls_a
                calls_a += 1
                self.chat = MagicMock()
                if fail_a:
                    self.chat.completions.create.side_effect = ConnectionRefusedError("refused")
                else:
                    self.chat.completions.create.return_value = _mock_chat_response("OK")

        monkeypatch.setattr(llm_client, "OpenAI", ClientA)

        # Populate negative cache
        with pytest.raises(LLMHealthCheckError):
            check_llm_health(timeout=8, force=False)
        assert calls_a == 1
        assert len(llm_client._health_error_cache) == 1

        # 1. clear_health_cache() clears _health_error_cache so next call probes live
        fail_a = False
        clear_health_cache()
        assert llm_client._health_error_cache == {}
        assert check_llm_health(timeout=8, force=False) is True
        assert calls_a == 2

        # Re-populate negative cache with ClientA failing again
        fail_a = True
        with pytest.raises(LLMHealthCheckError):
            check_llm_health(timeout=8, force=True)
        assert calls_a == 3
        assert len(llm_client._health_error_cache) == 1

        # 2. Monkeypatching OpenAI to a new class invalidates negative cache automatically
        calls_b = 0

        class ClientB:
            def __init__(self, **_kwargs: Any) -> None:
                nonlocal calls_b
                calls_b += 1
                self.chat = MagicMock()
                self.chat.completions.create.return_value = _mock_chat_response("OK")

        monkeypatch.setattr(llm_client, "OpenAI", ClientB)
        now[0] += 1.0
        assert check_llm_health(timeout=8, force=False) is True
        assert calls_b == 1


# ══════════════════════════════════════════════════════════════════
# 3. _ensure_llm_ready compatibility & _execute_batch failure fix
# ══════════════════════════════════════════════════════════════════


class TestEnsureLlmReadyAndBatchFailure:
    @pytest.mark.asyncio
    async def test_ensure_llm_ready_forwards_byo_and_handles_simple_mock(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        captured: list[dict[str, Any]] = []

        def full_mock(
            timeout: int = 15,
            *,
            api_key: str = "",
            base_url: str = "",
            model: str = "",
            force: bool = False,
        ) -> bool:
            captured.append(
                {
                    "timeout": timeout,
                    "api_key": api_key,
                    "base_url": base_url,
                    "model": model,
                    "force": force,
                }
            )
            return True

        monkeypatch.setattr(llm_client, "check_llm_health", full_mock)

        # No BYO creds -> only timeout=5 passed
        await pipeline_routes._ensure_llm_ready()
        assert captured[-1] == {
            "timeout": 5,
            "api_key": "",
            "base_url": "",
            "model": "",
            "force": False,
        }

        # BYO creds -> forwarded cleanly
        await pipeline_routes._ensure_llm_ready(
            api_key="sk-user",
            base_url="https://api.example/v1",
            model="my-model",
        )
        assert captured[-1]["api_key"] == "sk-user"
        assert captured[-1]["base_url"] == "https://api.example/v1"
        assert captured[-1]["model"] == "my-model"

        # Simple legacy monkeypatch lambda that only accepts timeout=5 still works!
        simple_calls: list[int] = []
        monkeypatch.setattr(
            llm_client,
            "check_llm_health",
            lambda timeout=5: simple_calls.append(timeout) or True,
        )
        await pipeline_routes._ensure_llm_ready(
            api_key="sk-user", base_url="https://api.example/v1", model="my-model"
        )
        assert simple_calls == [5]

    @pytest.mark.asyncio
    async def test_execute_batch_marks_item_failed_when_all_runs_fail(
        self,
        engine: AsyncEngine,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        async with engine.begin() as conn:
            await agent_repo.ensure_builtin_agents(conn)
            agents = await agent_repo.list_agents(conn, user_email=TEST_USER)
            agent_ids = [agents[0].id, agents[1].id]
            record = await batch_svc.create_batch(
                conn,
                user_email=TEST_USER,
                tickers=["NVDA"],
                agent_ids=agent_ids,
                skip_hours=0,
            )

        long_error = "Error code: 429 - Rate limit exceeded: " + ("x" * 400)

        async def fake_launch_run(run_id: str, **_: Any) -> None:
            async with engine.begin() as conn:
                await conn.execute(
                    text(
                        "UPDATE pipeline_runs SET status = 'failed', error = :err WHERE run_id = :rid"
                    ),
                    {"err": long_error, "rid": run_id},
                )

        monkeypatch.setattr("app.db.engine.get_engine", lambda: engine)
        monkeypatch.setattr(pipeline_routes.runner, "launch_run", fake_launch_run)

        await pipeline_routes._execute_batch(
            record["id"],
            TEST_USER,
            {"agent_ids": agent_ids, "dry_run": False},
        )

        async with engine.begin() as conn:
            after = await batch_svc.get_batch(conn, record["id"])

        nvda = next(item for item in after["items"] if item["ticker"] == "NVDA")
        assert nvda["status"] == "failed"
        assert nvda["error"] == long_error[:300]
        assert len(nvda["error"]) == 300
        assert after["failed_count"] == 1
        assert after["done_count"] == 0

    @pytest.mark.asyncio
    async def test_execute_batch_marks_item_completed_on_partial_success(
        self,
        engine: AsyncEngine,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        async with engine.begin() as conn:
            await agent_repo.ensure_builtin_agents(conn)
            agents = await agent_repo.list_agents(conn, user_email=TEST_USER)
            agent_ids = [agents[0].id, agents[1].id]
            record = await batch_svc.create_batch(
                conn,
                user_email=TEST_USER,
                tickers=["AMD"],
                agent_ids=agent_ids,
                skip_hours=0,
            )

        counter = {"n": 0}

        async def fake_launch_run(run_id: str, **_: Any) -> None:
            counter["n"] += 1
            status_val = "failed" if counter["n"] == 1 else "completed"
            err_val = "Transient timeout" if status_val == "failed" else None
            async with engine.begin() as conn:
                await conn.execute(
                    text(
                        "UPDATE pipeline_runs SET status = :st, error = :err WHERE run_id = :rid"
                    ),
                    {"st": status_val, "err": err_val, "rid": run_id},
                )

        monkeypatch.setattr("app.db.engine.get_engine", lambda: engine)
        monkeypatch.setattr(pipeline_routes.runner, "launch_run", fake_launch_run)

        await pipeline_routes._execute_batch(
            record["id"],
            TEST_USER,
            {"agent_ids": agent_ids, "dry_run": False},
        )

        async with engine.begin() as conn:
            after = await batch_svc.get_batch(conn, record["id"])

        amd = next(item for item in after["items"] if item["ticker"] == "AMD")
        assert amd["status"] == "completed"
        assert amd["error"] is None
        assert after["done_count"] == 1
        assert after["failed_count"] == 0


# ══════════════════════════════════════════════════════════════════
# 4. Route integration tests backed by real in-memory SQLite engine
# ══════════════════════════════════════════════════════════════════


@pytest.fixture
def api_client(engine: AsyncEngine):
    """FastAPI TestClient wired to the per-test real SQLite AsyncEngine."""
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
        patch("app.api.routes.pipeline.settings.daily_run_quota", 0),
        patch("app.db.engine.get_engine", return_value=engine),
    ):
        from app.core.auth import get_current_user, require_admin
        from app.db.engine import get_db
        from app.main import app

        async def _override_db():
            async with engine.begin() as conn:
                yield conn

        async def _override_user():
            return TEST_USER

        app.dependency_overrides[get_db] = _override_db
        app.dependency_overrides[get_current_user] = _override_user
        app.dependency_overrides[require_admin] = _override_user

        with TestClient(app, raise_server_exceptions=True) as client:
            yield client

        app.dependency_overrides.clear()


async def _insert_card(
    engine: AsyncEngine,
    *,
    ticker: str,
    signal: str,
    status: str = "active",
    user_email: str | None = TEST_USER,
    run_id: str | None = None,
    created_at: str | None = None,
) -> int:
    ts = created_at or datetime.now(timezone.utc).isoformat()
    async with engine.begin() as conn:
        res = await conn.execute(
            text(
                """
                INSERT INTO signal_cards
                    (ticker, run_id, signal, conviction, one_line, confidence, created_at, status, user_email)
                VALUES
                    (:ticker, :run_id, :signal, 4, 'verdict', 0.8, :created_at, :status, :user_email)
                RETURNING id
                """
            ),
            {
                "ticker": ticker,
                "run_id": run_id,
                "signal": signal,
                "created_at": ts,
                "status": status,
                "user_email": user_email,
            },
        )
        return int(res.scalar_one())


async def _insert_run(
    engine: AsyncEngine,
    *,
    run_id: str,
    ticker: str,
    sector_id: str = "ai_semiconductors",
    agent_id: int | None = 1,
    agent_name: str | None = "Supply Chain Analyst",
    status: str = "completed",
    error: str | None = None,
    signal_card_id: int | None = None,
    user_email: str | None = TEST_USER,
    created_at: str | None = None,
) -> None:
    ts = created_at or datetime.now(timezone.utc).isoformat()
    async with engine.begin() as conn:
        await conn.execute(
            text(
                """
                INSERT INTO pipeline_runs
                    (run_id, ticker, sector_id, agent_id, agent_name, status, error, signal_card_id, created_at, user_email)
                VALUES
                    (:run_id, :ticker, :sector_id, :agent_id, :agent_name, :status, :error, :signal_card_id, :created_at, :user_email)
                """
            ),
            {
                "run_id": run_id,
                "ticker": ticker,
                "sector_id": sector_id,
                "agent_id": agent_id,
                "agent_name": agent_name,
                "status": status,
                "error": error,
                "signal_card_id": signal_card_id,
                "created_at": ts,
                "user_email": user_email,
            },
        )


async def _insert_prediction(
    engine: AsyncEngine,
    *,
    ticker: str,
    ai_direction: str | None,
    prediction_correct: int | None,
    excess_return_5d: float | None = None,
    user_email: str | None = TEST_USER,
) -> None:
    async with engine.begin() as conn:
        await conn.execute(
            text(
                """
                INSERT INTO predictions
                    (ticker, ai_direction, prediction_correct, excess_return_5d, user_email)
                VALUES
                    (:ticker, :ai_direction, :prediction_correct, :excess_return_5d, :user_email)
                """
            ),
            {
                "ticker": ticker,
                "ai_direction": ai_direction,
                "prediction_correct": prediction_correct,
                "excess_return_5d": excess_return_5d,
                "user_email": user_email,
            },
        )


class TestPipelineTrustEndpoint:
    def test_empty_db_returns_zero_counts_and_null_percentages(
        self, api_client: TestClient
    ) -> None:
        resp = api_client.get("/api/v1/pipeline/trust")
        assert resp.status_code == 200
        body = resp.json()
        assert body["completed_runs"] == 0
        assert body["failed_runs"] == 0
        assert body["active_runs"] == 0
        assert body["terminal_runs"] == 0
        assert body["reliability_pct"] is None
        assert body["judged_runs"] == 0
        assert body["judgement_rate_pct"] is None
        assert body["total_cards"] == 0
        assert body["directional_cards"] == 0
        assert body["directional_rate_pct"] is None
        assert body["accuracy_scored"] == 0
        assert body["accuracy_correct"] == 0
        assert body["accuracy_pending"] == 0
        assert body["accuracy_pct"] is None
        assert body["avg_excess_return_pct"] is None
        assert body["top_failures"] == []
        assert body["recent_failed_run_ids"] == []
        assert isinstance(body["provider_name"], str) and body["provider_name"]
        assert isinstance(body["provider_model"], str) and body["provider_model"]

    @pytest.mark.asyncio
    async def test_trust_computes_all_aggregates_and_top_failures(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        base_time = datetime(2026, 12, 20, 10, 0, tzinfo=timezone.utc)

        # Signal cards: 2 directional active + 1 neutral active + 1 needs_review (excluded)
        c1 = await _insert_card(engine, ticker="NVDA", signal="BULLISH", status="active")
        c2 = await _insert_card(engine, ticker="AMD", signal="BEARISH", status="active")
        c3 = await _insert_card(engine, ticker="MSFT", signal="NEUTRAL", status="active")
        c4 = await _insert_card(engine, ticker="INTC", signal="BULLISH", status="needs_review")

        # Completed runs: 5 total -> 3 produce actionable published cards (c1, c2, c3),
        # 1 points to needs_review (c4), 1 has no signal_card_id.
        await _insert_run(engine, run_id="ok-1", ticker="NVDA", status="completed", signal_card_id=c1)
        await _insert_run(engine, run_id="ok-2", ticker="AMD", status="completed", signal_card_id=c2)
        await _insert_run(engine, run_id="ok-3", ticker="MSFT", status="completed", signal_card_id=c3)
        await _insert_run(engine, run_id="ok-4", ticker="INTC", status="completed", signal_card_id=c4)
        await _insert_run(engine, run_id="ok-5", ticker="AVGO", status="completed", signal_card_id=None)

        # Active runs: 1 pending + 1 running
        await _insert_run(engine, run_id="act-1", ticker="NVDA", status="pending")
        await _insert_run(engine, run_id="act-2", ticker="AMD", status="running")

        # Failed runs: 14 total across 5 distinct error categories (to test top-4 cap and 12-id cap)
        failure_specs = [
            ("fail-1", "429 rate limit exceeded"),
            ("fail-2", "429 rate limit exceeded"),
            ("fail-3", "429 quota reached"),
            ("fail-4", "Key limit exceeded"),
            ("fail-5", "Connection refused to ollama"),
            ("fail-6", "[WinError 10061] connection refused"),
            ("fail-7", "ConnectError: ollama offline"),
            ("fail-8", "Request timed out"),
            ("fail-9", "Read timeout after 120s"),
            ("fail-10", "401 Unauthorized invalid API key"),
            ("fail-11", "403 authentication error"),
            ("fail-12", "yfinance market data fetch failed"),
            ("fail-13", "429 overloaded"),
            ("fail-14", "Connection refused to ollama"),
        ]
        for idx, (rid, err) in enumerate(failure_specs):
            ts = (base_time + timedelta(minutes=idx)).isoformat()
            await _insert_run(
                engine,
                run_id=rid,
                ticker="NVDA",
                status="failed",
                error=err,
                created_at=ts,
            )

        # Predictions: 3 directional scored (2 correct, 1 wrong), 1 neutral scored (ignored when dir_scored>0), 2 pending
        await _insert_prediction(engine, ticker="NVDA", ai_direction="BULLISH", prediction_correct=1, excess_return_5d=4.2)
        await _insert_prediction(engine, ticker="AMD", ai_direction="BEARISH", prediction_correct=1, excess_return_5d=2.8)
        await _insert_prediction(engine, ticker="MSFT", ai_direction="BULLISH", prediction_correct=0, excess_return_5d=-1.0)
        await _insert_prediction(engine, ticker="AVGO", ai_direction="NEUTRAL", prediction_correct=1, excess_return_5d=0.0)
        await _insert_prediction(engine, ticker="TSM", ai_direction="BULLISH", prediction_correct=None, excess_return_5d=None)
        await _insert_prediction(engine, ticker="MU", ai_direction="BEARISH", prediction_correct=None, excess_return_5d=None)

        resp = api_client.get("/api/v1/pipeline/trust")
        assert resp.status_code == 200
        body = resp.json()

        assert body["completed_runs"] == 5
        assert body["failed_runs"] == 14
        assert body["active_runs"] == 2
        assert body["terminal_runs"] == 19
        assert body["reliability_pct"] == round((5 / 19) * 100, 1)

        assert body["judged_runs"] == 3
        assert body["judgement_rate_pct"] == 60.0

        assert body["total_cards"] == 3
        assert body["directional_cards"] == 2
        assert body["directional_rate_pct"] == 66.7

        assert body["accuracy_scored"] == 3
        assert body["accuracy_correct"] == 2
        assert body["accuracy_pending"] == 2
        assert body["accuracy_pct"] == 66.7
        # Average excess_return_5d across the 4 scored predictions: (4.2 + 2.8 - 1.0 + 0.0) / 4 = 1.5
        assert body["avg_excess_return_pct"] == 1.5

        # Top 4 failures sorted descending: rate_limit (5), provider_offline (4), auth (2), timeout (2)
        assert len(body["top_failures"]) == 4
        assert body["top_failures"][0]["category"] == "rate_limit"
        assert body["top_failures"][0]["count"] == 5
        assert body["top_failures"][1]["category"] == "provider_offline"
        assert body["top_failures"][1]["count"] == 4
        assert {f["category"] for f in body["top_failures"][2:]} == {"auth", "timeout"}
        assert all(f["count"] == 2 for f in body["top_failures"][2:])

        # Up to 12 most recent failed run IDs (newest first: fail-14 down to fail-3)
        assert len(body["recent_failed_run_ids"]) == 12
        assert body["recent_failed_run_ids"][0] == "fail-14"
        assert body["recent_failed_run_ids"][-1] == "fail-3"

    @pytest.mark.asyncio
    async def test_trust_accuracy_fallback_when_zero_directional_scored(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        await _insert_prediction(engine, ticker="NVDA", ai_direction="NEUTRAL", prediction_correct=1, excess_return_5d=0.5)
        await _insert_prediction(engine, ticker="AMD", ai_direction="NEUTRAL", prediction_correct=0, excess_return_5d=-0.5)

        resp = api_client.get("/api/v1/pipeline/trust")
        assert resp.status_code == 200
        body = resp.json()
        assert body["accuracy_scored"] == 2
        assert body["accuracy_correct"] == 1
        assert body["accuracy_pct"] == 50.0
        assert body["avg_excess_return_pct"] == 0.0

    @pytest.mark.asyncio
    async def test_trust_scopes_to_current_user_plus_legacy_null_rows(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        c_mine = await _insert_card(engine, ticker="NVDA", signal="BULLISH", user_email=TEST_USER)
        c_legacy = await _insert_card(engine, ticker="AAPL", signal="BEARISH", user_email=None)
        c_other = await _insert_card(engine, ticker="TSLA", signal="BULLISH", user_email=OTHER_USER)

        await _insert_run(engine, run_id="mine-1", ticker="NVDA", status="completed", signal_card_id=c_mine, user_email=TEST_USER)
        await _insert_run(engine, run_id="legacy-1", ticker="AAPL", status="completed", signal_card_id=c_legacy, user_email=None)
        await _insert_run(engine, run_id="other-1", ticker="TSLA", status="completed", signal_card_id=c_other, user_email=OTHER_USER)
        await _insert_run(engine, run_id="other-fail", ticker="TSLA", status="failed", error="429", user_email=OTHER_USER)

        await _insert_prediction(engine, ticker="NVDA", ai_direction="BULLISH", prediction_correct=1, user_email=TEST_USER)
        await _insert_prediction(engine, ticker="TSLA", ai_direction="BULLISH", prediction_correct=0, user_email=OTHER_USER)

        resp = api_client.get("/api/v1/pipeline/trust")
        assert resp.status_code == 200
        body = resp.json()
        assert body["completed_runs"] == 2
        assert body["failed_runs"] == 0
        assert body["total_cards"] == 2
        assert body["accuracy_scored"] == 1
        assert body["accuracy_pct"] == 100.0
        assert "other-fail" not in body["recent_failed_run_ids"]

    @pytest.mark.asyncio
    async def test_trust_market_filter_us_and_hk(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        c_us = await _insert_card(engine, ticker="NVDA", signal="BULLISH")
        c_hk1 = await _insert_card(engine, ticker="0700.HK", signal="BULLISH")
        c_hk2 = await _insert_card(engine, ticker="9988.hk", signal="NEUTRAL")

        await _insert_run(engine, run_id="us-ok", ticker="NVDA", status="completed", signal_card_id=c_us)
        await _insert_run(engine, run_id="us-fail", ticker="AAPL", status="failed", error="Request timed out")
        await _insert_run(engine, run_id="hk-ok-1", ticker="0700.HK", status="completed", signal_card_id=c_hk1)
        await _insert_run(engine, run_id="hk-ok-2", ticker="9988.hk", status="completed", signal_card_id=c_hk2)

        await _insert_prediction(engine, ticker="NVDA", ai_direction="BULLISH", prediction_correct=1, excess_return_5d=3.0)
        await _insert_prediction(engine, ticker="0700.HK", ai_direction="BULLISH", prediction_correct=0, excess_return_5d=-2.0)

        hk = api_client.get("/api/v1/pipeline/trust?market=hk").json()
        assert hk["completed_runs"] == 2
        assert hk["failed_runs"] == 0
        assert hk["reliability_pct"] == 100.0
        assert hk["total_cards"] == 2
        assert hk["directional_cards"] == 1
        assert hk["directional_rate_pct"] == 50.0
        assert hk["accuracy_scored"] == 1
        assert hk["accuracy_pct"] == 0.0
        assert hk["recent_failed_run_ids"] == []

        us = api_client.get("/api/v1/pipeline/trust?market=us").json()
        assert us["completed_runs"] == 1
        assert us["failed_runs"] == 1
        assert us["reliability_pct"] == 50.0
        assert us["total_cards"] == 1
        assert us["directional_cards"] == 1
        assert us["accuracy_scored"] == 1
        assert us["accuracy_pct"] == 100.0
        assert us["recent_failed_run_ids"] == ["us-fail"]


# ══════════════════════════════════════════════════════════════════
# 5. GET /api/v1/pipeline/health
# ══════════════════════════════════════════════════════════════════


class TestPipelineHealthEndpoint:
    def test_health_ok_and_force_param(
        self, api_client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        calls: list[dict[str, Any]] = []

        def fake_health(timeout: int = 15, *, force: bool = False) -> bool:
            calls.append({"timeout": timeout, "force": force})
            return True

        monkeypatch.setattr(llm_client, "check_llm_health", fake_health)

        r1 = api_client.get("/api/v1/pipeline/health")
        assert r1.status_code == 200
        b1 = r1.json()
        assert b1["ok"] is True
        assert b1["category"] is None
        assert b1["label"] == "Engine ready"
        assert b1["hint"] == ""
        assert isinstance(b1["latency_ms"], int) and b1["latency_ms"] >= 0
        assert b1["provider"]
        assert b1["model"]
        assert calls[-1] == {"timeout": 5, "force": False}

        r2 = api_client.get("/api/v1/pipeline/health?force=true")
        assert r2.status_code == 200
        assert r2.json()["ok"] is True
        assert calls[-1] == {"timeout": 5, "force": True}

    def test_health_failure_returns_http_200_with_classified_error(
        self, api_client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        def failing_health(timeout: int = 15, *, force: bool = False) -> bool:
            cause = RuntimeError("Error code: 429 - Key limit exceeded")
            err = LLMHealthCheckError("Cannot reach LLM")
            err.__cause__ = cause
            raise err

        monkeypatch.setattr(llm_client, "check_llm_health", failing_health)

        resp = api_client.get("/api/v1/pipeline/health?force=true")
        assert resp.status_code == 200
        body = resp.json()
        assert body["ok"] is False
        assert body["category"] == "rate_limit"
        assert body["label"] == "Rate limit / quota"
        assert body["hint"] == "Wait 30s or switch to a free/local model."
        assert isinstance(body["latency_ms"], int) and body["latency_ms"] >= 0

    def test_health_endpoint_loopback_connect_timeout_returns_provider_offline(
        self, api_client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        from openai import OpenAI as RealOpenAI

        clear_llm_health_cache()
        monkeypatch.setattr(llm_client, "LLM_PROVIDER", "ollama")
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "ollama")
        monkeypatch.setattr(llm_client, "LLM_BASE_URL", "http://127.0.0.1:11434/v1")
        monkeypatch.setattr(llm_client, "FAST_MODEL", "qwen3.5:9b")

        def _timeout_transport(request: httpx.Request) -> httpx.Response:
            raise httpx.ConnectTimeout("timed out", request=request)

        def _client_factory(**kwargs: Any) -> RealOpenAI:
            return RealOpenAI(
                http_client=httpx.Client(transport=httpx.MockTransport(_timeout_transport)),
                **kwargs,
            )

        monkeypatch.setattr(llm_client, "OpenAI", _client_factory)

        try:
            resp = api_client.get("/api/v1/pipeline/health?refresh=true&force=true")
            assert resp.status_code == 200
            body = resp.json()
            assert body["ok"] is False
            assert body["category"] == "provider_offline"
            assert body["label"] == "Engine offline"
            assert body["hint"] == "Start Ollama or switch provider in Settings."

            # Negative-cached follow-up call (without force=true) must retain provider_offline classification
            cached_resp = api_client.get("/api/v1/pipeline/health")
            assert cached_resp.status_code == 200
            cached_body = cached_resp.json()
            assert cached_body["ok"] is False
            assert cached_body["category"] == "provider_offline"
            assert cached_body["label"] == "Engine offline"
            assert cached_body["hint"] == "Start Ollama or switch provider in Settings."
        finally:
            clear_llm_health_cache()


# ══════════════════════════════════════════════════════════════════
# 6. POST /api/v1/pipeline/runs/retry-failed + BYO route forwarding
# ══════════════════════════════════════════════════════════════════


class TestRetryFailedRunsEndpoint:
    def test_retry_failed_when_none_exist_returns_zero(
        self, api_client: TestClient
    ) -> None:
        with (
            patch(
                "app.api.routes.pipeline._ensure_llm_ready",
                new_callable=AsyncMock,
            ) as llm_mock,
            patch(
                "app.api.routes.pipeline.runner.launch_run",
                new_callable=AsyncMock,
            ) as launch_mock,
        ):
            resp = api_client.post("/api/v1/pipeline/runs/retry-failed", json={})

        assert resp.status_code == 202
        assert resp.json() == {"retried_count": 0, "skipped_count": 0, "runs": []}
        llm_mock.assert_not_awaited()
        launch_mock.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_retry_failed_deduplicates_and_scopes_to_user(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        async with engine.begin() as conn:
            await agent_repo.ensure_builtin_agents(conn)
            all_agents = await agent_repo.list_agents(conn, user_email=TEST_USER)
        a1, a2 = all_agents[0], all_agents[1]

        base_time = datetime(2026, 12, 21, 9, 0, tzinfo=timezone.utc)
        # Duplicate failed runs for (NVDA, a1, ai_semiconductors) -> only 1 should retry
        await _insert_run(
            engine,
            run_id="dup-old",
            ticker="NVDA",
            sector_id="ai_semiconductors",
            agent_id=a1.id,
            agent_name=a1.name,
            status="failed",
            error="timeout",
            created_at=base_time.isoformat(),
        )
        await _insert_run(
            engine,
            run_id="dup-new",
            ticker="NVDA",
            sector_id="ai_semiconductors",
            agent_id=a1.id,
            agent_name=a1.name,
            status="failed",
            error="timeout",
            created_at=(base_time + timedelta(minutes=5)).isoformat(),
        )
        # Distinct failed run for (AMD, a2, ai_semiconductors)
        await _insert_run(
            engine,
            run_id="amd-fail",
            ticker="AMD",
            sector_id="ai_semiconductors",
            agent_id=a2.id,
            agent_name=a2.name,
            status="failed",
            error="429",
            created_at=(base_time + timedelta(minutes=3)).isoformat(),
        )
        # Completed run & other user's failed run must be ignored
        await _insert_run(
            engine,
            run_id="done-run",
            ticker="MSFT",
            sector_id="general",
            agent_id=a1.id,
            status="completed",
        )
        await _insert_run(
            engine,
            run_id="other-user-fail",
            ticker="TSLA",
            sector_id="general",
            agent_id=a1.id,
            status="failed",
            user_email=OTHER_USER,
        )

        with (
            patch(
                "app.api.routes.pipeline._ensure_llm_ready",
                new_callable=AsyncMock,
            ) as llm_mock,
            patch(
                "app.api.routes.pipeline.runner.launch_run",
                new_callable=AsyncMock,
            ) as launch_mock,
        ):
            resp = api_client.post("/api/v1/pipeline/runs/retry-failed", json={})

        assert resp.status_code == 202
        body = resp.json()
        assert body["retried_count"] == 2
        assert body["skipped_count"] == 1
        assert len(body["runs"]) == 2
        assert {(r["ticker"], r["agent_id"]) for r in body["runs"]} == {
            ("NVDA", a1.id),
            ("AMD", a2.id),
        }
        llm_mock.assert_awaited_once()
        assert launch_mock.await_count == 2

        # Verify the 2 new pending rows exist in pipeline_runs
        async with engine.begin() as conn:
            new_ids = [r["run_id"] for r in body["runs"]]
            rows = (
                await conn.execute(
                    text("SELECT run_id, status FROM pipeline_runs WHERE status = 'pending'")
                )
            ).mappings().all()
        assert {r["run_id"] for r in rows} == set(new_ids)

    @pytest.mark.asyncio
    async def test_retry_failed_explicit_run_ids_dry_run_and_quota(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        async with engine.begin() as conn:
            await agent_repo.ensure_builtin_agents(conn)
            all_agents = await agent_repo.list_agents(conn, user_email=TEST_USER)
        a1 = all_agents[0]

        await _insert_run(engine, run_id="target-1", ticker="NVDA", agent_id=a1.id, status="failed")
        await _insert_run(engine, run_id="target-2", ticker="AMD", agent_id=a1.id, status="failed")

        # 1. Explicit run_ids + dry_run=True skips LLM readiness and uses launch_dry_run
        with (
            patch(
                "app.api.routes.pipeline._ensure_llm_ready",
                new_callable=AsyncMock,
            ) as llm_mock,
            patch(
                "app.api.routes.pipeline.runner.launch_dry_run",
                new_callable=AsyncMock,
            ) as dry_mock,
        ):
            resp = api_client.post(
                "/api/v1/pipeline/runs/retry-failed",
                json={"run_ids": ["target-1"], "dry_run": True},
            )

        assert resp.status_code == 202
        body = resp.json()
        assert body["retried_count"] == 1
        assert body["runs"][0]["ticker"] == "NVDA"
        llm_mock.assert_not_awaited()
        dry_mock.assert_awaited_once()

        # 2. Quota enforcement returns 429 before launching
        with (
            patch(
                "app.api.routes.pipeline._enforce_run_quota",
                new_callable=AsyncMock,
                side_effect=HTTPException(status_code=429, detail="Quota hit"),
            ),
            patch(
                "app.api.routes.pipeline.runner.launch_run",
                new_callable=AsyncMock,
            ) as launch_mock,
        ):
            over = api_client.post(
                "/api/v1/pipeline/runs/retry-failed",
                json={"run_ids": ["target-2"]},
            )
        assert over.status_code == 429
        launch_mock.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_retry_failed_and_batch_forward_byo_credentials(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        async with engine.begin() as conn:
            await agent_repo.ensure_builtin_agents(conn)
            all_agents = await agent_repo.list_agents(conn, user_email=TEST_USER)
        a1 = all_agents[0]
        await _insert_run(engine, run_id="byo-fail", ticker="NVDA", agent_id=a1.id, status="failed")

        with (
            patch(
                "app.api.routes.pipeline._ensure_llm_ready",
                new_callable=AsyncMock,
            ) as llm_mock,
            patch(
                "app.api.routes.pipeline.runner.launch_run",
                new_callable=AsyncMock,
            ) as launch_mock,
        ):
            resp = api_client.post(
                "/api/v1/pipeline/runs/retry-failed",
                json={
                    "run_ids": ["byo-fail"],
                    "api_key": "sk-byo-999",
                    "base_url": "https://byo.example/v1",
                    "model": "custom/byo-model",
                },
            )

        assert resp.status_code == 202
        llm_mock.assert_awaited_once_with(
            api_key="sk-byo-999",
            base_url="https://byo.example/v1",
            model="custom/byo-model",
        )
        assert launch_mock.await_args.kwargs["llm_api_key"] == "sk-byo-999"
        assert launch_mock.await_args.kwargs["llm_base_url"] == "https://byo.example/v1"
        assert launch_mock.await_args.kwargs["model_override"] == "custom/byo-model"

        # Batch route calls _ensure_llm_ready with BYO creds when dry_run=False, skips when dry_run=True
        with (
            patch(
                "app.api.routes.pipeline._ensure_llm_ready",
                new_callable=AsyncMock,
            ) as batch_llm,
            patch(
                "app.api.routes.pipeline._execute_batch",
                new_callable=AsyncMock,
            ),
        ):
            r_live = api_client.post(
                "/api/v1/pipeline/batches",
                json={
                    "tickers": ["NVDA"],
                    "api_key": "sk-batch-key",
                    "base_url": "https://batch.example/v1",
                    "model": "custom/batch-model",
                    "dry_run": False,
                },
            )
            assert r_live.status_code == 202
            batch_llm.assert_awaited_once_with(
                api_key="sk-batch-key",
                base_url="https://batch.example/v1",
                model="custom/batch-model",
            )

            batch_llm.reset_mock()
            r_dry = api_client.post(
                "/api/v1/pipeline/batches",
                json={"tickers": ["NVDA"], "dry_run": True},
            )
            assert r_dry.status_code == 202
            batch_llm.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_all_trigger_routes_forward_byo_credentials_to_ensure_llm_ready(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        async with engine.begin() as conn:
            await agent_repo.ensure_builtin_agents(conn)
            all_agents = await agent_repo.list_agents(conn, user_email=TEST_USER)
        a1 = all_agents[0]

        byo = {
            "api_key": "sk-route-byo",
            "base_url": "https://route-byo.example/v1",
            "model": "custom/route-model",
        }
        expected_kwargs = {
            "api_key": "sk-route-byo",
            "base_url": "https://route-byo.example/v1",
            "model": "custom/route-model",
        }

        with (
            patch(
                "app.api.routes.pipeline._ensure_llm_ready",
                new_callable=AsyncMock,
            ) as llm_mock,
            patch(
                "app.api.routes.pipeline.runner.launch_run",
                new_callable=AsyncMock,
            ),
        ):
            r_single = api_client.post(
                "/api/v1/pipeline/runs",
                json={"ticker": "NVDA", "sector_id": "ai_semiconductors", **byo},
            )
            assert r_single.status_code == 202
            assert llm_mock.await_args.kwargs == expected_kwargs

            llm_mock.reset_mock()
            r_fanout = api_client.post(
                "/api/v1/pipeline/runs/fanout",
                json={"ticker": "NVDA", "agent_ids": [a1.id], **byo},
            )
            assert r_fanout.status_code == 202
            assert llm_mock.await_args.kwargs == expected_kwargs

            llm_mock.reset_mock()
            r_sec_fanout = api_client.post(
                "/api/v1/pipeline/runs/sector-fanout",
                json={
                    "sector_id": "ai_semiconductors",
                    "tickers": ["NVDA"],
                    "agent_ids": [a1.id],
                    **byo,
                },
            )
            assert r_sec_fanout.status_code == 202
            assert llm_mock.await_args.kwargs == expected_kwargs

            llm_mock.reset_mock()
            r_synth = api_client.post(
                "/api/v1/pipeline/runs/sector-synthesis",
                json={"sector_id": "ai_semiconductors", **byo},
            )
            assert r_synth.status_code == 202
            assert llm_mock.await_args.kwargs == expected_kwargs

    @pytest.mark.asyncio
    async def test_retry_failed_handles_sector_synthesis_missing_agent_and_limit(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        base_time = datetime(2026, 12, 22, 9, 0, tzinfo=timezone.utc)
        # 1. Sector synthesis failed run
        await _insert_run(
            engine,
            run_id="synth-fail",
            ticker="AI & SEMICONDUCTORS",
            sector_id="ai_semiconductors",
            agent_id=None,
            agent_name="Sector Strategist",
            status="failed",
            error="timeout",
            created_at=(base_time + timedelta(minutes=3)).isoformat(),
        )
        # 2. Failed run pointing to a non-existent/deleted agent -> skipped cleanly
        await _insert_run(
            engine,
            run_id="orphan-agent-fail",
            ticker="AAPL",
            sector_id="general",
            agent_id=99999,
            agent_name="Deleted Custom Analyst",
            status="failed",
            error="timeout",
            created_at=(base_time + timedelta(minutes=2)).isoformat(),
        )
        # 3. Extra older failed run to verify limit=2
        await _insert_run(
            engine,
            run_id="older-fail",
            ticker="NVDA",
            sector_id="ai_semiconductors",
            agent_id=1,
            status="failed",
            error="timeout",
            created_at=(base_time + timedelta(minutes=1)).isoformat(),
        )

        with (
            patch(
                "app.api.routes.pipeline._ensure_llm_ready",
                new_callable=AsyncMock,
            ),
            patch(
                "app.api.routes.pipeline.runner.launch_run",
                new_callable=AsyncMock,
            ) as launch_mock,
        ):
            resp = api_client.post(
                "/api/v1/pipeline/runs/retry-failed",
                json={"limit": 2},
            )

        assert resp.status_code == 202
        body = resp.json()
        assert body["retried_count"] == 1
        assert body["skipped_count"] == 1
        assert body["runs"][0]["previous_run_id"] == "synth-fail"
        assert body["runs"][0]["agent_name"] == "Sector Strategist"
        assert launch_mock.await_args.kwargs["synthesis"] is True


# ══════════════════════════════════════════════════════════════════
# 7. Cycle 204A — openai.Timeout / httpx2 compatibility & lock-free accuracy_resolver
# ══════════════════════════════════════════════════════════════════


class TestCycle204AOpenAITimeoutAndLockFreeResolver:
    @pytest.fixture(autouse=True)
    def _clear_cache(self) -> None:
        clear_llm_health_cache()
        yield
        clear_llm_health_cache()

    def test_health_probe_timeout_returns_openai_timeout_accepted_by_real_client(
        self,
    ) -> None:
        """_health_probe_timeout returns openai.Timeout accepted by real OpenAI() with zero __del__ errors."""
        import gc
        import sys

        import openai

        loopback_t = llm_client._health_probe_timeout("http://127.0.0.1:11434/v1", 15.0)
        remote_t = llm_client._health_probe_timeout("https://openrouter.ai/api/v1", 15.0)

        assert isinstance(loopback_t, openai.Timeout)
        assert isinstance(remote_t, openai.Timeout)
        assert loopback_t.connect is not None and loopback_t.connect <= 0.75
        assert loopback_t.connect == pytest.approx(0.75)
        assert remote_t.connect is not None and remote_t.connect <= 3.0
        assert remote_t.connect == pytest.approx(3.0)

        unraisable: list[Any] = []
        orig_hook = sys.unraisablehook
        sys.unraisablehook = lambda args: unraisable.append(args)
        try:
            client = openai.OpenAI(
                api_key="ollama",
                base_url="http://127.0.0.1:11434/v1",
                timeout=loopback_t,
                max_retries=0,
            )
            client.close()
            del client
            gc.collect()
        finally:
            sys.unraisablehook = orig_hook

        assert unraisable == [], f"Unexpected __del__ unraisable errors: {unraisable}"

    def test_real_openai_against_closed_local_port_fails_fast_as_provider_offline(
        self,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        """Real openai.OpenAI probing a bound-and-closed local port fails <1.5s as provider_offline and closes client."""
        import gc
        import socket
        import sys
        import time

        from openai import OpenAI as RealOpenAI

        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.bind(("127.0.0.1", 0))
        closed_port = sock.getsockname()[1]
        sock.close()

        monkeypatch.setattr(llm_client, "OpenAI", RealOpenAI)
        monkeypatch.setattr(llm_client, "LLM_PROVIDER", "ollama")
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "ollama")
        monkeypatch.setattr(llm_client, "LLM_BASE_URL", f"http://127.0.0.1:{closed_port}/v1")
        monkeypatch.setattr(llm_client, "FAST_MODEL", "qwen3.5:9b")

        close_calls = 0
        orig_close = RealOpenAI.close

        def _spy_close(self: RealOpenAI) -> None:
            nonlocal close_calls
            close_calls += 1
            orig_close(self)

        monkeypatch.setattr(RealOpenAI, "close", _spy_close)

        unraisable: list[Any] = []
        orig_hook = sys.unraisablehook
        sys.unraisablehook = lambda args: unraisable.append(args)
        try:
            started = time.monotonic()
            with pytest.raises(LLMHealthCheckError) as exc_info:
                check_llm_health(timeout=8, force=True)
            elapsed = time.monotonic() - started
            gc.collect()
        finally:
            sys.unraisablehook = orig_hook

        assert elapsed < 1.5
        assert close_calls == 1
        assert unraisable == [], f"Unexpected __del__ unraisable errors: {unraisable}"
        assert classify_llm_error(exc_info.value) == {
            "category": "provider_offline",
            "label": "Engine offline",
            "hint": "Start Ollama or switch provider in Settings.",
        }

    def test_httpx2_httpcore2_connect_errors_vs_read_timeout_and_type_error(
        self,
    ) -> None:
        """httpx2/httpcore2 connect failures -> provider_offline; ReadTimeout -> timeout; TypeError != timeout."""
        import httpcore2
        import httpx2
        from openai import APIConnectionError, APITimeoutError

        loopback_req = httpx2.Request("POST", "http://127.0.0.1:11434/v1/chat/completions")

        # ConnectTimeout on loopback (httpx2 + httpcore2 + wrapped APITimeoutError) -> provider_offline
        h2_ct = httpx2.ConnectTimeout("timed out", request=loopback_req)
        hc2_ct = httpcore2.ConnectTimeout("timed out")
        wrapped_ct = APITimeoutError(request=loopback_req)
        wrapped_ct.__cause__ = h2_ct

        for exc, is_lb in (
            (h2_ct, False),
            (hc2_ct, True),
            (wrapped_ct, False),
        ):
            assert llm_client._is_connect_timeout_error(exc) is True
            assert classify_llm_error(exc, is_loopback=is_lb) == {
                "category": "provider_offline",
                "label": "Engine offline",
                "hint": "Start Ollama or switch provider in Settings.",
            }

        # ConnectError (including Windows [WinError 10061]) -> provider_offline
        h2_ce = httpx2.ConnectError(
            "[WinError 10061] No connection could be made because the target machine actively refused it",
            request=loopback_req,
        )
        hc2_ce = httpcore2.ConnectError("All connection attempts failed")
        wrapped_ce = APIConnectionError(request=loopback_req)
        wrapped_ce.__cause__ = h2_ce

        for exc in (h2_ce, hc2_ce, wrapped_ce):
            assert llm_client._is_connect_error(exc) is True
            assert classify_llm_error(exc) == {
                "category": "provider_offline",
                "label": "Engine offline",
                "hint": "Start Ollama or switch provider in Settings.",
            }

        # ReadTimeout (httpx2 & httpcore2) -> timeout (even on loopback)
        h2_rt = httpx2.ReadTimeout("timed out reading response", request=loopback_req)
        hc2_rt = httpcore2.ReadTimeout("timed out")
        for exc in (h2_rt, hc2_rt):
            assert llm_client._is_connect_timeout_error(exc) is False
            assert classify_llm_error(exc, is_loopback=True) == {
                "category": "timeout",
                "label": "Model timeout",
                "hint": "Retry or choose a faster model.",
            }

        # TypeError / "Invalid type for timeout" must NEVER be misclassified as network timeout
        for bad_err in (
            TypeError("Invalid type for timeout"),
            TypeError("Invalid timeout: expected a number, `None`, a tuple or `httpx2.Timeout`"),
            "TypeError: Invalid type for timeout",
            "Invalid type for timeout",
        ):
            info = classify_llm_error(bad_err, is_loopback=True)
            assert info["category"] == "other"
            assert info["category"] != "timeout"

    @patch("agents.llm_client.OpenAI")
    def test_check_llm_health_closes_client_on_success_and_failure(
        self,
        mock_openai_cls: MagicMock,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        """Transient OpenAI client created by check_llm_health is always closed in finally."""
        monkeypatch.setattr(llm_client, "LLM_PROVIDER", "ollama")
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "ollama")
        monkeypatch.setattr(llm_client, "LLM_BASE_URL", "http://127.0.0.1:11434/v1")
        monkeypatch.setattr(llm_client, "FAST_MODEL", "qwen3.5:9b")

        # 1. Success path
        ok_client = MagicMock()
        ok_client.chat.completions.create.return_value = _mock_chat_response("OK")
        mock_openai_cls.return_value = ok_client
        assert check_llm_health(timeout=5, force=True) is True
        ok_client.close.assert_called_once()

        # 2. Failure path (connection error)
        err_client = MagicMock()
        err_client.chat.completions.create.side_effect = ConnectionRefusedError("refused")
        mock_openai_cls.return_value = err_client
        with pytest.raises(LLMHealthCheckError):
            check_llm_health(timeout=5, force=True)
        err_client.close.assert_called_once()

        # 3. Failure path (empty content)
        empty_client = MagicMock()
        empty_client.chat.completions.create.return_value = _mock_chat_response("")
        mock_openai_cls.return_value = empty_client
        with pytest.raises(LLMHealthCheckError, match="empty response"):
            check_llm_health(timeout=5, force=True)
        empty_client.close.assert_called_once()

    @pytest.mark.asyncio
    async def test_refresh_chief_lessons_commits_transaction_before_llm_no_sqlite_lock(
        self,
        tmp_path: Any,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        """refresh_chief_lessons commits open transactions before invoking LLM so SQLite stays unlocked."""
        import sqlite3
        from sqlalchemy.ext.asyncio import create_async_engine

        from app.db.repositories import chief_strategist_memory as memory_repo
        from app.services import accuracy_resolver
        from tests.conftest import _DDL

        db_file = tmp_path / "lock_free_resolver.db"
        file_engine = create_async_engine(
            f"sqlite+aiosqlite:///{db_file}",
            connect_args={"timeout": 0.2},
        )
        try:
            async with file_engine.begin() as conn:
                for ddl in _DDL:
                    await conn.execute(text(ddl))
                now_iso = datetime.now(timezone.utc).isoformat()
                for idx, (ticker, action, correct) in enumerate(
                    [("NVDA", "BUY", 1), ("AMD", "BUY", 1), ("MSFT", "SELL", 0), ("AAPL", "BUY", 1)],
                    start=1,
                ):
                    await conn.execute(
                        text(
                            """
                            INSERT INTO chief_verdicts
                                (ticker, user_email, action, conviction, deciding_reason,
                                 price_at_verdict, price_1w_later, actual_change_1w,
                                 verdict_correct, resolution_status, created_at)
                            VALUES
                                (:ticker, :email, :action, 4, :reason,
                                 100.0, :later, :chg, :correct, 'resolved', :created_at)
                            """
                        ),
                        {
                            "ticker": ticker,
                            "email": TEST_USER,
                            "action": action,
                            "reason": f"thesis {idx}",
                            "later": 105.0 if correct else 95.0,
                            "chg": 5.0 if correct else -5.0,
                            "correct": correct,
                            "created_at": now_iso,
                        },
                    )

            llm_observed: dict[str, Any] = {}

            async with file_engine.begin() as db:
                # Open an active SQLite write transaction (like resolve_chief_verdicts does)
                await db.execute(
                    text("UPDATE chief_verdicts SET deciding_reason = 'updated before llm' WHERE ticker = 'NVDA'")
                )
                assert db.in_transaction() is True

                def fake_call_llm_fast(*_args: Any, **_kwargs: Any) -> str:
                    llm_observed["in_tx_during_llm"] = db.in_transaction()
                    # A separate writer connection must succeed immediately (zero database is locked!)
                    raw = sqlite3.connect(str(db_file), timeout=0.2)
                    try:
                        raw.execute(
                            """
                            INSERT INTO user_details (email, role, status, created_at)
                            VALUES (?, 'user', 'active', ?)
                            """,
                            (TEST_USER, datetime.now(timezone.utc).isoformat()),
                        )
                        raw.commit()
                        llm_observed["concurrent_write_ok"] = True
                    finally:
                        raw.close()
                    return "- Keep conviction disciplined across choppy tape."

                monkeypatch.setattr(accuracy_resolver, "call_llm_fast", fake_call_llm_fast)

                notes = await accuracy_resolver.refresh_chief_lessons(db, TEST_USER)

            assert llm_observed == {
                "in_tx_during_llm": False,
                "concurrent_write_ok": True,
            }
            assert notes is not None
            assert "Measured track record:" in notes
            assert "Keep conviction disciplined" in notes

            # Verify both the pre-LLM write and persisted lessons survived cleanly
            async with file_engine.begin() as verify_conn:
                saved_lessons = await memory_repo.get_lessons(verify_conn, TEST_USER)
                assert "Keep conviction disciplined" in saved_lessons
                user_count = (
                    await verify_conn.execute(
                        text("SELECT COUNT(*) FROM user_details WHERE email = :email"),
                        {"email": TEST_USER},
                    )
                ).scalar_one()
                assert user_count == 1
        finally:
            await file_engine.dispose()

    @pytest.mark.asyncio
    async def test_refresh_chief_lessons_skips_llm_when_offline_and_persists_deterministic_notes(
        self,
        engine: AsyncEngine,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        """When check_llm_health reports engine offline, refresh_chief_lessons skips call_llm_fast and persists measured notes."""
        from app.db.repositories import chief_strategist_memory as memory_repo
        from app.services import accuracy_resolver

        async with engine.begin() as conn:
            now_iso = datetime.now(timezone.utc).isoformat()
            for idx, (ticker, action, correct) in enumerate(
                [("NVDA", "BUY", 1), ("AMD", "BUY", 1), ("AVGO", "BUY", 1), ("INTC", "SELL", 0)],
                start=1,
            ):
                await conn.execute(
                    text(
                        """
                        INSERT INTO chief_verdicts
                            (ticker, user_email, action, conviction, deciding_reason,
                             price_at_verdict, price_1w_later, actual_change_1w,
                             verdict_correct, resolution_status, created_at)
                        VALUES
                            (:ticker, :email, :action, 4, :reason,
                             100.0, :later, :chg, :correct, 'resolved', :created_at)
                        """
                    ),
                    {
                        "ticker": ticker,
                        "email": TEST_USER,
                        "action": action,
                        "reason": f"thesis {idx}",
                        "later": 106.0 if correct else 94.0,
                        "chg": 6.0 if correct else -6.0,
                        "correct": correct,
                        "created_at": now_iso,
                    },
                )

        health_timeouts: list[Any] = []

        def offline_health(timeout: int | float = 15, **_kwargs: Any) -> bool:
            health_timeouts.append(timeout)
            raise LLMHealthCheckError(
                "Cannot connect to local engine at http://127.0.0.1:11434/v1.\n"
                "  Hint: Start Ollama or switch provider in Settings."
            )

        llm_mock = MagicMock(
            side_effect=AssertionError("call_llm_fast must not be called when engine is offline")
        )
        monkeypatch.setattr(accuracy_resolver, "check_llm_health", offline_health)
        monkeypatch.setattr(accuracy_resolver, "call_llm_fast", llm_mock)

        async with engine.begin() as db:
            notes = await accuracy_resolver.refresh_chief_lessons(db, TEST_USER)

        assert health_timeouts == [3]
        llm_mock.assert_not_called()
        assert notes is not None
        assert "Measured track record: 75% hit rate over 4 resolved house calls" in notes

        async with engine.begin() as verify_conn:
            saved = await memory_repo.get_lessons(verify_conn, TEST_USER)
        assert "Measured track record: 75% hit rate over 4 resolved house calls" in saved


# ══════════════════════════════════════════════════════════════════
# 8. Cycle 221C — Pipeline failure transparency, 5s health timeout &
#    fail-fast 503 retry preflight (zero orphan pending rows)
# ══════════════════════════════════════════════════════════════════


class TestCycle221CPipelineReliabilityAndTransparency:
    @pytest.mark.asyncio
    async def test_trust_recent_failed_tickers_recency_dedup_cap_and_last_failure_at(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        """GET /pipeline/trust returns up to 5 deduplicated uppercase failed tickers in recency order + newest ISO last_failure_at."""
        base_time = datetime(2026, 12, 24, 9, 0, tzinfo=timezone.utc)
        # 8 failed runs across 6 distinct tickers with duplicates, mixed case, and spaces
        # Oldest -> Newest order:
        specs = [
            ("f-1", "avgo", 0),
            ("f-2", "tsla", 1),
            ("f-3", "aapl", 2),
            ("f-4", "msft", 3),
            ("f-5", "0700.hk", 4),
            ("f-6", "nvda", 5),
            ("f-7", "  0700.HK ", 6),  # duplicate of 0700.HK -> promoted to index 1
            ("f-8", " amd ", 7),       # newest -> index 0 & last_failure_at
        ]
        for rid, ticker, offset_min in specs:
            await _insert_run(
                engine,
                run_id=rid,
                ticker=ticker,
                status="failed",
                error="Connection refused to ollama",
                created_at=(base_time + timedelta(minutes=offset_min)).isoformat(),
            )
        # Newer completed run must NOT affect recent_failed_tickers or last_failure_at
        await _insert_run(
            engine,
            run_id="ok-newest",
            ticker="META",
            status="completed",
            created_at=(base_time + timedelta(minutes=20)).isoformat(),
        )

        resp = api_client.get("/api/v1/pipeline/trust")
        assert resp.status_code == 200
        body = resp.json()

        assert body["recent_failed_tickers"] == ["AMD", "0700.HK", "NVDA", "MSFT", "AAPL"]
        assert len(body["recent_failed_tickers"]) == 5
        assert "TSLA" not in body["recent_failed_tickers"]
        assert "AVGO" not in body["recent_failed_tickers"]
        assert "META" not in body["recent_failed_tickers"]

        expected_last_ts = (base_time + timedelta(minutes=7)).isoformat()
        assert body["last_failure_at"] == expected_last_ts
        parsed = datetime.fromisoformat(body["last_failure_at"])
        assert parsed == base_time + timedelta(minutes=7)

    @pytest.mark.asyncio
    async def test_trust_recent_failed_tickers_and_last_failure_at_respect_market_and_empty_scope(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        """recent_failed_tickers & last_failure_at honor ?market=hk vs ?market=us, user scope, and empty [] / None."""
        # 1. Clean DB -> empty list & None timestamp
        empty = api_client.get("/api/v1/pipeline/trust").json()
        assert empty["failed_runs"] == 0
        assert empty["recent_failed_tickers"] == []
        assert empty["last_failure_at"] is None

        base_time = datetime(2026, 12, 24, 14, 0, tzinfo=timezone.utc)
        us_ts = (base_time + timedelta(minutes=2)).isoformat()
        hk_old_ts = (base_time + timedelta(minutes=3)).isoformat()
        hk_new_ts = (base_time + timedelta(minutes=5)).isoformat()
        other_ts = (base_time + timedelta(minutes=9)).isoformat()

        await _insert_run(engine, run_id="us-f1", ticker="nvda", status="failed", error="429", created_at=us_ts)
        await _insert_run(engine, run_id="hk-f1", ticker="9988.hk", status="failed", error="timeout", created_at=hk_old_ts)
        await _insert_run(engine, run_id="hk-f2", ticker="0700.hk", status="failed", error="timeout", created_at=hk_new_ts)
        # Other user's newer failure must be excluded across all scopes
        await _insert_run(
            engine,
            run_id="other-f1",
            ticker="1299.HK",
            status="failed",
            error="timeout",
            user_email=OTHER_USER,
            created_at=other_ts,
        )

        hk_body = api_client.get("/api/v1/pipeline/trust?market=hk").json()
        assert hk_body["recent_failed_tickers"] == ["0700.HK", "9988.HK"]
        assert hk_body["last_failure_at"] == hk_new_ts

        us_body = api_client.get("/api/v1/pipeline/trust?market=us").json()
        assert us_body["recent_failed_tickers"] == ["NVDA"]
        assert us_body["last_failure_at"] == us_ts

    def test_health_uses_5s_timeout_and_returns_structured_offline_category_and_hint(
        self, api_client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """GET /pipeline/health passes timeout=5 and surfaces structured provider_offline category + hint."""
        captured: list[dict[str, Any]] = []

        def offline_health(timeout: int = 15, *, force: bool = False) -> bool:
            captured.append({"timeout": timeout, "force": force})
            root = ConnectionRefusedError("[WinError 10061] No connection could be made")
            err = LLMHealthCheckError("Cannot connect to local engine at http://127.0.0.1:11434/v1")
            err.__cause__ = root
            raise err

        monkeypatch.setattr(llm_client, "check_llm_health", offline_health)

        resp = api_client.get("/api/v1/pipeline/health?force=true")
        assert resp.status_code == 200
        body = resp.json()

        assert captured == [{"timeout": 5, "force": True}]
        assert body["ok"] is False
        assert body["category"] == "provider_offline"
        assert body["label"] == "Engine offline"
        assert body["hint"] == "Start Ollama or switch provider in Settings."
        assert isinstance(body["latency_ms"], int) and body["latency_ms"] >= 0

    @pytest.mark.asyncio
    async def test_retry_failed_503_offline_preflight_inserts_zero_orphan_pending_rows(
        self, engine: AsyncEngine, api_client: TestClient, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """POST /pipeline/runs/retry-failed fails fast with 503 classified hint and zero orphan pending rows."""
        async with engine.begin() as conn:
            await agent_repo.ensure_builtin_agents(conn)
            all_agents = await agent_repo.list_agents(conn, user_email=TEST_USER)
        a1 = all_agents[0]

        await _insert_run(
            engine,
            run_id="offline-fail-us",
            ticker="NVDA",
            sector_id="ai_semiconductors",
            agent_id=a1.id,
            agent_name=a1.name,
            status="failed",
            error="timeout",
        )
        await _insert_run(
            engine,
            run_id="offline-fail-hk",
            ticker="0700.HK",
            sector_id="hk_tech",
            agent_id=a1.id,
            agent_name=a1.name,
            status="failed",
            error="timeout",
        )

        def offline_probe(**_kwargs: Any) -> bool:
            root = ConnectionRefusedError("[WinError 10061] Connection refused")
            err = LLMHealthCheckError("Cannot reach LLM endpoint")
            err.__cause__ = root
            raise err

        monkeypatch.setattr(llm_client, "check_llm_health", offline_probe)

        with patch(
            "app.api.routes.pipeline.runner.launch_run",
            new_callable=AsyncMock,
        ) as launch_mock:
            resp = api_client.post("/api/v1/pipeline/runs/retry-failed", json={})

        assert resp.status_code == 503
        detail = resp.json()["detail"]
        assert "not reachable right now" in detail.lower()
        assert "Start Ollama or switch provider in Settings." in detail
        assert "WinError" not in detail
        launch_mock.assert_not_awaited()

        # Verify ZERO orphan pending rows were inserted into pipeline_runs
        async with engine.begin() as conn:
            pending_cnt = int(
                (
                    await conn.execute(
                        text("SELECT COUNT(*) FROM pipeline_runs WHERE status = 'pending'")
                    )
                ).scalar_one()
            )
            total_cnt = int(
                (
                    await conn.execute(text("SELECT COUNT(*) FROM pipeline_runs"))
                ).scalar_one()
            )
        assert pending_cnt == 0
        assert total_cnt == 2

    @pytest.mark.asyncio
    async def test_retry_failed_forwards_byo_credentials_to_preflight_and_launches_deduped_runs(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        """POST /pipeline/runs/retry-failed forwards BYO creds to _ensure_llm_ready and launches deduped replacement runs."""
        async with engine.begin() as conn:
            await agent_repo.ensure_builtin_agents(conn)
            all_agents = await agent_repo.list_agents(conn, user_email=TEST_USER)
        a1 = all_agents[0]
        base_time = datetime(2026, 12, 25, 8, 0, tzinfo=timezone.utc)

        # Two duplicate failed runs for 0700.HK + one distinct failed run for NVDA -> 2 unique, 1 skipped
        await _insert_run(
            engine,
            run_id="byo-hk-old",
            ticker="0700.HK",
            sector_id="hk_tech",
            agent_id=a1.id,
            agent_name=a1.name,
            status="failed",
            error="401 Unauthorized",
            created_at=base_time.isoformat(),
        )
        await _insert_run(
            engine,
            run_id="byo-hk-new",
            ticker=" 0700.hk ",
            sector_id="hk_tech",
            agent_id=a1.id,
            agent_name=a1.name,
            status="failed",
            error="401 Unauthorized",
            created_at=(base_time + timedelta(minutes=2)).isoformat(),
        )
        await _insert_run(
            engine,
            run_id="byo-us-new",
            ticker="NVDA",
            sector_id="ai_semiconductors",
            agent_id=a1.id,
            agent_name=a1.name,
            status="failed",
            error="401 Unauthorized",
            created_at=(base_time + timedelta(minutes=4)).isoformat(),
        )

        with (
            patch(
                "app.api.routes.pipeline._ensure_llm_ready",
                new_callable=AsyncMock,
            ) as ready_mock,
            patch(
                "app.api.routes.pipeline.runner.launch_run",
                new_callable=AsyncMock,
            ) as launch_mock,
        ):
            resp = api_client.post(
                "/api/v1/pipeline/runs/retry-failed",
                json={
                    "api_key": "sk-byo-221c",
                    "base_url": "https://byo-221c.example/v1",
                    "model": "custom/byo-221c-fast",
                },
            )

        assert resp.status_code == 202
        body = resp.json()
        assert body["retried_count"] == 2
        assert body["skipped_count"] == 1
        assert {r["ticker"] for r in body["runs"]} == {"0700.HK", "NVDA"}

        ready_mock.assert_awaited_once_with(
            api_key="sk-byo-221c",
            base_url="https://byo-221c.example/v1",
            model="custom/byo-221c-fast",
        )
        assert launch_mock.await_count == 2
        for call in launch_mock.await_args_list:
            assert call.kwargs["llm_api_key"] == "sk-byo-221c"
            assert call.kwargs["llm_base_url"] == "https://byo-221c.example/v1"
            assert call.kwargs["llm_model"] == "custom/byo-221c-fast"
            assert call.kwargs["model_override"] == "custom/byo-221c-fast"

        async with engine.begin() as conn:
            pending_rows = (
                await conn.execute(
                    text("SELECT run_id, ticker FROM pipeline_runs WHERE status = 'pending'")
                )
            ).mappings().all()
        assert {r["run_id"] for r in pending_rows} == {r["run_id"] for r in body["runs"]}
        assert {r["ticker"] for r in pending_rows} == {"0700.HK", "NVDA"}


# ══════════════════════════════════════════════════════════════════
# 9. Cycle 222C — Batch reliability_pct, top_failure diagnosis & 5s
#    fail-fast preflight across pipeline launch/retry routes
# ══════════════════════════════════════════════════════════════════


class TestCycle222CBatchReliabilityAndFastPreflight:
    @pytest.mark.asyncio
    async def test_ensure_llm_ready_passes_5s_timeout_across_launch_and_retry_preflight(
        self,
        engine: AsyncEngine,
        api_client: TestClient,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        """_ensure_llm_ready passes timeout=5 across launch and retry endpoints."""
        async with engine.begin() as conn:
            await agent_repo.ensure_builtin_agents(conn)
            all_agents = await agent_repo.list_agents(conn, user_email=TEST_USER)
            a1 = all_agents[0]
            seeded_batch = await batch_svc.create_batch(
                conn,
                user_email=TEST_USER,
                tickers=["NVDA", "0700.HK"],
                agent_ids=[a1.id],
                skip_hours=0,
            )
            await batch_svc.mark_item(
                conn,
                seeded_batch["id"],
                "0700.HK",
                status="failed",
                error="Request timed out",
            )
            await batch_svc.refresh_counts(conn, seeded_batch["id"], status="completed")

        await _insert_run(
            engine,
            run_id="c222-failed-run",
            ticker="NVDA",
            sector_id="ai_semiconductors",
            agent_id=a1.id,
            agent_name=a1.name,
            status="failed",
            error="Request timed out",
        )

        observed_timeouts: list[int] = []

        def spy_health(
            timeout: int = 15,
            *,
            api_key: str = "",
            base_url: str = "",
            model: str = "",
            force: bool = False,
        ) -> bool:
            del api_key, base_url, model, force
            observed_timeouts.append(timeout)
            return True

        monkeypatch.setattr(llm_client, "check_llm_health", spy_health)

        # Direct call
        await pipeline_routes._ensure_llm_ready()
        assert observed_timeouts == [5]

        # Launch & retry HTTP routes all pass timeout=5 to check_llm_health
        with (
            patch(
                "app.api.routes.pipeline.runner.launch_run",
                new_callable=AsyncMock,
            ),
            patch(
                "app.api.routes.pipeline._execute_batch",
                new_callable=AsyncMock,
            ),
        ):
            r1 = api_client.post(
                "/api/v1/pipeline/runs",
                json={"ticker": "NVDA", "sector_id": "ai_semiconductors"},
            )
            assert r1.status_code == 202

            r2 = api_client.post(
                "/api/v1/pipeline/runs/fanout",
                json={"ticker": "NVDA", "agent_ids": [a1.id]},
            )
            assert r2.status_code == 202

            r3 = api_client.post(
                "/api/v1/pipeline/batches",
                json={"tickers": ["NVDA"], "agent_ids": [a1.id], "skip_if_recent_hours": 0},
            )
            assert r3.status_code == 202

            r4 = api_client.post(
                "/api/v1/pipeline/runs/retry-failed",
                json={"run_ids": ["c222-failed-run"]},
            )
            assert r4.status_code == 202

            r5 = api_client.post(
                f"/api/v1/pipeline/batches/{seeded_batch['id']}/retry",
                json={"dry_run": False},
            )
            assert r5.status_code == 200

        assert observed_timeouts == [5, 5, 5, 5, 5, 5]

    @pytest.mark.asyncio
    async def test_get_batch_returns_reliability_pct_for_partial_full_and_running_batches(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        """GET /pipeline/batches/{id} returns 66.7 for 2/3, 100.0 for all completed, None when 0 terminal."""
        async with engine.begin() as conn:
            partial = await batch_svc.create_batch(
                conn,
                user_email=TEST_USER,
                tickers=["NVDA", "0700.HK", "AMD"],
                agent_ids=[1],
                skip_hours=0,
            )
            await batch_svc.mark_item(conn, partial["id"], "NVDA", status="completed")
            await batch_svc.mark_item(conn, partial["id"], "0700.HK", status="completed")
            await batch_svc.mark_item(
                conn, partial["id"], "AMD", status="failed", error="Read timeout"
            )
            await batch_svc.refresh_counts(conn, partial["id"], status="completed")

            full = await batch_svc.create_batch(
                conn,
                user_email=TEST_USER,
                tickers=["NVDA", "MSFT", "0700.HK"],
                agent_ids=[1],
                skip_hours=0,
            )
            for sym in ("NVDA", "MSFT", "0700.HK"):
                await batch_svc.mark_item(conn, full["id"], sym, status="completed")
            await batch_svc.refresh_counts(conn, full["id"], status="completed")

            running = await batch_svc.create_batch(
                conn,
                user_email=TEST_USER,
                tickers=["NVDA", "0700.HK"],
                agent_ids=[1],
                skip_hours=0,
            )
            await batch_svc.mark_item(conn, running["id"], "NVDA", status="running")
            await batch_svc.refresh_counts(conn, running["id"], status="running")

        r_partial = api_client.get(f"/api/v1/pipeline/batches/{partial['id']}")
        assert r_partial.status_code == 200
        assert r_partial.json()["reliability_pct"] == 66.7

        r_full = api_client.get(f"/api/v1/pipeline/batches/{full['id']}")
        assert r_full.status_code == 200
        assert r_full.json()["reliability_pct"] == 100.0

        r_running = api_client.get(f"/api/v1/pipeline/batches/{running['id']}")
        assert r_running.status_code == 200
        assert r_running.json()["reliability_pct"] is None

    @pytest.mark.asyncio
    async def test_get_batch_classifies_top_failure_label_and_hint_by_highest_frequency(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        """GET /pipeline/batches/{id} picks the highest-frequency classified error across failed items."""
        async with engine.begin() as conn:
            rate_batch = await batch_svc.create_batch(
                conn,
                user_email=TEST_USER,
                tickers=["NVDA", "0700.HK", "AMD", "MSFT"],
                agent_ids=[1],
                skip_hours=0,
            )
            await batch_svc.mark_item(conn, rate_batch["id"], "NVDA", status="completed")
            await batch_svc.mark_item(
                conn,
                rate_batch["id"],
                "0700.HK",
                status="failed",
                error="Error code: 429 - Rate limit exceeded",
            )
            await batch_svc.mark_item(
                conn,
                rate_batch["id"],
                "AMD",
                status="failed",
                error="Monthly quota reached for provider",
            )
            await batch_svc.mark_item(
                conn,
                rate_batch["id"],
                "MSFT",
                status="failed",
                error="APITimeoutError: Read timeout after 90s",
            )
            await batch_svc.refresh_counts(conn, rate_batch["id"], status="completed")

            offline_batch = await batch_svc.create_batch(
                conn,
                user_email=TEST_USER,
                tickers=["AAPL", "TSM", "9988.HK"],
                agent_ids=[1],
                skip_hours=0,
            )
            await batch_svc.mark_item(
                conn,
                offline_batch["id"],
                "AAPL",
                status="failed",
                error="[WinError 10061] Connection refused to http://127.0.0.1:11434/v1",
            )
            await batch_svc.mark_item(
                conn,
                offline_batch["id"],
                "TSM",
                status="failed",
                error="httpx.ConnectError: All connection attempts failed",
            )
            await batch_svc.mark_item(
                conn,
                offline_batch["id"],
                "9988.HK",
                status="failed",
                error="Error code: 401 - Invalid API key",
            )
            await batch_svc.refresh_counts(conn, offline_batch["id"], status="completed")

        b1 = api_client.get(f"/api/v1/pipeline/batches/{rate_batch['id']}").json()
        assert b1["reliability_pct"] == 25.0
        assert b1["top_failure_label"] == "Rate limit / quota"
        assert b1["top_failure_hint"] == "Wait 30s or switch to a free/local model."

        b2 = api_client.get(f"/api/v1/pipeline/batches/{offline_batch['id']}").json()
        assert b2["reliability_pct"] == 0.0
        assert b2["top_failure_label"] == "Engine offline"
        assert b2["top_failure_hint"] == "Start Ollama or switch provider in Settings."

    @pytest.mark.asyncio
    async def test_get_batch_returns_none_top_failure_fields_when_zero_failed_items(
        self, engine: AsyncEngine, api_client: TestClient
    ) -> None:
        """GET /pipeline/batches/{id} returns top_failure_label=None and top_failure_hint=None at 0 failures."""
        async with engine.begin() as conn:
            clean_batch = await batch_svc.create_batch(
                conn,
                user_email=TEST_USER,
                tickers=["NVDA", "0700.HK", "MSFT"],
                agent_ids=[1],
                skip_hours=0,
            )
            await batch_svc.mark_item(conn, clean_batch["id"], "NVDA", status="completed")
            await batch_svc.mark_item(conn, clean_batch["id"], "0700.HK", status="completed")
            await batch_svc.mark_item(
                conn,
                clean_batch["id"],
                "MSFT",
                status="skipped",
                error="Scanned in the last 12 hours",
            )
            await batch_svc.refresh_counts(conn, clean_batch["id"], status="completed")

        resp = api_client.get(f"/api/v1/pipeline/batches/{clean_batch['id']}")
        assert resp.status_code == 200
        body = resp.json()
        assert body["failed_count"] == 0
        assert body["done_count"] == 2
        assert body["skipped_count"] == 1
        assert body["reliability_pct"] == 100.0
        assert body["top_failure_label"] is None
        assert body["top_failure_hint"] is None

    @pytest.mark.asyncio
    async def test_retry_batch_503_preflight_uses_5s_timeout_and_preserves_failed_items_unmutated(
        self,
        engine: AsyncEngine,
        api_client: TestClient,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        """POST /pipeline/batches/{id}/retry fails fast 503 with timeout=5 and preserves failed items/counts."""
        async with engine.begin() as conn:
            seeded = await batch_svc.create_batch(
                conn,
                user_email=TEST_USER,
                tickers=["NVDA", "0700.HK", "AMD"],
                agent_ids=[1],
                skip_hours=0,
            )
            await batch_svc.mark_item(conn, seeded["id"], "NVDA", status="completed")
            await batch_svc.mark_item(
                conn,
                seeded["id"],
                "0700.HK",
                status="failed",
                error="Connection refused to http://127.0.0.1:11434/v1",
            )
            await batch_svc.mark_item(
                conn,
                seeded["id"],
                "AMD",
                status="failed",
                error="Connection refused to http://127.0.0.1:11434/v1",
            )
            await batch_svc.refresh_counts(conn, seeded["id"], status="completed")

        observed_timeouts: list[int] = []

        def offline_probe(timeout: int = 15, **_kwargs: Any) -> bool:
            observed_timeouts.append(timeout)
            root = ConnectionRefusedError("[WinError 10061] Connection refused")
            err = LLMHealthCheckError("Cannot connect to local engine at http://127.0.0.1:11434/v1")
            err.__cause__ = root
            raise err

        monkeypatch.setattr(llm_client, "check_llm_health", offline_probe)

        with patch(
            "app.api.routes.pipeline._execute_batch",
            new_callable=AsyncMock,
        ) as exec_mock:
            retry_resp = api_client.post(
                f"/api/v1/pipeline/batches/{seeded['id']}/retry",
                json={"dry_run": False},
            )

        assert retry_resp.status_code == 503
        assert observed_timeouts == [5]
        assert "Start Ollama or switch provider in Settings." in retry_resp.json()["detail"]
        exec_mock.assert_not_awaited()

        # Existing failed items, counts, and diagnostics remain strictly unmutated
        after = api_client.get(f"/api/v1/pipeline/batches/{seeded['id']}").json()
        assert after["status"] == "completed"
        assert after["done_count"] == 1
        assert after["failed_count"] == 2
        assert after["queued_count"] == 0
        assert after["reliability_pct"] == 33.3
        assert after["top_failure_label"] == "Engine offline"
        assert after["top_failure_hint"] == "Start Ollama or switch provider in Settings."
        by_ticker = {item["ticker"]: item for item in after["items"]}
        assert by_ticker["NVDA"]["status"] == "completed"
        assert by_ticker["0700.HK"]["status"] == "failed"
        assert by_ticker["AMD"]["status"] == "failed"
        assert "11434" in (by_ticker["0700.HK"]["error"] or "")


