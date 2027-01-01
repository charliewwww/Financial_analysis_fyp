"""Unit tests for chief_strategist parsing + rule-based fallback (pure, no DB)."""

from __future__ import annotations

from app.schemas.analysis import ChiefVerdictAnalystView
from app.services.chief_strategist import (
    _extract_json_object,
    _rule_based_verdict,
)


def _analyst(signal: str, conviction: int = 3, name: str = "Analyst") -> ChiefVerdictAnalystView:
    return ChiefVerdictAnalystView(
        agent_id=None,
        agent_name=name,
        signal=signal,
        conviction=conviction,
        one_line="",
    )


# ── _extract_json_object ───────────────────────────────────────────


def test_extract_plain_json() -> None:
    assert _extract_json_object('{"action": "BUY", "conviction": 4}') == {
        "action": "BUY",
        "conviction": 4,
    }


def test_extract_fenced_json() -> None:
    raw = '```json\n{"action": "SELL"}\n```'
    assert _extract_json_object(raw) == {"action": "SELL"}


def test_extract_json_with_leading_prose() -> None:
    # The historical "Expecting value: line 1 column 1" failure mode.
    raw = 'Here is my verdict based on the bench:\n{"action": "HOLD", "conviction": 2}'
    assert _extract_json_object(raw) == {"action": "HOLD", "conviction": 2}


def test_extract_json_with_trailing_prose() -> None:
    raw = '{"action": "BUY"}\n\nLet me know if you need more detail.'
    assert _extract_json_object(raw) == {"action": "BUY"}


def test_extract_json_ignores_braces_inside_strings() -> None:
    raw = '{"summary": "risk is {contained}", "action": "BUY"}'
    assert _extract_json_object(raw) == {"summary": "risk is {contained}", "action": "BUY"}


def test_extract_returns_empty_on_garbage() -> None:
    assert _extract_json_object("no json here") == {}
    assert _extract_json_object("") == {}
    # Truncated / unterminated JSON returns {} (caller falls back).
    assert _extract_json_object('{"action": "BUY", "summary": "cut off here') == {}


# ── _rule_based_verdict ────────────────────────────────────────────


def test_rule_based_bullish_majority_buys() -> None:
    analysts = [_analyst("BULLISH", 4), _analyst("BULLISH", 3), _analyst("BEARISH", 2)]
    verdict = _rule_based_verdict("NVDA", analysts, "2026-01-01T00:00:00+00:00")
    assert verdict.action == "BUY"
    assert verdict.agreement == "split"
    assert "2 bullish" in verdict.deciding_reason
    # The user-facing message must NOT expose the internal failure.
    assert "unavailable" not in verdict.deciding_reason.lower()
    assert "model" not in verdict.deciding_reason.lower()


def test_rule_based_bearish_weight_sells() -> None:
    analysts = [_analyst("BEARISH", 5), _analyst("BULLISH", 2)]
    verdict = _rule_based_verdict("MSFT", analysts, "2026-01-01T00:00:00+00:00")
    assert verdict.action == "SELL"


def test_rule_based_tie_holds() -> None:
    analysts = [_analyst("BULLISH", 3), _analyst("BEARISH", 3)]
    verdict = _rule_based_verdict("GOOGL", analysts, "2026-01-01T00:00:00+00:00")
    assert verdict.action == "HOLD"
    assert verdict.agreement == "split"
    assert "unavailable" not in verdict.deciding_reason.lower()


def test_rule_based_all_neutral_abstains() -> None:
    analysts = [_analyst("NEUTRAL", 4), _analyst("NEUTRAL", 2)]
    verdict = _rule_based_verdict("AAPL", analysts, "2026-01-01T00:00:00+00:00")
    assert verdict.action == "NO_EDGE"


# ── build_metrics_lessons ──────────────────────────────────────────


