"""
Tests for agents/llm_client.py — with mocked OpenAI client.

No real API calls — all OpenAI interactions are mocked.
"""

import pytest
from unittest.mock import MagicMock, patch
import agents.llm_client as llm_client
from agents.llm_client import (
    call_llm,
    call_llm_fast,
    check_llm_health,
    LLMHealthCheckError,
    set_call_extra_body,
    set_spend_reporter,
)


def _mock_chat_response(content: str = "Test response"):
    """Create a mock OpenAI ChatCompletion response."""
    mock_choice = MagicMock()
    mock_choice.message.content = content
    mock_response = MagicMock()
    mock_response.choices = [mock_choice]
    mock_response.usage.prompt_tokens = 100
    mock_response.usage.completion_tokens = 50
    return mock_response


class TestCallLLM:
    @patch("agents.llm_client._get_client")
    def test_returns_response_text(self, mock_get_client):
        """call_llm should return the LLM's text response."""
        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = _mock_chat_response("Hello world")
        mock_get_client.return_value = mock_client

        result = call_llm("Test prompt", "System prompt")
        assert result == "Hello world"

    @patch("agents.llm_client._get_client")
    def test_passes_parameters(self, mock_get_client):
        """call_llm should pass temperature and max_tokens to the API."""
        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = _mock_chat_response("ok")
        mock_get_client.return_value = mock_client

        call_llm("prompt", "system", temperature=0.5, max_tokens=2048)

        call_args = mock_client.chat.completions.create.call_args
        assert call_args.kwargs.get("temperature") == 0.5 or \
               (call_args[1].get("temperature") == 0.5 if len(call_args) > 1 else True)

    @patch("agents.llm_client._get_client")
    def test_empty_response_stops_instead_of_returning_blank(self, mock_get_client, monkeypatch):
        """A blank answer is retried, then raised, so a stage cannot continue on nothing."""
        mock_choice = MagicMock()
        mock_choice.message.content = None
        mock_response = MagicMock()
        mock_response.choices = [mock_choice]
        mock_response.usage.prompt_tokens = 10
        mock_response.usage.completion_tokens = 0

        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = mock_response
        mock_get_client.return_value = mock_client
        monkeypatch.setattr(llm_client, "LLM_MAX_RETRIES", 1)
        monkeypatch.setattr(llm_client, "_retry_delay", lambda attempt, exc=None: 0)

        with pytest.raises(RuntimeError, match="empty answer"):
            call_llm("prompt", "system")
        assert mock_client.chat.completions.create.call_count == 2

    @patch("agents.llm_client._get_client")
    def test_deepseek_thinking_is_off_unless_the_caller_set_it(self, mock_get_client):
        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = _mock_chat_response("ok")
        mock_get_client.return_value = mock_client

        call_llm("prompt", "system", model="deepseek-flash")
        assert mock_client.chat.completions.create.call_args.kwargs["extra_body"] == {
            "thinking": {"type": "disabled"}
        }

        set_call_extra_body({"thinking": {"type": "enabled"}})
        try:
            call_llm("prompt", "system", model="deepseek-flash")
            assert mock_client.chat.completions.create.call_args.kwargs["extra_body"] == {
                "thinking": {"type": "enabled"}
            }
        finally:
            set_call_extra_body(None)

    @patch("agents.llm_client._get_client")
    def test_analyst_can_request_high_thinking_effort(self, mock_get_client):
        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = _mock_chat_response("thesis")
        mock_get_client.return_value = mock_client

        call_llm(
            "prompt",
            "system",
            model="deepseek-flash",
            thinking_effort="high",
            max_tokens=4096,
        )
        kwargs = mock_client.chat.completions.create.call_args.kwargs
        assert kwargs["reasoning_effort"] == "high"
        assert kwargs["extra_body"] == {"thinking": {"type": "enabled"}}
        assert kwargs["max_tokens"] >= 16000
        assert kwargs["timeout"] == llm_client.HIGH_THINKING_TIMEOUT

    @patch("agents.llm_client._get_client")
    def test_spend_reporter_sees_the_running_total(self, mock_get_client):
        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = _mock_chat_response("ok")
        mock_get_client.return_value = mock_client
        seen: list[tuple[int, int, str]] = []
        llm_client.reset_token_meter()
        set_spend_reporter(lambda prompt, completion, model: seen.append((prompt, completion, model)))
        try:
            call_llm("prompt", "system", model="deepseek-flash")
        finally:
            set_spend_reporter(None)
        assert seen == [(100, 50, "deepseek-flash")]

    def test_slot_wait_does_not_fail_the_run(self, monkeypatch):
        """Waiting for a slot is visible and does not raise after the old 90s cap."""
        seen: list[bool] = []

        class BusyThenFree:
            def __init__(self) -> None:
                self.calls = 0

            def acquire(self, timeout: float) -> bool:
                self.calls += 1
                return self.calls >= 3

            def release(self) -> None:
                pass

        monkeypatch.setattr(llm_client, "_llm_slots", BusyThenFree())
        monkeypatch.setattr(llm_client, "LLM_SLOT_WAIT_SECONDS", 0)
        llm_client.set_slot_wait_reporter(seen.append)
        try:
            with llm_client._llm_slot("deepseek-flash"):
                pass
        finally:
            llm_client.set_slot_wait_reporter(None)
        assert seen == [True, False]

    @patch("agents.llm_client._get_client")
    def test_uses_global_llm_slot(self, mock_get_client, monkeypatch):
        """call_llm should acquire and release the provider/GPU slot."""
        events: list[str] = []

        class FakeSlot:
            def acquire(self, timeout: float) -> bool:
                events.append(f"acquire:{timeout}")
                return True

            def release(self) -> None:
                events.append("release")

        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = _mock_chat_response("slot response")
        mock_get_client.return_value = mock_client
        monkeypatch.setattr(llm_client, "_llm_slots", FakeSlot())

        result = call_llm("Test prompt", "System prompt")

        assert result == "slot response"
        assert events == ["acquire:1.0", "release"]


