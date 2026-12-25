"""
Historic Milestone Cycle 245 — Track 245B: Hardening tests for app.services.chief_strategist.

Exactly 5 pytest tests verifying:
  1. `_clamp_conviction()` & `_clamp_confidence()` reject bool / NaN / +/-Inf /
     invalid strings and clamp out-of-range finite numbers into [1, 5] and [0.0, 1.0].
  2. `_extract_json_object()` extracts JSON wrapped in Markdown fences or prose
     and returns `{}` on malformed / truncated / non-dict / non-string payloads
     without raising.
  3. `generate_verdict()` canonicalizes unpadded HKEX `"700.hk"` (and `" 5.HK "`)
     to `"0700.HK"` (and `"0005.HK"`) when querying signal cards and persisting
     the verdict, while guarding invalid/non-finite `price_at_verdict` to `None`.
  4. `generate_verdict()` clamps corrupt LLM JSON (`conviction=True` / `99` / `-7`,
     `confidence=float("nan")` / `2.5` / `"nan"`) into safe bounded values instead
     of crashing or persisting `NaN`/`Inf`.
  5. `_sanitize_verdict_text()` strips leading raw metadata prefixes
     (`Ticker: 0700.HK — Verdict: BUY — ...`, `**Key Catalyst:** ...`) cleanly
     while preserving substantive thesis prose and returning `""` for bare stubs.
"""

from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from sqlalchemy import select

from app.db.tables import chief_verdicts
from app.schemas.analysis import SignalCardSchema
from app.services import chief_strategist


def _fresh_card(
    ticker: str,
    agent_id: int = 10,
    signal: str = "BULLISH",
    conviction: int = 4,
    confidence: float = 0.88,
    price_snapshot: list[dict] | None = None,
) -> SignalCardSchema:
    return SignalCardSchema(
        id=agent_id,
        ticker=ticker,
        agent_id=agent_id,
        signal=signal,
        conviction=conviction,
        confidence=confidence,
        one_line="Core thesis backed by verified earnings and volume expansion.",
        key_catalyst="Accelerating demand and expanding gross margins.",
        key_risk="Macro slowdown or policy headwinds.",
        validation_score="PASSED",
        price_snapshot=price_snapshot or [],
        created_at=datetime.now(timezone.utc).isoformat(),
    )


def test_clamp_conviction_and_confidence_reject_corrupt_inputs_and_bound_values() -> None:
    """Test 1: _clamp_conviction & _clamp_confidence reject bool/NaN/+/-Inf/invalid strings and clamp ranges."""
    corrupt_values = [
        True,
        False,
        None,
        float("nan"),
        float("inf"),
        float("-inf"),
        "nan",
        "NaN",
        "inf",
        "-inf",
        "not-a-number",
        "",
        "   ",
        {},
        [],
        10**400,
    ]
    for bad in corrupt_values:
        conv = chief_strategist._clamp_conviction(bad)
        assert conv == 3
        assert type(conv) is int
        assert chief_strategist._clamp_conviction(bad, default=2) == 2

        conf = chief_strategist._clamp_confidence(bad)
        assert conf == 0.5
        assert type(conf) is float
        assert math.isfinite(conf)
        assert chief_strategist._clamp_confidence(bad, default=0.25) == 0.25

        assert chief_strategist._optional_float(bad) is None

    # Conviction clamping & rounding into [1, 5]
    assert chief_strategist._clamp_conviction(-10) == 1
    assert chief_strategist._clamp_conviction(0) == 1
    assert chief_strategist._clamp_conviction(0.4) == 1
    assert chief_strategist._clamp_conviction(1) == 1
    assert chief_strategist._clamp_conviction(3.6) == 4
    assert chief_strategist._clamp_conviction("4.2") == 4
    assert chief_strategist._clamp_conviction(5) == 5
    assert chief_strategist._clamp_conviction(99) == 5
    assert chief_strategist._clamp_conviction(1e9) == 5

    # Confidence clamping into [0.0, 1.0] (including -0.0 normalization)
    assert chief_strategist._clamp_confidence(-0.5) == 0.0
    assert chief_strategist._clamp_confidence(-100) == 0.0
    neg_zero = chief_strategist._clamp_confidence(-0.0)
    assert neg_zero == 0.0 and math.copysign(1.0, neg_zero) == 1.0
    assert chief_strategist._clamp_confidence(0) == 0.0
    assert chief_strategist._clamp_confidence(0.73) == pytest.approx(0.73)
    assert chief_strategist._clamp_confidence("0.82") == pytest.approx(0.82)
    assert chief_strategist._clamp_confidence(1) == 1.0
    assert chief_strategist._clamp_confidence(1.8) == 1.0
    assert chief_strategist._clamp_confidence(2.5) == 1.0