def test_build_metrics_lessons_low_n_caveat_and_calibration_warnings() -> None:
    from app.services.accuracy_resolver import build_metrics_lessons

    summary = {
        "meaningful_min": 30,
        "counts": {"scored": 12},
        "hit_rate": 0.50,
        "wilson_low": 0.25,
        "wilson_high": 0.75,
        "p_value_vs_coin": 1.0,
        "avg_excess_followed_pct": -0.45,
        "baselines": {"coin_flip": 0.5, "always_up": 0.58, "momentum": 0.55},
        "brier_score": 0.29,
        "by_agent": [
            {"key": "Value Analyst", "n": 6, "correct": 4, "hit_rate": 0.6667},
            {"key": "Momentum Analyst", "n": 6, "correct": 2, "hit_rate": 0.3333},
        ],
        "by_conviction": [
            {"key": "5", "n": 4, "correct": 1, "hit_rate": 0.25},
            {"key": "3", "n": 8, "correct": 5, "hit_rate": 0.625},
        ],
        "by_market": [
            {"key": "us", "n": 6, "correct": 4, "hit_rate": 0.6667},
            {"key": "hk", "n": 6, "correct": 2, "hit_rate": 0.3333},
        ],
    }
    text = build_metrics_lessons(summary)
    assert "low-N sample (n=12 < 30)" in text
    assert "Value Analyst" in text
    assert "Momentum Analyst" in text
    assert "Conviction calibration warning" in text
    assert "Brier score" in text
    assert "Market split" in text


def test_build_metrics_lessons_empty_returns_empty() -> None:
    from app.services.accuracy_resolver import build_metrics_lessons

    assert build_metrics_lessons({"counts": {"scored": 0}}) == ""
    assert build_metrics_lessons(None) == ""


# ── Offline LLM preflight & metadata stub sanitization (Cycle 212A) ──


def test_generate_verdict_skips_call_llm_when_preflight_offline() -> None:
    """When _is_verdict_llm_ready returns False, generate_verdict skips call_llm and returns deterministic verdict."""
    import asyncio
    from datetime import datetime, timezone
    from types import SimpleNamespace
    from unittest.mock import AsyncMock, MagicMock, patch

    from app.schemas.analysis import SignalCardSchema
    from app.services import chief_strategist

    now_iso = datetime.now(timezone.utc).isoformat()
    cards = [
        SignalCardSchema(
            id=1,
            ticker="NVDA",
            agent_id=10,
            signal="BULLISH",
            conviction=5,
            confidence=0.92,
            one_line="**Ticker:** NVDA — TSMC CoWoS-L allocation confirms durable AI demand.",
            key_catalyst="Hyperscaler capex revisions up 14% YoY.",
            key_risk="Close below $190.00 breaks short-term trend.",
            validation_score="PASSED",
            created_at=now_iso,
        ),
        SignalCardSchema(
            id=2,
            ticker="NVDA",
            agent_id=11,
            signal="BULLISH",
            conviction=4,
            confidence=0.88,
            one_line="Ticker:** NVDA",
            key_catalyst="Blackwell rack shipments accelerate into Q4.",
            key_risk="Export-control headlines.",
            validation_score="PASSED",
            created_at=now_iso,
        ),
        SignalCardSchema(
            id=3,
            ticker="NVDA",
            agent_id=12,
            signal="BEARISH",
            conviction=2,
            confidence=0.85,
            one_line="**Verdict:** SELL — Sovereign licensing review remains an overhang.",
            validation_score="PASSED",
            created_at=now_iso,
        ),
    ]
    agents = [
        SimpleNamespace(id=10, name="Supply Chain Analyst"),
        SimpleNamespace(id=11, name="Momentum Analyst"),
        SimpleNamespace(id=12, name="Risk Analyst"),
    ]

    with (
        patch.object(
            chief_strategist.signal_repo,
            "list_signal_cards",
            new=AsyncMock(return_value=(cards, len(cards))),
        ),
        patch.object(
            chief_strategist.agent_repo,
            "list_agents",
            new=AsyncMock(return_value=agents),
        ),
        patch.object(
            chief_strategist,
            "_is_verdict_llm_ready",
            new=AsyncMock(return_value=False),
        ) as ready_mock,
        patch.object(chief_strategist, "call_llm", new=MagicMock()) as llm_mock,
    ):
        verdict = asyncio.run(
            chief_strategist.generate_verdict(
                db=MagicMock(),
                ticker="nvda",
                user_email="alice@example.com",
                persist=False,
                use_lessons=False,
            )
        )

    assert verdict is not None
    assert verdict.ticker == "NVDA"
    assert verdict.action == "BUY"
    assert verdict.agreement == "split"
    assert 1 <= verdict.conviction <= 5
    assert "2 bullish" in verdict.deciding_reason
    ready_mock.assert_awaited_once()
    llm_mock.assert_not_called()

    # Analyst views must have leading metadata prefixes stripped (and bare stub falls back to catalyst)
    by_name = {v.agent_name: v.one_line for v in verdict.analysts}
    assert by_name["Supply Chain Analyst"] == "TSMC CoWoS-L allocation confirms durable AI demand."
    assert by_name["Momentum Analyst"] == "Blackwell rack shipments accelerate into Q4."
    assert by_name["Risk Analyst"] == "Sovereign licensing review remains an overhang."
    for text in by_name.values():
        assert "Ticker:**" not in text
        assert "**Ticker:**" not in text
        assert "**Verdict:**" not in text


