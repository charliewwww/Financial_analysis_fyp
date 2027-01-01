"""Unit tests for principled quorum gating, multi-horizon House verdicts, and PIT prompt calibration."""

from __future__ import annotations

import asyncio
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

_REPO_ROOT = str(Path(__file__).resolve().parents[2])
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)

from app.core.builtin_agents import (  # noqa: E402
    CHIEF_STRATEGIST_PROMPT,
    MOMENTUM_ANALYST_PROMPT,
    RISK_ANALYST_PROMPT,
    VALUE_ANALYST_PROMPT,
)
from app.schemas.analysis import ChiefVerdictAnalystView, SignalCardSchema  # noqa: E402
from app.services import chief_strategist  # noqa: E402
from app.services.chief_strategist import (  # noqa: E402
    DEFAULT_QUORUM_POLICY,
    QuorumPolicy,
    _rule_based_verdict,
    calibrated_horizon_verdict,
    calibrated_house_horizons,
    calibrated_rule_based_verdict,
)
from utils.prompts import (  # noqa: E402
    DECISION_JSON_CONTRACT,
    SHARED_OUTPUT_CONTRACT,
    SYSTEM_PROMPT_ANALYST,
    build_analysis_prompt,
    format_pit_filings_section,
    format_pit_fundamentals_section,
    format_pit_macro_section,
)
from utils.structured_call import extract_horizons, extract_structured_call  # noqa: E402

TS = "2026-06-26T00:00:00+00:00"


def _view(
    signal: str,
    conviction: int = 4,
    *,
    agent_id: int | None = None,
    name: str = "Analyst",
) -> ChiefVerdictAnalystView:
    return ChiefVerdictAnalystView(
        agent_id=agent_id,
        agent_name=name,
        signal=signal,
        conviction=conviction,
        one_line=f"{name} thesis.",
    )


# ── 1. Calibrated Quorum Gating (5-Day Primary House Verdict) ──────