def test_extract_json_object_handles_fences_prose_and_malformed_payloads() -> None:
    """Test 2: _extract_json_object parses Markdown-fenced & prose-wrapped JSON and returns {} safely on bad payloads."""
    fenced_json = '```json\n{"action": "BUY", "conviction": 4, "probability_up": 0.72}\n```'
    assert chief_strategist._extract_json_object(fenced_json) == {
        "action": "BUY",
        "conviction": 4,
        "probability_up": 0.72,
    }

    plain_fence = '```\n{"action": "SELL", "conviction": 2}\n```'
    assert chief_strategist._extract_json_object(plain_fence) == {
        "action": "SELL",
        "conviction": 2,
    }

    prose_wrapped = (
        "Desk synthesis complete.\n"
        '{"action": "BUY", "conviction": 5, "summary": "Margins expand {+210bps} YoY."}\n'
        "End of house call."
    )
    assert chief_strategist._extract_json_object(prose_wrapped) == {
        "action": "BUY",
        "conviction": 5,
        "summary": "Margins expand {+210bps} YoY.",
    }

    prose_plus_fence = (
        "Here is the final call:\n"
        '```json\n{"action": "HOLD", "conviction": 3}\n```\n'
        "Notes attached."
    )
    assert chief_strategist._extract_json_object(prose_plus_fence) == {
        "action": "HOLD",
        "conviction": 3,
    }

    bad_payloads: list[object] = [
        "",
        "   \n\t  ",
        "no json payload at all",
        '{"action": "BUY", "summary": "truncated string',
        '{"action": BUY, bad_key}',
        "[1, 2, 3]",
        '"BUY"',
        "42",
        "true",
        "null",
        None,
        123,
        ["not", "a", "string"],
    ]
    for bad in bad_payloads:
        assert chief_strategist._extract_json_object(bad) == {}