def test_is_verdict_llm_ready_skips_live_probe_when_call_llm_monkeypatched() -> None:
    """When call_llm is monkeypatched, _is_verdict_llm_ready returns True without calling check_llm_health; otherwise probes check_llm_health(timeout=3)."""
    import asyncio
    from unittest.mock import MagicMock, patch

    from agents.llm_client import LLMHealthCheckError
    from app.services import chief_strategist

    # 1. Monkeypatched call_llm skips live probe entirely so existing unit-test mocks run untouched
    with (
        patch.object(chief_strategist, "call_llm", new=MagicMock(return_value="{}")),
        patch.object(chief_strategist, "check_llm_health", new=MagicMock()) as health_mock,
        patch("agents.llm_client.check_llm_health", new=MagicMock()) as client_health_mock,
    ):
        ready = asyncio.run(chief_strategist._is_verdict_llm_ready())

    assert ready is True
    health_mock.assert_not_called()
    client_health_mock.assert_not_called()

    # 2. Unpatched call_llm runs check_llm_health(timeout=3) and returns False on offline error
    with patch(
        "agents.llm_client.check_llm_health",
        side_effect=LLMHealthCheckError("Cannot connect to local engine at http://127.0.0.1:11434/v1."),
    ) as offline_health_mock:
        ready_offline = asyncio.run(chief_strategist._is_verdict_llm_ready())

    assert ready_offline is False
    offline_health_mock.assert_called_once_with(timeout=3)

    # 3. Unpatched call_llm returns True when check_llm_health passes
    with patch("agents.llm_client.check_llm_health", return_value=True) as online_health_mock:
        ready_online = asyncio.run(chief_strategist._is_verdict_llm_ready())

    assert ready_online is True
    online_health_mock.assert_called_once_with(timeout=3)


def test_rule_based_verdict_strips_raw_metadata_stubs_cleanly() -> None:
    """_rule_based_verdict strips **Ticker:** NVDA — , Ticker:** NVDA, and **Verdict:** BUY stubs from analyst views."""
    analysts = [
        ChiefVerdictAnalystView(
            agent_id=1,
            agent_name="Supply Chain Analyst",
            signal="BULLISH",
            conviction=5,
            one_line="**Ticker:** NVDA — CoWoS-L packaging ramp accelerates into Q4.",
        ),
        ChiefVerdictAnalystView(
            agent_id=2,
            agent_name="Momentum Analyst",
            signal="BULLISH",
            conviction=4,
            one_line="Ticker:** NVDA",
        ),
        ChiefVerdictAnalystView(
            agent_id=3,
            agent_name="Value Analyst",
            signal="NEUTRAL",
            conviction=3,
            one_line="**Verdict:** BUY — Gross margins remain resilient above 70%.",
        ),
        ChiefVerdictAnalystView(
            agent_id=4,
            agent_name="Risk Analyst",
            signal="BEARISH",
            conviction=2,
            one_line="**Ticker:** 0700.HK | **Verdict:** BUY",
        ),
    ]

    verdict = _rule_based_verdict("NVDA", analysts, "2026-12-25T00:00:00+00:00")
    assert verdict.action == "BUY"
    by_name = {v.agent_name: v.one_line for v in verdict.analysts}
    assert by_name["Supply Chain Analyst"] == "CoWoS-L packaging ramp accelerates into Q4."
    assert by_name["Momentum Analyst"] == ""
    assert by_name["Value Analyst"] == "Gross margins remain resilient above 70%."
    assert by_name["Risk Analyst"] == ""

    combined = " ".join(
        [verdict.deciding_reason, verdict.summary, *by_name.values()]
    )
    assert "Ticker:**" not in combined
    assert "**Ticker:**" not in combined
    assert "**Verdict:**" not in combined