def test_deepseek_default_concurrency_is_wide():
    from config.settings import default_llm_max_concurrency

    assert default_llm_max_concurrency("deepseek", "deepseek-flash", "deepseek-flash") == 24
    assert default_llm_max_concurrency("openrouter", "deepseek/deepseek-v4-flash", "deepseek-flash") == 24
    assert default_llm_max_concurrency("ollama", "llama", "llama") == 1
    assert default_llm_max_concurrency("openrouter", "openai/gpt-4o", "openai/gpt-4o-mini") == 3


class TestCallLLMFast:
    @patch("agents.llm_client._get_client")
    def test_uses_fast_model(self, mock_get_client):
        """call_llm_fast should call the API with FAST_MODEL."""
        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = _mock_chat_response("fast response")
        mock_get_client.return_value = mock_client

        result = call_llm_fast("quick prompt", "system")
        assert result == "fast response"

    @patch("agents.llm_client._get_client")
    def test_accepts_generation_overrides(self, mock_get_client):
        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = _mock_chat_response("judged")
        mock_get_client.return_value = mock_client

        call_llm_fast("judge prompt", "system", temperature=0.0, max_tokens=1024)

        call_args = mock_client.chat.completions.create.call_args
        assert call_args.kwargs["temperature"] == 0.0
        assert call_args.kwargs["max_tokens"] == 1024


class TestCheckLLMHealth:
    @patch("agents.llm_client.OpenAI")
    def test_healthy_llm(self, mock_openai_cls, monkeypatch):
        """Health check should pass when LLM responds."""
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "test-offline-key")
        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = _mock_chat_response("pong")
        mock_openai_cls.return_value = mock_client

        # Should not raise
        check_llm_health()

    @patch("agents.llm_client.OpenAI")
    def test_unhealthy_llm(self, mock_openai_cls, monkeypatch):
        """Health check should raise LLMHealthCheckError on failure."""
        monkeypatch.setattr(llm_client, "LLM_API_KEY", "test-offline-key")
        mock_client = MagicMock()
        mock_client.chat.completions.create.side_effect = Exception("Connection refused")
        mock_openai_cls.return_value = mock_client

        with pytest.raises(LLMHealthCheckError):
            check_llm_health()


def test_disable_deepseek_kill_switch_blocks_calls(monkeypatch):
    """DISABLE_DEEPSEEK=1 must block both call_llm and call_llm_with_metadata."""
    monkeypatch.setenv("DISABLE_DEEPSEEK", "1")
    with llm_client.llm_credentials_override(
        api_key="sk-test", base_url="https://api.deepseek.com", model="deepseek-chat"
    ):
        with pytest.raises(RuntimeError, match="DISABLE_DEEPSEEK"):
            call_llm("hello")
        with pytest.raises(RuntimeError, match="DISABLE_DEEPSEEK"):
            llm_client.call_llm_with_metadata("hello")


@patch("agents.llm_client._get_client")
def test_qwen3_local_ollama_disables_hidden_thinking_burn(mock_get_client):
    """Qwen3/Qwen3.5 models pass reasoning_effort='none' so Ollama returns fast non-empty answers."""
    mock_client = MagicMock()
    mock_client.chat.completions.create.return_value = _mock_chat_response("Thesis ready")
    mock_get_client.return_value = mock_client

    result = call_llm("prompt", "system", model="qwen3.5:9b")
    assert result == "Thesis ready"
    kwargs = mock_client.chat.completions.create.call_args.kwargs
    assert kwargs["reasoning_effort"] == "none"