@pytest.mark.asyncio
async def test_generate_verdict_canonicalizes_hkex_tickers_and_guards_entry_price(
    db,
) -> None:
    """Test 3: generate_verdict canonicalizes '700.hk' -> '0700.HK' on query & persistence and guards price_at_verdict."""
    hk_cards = [
        _fresh_card("0700.HK", agent_id=10, signal="BULLISH", conviction=5),
        _fresh_card("0700.HK", agent_id=11, signal="BULLISH", conviction=4),
    ]
    hsbc_cards = [
        _fresh_card(
            "0005.HK",
            agent_id=12,
            signal="BULLISH",
            conviction=4,
            price_snapshot=[{"ticker": "5.hk", "price": True}],
        ),
    ]
    agents = [
        SimpleNamespace(id=10, name="Supply Chain Analyst"),
        SimpleNamespace(id=11, name="Value Analyst"),
        SimpleNamespace(id=12, name="Momentum Analyst"),
    ]

    queried_tickers: list[str] = []
    live_price_tickers: list[str] = []

    async def fake_list_cards(_db, *, ticker=None, **_kwargs):
        queried_tickers.append(str(ticker))
        if ticker == "0700.HK":
            return hk_cards, len(hk_cards)
        if ticker == "0005.HK":
            return hsbc_cards, len(hsbc_cards)
        return [], 0

    def fake_live_price(symbol: str):
        live_price_tickers.append(symbol)
        if symbol == "0700.HK":
            return 428.6, datetime.now(timezone.utc)
        # Return non-finite price to verify price_at_verdict guard coerces to None
        return float("nan"), datetime.now(timezone.utc)

    with (
        patch.object(
            chief_strategist.signal_repo,
            "list_signal_cards",
            new=AsyncMock(side_effect=fake_list_cards),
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
        ),
        patch.object(
            chief_strategist,
            "_live_entry_price",
            side_effect=fake_live_price,
        ),
    ):
        tencent_verdict = await chief_strategist.generate_verdict(
            db,
            ticker="700.hk",
            user_email="desk@example.com",
            persist=True,
            use_lessons=False,
        )
        hsbc_verdict = await chief_strategist.generate_verdict(
            db,
            ticker=" 5.HK ",
            user_email="desk@example.com",
            persist=True,
            use_lessons=False,
        )

    assert tencent_verdict is not None
    assert tencent_verdict.ticker == "0700.HK"
    assert hsbc_verdict is not None
    assert hsbc_verdict.ticker == "0005.HK"
    assert queried_tickers == ["0700.HK", "0005.HK"]
    assert live_price_tickers == ["0700.HK", "0005.HK"]

    rows = (
        await db.execute(
            select(
                chief_verdicts.c.ticker,
                chief_verdicts.c.price_at_verdict,
                chief_verdicts.c.action,
            ).order_by(chief_verdicts.c.id.asc())
        )
    ).mappings().all()

    assert len(rows) == 2
    assert rows[0]["ticker"] == "0700.HK"
    assert rows[0]["price_at_verdict"] == pytest.approx(428.6)
    assert rows[0]["action"] == "BUY"
    assert rows[1]["ticker"] == "0005.HK"
    assert rows[1]["price_at_verdict"] is None