class TestQuorumGating:
    def test_lone_analyst_abstains_with_no_edge(self) -> None:
        analysts = [_view("BULLISH", 5, agent_id=1, name="Momentum Analyst")]
        # Default strict_quorum=False stays backward compatible
        baseline = _rule_based_verdict("NVDA", analysts, TS)
        assert baseline.action == "BUY"

        # Calibrated quorum requires >= 2 net agreeing directional specialists
        gated = calibrated_rule_based_verdict("NVDA", analysts, TS)
        assert gated.action == "NO_EDGE"
        assert gated.conviction == 1
        assert "quorum" in gated.deciding_reason.lower()

        # 1 bearish + 3 explicit NO_EDGE also abstains
        with_abstains = [
            _view("BEARISH", 5, agent_id=1, name="Risk Analyst"),
            _view("NO_EDGE", 1, agent_id=2, name="Value Analyst"),
            _view("NO_EDGE", 1, agent_id=3, name="Supply Chain Analyst"),
            _view("NO_EDGE", 1, agent_id=4, name="Momentum Analyst"),
        ]
        gated_bear = calibrated_rule_based_verdict("MSFT", with_abstains, TS)
        assert gated_bear.action == "NO_EDGE"
        assert gated_bear.conviction == 1

    def test_split_2v2_abstains_with_no_edge(self) -> None:
        # Exact tie 2v2
        tie = [
            _view("BULLISH", 4, agent_id=1, name="Momentum Analyst"),
            _view("BULLISH", 4, agent_id=2, name="Supply Chain Analyst"),
            _view("BEARISH", 4, agent_id=3, name="Value Analyst"),
            _view("BEARISH", 4, agent_id=4, name="Risk Analyst"),
        ]
        verdict_tie = calibrated_rule_based_verdict("NVDA", tie, TS)
        assert verdict_tie.action == "NO_EDGE"
        assert verdict_tie.conviction == 1
        assert verdict_tie.agreement == "split"

        # Asymmetric conviction 2v2 still fails net directional quorum (2 - 2 = 0 < 2)
        asym = [
            _view("BULLISH", 5, agent_id=1, name="Momentum Analyst"),
            _view("BULLISH", 5, agent_id=2, name="Supply Chain Analyst"),
            _view("BEARISH", 3, agent_id=3, name="Value Analyst"),
            _view("BEARISH", 3, agent_id=4, name="Risk Analyst"),
        ]
        verdict_asym = calibrated_rule_based_verdict("NVDA", asym, TS)
        assert verdict_asym.action == "NO_EDGE"
        assert verdict_asym.conviction == 1
        assert verdict_asym.agreement == "split"

    def test_narrow_2v1_split_abstains_with_no_edge(self) -> None:
        analysts = [
            _view("BULLISH", 4, agent_id=1, name="Momentum Analyst"),
            _view("BULLISH", 4, agent_id=2, name="Supply Chain Analyst"),
            _view("BEARISH", 3, agent_id=3, name="Risk Analyst"),
            _view("NEUTRAL", 3, agent_id=4, name="Value Analyst"),
        ]
        verdict = calibrated_rule_based_verdict("TSLA", analysts, TS)
        assert verdict.action == "NO_EDGE"
        assert verdict.conviction == 1
        assert verdict.agreement == "split"

    def test_low_conviction_2_of_5_abstains_with_no_edge(self) -> None:
        # 3v0 agreeing directionally, but conviction 2/5 < 3.0 threshold
        low_3v0 = [
            _view("BULLISH", 2, agent_id=1, name="Momentum Analyst"),
            _view("BULLISH", 2, agent_id=2, name="Supply Chain Analyst"),
            _view("BULLISH", 2, agent_id=3, name="Value Analyst"),
        ]
        verdict = calibrated_rule_based_verdict("LLY", low_3v0, TS)
        assert verdict.action == "NO_EDGE"
        assert verdict.conviction == 1
        assert "3.0/5" in verdict.deciding_reason

        # 2v0 average 2.5/5 < 3.0 also abstains
        low_2v0 = [
            _view("BEARISH", 3, agent_id=1, name="Risk Analyst"),
            _view("BEARISH", 2, agent_id=2, name="Momentum Analyst"),
        ]
        verdict_2v0 = calibrated_rule_based_verdict("LLY", low_2v0, TS)
        assert verdict_2v0.action == "NO_EDGE"
        assert verdict_2v0.conviction == 1

    def test_strong_3v0_conviction_4_of_5_fires_buy_and_sell(self) -> None:
        bull_3v0 = [
            _view("BULLISH", 4, agent_id=1, name="Supply Chain Analyst"),
            _view("BULLISH", 4, agent_id=2, name="Value Analyst"),
            _view("BULLISH", 4, agent_id=3, name="Momentum Analyst"),
            _view("NEUTRAL", 3, agent_id=4, name="Risk Analyst"),
        ]
        buy_verdict = calibrated_rule_based_verdict("NVDA", bull_3v0, TS)
        assert buy_verdict.action == "BUY"
        assert buy_verdict.conviction == 4
        assert buy_verdict.agreement == "aligned"
        assert "quorum met" in buy_verdict.deciding_reason.lower()

        bear_3v0 = [
            _view("BEARISH", 4, agent_id=1, name="Supply Chain Analyst"),
            _view("BEARISH", 4, agent_id=2, name="Value Analyst"),
            _view("BEARISH", 4, agent_id=3, name="Risk Analyst"),
            _view("NO_EDGE", 1, agent_id=4, name="Momentum Analyst"),
        ]
        sell_verdict = calibrated_rule_based_verdict("0700.HK", bear_3v0, TS)
        assert sell_verdict.action == "SELL"
        assert sell_verdict.conviction == 4
        assert sell_verdict.agreement == "aligned"

    def test_2v0_at_exact_conviction_3_boundary_fires(self) -> None:
        analysts = [
            _view("BULLISH", 3, agent_id=1, name="Momentum Analyst"),
            _view("BULLISH", 3, agent_id=2, name="Risk Analyst"),
            _view("NO_EDGE", 1, agent_id=3, name="Value Analyst"),
            _view("NO_EDGE", 1, agent_id=4, name="Supply Chain Analyst"),
        ]
        verdict = calibrated_rule_based_verdict("9988.HK", analysts, TS)
        assert verdict.action == "BUY"
        assert verdict.conviction == 3
        assert verdict.agreement == "aligned"

    def test_3v1_clean_passes_and_deadlocked_opposing_ratio_65_pct_blocks(self) -> None:
        # Clean 3v1: win_weight = 11, opp_weight = 3 -> ratio = 0.273 < 0.65, net = 2 >= 2
        clean_3v1 = [
            _view("BULLISH", 4, agent_id=1),
            _view("BULLISH", 4, agent_id=2),
            _view("BULLISH", 3, agent_id=3),
            _view("BEARISH", 3, agent_id=4),
        ]
        v_clean = calibrated_rule_based_verdict("MSFT", clean_3v1, TS)
        assert v_clean.action == "BUY"
        assert v_clean.conviction >= 3
        assert v_clean.agreement == "split"

        # Exact 65% opposing ratio boundary on a 6-analyst 4v2 bench:
        # 4 BULLISH conv 5 (mult=1.0 -> win_weight=20.0) vs 2 BEARISH conv 5 (mult=1.3 -> opp_weight=13.0)
        bench_4v2 = [
            _view("BULLISH", 5, agent_id=1),
            _view("BULLISH", 5, agent_id=2),
            _view("BULLISH", 5, agent_id=3),
            _view("BULLISH", 5, agent_id=4),
            _view("BEARISH", 5, agent_id=5),
            _view("BEARISH", 5, agent_id=6),
        ]
        v_blocked = calibrated_rule_based_verdict(
            "MSFT",
            bench_4v2,
            TS,
            weights={1: 1.0, 2: 1.0, 3: 1.0, 4: 1.0, 5: 1.3, 6: 1.3},
        )
        assert v_blocked.action == "NO_EDGE"
        assert v_blocked.conviction == 1
        assert "deadlocked" in v_blocked.deciding_reason.lower()

        # Just under 65% (opp_weight=12.0 / 20.0 = 0.60 < 0.65) passes
        v_pass = calibrated_rule_based_verdict(
            "MSFT",
            bench_4v2,
            TS,
            weights={1: 1.0, 2: 1.0, 3: 1.0, 4: 1.0, 5: 1.2, 6: 1.2},
        )
        assert v_pass.action == "BUY"

        # Custom min_directional_margin=0.50 blocks opp_ratio=0.60 (margin 0.40 <= 0.50)
        strict_margin = QuorumPolicy(min_directional_margin=0.50)
        v_margin_blocked = calibrated_rule_based_verdict(
            "MSFT",
            bench_4v2,
            TS,
            weights={1: 1.0, 2: 1.0, 3: 1.0, 4: 1.0, 5: 1.2, 6: 1.2},
            policy=strict_margin,
        )
        assert v_margin_blocked.action == "NO_EDGE"

    def test_validation_penalties_and_boosts_cannot_game_conviction_gate(self) -> None:
        # 2v0 with conv 4/5 but both validation-failed (0.5x -> effective 2.0 < 3.0) -> NO_EDGE
        warned = [
            _view("BULLISH", 4, agent_id=1),
            _view("BULLISH", 4, agent_id=2),
        ]
        v_warned = calibrated_rule_based_verdict("NVDA", warned, TS, weights={1: 0.5, 2: 0.5})
        assert v_warned.action == "NO_EDGE"

        # 2v0 with conv 2/5 and boosted hit-rate weights (1.8x) still fails weighted avg 2.0 < 3.0
        boosted_low = [
            _view("BULLISH", 2, agent_id=1),
            _view("BULLISH", 2, agent_id=2),
        ]
        v_boosted = calibrated_rule_based_verdict("NVDA", boosted_low, TS, weights={1: 1.8, 2: 1.8})
        assert v_boosted.action == "NO_EDGE"

        # Corrupt weights (NaN, Inf, bool, negative) safely fall back to 1.0
        v_corrupt = calibrated_rule_based_verdict(
            "NVDA",
            [_view("BULLISH", 4, agent_id=1), _view("BULLISH", 4, agent_id=2)],
            TS,
            weights={1: float("nan"), 2: True},  # type: ignore[dict-item]
        )
        assert v_corrupt.action == "BUY"
        assert v_corrupt.conviction == 4

    def test_neutral_consensus_holds_while_abstention_dominance_emits_no_edge(self) -> None:
        # 3 NEUTRAL + 1 BULLISH -> neutral consensus dominates -> HOLD
        neutral_dom = [
            _view("NEUTRAL", 3, agent_id=1),
            _view("NEUTRAL", 3, agent_id=2),
            _view("NEUTRAL", 3, agent_id=3),
            _view("BULLISH", 4, agent_id=4),
        ]
        v_hold = calibrated_rule_based_verdict("NVDA", neutral_dom, TS)
        assert v_hold.action == "HOLD"
        assert v_hold.conviction == 2

        # 4 NEUTRAL -> HOLD
        all_neutral = [_view("NEUTRAL", 3, agent_id=i) for i in range(1, 5)]
        assert calibrated_rule_based_verdict("NVDA", all_neutral, TS).action == "HOLD"

        # 2 NEUTRAL + 2 NO_EDGE -> abstentions not outweighed -> NO_EDGE
        half_abstain = [
            _view("NEUTRAL", 3, agent_id=1),
            _view("NEUTRAL", 3, agent_id=2),
            _view("NO_EDGE", 1, agent_id=3),
            _view("NO_EDGE", 1, agent_id=4),
        ]
        assert calibrated_rule_based_verdict("NVDA", half_abstain, TS).action == "NO_EDGE"

        # 2 NEUTRAL passed with total_bench_size=4 (2 omitted abstainers) -> NO_EDGE
        only_two_neutral = [_view("NEUTRAL", 3, agent_id=1), _view("NEUTRAL", 3, agent_id=2)]
        assert (
            calibrated_rule_based_verdict("NVDA", only_two_neutral, TS, total_bench_size=4).action
            == "NO_EDGE"
        )

        # Empty bench -> NO_EDGE
        assert calibrated_rule_based_verdict("NVDA", [], TS).action == "NO_EDGE"