@pytest.mark.asyncio
async def test_generate_verdict_clamps_corrupt_llm_json_bounds_without_nan(db) -> None:
    """Test 4: generate_verdict clamps corrupt LLM JSON (bool/99 conviction, NaN/2.5 confidence) cleanly."""
    cards = [
        _fresh_card("NVDA", agent_id=20, signal="BULLISH", conviction=5),
        _fresh_card("NVDA", agent_id=21, signal="BULLISH", conviction=4),
    ]
    agents = [
        SimpleNamespace(id=20, name="Supply Chain Analyst"),
        SimpleNamespace(id=21, name="Momentum Analyst"),
    ]

    corrupt_responses = [
        json.dumps(
            {
                "action": "BUY",
                "conviction": True,
                "confidence": float("nan"),
                "expected_move_pct": float("inf"),
                "target_price": True,
                "stop_price": -42.0,
                "deciding_reason": "Blackwell wafer allocation expands.",
                "summary": "Bench aligns bullishly.",
                "agreement": "aligned",
            },
            allow_nan=True,
        ),
        json.dumps(
            {
                "action": "BUY",
                "conviction": 99,
                "confidence": 2.5,
                "expected_move_pct": 4.2,
                "target_price": 215.0,
                "stop_price": 182.0,
                "deciding_reason": "Hyperscaler orders beat expectations.",
                "summary": "Strong upward momentum.",
                "agreement": "aligned",
            }
        ),
        json.dumps(
            {
                "action": "SELL",
                "conviction": -7,
                "probability_up": "nan",
                "deciding_reason": "Export restrictions tighten.",
                "summary": "Near-term downside skew.",
                "agreement": "split",
            }
        ),
    ]
    llm_mock = MagicMock(side_effect=corrupt_responses)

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
        patch.object(chief_strategist, "call_llm", new=llm_mock),
        patch.object(
            chief_strategist,
            "_live_entry_price",
            return_value=(195.0, datetime.now(timezone.utc)),
        ),
    ):
        v_bool_nan = await chief_strategist.generate_verdict(
            db, ticker="nvda", user_email="desk@example.com", persist=True, use_lessons=False
        )
        v_overflow = await chief_strategist.generate_verdict(
            db, ticker="NVDA", user_email="desk@example.com", persist=True, use_lessons=False
        )
        v_underflow = await chief_strategist.generate_verdict(
            db, ticker="NVDA", user_email="desk@example.com", persist=False, use_lessons=False
        )

    assert v_bool_nan is not None
    assert v_bool_nan.conviction == 3 and type(v_bool_nan.conviction) is int
    assert v_bool_nan.probability_up == 0.5 and math.isfinite(v_bool_nan.probability_up)
    assert v_bool_nan.expected_move_pct is None
    assert v_bool_nan.target_price is None
    assert v_bool_nan.stop_price is None

    assert v_overflow is not None
    assert v_overflow.conviction == 5
    assert v_overflow.probability_up == 1.0
    assert v_overflow.expected_move_pct == pytest.approx(4.2)
    assert v_overflow.target_price == pytest.approx(215.0)
    assert v_overflow.stop_price == pytest.approx(182.0)

    assert v_underflow is not None
    assert v_underflow.conviction == 1
    assert v_underflow.probability_up == 0.5 and math.isfinite(v_underflow.probability_up)

    # Confirm persisted rows contain only safe bounded finite numbers (never NaN/Inf)
    persisted = (
        await db.execute(
            select(
                chief_verdicts.c.conviction,
                chief_verdicts.c.probability_up,
                chief_verdicts.c.expected_move_pct,
                chief_verdicts.c.target_price,
                chief_verdicts.c.stop_price,
            ).order_by(chief_verdicts.c.id.asc())
        )
    ).mappings().all()
    assert len(persisted) == 2
    assert persisted[0]["conviction"] == 3
    assert persisted[0]["probability_up"] == pytest.approx(0.5)
    assert persisted[0]["expected_move_pct"] is None
    assert persisted[0]["target_price"] is None
    assert persisted[0]["stop_price"] is None
    assert persisted[1]["conviction"] == 5
    assert persisted[1]["probability_up"] == pytest.approx(1.0)


def test_sanitize_verdict_text_strips_metadata_prefixes_and_empties_bare_stubs() -> None:
    """Test 5: _sanitize_verdict_text strips raw Ticker/Verdict/Key Catalyst prefixes, keeps prose, empties stubs."""
    assert (
        chief_strategist._sanitize_verdict_text(
            "Ticker: 0700.HK — Verdict: BUY — WeChat Video Accounts ad load expands gross margin."
        )
        == "WeChat Video Accounts ad load expands gross margin."
    )
    assert (
        chief_strategist._sanitize_verdict_text(
            "**Key Catalyst:** TSMC CoWoS-L packaging ramp accelerates Blackwell rack deliveries."
        )
        == "TSMC CoWoS-L packaging ramp accelerates Blackwell rack deliveries."
    )
    assert (
        chief_strategist._sanitize_verdict_text(
            "Ticker: 0700.HK — Verdict: BUY — Conviction: 4/5 — **Key Catalyst:** Southbound inflows lift valuation."
        )
        == "Southbound inflows lift valuation."
    )

    clean_prose = "Gross margins remain resilient above 70% on hyperscaler AI compute demand."
    assert chief_strategist._sanitize_verdict_text(clean_prose) == clean_prose

    for bare_stub in [
        "",
        "   ",
        None,
        "Ticker: 0700.HK",
        "**Ticker:** NVDA — **Verdict:** BUY",
        "**Key Catalyst:**",
        "Verdict:",
        "Summary:",
    ]:
        assert chief_strategist._sanitize_verdict_text(bare_stub) == ""