# ── 2. Multi-Horizon (5d Short & 20d Medium) House Aggregation ─────


class TestMediumHorizonHouseAggregation:
    def test_medium_20d_strong_3v0_aggregates_stance_conviction_and_forecasts(self) -> None:
        analysts = [
            {
                "name": "Value Analyst",
                "horizons": {
                    "short": {"stance": "NO_EDGE", "conviction": 1},
                    "medium": {
                        "window": "20 trading days",
                        "stance": "BUY",
                        "conviction": 4,
                        "probability_up": 0.68,
                        "expected_move_pct": 6.0,
                        "why": "Operating margin expanded and PIT trailing P/E is discounted.",
                        "invalidated_if": "Gross margin drops below 60%.",
                    },
                },
            },
            {
                "name": "Momentum Analyst",
                "horizons": {
                    "short": {"stance": "BUY", "conviction": 4, "probability_up": 0.62, "expected_move_pct": 2.0},
                    "medium": {
                        "window": "20 trading days",
                        "stance": "BUY",
                        "conviction": 4,
                        "probability_up": 0.64,
                        "expected_move_pct": 5.0,
                        "why": "Sustained trend above SMA50 with +4% 1M relative strength.",
                        "invalidated_if": "Closes below SMA50.",
                    },
                },
            },
            {
                "name": "Supply Chain Analyst",
                "horizons": {
                    "short": {"stance": "NO_EDGE", "conviction": 1},
                    "medium": {
                        "window": "20 trading days",
                        "stance": "BUY",
                        "conviction": 3,
                        "probability_up": 0.60,
                        "expected_move_pct": 4.0,
                        "why": "Recent 10-Q backlog points to multi-quarter capacity tightness.",
                        "invalidated_if": "Lead times normalize.",
                    },
                },
            },
            {
                "name": "Risk Analyst",
                "horizons": {
                    "short": {"stance": "NO_EDGE", "conviction": 1},
                    "medium": {"window": "20 trading days", "stance": "NO_EDGE", "conviction": 1},
                },
            },
        ]

        house = calibrated_house_horizons(analysts)
        # Short horizon only has 1 lone BUY -> abstains with NO_EDGE and clears stale forecasts
        assert house["short"]["stance"] == "NO_EDGE"
        assert house["short"]["action"] == "NO_EDGE"
        assert house["short"]["horizon_days"] == 5
        assert house["short"]["quorum_met"] is False
        assert house["short"]["probability_up"] is None
        assert house["short"]["expected_move_pct"] is None

        # Medium horizon has strong 3v0 BUY (avg conv 3.67 >= 3.0) -> fires BUY
        med = house["medium"]
        assert med["stance"] == "BUY"
        assert med["action"] == "BUY"
        assert med["horizon_days"] == 20
        assert med["window"] == "20 trading days"
        assert med["conviction"] == 4
        assert med["quorum_met"] is True
        assert med["probability_up"] == pytest.approx(0.64, abs=1e-4)
        assert med["expected_move_pct"] == pytest.approx(5.0, abs=1e-4)
        assert "Value Analyst:" in med["why"]
        assert med["quorum_detail"]["bullish"] == 3
        assert med["quorum_detail"]["abstained"] == 1

    def test_medium_20d_bearish_avoid_split_and_low_conviction(self) -> None:
        # 3v0 AVOID conv 4 -> stance=AVOID, action=SELL
        bear = [
            {"name": f"A{i}", "horizons": {"medium": {"stance": "AVOID", "conviction": 4, "probability_up": 0.34, "expected_move_pct": -5.5}}}
            for i in range(3)
        ]
        res_bear = calibrated_horizon_verdict(bear, "medium")
        assert res_bear["stance"] == "AVOID"
        assert res_bear["action"] == "SELL"
        assert res_bear["conviction"] == 4
        assert res_bear["quorum_met"] is True

        # Split 2v2 -> NO_EDGE
        split = [
            {"name": "A1", "horizons": {"medium": {"stance": "BUY", "conviction": 4}}},
            {"name": "A2", "horizons": {"medium": {"stance": "BUY", "conviction": 4}}},
            {"name": "A3", "horizons": {"medium": {"stance": "AVOID", "conviction": 4}}},
            {"name": "A4", "horizons": {"medium": {"stance": "AVOID", "conviction": 4}}},
        ]
        res_split = calibrated_horizon_verdict(split, "medium")
        assert res_split["stance"] == "NO_EDGE"
        assert res_split["quorum_met"] is False

        # Low conviction 2/5 -> NO_EDGE
        low = [
            {"name": f"A{i}", "horizons": {"medium": {"stance": "BUY", "conviction": 2}}}
            for i in range(3)
        ]
        res_low = calibrated_horizon_verdict(low, "medium")
        assert res_low["stance"] == "NO_EDGE"
        assert res_low["quorum_detail"]["gate_reason"] == "low_conviction"

        # Neutral consensus 3 HOLD + 1 BUY -> HOLD
        neutral = [
            {"name": "A1", "horizons": {"medium": {"stance": "HOLD", "conviction": 3, "why": "Range-bound."}}},
            {"name": "A2", "horizons": {"medium": {"stance": "HOLD", "conviction": 3}}},
            {"name": "A3", "horizons": {"medium": {"stance": "HOLD", "conviction": 3}}},
            {"name": "A4", "horizons": {"medium": {"stance": "BUY", "conviction": 4}}},
        ]
        res_hold = calibrated_horizon_verdict(neutral, "medium")
        assert res_hold["stance"] == "HOLD"
        assert res_hold["action"] == "HOLD"
        assert res_hold["conviction"] == 2

    def test_medium_does_not_leak_5d_probability_and_rejects_corrupt_numbers(self) -> None:
        analysts = [
            {
                "name": "A1",
                "probability_up": 0.72,
                "expected_move_pct": 2.5,
                "horizons": {
                    "short": {"stance": "BUY", "conviction": 4},
                    "medium": {"stance": "BUY", "conviction": 4},
                },
            },
            {
                "name": "A2",
                "probability_up": 0.68,
                "expected_move_pct": 1.5,
                "horizons": {
                    "short": {"stance": "BUY", "conviction": 4},
                    "medium": {
                        "stance": "BUY",
                        "conviction": 4,
                        "probability_up": float("nan"),
                        "expected_move_pct": True,
                    },
                },
            },
        ]
        house = calibrated_house_horizons(analysts)
        # Short cleanly falls back to top-level 5d forecasts
        assert house["short"]["probability_up"] == pytest.approx(0.70, abs=1e-4)
        assert house["short"]["expected_move_pct"] == pytest.approx(2.0, abs=1e-4)
        # Medium NEVER pulls 5d top-level probability/expected move and drops NaN/bool
        assert house["medium"]["stance"] == "BUY"
        assert house["medium"]["probability_up"] is None
        assert house["medium"]["expected_move_pct"] is None

    def test_generate_verdict_strict_quorum_guards_llm_and_computes_calibrated_horizons(self) -> None:
        now_iso = datetime.now(timezone.utc).isoformat()
        # Only 1 BULLISH card + 1 NEUTRAL card -> fails strict quorum (net=1 < 2)
        cards = [
            SignalCardSchema(
                id=1,
                ticker="NVDA",
                agent_id=10,
                signal="BULLISH",
                conviction=5,
                confidence=0.90,
                one_line="Strong breakout above SMA20.",
                validation_score="PASSED",
                created_at=now_iso,
                horizons={
                    "short": {"stance": "BUY", "conviction": 5, "window": "5 trading days"},
                    "medium": {"stance": "BUY", "conviction": 4, "window": "20 trading days", "probability_up": 0.66},
                },
            ),
            SignalCardSchema(
                id=2,
                ticker="NVDA",
                agent_id=11,
                signal="NEUTRAL",
                conviction=3,
                confidence=0.80,
                one_line="Valuation fairly priced.",
                validation_score="PASSED",
                created_at=now_iso,
                horizons={
                    "short": {"stance": "NO_EDGE", "conviction": 1, "window": "5 trading days"},
                    "medium": {"stance": "BUY", "conviction": 4, "window": "20 trading days", "probability_up": 0.62},
                },
            ),
        ]
        agents = [
            SimpleNamespace(id=10, name="Momentum Analyst"),
            SimpleNamespace(id=11, name="Value Analyst"),
        ]
        # Mock LLM aggressively returns BUY with directional forecasts despite lone bullish analyst
        llm_resp = json.dumps({
            "action": "BUY",
            "conviction": 4,
            "probability_up": 0.72,
            "expected_move_pct": 3.1,
            "target_price": 150.0,
            "stop_price": 125.0,
            "deciding_reason": "Momentum is bullish.",
            "summary": "Momentum favors upside.",
            "agreement": "mixed",
            "dissent": "",
            "risk_assessment": "Moderate pullback risk.",
        })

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
            patch.object(chief_strategist, "call_llm", new=MagicMock(return_value=llm_resp)),
        ):
            verdict = asyncio.run(
                chief_strategist.generate_verdict(
                    db=MagicMock(),
                    ticker="NVDA",
                    user_email="desk@example.com",
                    persist=False,
                    use_lessons=False,
                    strict_quorum=True,
                    quorum_policy=DEFAULT_QUORUM_POLICY,
                )
            )

        assert verdict is not None
        # Primary 5d House verdict downgraded to NO_EDGE and stale directional forecasts cleared
        assert verdict.action == "NO_EDGE"
        assert verdict.conviction == 1
        assert verdict.probability_up is None
        assert verdict.expected_move_pct is None
        assert verdict.target_price is None
        assert verdict.stop_price is None
        # Medium 20d horizon had 2v0 agreeing BUY (conv 4,4) -> passes quorum!
        assert verdict.horizons["short"]["stance"] == "NO_EDGE"
        assert verdict.horizons["short"]["probability_up"] is None
        assert verdict.horizons["short"]["expected_move_pct"] is None
        assert verdict.horizons["medium"]["stance"] == "BUY"
        assert verdict.horizons["medium"]["horizon_days"] == 20
        assert verdict.horizons["medium"]["probability_up"] == pytest.approx(0.64, abs=1e-4)

    def test_generate_verdict_no_double_weighting_of_hit_rate_and_n_ge_5_guard(self) -> None:
        """Regression test (audit P1 #1): hit_rate is applied ONCE (not squared) in _house_horizons,
        horizon_rates stays isolated from 5d overall hit_rate, and n < 5 is ignored."""
        now_iso = datetime.now(timezone.utc).isoformat()
        cards = [
            SignalCardSchema(
                id=1,
                ticker="NVDA",
                agent_id=10,
                signal="BULLISH",
                conviction=4,
                confidence=0.90,
                one_line="Breakout confirmed.",
                validation_score="PASSED",
                created_at=now_iso,
                horizons={
                    "short": {"stance": "BUY", "conviction": 4, "window": "5 trading days"},
                    "medium": {"stance": "BUY", "conviction": 4, "window": "20 trading days", "probability_up": 0.65},
                },
            ),
            SignalCardSchema(
                id=2,
                ticker="NVDA",
                agent_id=11,
                signal="BULLISH",
                conviction=4,
                confidence=0.88,
                one_line="Fundamentals supportive.",
                validation_score="PASSED",
                created_at=now_iso,
                horizons={
                    "short": {"stance": "BUY", "conviction": 4, "window": "5 trading days"},
                    "medium": {"stance": "BUY", "conviction": 4, "window": "20 trading days", "probability_up": 0.63},
                },
            ),
        ]
        agents = [
            SimpleNamespace(id=10, name="Momentum Analyst"),
            SimpleNamespace(id=11, name="Value Analyst"),
        ]
        # hit_rate=0.35 (n=10) -> single weight = 0.85 -> 4 * 0.85 = 3.40 >= 3.0 (passes!).
        # Double-weighting would square to 0.7225 -> 4 * 0.7225 = 2.89 < 3.0 (BUG!).
        mock_overall_rates = {
            10: {"n": 10, "hit_rate": 0.35},
            11: {"n": 10, "hit_rate": 0.35},
        }
        mock_horizon_rates: dict = {}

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
            ),
            patch(
                "app.db.repositories.predictions.hit_rates_by_agent",
                new=AsyncMock(return_value=mock_overall_rates),
            ),
            patch(
                "app.db.repositories.predictions.hit_rates_by_agent_horizon",
                new=AsyncMock(return_value=mock_horizon_rates),
            ),
        ):
            verdict = asyncio.run(
                chief_strategist.generate_verdict(
                    db=MagicMock(),
                    ticker="NVDA",
                    user_email="desk@example.com",
                    persist=False,
                    use_lessons=False,
                    strict_quorum=True,
                )
            )

        assert verdict is not None
        assert verdict.action == "BUY"
        assert verdict.horizons["medium"]["stance"] == "BUY"
        assert verdict.horizons["medium"]["quorum_met"] is True
        assert verdict.horizons["medium"]["quorum_detail"]["effective_avg_conviction"] == pytest.approx(3.4, abs=1e-4)

        # Verify distinct 20d horizon_rates is NOT contaminated by 5d overall hit_rate,
        # and n < 5 rates are ignored cleanly.
        cards_low_n = [
            cards[0].model_copy(
                update={
                    "conviction": 3,
                    "horizons": {"medium": {"stance": "BUY", "conviction": 3, "window": "20 trading days"}},
                }
            ),
            cards[1].model_copy(
                update={
                    "conviction": 3,
                    "horizons": {"medium": {"stance": "BUY", "conviction": 3, "window": "20 trading days"}},
                }
            ),
        ]
        # Overall 5d hit_rate is low (0.20, n=10 -> mult 0.70 -> 3*0.70=2.10 -> 5d NO_EDGE),
        # while 20d horizon_rates has n=10 hit_rate=0.70 (mult 1.20 -> 20d BUY!)
        with (
            patch.object(
                chief_strategist.signal_repo,
                "list_signal_cards",
                new=AsyncMock(return_value=(cards_low_n, len(cards_low_n))),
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
            patch(
                "app.db.repositories.predictions.hit_rates_by_agent",
                new=AsyncMock(return_value={10: {"n": 10, "hit_rate": 0.20}, 11: {"n": 10, "hit_rate": 0.20}}),
            ),
            patch(
                "app.db.repositories.predictions.hit_rates_by_agent_horizon",
                new=AsyncMock(return_value={10: {20: {"n": 10, "hit_rate": 0.70}}, 11: {20: {"n": 10, "hit_rate": 0.70}}}),
            ),
        ):
            v_split_h = asyncio.run(
                chief_strategist.generate_verdict(
                    db=MagicMock(),
                    ticker="NVDA",
                    user_email="desk@example.com",
                    persist=False,
                    use_lessons=False,
                    strict_quorum=True,
                )
            )
        assert v_split_h is not None
        assert v_split_h.action == "NO_EDGE"
        assert v_split_h.horizons["medium"]["stance"] == "BUY"
        assert v_split_h.horizons["medium"]["quorum_detail"]["effective_avg_conviction"] == pytest.approx(3.6, abs=1e-4)

        # Sample-size guard n < 5 in calibrated_horizon_verdict ignores tiny-sample hit rates
        low_n_horizon = calibrated_horizon_verdict(
            [
                {"name": "A1", "hit_rates": {20: {"hit_rate": 0.10, "n": 3}}, "horizons": {"medium": {"stance": "BUY", "conviction": 3}}},
                {"name": "A2", "hit_rates": {20: {"hit_rate": 0.10, "n": 4}}, "horizons": {"medium": {"stance": "BUY", "conviction": 3}}},
            ],
            "medium",
        )
        assert low_n_horizon["stance"] == "BUY"
        assert low_n_horizon["quorum_detail"]["effective_avg_conviction"] == pytest.approx(3.0, abs=1e-4)

    def test_generate_verdict_hold_downgrade_clears_target_and_stop_prices(self) -> None:
        """Regression test (audit P1 #2): downgrading LLM BUY to HOLD clears target/stop prices."""
        now_iso = datetime.now(timezone.utc).isoformat()
        cards = [
            SignalCardSchema(id=1, ticker="NVDA", agent_id=10, signal="NEUTRAL", conviction=3, confidence=0.8, one_line="Range-bound.", validation_score="PASSED", created_at=now_iso),
            SignalCardSchema(id=2, ticker="NVDA", agent_id=11, signal="NEUTRAL", conviction=3, confidence=0.8, one_line="Fairly valued.", validation_score="PASSED", created_at=now_iso),
            SignalCardSchema(id=3, ticker="NVDA", agent_id=12, signal="NEUTRAL", conviction=3, confidence=0.8, one_line="Balanced risks.", validation_score="PASSED", created_at=now_iso),
            SignalCardSchema(id=4, ticker="NVDA", agent_id=13, signal="BULLISH", conviction=4, confidence=0.8, one_line="Mild breakout.", validation_score="PASSED", created_at=now_iso),
        ]
        agents = [SimpleNamespace(id=10 + i, name=f"Analyst {i}") for i in range(4)]
        llm_resp = json.dumps({
            "action": "BUY",
            "conviction": 4,
            "probability_up": 0.65,
            "expected_move_pct": 2.0,
            "target_price": 155.0,
            "stop_price": 122.0,
            "deciding_reason": "Bullish tilt.",
            "summary": "Aggressive call.",
            "agreement": "mixed",
        })
        with (
            patch.object(chief_strategist.signal_repo, "list_signal_cards", new=AsyncMock(return_value=(cards, len(cards)))),
            patch.object(chief_strategist.agent_repo, "list_agents", new=AsyncMock(return_value=agents)),
            patch.object(chief_strategist, "call_llm", new=MagicMock(return_value=llm_resp)),
        ):
            verdict = asyncio.run(
                chief_strategist.generate_verdict(
                    db=MagicMock(),
                    ticker="NVDA",
                    user_email="desk@example.com",
                    persist=False,
                    use_lessons=False,
                    strict_quorum=True,
                )
            )
        assert verdict is not None
        assert verdict.action == "HOLD"
        assert verdict.conviction == 2
        assert verdict.target_price is None
        assert verdict.stop_price is None


# ── 3. PIT Macro, Fundamentals & Filings Prompt Rendering + Blinding ─


def _sample_pit_macro() -> dict:
    return {
        "VIXCLS": {
            "spot": 18.4,
            "value": 18.4,
            "date": "2026-06-26",
            "change_5d": 1.2,
            "change_20d": -2.1,
            "regime": "elevated",
        },
        "DGS10": {
            "spot": 4.32,
            "value": 4.32,
            "date": "2026-06-26",
            "change_5d_bps": 6.5,
            "change_20d_bps": -14.0,
            "regime": "moderate",
        },
        "DXY": {
            "spot": 104.8,
            "value": 104.8,
            "date": "2026-06-26",
            "change_5d_pct": 0.45,
            "change_20d_pct": -1.1,
            "regime": "neutral",
        },
        "SPY": {
            "spot": 545.2,
            "value": 545.2,
            "date": "2026-06-26",
            "return_5d_pct": 1.25,
            "return_20d_pct": 3.8,
            "above_sma_50": True,
            "dist_sma_50_pct": 2.9,
            "realized_vol_20d_pct": 12.4,
        },
        "HSI": {
            "spot": 21450.0,
            "value": 21450.0,
            "date": "2026-06-26",
            "return_5d_pct": -0.8,
            "return_20d_pct": 2.1,
            "above_sma_50": True,
            "dist_sma_50_pct": 1.4,
            "realized_vol_20d_pct": 21.8,
        },
        "SECTOR_ETF": {
            "symbol": "SOXX",
            "sector_label": "Semiconductors",
            "benchmark": "SPY",
            "spot": 238.5,
            "date": "2026-06-26",
            "return_5d_pct": 2.6,
            "return_20d_pct": 7.4,
            "excess_5d_pct": 1.35,
            "excess_20d_pct": 3.6,
            "above_sma_50": True,
            "realized_vol_20d_pct": 28.5,
        },
        "_regime": {
            "vix_spot": 18.4,
            "vix_regime": "elevated",
            "treasury_10y_pct": 4.32,
            "treasury_10y_20d_bps": -14.0,
            "dxy_spot": 104.8,
            "dxy_20d_pct": -1.1,
            "spy_above_sma50": True,
            "hsi_above_sma50": True,
            "sector_etf_symbol": "SOXX",
            "sector_excess_5d_pct": 1.35,
            "sector_excess_20d_pct": 3.6,
            "risk_regime": "risk_on",
        },
        "_meta": {
            "source": "Yahoo Finance Macro",
            "api_status": "ok",
            "point_in_time": True,
            "as_of_date": "2026-06-26",
        },
    }


def _sample_pit_fundamentals() -> list[dict]:
    return [
        {
            "ticker": "NVDA",
            "company": "NVIDIA Corp",
            "as_of_date": "2026-06-26",
            "point_in_time": True,
            "source": "SEC EDGAR XBRL",
            "availability": "ok",
            "currency": "USD",
            "ttm_revenue": 130.5e9,
            "yoy_revenue_growth_pct": 68.4,
            "gross_margin_pct": 74.2,
            "operating_margin_pct": 62.1,
            "net_margin_pct": 55.3,
            "fcf_margin_pct": 46.1,
            "ttm_eps": 2.95,
            "pit_pe_ratio": 45.8,
            "free_cash_flow_ttm": 60.2e9,
            "cash_and_equivalents": 38.5e9,
            "total_debt": 8.5e9,
            "latest_filing_form": "10-Q",
            "latest_filing_date": "2026-05-28",
            "latest_period_end": "2026-04-26",
            "days_since_filing": 29,
        }
    ]


def _sample_pit_filings() -> list[dict]:
    return [
        {
            "ticker": "NVDA",
            "company": "NVIDIA Corp",
            "form": "10-Q",
            "type": "10-Q",
            "filing_date": "2026-05-28",
            "date": "2026-05-28",
            "report_date": "2026-04-26",
            "items": [],
            "item_descriptions": [],
            "description": "Quarterly report for period ended 2026-04-26",
            "days_since_filing": 29,
            "accession_number": "0001045810-26-000123",
            "source": "SEC EDGAR",
            "point_in_time": True,
            "as_of_date": "2026-06-26",
        },
        {
            "ticker": "NVDA",
            "company": "NVIDIA Corp",
            "form": "8-K",
            "type": "8-K",
            "filing_date": "2026-05-22",
            "date": "2026-05-22",
            "report_date": "2026-05-22",
            "items": ["2.02", "9.01"],
            "item_descriptions": ["2.02 Results of Operations", "9.01 Financial Statements and Exhibits"],
            "description": "Quarterly earnings release",
            "days_since_filing": 35,
            "accession_number": "0001045810-26-000110",
            "source": "SEC EDGAR",
            "point_in_time": True,
            "as_of_date": "2026-06-26",
        },
    ]


class TestPitPromptRenderingAndCalibration:
    def test_build_analysis_prompt_renders_pit_macro_fundamentals_and_filings(self) -> None:
        sector = {
            "name": "NVDA — NVIDIA",
            "description": "Semiconductors / AI",
            "tickers": ["NVDA"],
            "supply_chain_map": {},
        }
        prices = [{"ticker": "NVDA", "price": 135.0, "change_1w_pct": 2.4, "change_1m_pct": 8.1}]
        technicals = [
            {
                "ticker": "NVDA",
                "current_price": 135.0,
                "rsi_14": 73.5,
                "bb_position": 0.92,
                "sma_20": 129.0,
                "sma_50": 122.0,
                "above_sma_50": True,
                "volatility_20d": 2.3,
                "excess_5d_pct": 1.2,
                "excess_21d_pct": 4.3,
                "excess_63d_pct": 11.8,
            }
        ]
        prompt = build_analysis_prompt(
            sector,
            [],
            prices,
            _sample_pit_filings(),
            technicals,
            macro=_sample_pit_macro(),
            fundamentals=_sample_pit_fundamentals(),
        )
        # Macro regime rendered cleanly
        assert "## CROSS-ASSET MACRO & SECTOR REGIME" in prompt
        assert "VIX (^VIX)" in prompt and "18.40" in prompt
        assert "US 10Y Treasury (^TNX)" in prompt and "4.32%" in prompt and "-14.0 bps" in prompt
        assert "US Dollar Index (DXY)" in prompt and "104.80" in prompt
        assert "Sector ETF (SOXX — Semiconductors)" in prompt and "+3.60% vs SPY" in prompt
        assert "Risk Regime: RISK_ON" in prompt

        # SEC XBRL PIT Fundamentals rendered cleanly
        assert "## POINT-IN-TIME FUNDAMENTALS (SEC XBRL)" in prompt
        assert "TTM Revenue: $130.50B" in prompt
        assert "YoY Revenue Growth: +68.4%" in prompt
        assert "Gross: 74.2%" in prompt and "Operating: 62.1%" in prompt
        assert "TTM EPS: $2.95" in prompt and "PIT Trailing P/E: 45.8x" in prompt
        assert "TTM FCF: $60.20B" in prompt
        assert "Cash: $38.50B" in prompt and "Total Debt: $8.50B" in prompt
        assert "[SOURCE: SEC NVDA 10-Q, filed 2026-05-28, 29d prior]" in prompt

        # PIT Filings rendered cleanly
        assert "## RECENT SEC FILINGS" in prompt
        assert "NVDA: 8-K (filed 2026-05-22, period 2026-05-22, 35d prior)" in prompt
        assert "2.02 Results of Operations" in prompt

        # Quantitative regime anchors include Bollinger extreme & 3m RS & Cross-Asset Context
        assert "BB 0.92 (upper-extreme mean-reversion risk)" in prompt
        assert "3m rel. strength +11.8%" in prompt
        assert "Cross-Asset Context:" in prompt

        # Pure US basket MUST NOT emit HK$ or HKEX currency guardrail even when HSI is in macro
        assert "HK$" not in prompt
        assert "CURRENCY GUARDRAIL" not in prompt

    def test_unavailable_hkex_fundamentals_and_negative_eps_formatting(self) -> None:
        hk_fund = [
            {
                "ticker": "0700.HK",
                "availability": "unavailable_hkex_pit",
                "point_in_time": True,
            }
        ]
        rendered_hk = format_pit_fundamentals_section(hk_fund)
        assert "unavailable_hkex_pit" in rendered_hk
        assert "NO_EDGE" in rendered_hk

        neg_eps_fund = [
            {
                "ticker": "RKLB",
                "availability": "ok",
                "currency": "USD",
                "ttm_revenue": 420e6,
                "ttm_eps": -0.38,
                "pit_pe_ratio": -12.4,  # negative P/E must be omitted
                "free_cash_flow_ttm": -115e6,
            }
        ]
        rendered_neg = format_pit_fundamentals_section(neg_eps_fund)
        assert "TTM EPS: -$0.38" in rendered_neg
        assert "$-0.38" not in rendered_neg
        assert "PIT Trailing P/E" not in rendered_neg
        assert "TTM FCF: -$115.0M" in rendered_neg

    def test_hkex_pit_fundamentals_never_mislabels_hk_dollar_or_sec_source(self) -> None:
        """Regression test (audit P1 #3): HKEX statements respect explicit reporting currency
        (CNY/USD/HKEX_REPORTED vs explicit HKD) and never falsely attribute to SEC XBRL."""
        hk_reported = [
            {
                "ticker": "0700.HK",
                "availability": "ok",
                "source": "yfinance_hkex_statements_lagged_60d",
                "currency": "HKEX_REPORTED",
                "ttm_revenue": 660.0e9,
                "yoy_revenue_growth_pct": 8.4,
                "gross_margin_pct": 52.9,
                "operating_margin_pct": 31.2,
                "ttm_eps": 21.5,
                "pit_pe_ratio": None,
                "free_cash_flow_ttm": 180.0e9,
                "cash_and_equivalents": 132.5e9,
                "total_debt": 350.0e9,
                "latest_filing_form": "HKEX_ANNUAL",
                "latest_filing_date": "2026-03-01",
                "latest_period_end": "2025-12-31",
                "days_since_filing": 117,
            }
        ]
        rendered_rep = format_pit_fundamentals_section(hk_reported)
        assert "## POINT-IN-TIME FUNDAMENTALS\n" in rendered_rep
        assert "(SEC XBRL)" not in rendered_rep
        assert re.search(r"\bSEC\b", rendered_rep) is None
        assert "yfinance_hkex_statements_lagged_60d" in rendered_rep
        assert "TTM Revenue: 660.00B (reported ccy)" in rendered_rep
        assert "TTM EPS: 21.50 (reported ccy)" in rendered_rep
        assert "TTM FCF: 180.00B (reported ccy)" in rendered_rep
        assert "HK$660" not in rendered_rep
        assert "HK$21.50" not in rendered_rep

        # Explicit CNY on 0700.HK -> CNY prefix, ZERO HK$
        hk_cny = [{**hk_reported[0], "currency": "CNY"}]
        rendered_cny = format_pit_fundamentals_section(hk_cny)
        assert "TTM Revenue: CNY 660.00B" in rendered_cny
        assert "TTM EPS: CNY 21.50" in rendered_cny
        assert "HK$" not in rendered_cny

        # Explicit USD on 1299.HK (AIA reports in USD) -> $ prefix, ZERO HK$
        hk_usd = [{**hk_reported[0], "ticker": "1299.HK", "currency": "USD", "ttm_revenue": 18.0e9, "ttm_eps": 0.62}]
        rendered_usd = format_pit_fundamentals_section(hk_usd)
        assert "TTM Revenue: $18.00B" in rendered_usd
        assert "TTM EPS: $0.62" in rendered_usd
        assert "HK$" not in rendered_usd
        assert re.search(r"\bSEC\b", rendered_usd) is None

        # Explicit HKD -> HK$ prefix is allowed
        hk_hkd = [{**hk_reported[0], "ticker": "0005.HK", "currency": "HKD", "ttm_revenue": 45.0e9, "ttm_eps": 6.2}]
        rendered_hkd = format_pit_fundamentals_section(hk_hkd)
        assert "TTM Revenue: HK$45.00B" in rendered_hkd
        assert "TTM EPS: HK$6.20" in rendered_hkd
        assert re.search(r"\bSEC\b", rendered_hkd) is None

    def test_blinded_prompt_scrubs_identifiers_and_absolute_dollar_fundamentals(self) -> None:
        sector = {
            "name": "ASSET_01 — ASSET_01",
            "description": "ASSET_01 (ASSET_01) — Blinded Equity.",
            "tickers": ["ASSET_01"],
            "supply_chain_map": {},
        }
        prices = [{"ticker": "ASSET_01", "price": 245.5, "currency": "CCY", "change_1w_pct": 1.8, "change_1m_pct": 5.2}]
        technicals = [{"ticker": "ASSET_01", "current_price": 245.5, "rsi_14": 54.0, "sma_50": 230.0, "above_sma_50": True}]
        fund = [
            {
                **_sample_pit_fundamentals()[0],
                "ticker": "ASSET_01",
                "company": "ASSET_01",
                "currency": "CCY",
                "cash_and_equivalents": 40.0e9,
                "total_debt": 10.0e9,
            }
        ]
        filings = [
            {
                **_sample_pit_filings()[1],
                "ticker": "ASSET_01",
                "company": "ASSET_01",
                "filing_date": "2036-05-22",
                "date": "2036-05-22",
                "report_date": "2036-05-22",
            }
        ]
        macro = _sample_pit_macro()
        macro["_meta"]["as_of_date"] = "2036-06-26"
        for k in ("VIXCLS", "DGS10", "DXY", "SPY", "HSI", "SECTOR_ETF"):
            macro[k]["date"] = "2036-06-26"

        prompt = build_analysis_prompt(
            sector,
            [],
            prices,
            filings,
            technicals,
            macro=macro,
            fundamentals=fund,
            blinded=True,
        )

        # Dimensionless ratios and regime cues MUST remain available to analysts
        assert "YoY Revenue Growth: +68.4%" in prompt
        assert "Gross: 74.2%" in prompt
        assert "PIT Trailing P/E: 45.8x" in prompt
        assert "Cash/Debt Ratio: 4.00x" in prompt
        assert "Sector Peer Basket" in prompt
        assert "BENCH_01" in prompt
        assert "Risk Regime: RISK_ON" in prompt

        # Identifiers, benchmarks, currencies, and absolute dollar scale MUST NOT leak
        for forbidden in (
            "SPY",
            "S&P 500",
            "Hang Seng",
            "HSI",
            "SOXX",
            "Semiconductors",
            "HK$",
            "US$",
            "HKD",
            "USD",
            "130.50B",
            "60.20B",
            "40.00B",
            "2.95",
            "0001045810",
            "NVDA",
            "NVIDIA",
        ):
            assert forbidden not in prompt, f"Blinded prompt leaked forbidden token: {forbidden!r}"
        assert re.search(r"\bSEC\b", prompt) is None, "Blinded prompt leaked standalone 'SEC' token"

    def test_empty_or_unavailable_macro_and_fundamentals_render_empty(self) -> None:
        assert format_pit_macro_section(None) == ""
        assert format_pit_macro_section({}) == ""
        assert format_pit_macro_section({"_meta": {"api_status": "unavailable"}}) == ""
        assert format_pit_fundamentals_section(None) == ""
        assert format_pit_fundamentals_section([]) == ""
        assert "No recent filings" in format_pit_filings_section([])

    def test_calibrated_lenses_and_decision_json_contract_compatibility(self) -> None:
        # Specialist lenses distinguish 5 trading days vs 20 trading days and reward NO_EDGE
        for name, prompt in (
            ("VALUE_ANALYST_PROMPT", VALUE_ANALYST_PROMPT),
            ("MOMENTUM_ANALYST_PROMPT", MOMENTUM_ANALYST_PROMPT),
            ("RISK_ANALYST_PROMPT", RISK_ANALYST_PROMPT),
            ("SHARED_OUTPUT_CONTRACT", SHARED_OUTPUT_CONTRACT),
            ("SYSTEM_PROMPT_ANALYST", SYSTEM_PROMPT_ANALYST),
        ):
            assert "5 trading days" in prompt, f"{name} missing 5 trading days calibration"
            assert "20 trading days" in prompt, f"{name} missing 20 trading days calibration"
            assert "NO_EDGE" in prompt, f"{name} missing NO_EDGE calibration"

        assert "Bollinger" in MOMENTUM_ANALYST_PROMPT
        assert "mean-revert" in MOMENTUM_ANALYST_PROMPT.lower()
        assert "Bollinger" in SHARED_OUTPUT_CONTRACT
        assert "mean-reversion" in SHARED_OUTPUT_CONTRACT.lower()
        assert "quorum" in CHIEF_STRATEGIST_PROMPT.lower()

        # Zero overfitting to 2026 backtest tickers/dates inside calibration prompts
        for prompt in (
            VALUE_ANALYST_PROMPT,
            MOMENTUM_ANALYST_PROMPT,
            RISK_ANALYST_PROMPT,
            CHIEF_STRATEGIST_PROMPT,
            DECISION_JSON_CONTRACT,
        ):
            for banned in ("2026-", "0700.HK", "3690.HK", "9988.HK", "1299.HK", "TSLA", "LLY"):
                assert banned not in prompt

        # Confirm extract_structured_call & extract_horizons cleanly parse multi-horizon
        # JSON carrying optional probability_up / expected_move_pct on short & medium
        sample_llm_output = """## SIGNAL CARD
Signal: BULLISH
Conviction: 4/5

## DECISION JSON
```json
{
  "signal": "BULLISH",
  "conviction": 4,
  "probability_up": 0.64,
  "expected_move_pct": 2.1,
  "horizon_days": 5,
  "catalyst": "Volume breakout above SMA50",
  "risk": "Closes back below SMA20",
  "invalidation_price": 128.0,
  "horizons": {
    "short": {
      "window": "5 trading days",
      "stance": "BUY",
      "conviction": 4,
      "probability_up": 0.64,
      "expected_move_pct": 2.1,
      "why": "Confirmed breakout with sector RS.",
      "invalidated_if": "Closes below 128.0"
    },
    "medium": {
      "window": "20 trading days",
      "stance": "BUY",
      "conviction": 4,
      "probability_up": 0.67,
      "expected_move_pct": 5.8,
      "why": "Strong margins, SMA50 uptrend, and calm VIX.",
      "invalidated_if": "Loses SMA50 or sector RS turns negative"
    },
    "long": {
      "window": "6-12 months",
      "stance": "HOLD",
      "conviction": 2,
      "why": "Multiple already prices strong growth.",
      "invalidated_if": "Margins compress"
    }
  }
}
```
"""
        extracted = extract_structured_call(sample_llm_output)
        assert extracted["signal"] == "BULLISH"
        assert extracted["conviction"] == 4
        assert extracted["probability_up"] == pytest.approx(0.64)
        assert extracted["expected_move_pct"] == pytest.approx(2.1)
        horizons = extract_horizons(sample_llm_output)
        assert horizons["short"]["stance"] == "BUY"
        assert horizons["short"]["window"] == "5 trading days"
        assert horizons["medium"]["stance"] == "BUY"
        assert horizons["medium"]["window"] == "20 trading days"
        assert horizons["long"]["stance"] == "HOLD"
