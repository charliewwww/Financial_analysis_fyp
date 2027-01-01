"""Comprehensive tests for the Institutional Alpha-Desk + Risk-Overlay Verdict Engine,
calibrated Value/Risk specialist personas, and PIT filing_excerpts prompt rendering/blinding.
"""

from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path
from typing import Any

import pytest

_BACKEND_DIR = str(Path(__file__).resolve().parents[1])
_REPO_ROOT = str(Path(__file__).resolve().parents[2])
if _BACKEND_DIR not in sys.path:
    sys.path.insert(0, _BACKEND_DIR)
if _REPO_ROOT not in sys.path:
    sys.path.append(_REPO_ROOT)

from app.core.builtin_agents import (  # noqa: E402
    BUILTIN_AGENTS,
    RISK_ANALYST_PROMPT,
    VALUE_ANALYST_PROMPT,
)
from app.schemas.analysis import ChiefVerdictAnalystView, ChiefVerdictResponse  # noqa: E402
from app.services.chief_strategist import (  # noqa: E402
    DEFAULT_ALPHA_RISK_OVERLAY_POLICY,
    AlphaRiskOverlayPolicy,
    AlphaRiskOverlayVerdictResponse,
    QuorumPolicy,
    _rule_based_verdict,
    alpha_risk_overlay_horizon_verdict,
    alpha_risk_overlay_verdict,
    calibrated_horizon_verdict,
    calibrated_rule_based_verdict,
    evaluate_live_alpha_risk_overlay,
)
from utils.prompts import (  # noqa: E402
    build_analysis_prompt,
    format_market_data_for_prompt,
    format_pit_filing_excerpts_section,
)

TS = "2026-06-26T00:00:00+00:00"


def _view(
    name: str,
    signal: str,
    conviction: int = 4,
    *,
    agent_id: int | None = None,
    one_line: str = "",
) -> ChiefVerdictAnalystView:
    return ChiefVerdictAnalystView(
        agent_id=agent_id,
        agent_name=name,
        signal=signal,
        conviction=conviction,
        one_line=one_line or f"{name} view.",
    )


def _assert_json_safe_no_nan(obj: Any) -> None:
    dumped = json.dumps(obj, allow_nan=False)
    assert isinstance(dumped, str) and len(dumped) > 0


# ── 1. Role Separation & Alpha Panel Consensus ──────────────────────


class TestRoleSeparationAndAlphaConsensus:
    def test_role_separation_excludes_risk_analyst_from_directional_tally(self) -> None:
        views = [
            _view("Supply Chain Analyst", "BULLISH", 4, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 4, agent_id=2),
            _view("Value Analyst", "HOLD", 3, agent_id=3),
            _view("Risk Analyst", "BEARISH", 3, agent_id=4),
        ]
        verdict = alpha_risk_overlay_verdict("NVDA", views, generated_at=TS)
        assert isinstance(verdict, ChiefVerdictResponse)
        assert isinstance(verdict, AlphaRiskOverlayVerdictResponse)
        assert verdict.action == "BUY"
        assert verdict.conviction == 4
        assert verdict.agreement == "aligned"
        meta = verdict.overlay_metadata
        assert meta["alpha_agree"] == 2
        assert meta["alpha_oppose"] == 0
        assert meta["alpha_panel_size"] == 3
        assert meta["risk_overlay_present"] is True
        assert meta["risk_overlay_action"] == "SELL"
        assert meta["risk_gate_reason"] is None
        assert meta["gating_passed"] is True

        # Case-insensitive "risk" matching (e.g., Chief Risk Officer)
        custom_risk = [
            _view("Supply Chain Analyst", "BULLISH", 4),
            _view("Momentum Analyst", "BULLISH", 4),
            _view("Chief RISK Officer", "BEARISH", 3),
        ]
        verdict_cro = alpha_risk_overlay_verdict("NVDA", custom_risk, generated_at=TS)
        assert verdict_cro.action == "BUY"
        assert verdict_cro.overlay_metadata["alpha_panel_size"] == 2
        assert verdict_cro.overlay_metadata["risk_overlay_present"] is True

    def test_risk_analyst_alone_or_with_single_alpha_never_triggers_sell(self) -> None:
        # 1 Alpha BEARISH + Risk Analyst BEARISH conv 5 -> still only 1 alpha (< 2) -> NO_EDGE
        one_alpha_plus_risk = [
            _view("Value Analyst", "BEARISH", 5, agent_id=1),
            _view("Supply Chain Analyst", "NO_EDGE", 1, agent_id=2),
            _view("Momentum Analyst", "HOLD", 2, agent_id=3),
            _view("Risk Analyst", "BEARISH", 5, agent_id=4),
        ]
        v1 = alpha_risk_overlay_verdict("NVDA", one_alpha_plus_risk, generated_at=TS)
        assert v1.action == "NO_EDGE"
        assert v1.conviction <= 2
        assert v1.overlay_metadata["alpha_agree"] == 1
        assert v1.overlay_metadata["risk_gate_reason"] == "insufficient_alpha_quorum"

        # Risk-only bench (0 Alpha Panel specialists) -> graceful NO_EDGE
        risk_only = [_view("Risk Analyst", "BEARISH", 5, agent_id=4)]
        v_risk_only = alpha_risk_overlay_verdict("NVDA", risk_only, generated_at=TS)
        assert v_risk_only.action == "NO_EDGE"
        assert v_risk_only.conviction == 1
        assert v_risk_only.probability_up is None
        assert v_risk_only.expected_move_pct is None
        assert v_risk_only.overlay_metadata["risk_gate_reason"] == "no_alpha_panel"
        assert v_risk_only.overlay_metadata["risk_overlay_action"] == "SELL"

        # Empty bench -> graceful NO_EDGE
        v_empty = alpha_risk_overlay_verdict("NVDA", [], generated_at=TS)
        assert v_empty.action == "NO_EDGE"
        assert v_empty.overlay_metadata["risk_gate_reason"] == "no_alpha_panel"

    def test_two_of_three_alpha_consensus_passes_with_hold_or_no_edge_abstention(self) -> None:
        # 2 BUY + 1 HOLD -> 2/3 = 0.6667 >= 0.66 -> BUY
        views_buy = [
            _view("Supply Chain Analyst", "BULLISH", 4, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 3, agent_id=2),
            _view("Value Analyst", "HOLD", 4, agent_id=3),
            _view("Risk Analyst", "NEUTRAL", 2, agent_id=4),
        ]
        v_buy = alpha_risk_overlay_verdict("MSFT", views_buy, generated_at=TS)
        assert v_buy.action == "BUY"
        assert v_buy.overlay_metadata["alpha_agree"] == 2
        assert v_buy.overlay_metadata["alpha_oppose"] == 0
        assert v_buy.overlay_metadata["alpha_weighted_share"] == pytest.approx(2 / 3, abs=1e-4)
        assert v_buy.overlay_metadata["alpha_mean_conviction"] == pytest.approx(3.5, abs=1e-4)

        # 2 SELL + 1 NO_EDGE + Risk BEARISH -> SELL
        views_sell = [
            _view("Supply Chain Analyst", "BEARISH", 4, agent_id=1),
            _view("Momentum Analyst", "BEARISH", 3, agent_id=2),
            _view("Value Analyst", "NO_EDGE", 1, agent_id=3),
            _view("Risk Analyst", "BEARISH", 5, agent_id=4),
        ]
        v_sell = alpha_risk_overlay_verdict("0700.HK", views_sell, generated_at=TS)
        assert v_sell.action == "SELL"
        assert v_sell.overlay_metadata["alpha_agree"] == 2
        assert v_sell.overlay_metadata["risk_gate_reason"] is None

    def test_opposing_alpha_specialist_blocks_consensus(self) -> None:
        # Default max_alpha_oppose=0: 2 BUY vs 1 SELL -> NO_EDGE
        views_split = [
            _view("Supply Chain Analyst", "BULLISH", 4, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 4, agent_id=2),
            _view("Value Analyst", "BEARISH", 3, agent_id=3),
            _view("Risk Analyst", "NEUTRAL", 2, agent_id=4),
        ]
        v_blocked = alpha_risk_overlay_verdict("NVDA", views_split, generated_at=TS)
        assert v_blocked.action == "NO_EDGE"
        assert v_blocked.overlay_metadata["alpha_agree"] == 2
        assert v_blocked.overlay_metadata["alpha_oppose"] == 1
        assert v_blocked.overlay_metadata["risk_gate_reason"] == "alpha_opposition"

        # Custom max_alpha_oppose=1: 2 BUY(4,4) vs 1 SELL(4) has share 8/12 = 0.6667 >= 0.66 -> PASS
        relaxed = AlphaRiskOverlayPolicy(max_alpha_oppose=1)
        v_pass = alpha_risk_overlay_verdict(
            "NVDA",
            [
                _view("Supply Chain Analyst", "BULLISH", 4),
                _view("Momentum Analyst", "BULLISH", 4),
                _view("Value Analyst", "BEARISH", 4),
            ],
            generated_at=TS,
            policy=relaxed,
        )
        assert v_pass.action == "BUY"

        # Even with max_alpha_oppose=1, 2 BUY(3,3) vs 1 SELL(5) has directional share 6/11 = 0.5455 < 0.66 -> BLOCK
        v_share_block = alpha_risk_overlay_verdict(
            "NVDA",
            [
                _view("Supply Chain Analyst", "BULLISH", 3),
                _view("Momentum Analyst", "BULLISH", 3),
                _view("Value Analyst", "BEARISH", 5),
            ],
            generated_at=TS,
            policy=relaxed,
        )
        assert v_share_block.action == "NO_EDGE"
        assert v_share_block.overlay_metadata["risk_gate_reason"] == "insufficient_alpha_weighted_share"

    def test_alpha_weighted_share_respects_validation_weights(self) -> None:
        # 2 agreeing BUY (one penalized to 0.5x) + 1 NO_EDGE (1.0x) -> 1.5 / 2.5 = 0.60 < 0.66 -> NO_EDGE
        views = [
            _view("Supply Chain Analyst", "BULLISH", 4, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 4, agent_id=2),
            _view("Value Analyst", "NO_EDGE", 1, agent_id=3),
            _view("Risk Analyst", "NEUTRAL", 2, agent_id=4),
        ]
        verdict = alpha_risk_overlay_verdict(
            "NVDA",
            views,
            generated_at=TS,
            weights={1: 0.5, 2: 1.0, 3: 1.0, 4: 1.0},
        )
        assert verdict.action == "NO_EDGE"
        assert verdict.overlay_metadata["alpha_weighted_share"] == pytest.approx(0.60, abs=1e-4)
        assert verdict.overlay_metadata["risk_gate_reason"] == "insufficient_alpha_weighted_share"

    def test_alpha_mean_conviction_gate_and_validation_penalty_guard(self) -> None:
        # Mean conviction 2.5 < 3.0 -> NO_EDGE
        low_conv = [
            _view("Supply Chain Analyst", "BULLISH", 3, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 2, agent_id=2),
            _view("Value Analyst", "NO_EDGE", 1, agent_id=3),
        ]
        v_low = alpha_risk_overlay_verdict("NVDA", low_conv, generated_at=TS)
        assert v_low.action == "NO_EDGE"
        assert v_low.overlay_metadata["risk_gate_reason"] == "low_alpha_conviction"

        # 2/2 agreeing conv 4 both penalized 0.5x -> effective conv 2.0 < 3.0 -> NO_EDGE
        warned = [
            _view("Supply Chain Analyst", "BULLISH", 4, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 4, agent_id=2),
        ]
        v_warned = alpha_risk_overlay_verdict(
            "NVDA", warned, generated_at=TS, weights={1: 0.5, 2: 0.5}
        )
        assert v_warned.action == "NO_EDGE"
        assert v_warned.overlay_metadata["risk_gate_reason"] == "low_alpha_conviction"

        # Boosted weights cannot push conv 2/5 above 3.0 threshold
        boosted = [
            _view("Supply Chain Analyst", "BULLISH", 2, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 2, agent_id=2),
        ]
        v_boosted = alpha_risk_overlay_verdict(
            "NVDA", boosted, generated_at=TS, weights={1: 1.8, 2: 1.8}
        )
        assert v_boosted.action == "NO_EDGE"
        assert v_boosted.overlay_metadata["risk_gate_reason"] == "low_alpha_conviction"


# ── 2. Risk Overlay Gates (High-VIX, Risk Officer Veto, Cost Hurdle) ─


class TestRiskOverlayGates:
    def test_high_vix_gate_blocks_two_of_three_and_allows_three_of_three_unanimous(self) -> None:
        two_of_three = [
            _view("Supply Chain Analyst", "BULLISH", 4, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 4, agent_id=2),
            _view("Value Analyst", "HOLD", 3, agent_id=3),
            _view("Risk Analyst", "NEUTRAL", 2, agent_id=4),
        ]
        # Calm VIX < 20 -> passes
        v_calm = alpha_risk_overlay_verdict("NVDA", two_of_three, generated_at=TS, vix_level=19.9)
        assert v_calm.action == "BUY"
        assert v_calm.overlay_metadata["vix_level"] == pytest.approx(19.9)
        assert v_calm.overlay_metadata["risk_gate_reason"] is None

        # Exact boundary VIX == 20.0 with 2/3 alpha -> gated to NO_EDGE
        v_high_blocked = alpha_risk_overlay_verdict("NVDA", two_of_three, generated_at=TS, vix_level=20.0)
        assert v_high_blocked.action == "NO_EDGE"
        assert v_high_blocked.conviction <= 2
        assert "High-VIX risk gate" in v_high_blocked.deciding_reason
        assert v_high_blocked.overlay_metadata["risk_gate_reason"] == "high_vix_gate"
        assert v_high_blocked.overlay_metadata["vix_level"] == pytest.approx(20.0)

        # Unanimous 3/3 alpha BUY passes even at VIX = 28.5
        three_of_three_buy = [
            _view("Supply Chain Analyst", "BULLISH", 4, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 4, agent_id=2),
            _view("Value Analyst", "BULLISH", 4, agent_id=3),
            _view("Risk Analyst", "NEUTRAL", 3, agent_id=4),
        ]
        v_high_pass_buy = alpha_risk_overlay_verdict(
            "NVDA", three_of_three_buy, generated_at=TS, vix_level=28.5
        )
        assert v_high_pass_buy.action == "BUY"
        assert v_high_pass_buy.overlay_metadata["alpha_agree"] == 3
        assert v_high_pass_buy.overlay_metadata["risk_gate_reason"] is None

        # Unanimous 3/3 alpha SELL also passes at VIX = 28.5
        three_of_three_sell = [
            _view("Supply Chain Analyst", "BEARISH", 4, agent_id=1),
            _view("Momentum Analyst", "BEARISH", 4, agent_id=2),
            _view("Value Analyst", "BEARISH", 4, agent_id=3),
            _view("Risk Analyst", "BEARISH", 4, agent_id=4),
        ]
        v_high_pass_sell = alpha_risk_overlay_verdict(
            "NVDA", three_of_three_sell, generated_at=TS, vix_level=28.5
        )
        assert v_high_pass_sell.action == "SELL"
        assert v_high_pass_sell.overlay_metadata["risk_gate_reason"] is None

    def test_risk_officer_conviction_4_vetoes_non_unanimous_buy_while_conviction_3_allows(self) -> None:
        base_alpha = [
            _view("Supply Chain Analyst", "BULLISH", 4, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 4, agent_id=2),
            _view("Value Analyst", "NO_EDGE", 1, agent_id=3),
        ]

        # Risk Analyst BEARISH conviction 3 -> NOT a veto (< 4) -> BUY passes
        v_non_veto = alpha_risk_overlay_verdict(
            "NVDA",
            [*base_alpha, _view("Risk Analyst", "BEARISH", 3, agent_id=4)],
            generated_at=TS,
        )
        assert v_non_veto.action == "BUY"
        assert v_non_veto.overlay_metadata["risk_overlay_action"] == "SELL"
        assert v_non_veto.overlay_metadata["risk_gate_reason"] is None

        # Risk Analyst BEARISH conviction 4 -> tail-risk veto on 2/3 BUY -> NO_EDGE
        v_veto_4 = alpha_risk_overlay_verdict(
            "NVDA",
            [*base_alpha, _view("Risk Analyst", "BEARISH", 4, agent_id=4)],
            generated_at=TS,
        )
        assert v_veto_4.action == "NO_EDGE"
        assert v_veto_4.conviction <= 2
        assert "Risk Officer tail-risk veto" in v_veto_4.deciding_reason
        assert v_veto_4.overlay_metadata["risk_gate_reason"] == "risk_officer_veto"

        # Risk Analyst AVOID conviction 5 -> tail-risk veto -> NO_EDGE
        v_veto_5 = alpha_risk_overlay_verdict(
            "NVDA",
            [*base_alpha, _view("Risk Analyst", "AVOID", 5, agent_id=4)],
            generated_at=TS,
        )
        assert v_veto_5.action == "NO_EDGE"
        assert v_veto_5.overlay_metadata["risk_gate_reason"] == "risk_officer_veto"

    def test_risk_officer_non_explicit_veto_does_not_block_unanimous_buy_or_sell_consensus(self) -> None:
        # 3/3 unanimous Alpha BUY overrides non-explicit Risk Officer conviction 5
        unanimous_buy = [
            _view("Supply Chain Analyst", "BULLISH", 4, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 4, agent_id=2),
            _view("Value Analyst", "BULLISH", 4, agent_id=3),
            _view("Risk Analyst", "BEARISH", 5, agent_id=4),
        ]
        v_unam = alpha_risk_overlay_verdict("NVDA", unanimous_buy, generated_at=TS)
        assert v_unam.action == "BUY"
        assert v_unam.overlay_metadata["alpha_agree"] == 3
        assert v_unam.overlay_metadata["risk_gate_reason"] is None

        # 2/3 Alpha SELL with Risk Analyst BEARISH 5 -> SELL passes (not opposing BUY)
        sell_consensus = [
            _view("Supply Chain Analyst", "BEARISH", 4, agent_id=1),
            _view("Momentum Analyst", "BEARISH", 4, agent_id=2),
            _view("Value Analyst", "HOLD", 3, agent_id=3),
            _view("Risk Analyst", "BEARISH", 5, agent_id=4),
        ]
        v_sell = alpha_risk_overlay_verdict("0700.HK", sell_consensus, generated_at=TS)
        assert v_sell.action == "SELL"
        assert v_sell.overlay_metadata["risk_gate_reason"] is None

    def test_risk_officer_explicit_veto_directional_flag_always_gates_to_no_edge(self) -> None:
        # Explicit veto_directional=True blocks even 3/3 unanimous BUY and 3/3 unanimous SELL
        unam_buy_dicts = [
            {"agent_name": "Supply Chain Analyst", "signal": "BULLISH", "conviction": 5, "expected_move_pct": 4.0},
            {"agent_name": "Momentum Analyst", "signal": "BULLISH", "conviction": 5, "expected_move_pct": 3.5},
            {"agent_name": "Value Analyst", "signal": "BULLISH", "conviction": 4, "expected_move_pct": 3.0},
            {"agent_name": "Risk Analyst", "signal": "NEUTRAL", "conviction": 2, "veto_directional": True},
        ]
        v_buy = alpha_risk_overlay_verdict("NVDA", unam_buy_dicts, generated_at=TS)
        assert v_buy.action == "NO_EDGE"
        assert v_buy.probability_up is None
        assert v_buy.expected_move_pct is None
        assert "Risk Officer tail-risk veto" in v_buy.deciding_reason
        assert v_buy.overlay_metadata["risk_gate_reason"] == "risk_officer_veto"
        assert v_buy.overlay_metadata["risk_veto_flag"] is True

        unam_sell_dicts = [
            {"agent_name": "Supply Chain Analyst", "signal": "BEARISH", "conviction": 4},
            {"agent_name": "Momentum Analyst", "signal": "BEARISH", "conviction": 4},
            {"agent_name": "Value Analyst", "signal": "BEARISH", "conviction": 4},
            {"agent_name": "Risk Analyst", "signal": "BEARISH", "conviction": 3, "veto_directional": True},
        ]
        v_sell = alpha_risk_overlay_verdict("NVDA", unam_sell_dicts, generated_at=TS)
        assert v_sell.action == "NO_EDGE"
        assert v_sell.overlay_metadata["risk_gate_reason"] == "risk_officer_veto"

    def test_cost_hurdle_gate_us_15bps_vs_hkex_40bps(self) -> None:
        buy_views = [
            _view("Supply Chain Analyst", "BULLISH", 4, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 4, agent_id=2),
            _view("Value Analyst", "NO_EDGE", 1, agent_id=3),
            _view("Risk Analyst", "NEUTRAL", 2, agent_id=4),
        ]
        # US 15 bps -> hurdle = 2.5 * 0.15% = 0.375%
        v_us_block = alpha_risk_overlay_verdict(
            "NVDA", buy_views, generated_at=TS, round_trip_cost_bps=15.0, expected_move_pct=0.35
        )
        assert v_us_block.action == "NO_EDGE"
        assert v_us_block.expected_move_pct is None
        assert "Cost-hurdle gate" in v_us_block.deciding_reason
        assert v_us_block.overlay_metadata["cost_hurdle_pct"] == pytest.approx(0.375)
        assert v_us_block.overlay_metadata["risk_gate_reason"] == "cost_hurdle_gate"

        v_us_pass_boundary = alpha_risk_overlay_verdict(
            "NVDA", buy_views, generated_at=TS, round_trip_cost_bps=15.0, expected_move_pct=0.375
        )
        assert v_us_pass_boundary.action == "BUY"
        assert v_us_pass_boundary.expected_move_pct == pytest.approx(0.375)
        assert v_us_pass_boundary.overlay_metadata["cost_hurdle_pct"] == pytest.approx(0.375)
        assert v_us_pass_boundary.overlay_metadata["risk_gate_reason"] is None

        # HKEX 40 bps -> hurdle = 2.5 * 0.40% = 1.00%
        v_hk_block = alpha_risk_overlay_verdict(
            "0700.HK", buy_views, generated_at=TS, round_trip_cost_bps=40.0, expected_move_pct=0.85
        )
        assert v_hk_block.action == "NO_EDGE"
        assert v_hk_block.expected_move_pct is None
        assert v_hk_block.overlay_metadata["cost_hurdle_pct"] == pytest.approx(1.0)
        assert v_hk_block.overlay_metadata["risk_gate_reason"] == "cost_hurdle_gate"

        # SELL on HKEX checks abs(expected_move_pct) against 1.00%
        sell_views = [
            _view("Supply Chain Analyst", "BEARISH", 4, agent_id=1),
            _view("Momentum Analyst", "BEARISH", 4, agent_id=2),
            _view("Value Analyst", "HOLD", 3, agent_id=3),
        ]
        v_hk_sell_block = alpha_risk_overlay_verdict(
            "0700.HK", sell_views, generated_at=TS, round_trip_cost_bps=40.0, expected_move_pct=-0.90
        )
        assert v_hk_sell_block.action == "NO_EDGE"
        assert v_hk_sell_block.overlay_metadata["risk_gate_reason"] == "cost_hurdle_gate"

        v_hk_sell_pass = alpha_risk_overlay_verdict(
            "0700.HK", sell_views, generated_at=TS, round_trip_cost_bps=40.0, expected_move_pct=-1.25
        )
        assert v_hk_sell_pass.action == "SELL"
        assert v_hk_sell_pass.expected_move_pct == pytest.approx(-1.25)

    def test_cost_hurdle_gate_uses_computed_weighted_alpha_expected_move_excluding_risk(self) -> None:
        # Agreeing alpha views average +0.70% (< 1.00% HKEX hurdle); Risk Analyst's -5.0% MUST NOT contaminate
        views_low_move = [
            {"agent_name": "Supply Chain Analyst", "signal": "BULLISH", "conviction": 4, "expected_move_pct": 0.6, "probability_up": 0.60},
            {"agent_name": "Momentum Analyst", "signal": "BULLISH", "conviction": 4, "expected_move_pct": 0.8, "probability_up": 0.64},
            {"agent_name": "Value Analyst", "signal": "NO_EDGE", "conviction": 1, "expected_move_pct": 0.0},
            {"agent_name": "Risk Analyst", "signal": "BEARISH", "conviction": 3, "expected_move_pct": -5.0, "probability_up": 0.25},
        ]
        v_block = alpha_risk_overlay_verdict(
            "0700.HK", views_low_move, generated_at=TS, round_trip_cost_bps=40.0
        )
        assert v_block.action == "NO_EDGE"
        assert v_block.probability_up is None
        assert v_block.expected_move_pct is None
        assert v_block.overlay_metadata["risk_gate_reason"] == "cost_hurdle_gate"
        assert v_block.overlay_metadata["raw_expected_move_pct"] == pytest.approx(0.7, abs=1e-4)

        # Sufficient alpha expected move (+1.4%) clears 1.0% hurdle and keeps Alpha-only probability (0.62)
        views_high_move = [
            {"agent_name": "Supply Chain Analyst", "signal": "BULLISH", "conviction": 4, "expected_move_pct": 1.2, "probability_up": 0.60},
            {"agent_name": "Momentum Analyst", "signal": "BULLISH", "conviction": 4, "expected_move_pct": 1.6, "probability_up": 0.64},
            {"agent_name": "Value Analyst", "signal": "NO_EDGE", "conviction": 1},
            {"agent_name": "Risk Analyst", "signal": "BEARISH", "conviction": 3, "expected_move_pct": -5.0, "probability_up": 0.20},
        ]
        v_pass = alpha_risk_overlay_verdict(
            "0700.HK", views_high_move, generated_at=TS, round_trip_cost_bps=40.0
        )
        assert v_pass.action == "BUY"
        assert v_pass.expected_move_pct == pytest.approx(1.4, abs=1e-4)
        assert v_pass.probability_up == pytest.approx(0.62, abs=1e-4)

    def test_risk_overlay_never_flips_direction_only_abstains_to_no_edge(self) -> None:
        buy_alpha = [
            {"agent_name": "Supply Chain Analyst", "signal": "BULLISH", "conviction": 4, "expected_move_pct": 0.5},
            {"agent_name": "Momentum Analyst", "signal": "BULLISH", "conviction": 4, "expected_move_pct": 0.5},
            {"agent_name": "Value Analyst", "signal": "HOLD", "conviction": 3},
        ]
        sell_alpha = [
            {"agent_name": "Supply Chain Analyst", "signal": "BEARISH", "conviction": 4, "expected_move_pct": -0.5},
            {"agent_name": "Momentum Analyst", "signal": "BEARISH", "conviction": 4, "expected_move_pct": -0.5},
            {"agent_name": "Value Analyst", "signal": "HOLD", "conviction": 3},
        ]
        for risk_cfg in (
            {"agent_name": "Risk Analyst", "signal": "BEARISH", "conviction": 5},
            {"agent_name": "Risk Analyst", "signal": "BULLISH", "conviction": 5},
            {"agent_name": "Risk Analyst", "signal": "BEARISH", "conviction": 5, "veto_directional": True},
        ):
            for vix in (None, 14.0, 26.0):
                for bps in (None, 15.0, 40.0):
                    vb = alpha_risk_overlay_verdict(
                        "NVDA", [*buy_alpha, risk_cfg], vix_level=vix, round_trip_cost_bps=bps
                    )
                    assert vb.action in {"BUY", "NO_EDGE"}
                    vs = alpha_risk_overlay_verdict(
                        "NVDA", [*sell_alpha, risk_cfg], vix_level=vix, round_trip_cost_bps=bps
                    )
                    assert vs.action in {"SELL", "NO_EDGE"}


# ── 3. Horizon Verdict, NO_EDGE Hygiene & Robustness ────────────────


class TestHorizonVerdictAndHygiene:
    def test_no_edge_hygiene_clears_probability_and_expected_move_on_verdict_and_horizon(self) -> None:
        nested = [
            {
                "agent_id": 1,
                "name": "Supply Chain Analyst",
                "horizons": {
                    "medium": {
                        "stance": "BUY",
                        "conviction": 4,
                        "probability_up": 0.68,
                        "expected_move_pct": 0.75,
                        "why": "Order backlog expanding.",
                    }
                },
            },
            {
                "agent_id": 2,
                "name": "Momentum Analyst",
                "horizons": {
                    "medium": {
                        "stance": "BUY",
                        "conviction": 4,
                        "probability_up": 0.66,
                        "expected_move_pct": 0.85,
                        "why": "Above SMA50 with positive RS.",
                    }
                },
            },
            {
                "agent_id": 3,
                "name": "Value Analyst",
                "horizons": {"medium": {"stance": "HOLD", "conviction": 3}},
            },
            {
                "agent_id": 4,
                "name": "Risk Analyst",
                "horizons": {"medium": {"stance": "AVOID", "conviction": 4}},
            },
        ]

        # Gated by High-VIX
        h_vix = alpha_risk_overlay_horizon_verdict(
            "0700.HK", nested, generated_at=TS, vix_level=24.0, round_trip_cost_bps=40.0
        )
        assert h_vix["action"] == "NO_EDGE"
        assert h_vix["stance"] == "NO_EDGE"
        assert h_vix["conviction"] <= 2
        assert h_vix["probability_up"] is None
        assert h_vix["expected_move_pct"] is None
        assert h_vix["quorum_met"] is False
        assert h_vix["risk_gate_reason"] == "high_vix_gate"
        assert h_vix["overlay_metadata"]["vix_level"] == pytest.approx(24.0)
        assert h_vix["overlay_metadata"]["cost_hurdle_pct"] == pytest.approx(1.0)
        _assert_json_safe_no_nan(h_vix)

        # Calm VIX -> gated by Risk Officer conv 4 veto
        h_veto = alpha_risk_overlay_horizon_verdict(
            "0700.HK", nested, generated_at=TS, vix_level=16.0, round_trip_cost_bps=40.0
        )
        assert h_veto["action"] == "NO_EDGE"
        assert h_veto["probability_up"] is None
        assert h_veto["expected_move_pct"] is None
        assert h_veto["risk_gate_reason"] == "risk_officer_veto"
        assert h_veto["risk_overlay_action"] == "SELL"
        _assert_json_safe_no_nan(h_veto)

        # Calm VIX + non-vetoing Risk -> gated by HKEX 40 bps cost hurdle (0.80% < 1.00%)
        nested_calm_risk = [
            *nested[:3],
            {"agent_id": 4, "name": "Risk Analyst", "horizons": {"medium": {"stance": "AVOID", "conviction": 3}}},
        ]
        h_cost = alpha_risk_overlay_horizon_verdict(
            "0700.HK", nested_calm_risk, generated_at=TS, vix_level=16.0, round_trip_cost_bps=40.0
        )
        assert h_cost["action"] == "NO_EDGE"
        assert h_cost["probability_up"] is None
        assert h_cost["expected_move_pct"] is None
        assert h_cost["risk_gate_reason"] == "cost_hurdle_gate"
        assert h_cost["cost_hurdle_pct"] == pytest.approx(1.0)
        _assert_json_safe_no_nan(h_cost)

    def test_horizon_verdict_supports_nested_and_flat_views_and_isolates_5d_from_20d(self) -> None:
        nested = [
            {
                "name": "Supply Chain Analyst",
                "probability_up": 0.72,
                "expected_move_pct": 2.2,
                "horizons": {
                    "short": {"stance": "BUY", "conviction": 4, "probability_up": 0.72, "expected_move_pct": 2.2},
                    "medium": {
                        "stance": "AVOID",
                        "conviction": 4,
                        "probability_up": 0.30,
                        "expected_move_pct": -4.5,
                        "why": "20d margin contraction risk.",
                        "invalidated_if": "Reclaims SMA50.",
                    },
                },
            },
            {
                "name": "Momentum Analyst",
                "probability_up": 0.70,
                "expected_move_pct": 1.8,
                "horizons": {
                    "short": {"stance": "BUY", "conviction": 4, "probability_up": 0.70, "expected_move_pct": 1.8},
                    "medium": {
                        "stance": "AVOID",
                        "conviction": 4,
                        "probability_up": 0.34,
                        "expected_move_pct": -3.5,
                        "why": "Broken 20d relative strength.",
                    },
                },
            },
            {
                "name": "Value Analyst",
                "horizons": {
                    "short": {"stance": "NO_EDGE", "conviction": 1},
                    "medium": {"stance": "HOLD", "conviction": 3},
                },
            },
            {
                "name": "Risk Analyst",
                "horizons": {
                    "short": {"stance": "AVOID", "conviction": 3},
                    "medium": {"stance": "AVOID", "conviction": 5},
                },
            },
        ]
        # Medium 20d call is strictly isolated from short 5d BUY & canonicalizes 700.hk -> 0700.HK
        med = alpha_risk_overlay_horizon_verdict(
            "700.hk", nested, vix_level=16.5, round_trip_cost_bps=40.0
        )
        assert med["ticker"] == "0700.HK"
        assert med["horizon_days"] == 20
        assert med["stance"] == "AVOID"
        assert med["action"] == "SELL"
        assert med["conviction"] == 4
        assert med["probability_up"] == pytest.approx(0.32, abs=1e-4)
        assert med["expected_move_pct"] == pytest.approx(-4.0, abs=1e-4)
        assert med["alpha_agree"] == 2
        assert med["alpha_oppose"] == 0
        assert med["risk_gate_reason"] is None
        assert med["generated_at"]  # auto-populated ISO timestamp

        # Flat horizon views work cleanly too
        flat = [
            {"agent_name": "Supply Chain Analyst", "stance": "BUY", "conviction": 4, "probability_up": 0.66, "expected_move_pct": 3.0},
            {"agent_name": "Momentum Analyst", "stance": "BUY", "conviction": 4, "probability_up": 0.64, "expected_move_pct": 2.6},
            {"agent_name": "Value Analyst", "stance": "NO_EDGE", "conviction": 1},
            {"agent_name": "Risk Analyst", "stance": "AVOID", "conviction": 3},
        ]
        med_flat = alpha_risk_overlay_horizon_verdict(
            "NVDA", flat, generated_at=TS, vix_level=15.0, round_trip_cost_bps=15.0
        )
        assert med_flat["stance"] == "BUY"
        assert med_flat["action"] == "BUY"
        assert med_flat["probability_up"] == pytest.approx(0.65, abs=1e-4)
        assert med_flat["expected_move_pct"] == pytest.approx(2.8, abs=1e-4)

    def test_corrupt_numeric_inputs_and_booleans_handled_safely_without_nan(self) -> None:
        views = [
            _view("Supply Chain Analyst", "BULLISH", 4, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 4, agent_id=2),
            _view("Risk Analyst", "NEUTRAL", 2, agent_id=3),
        ]
        verdict = alpha_risk_overlay_verdict(
            "NVDA",
            views,
            generated_at=TS,
            weights={1: float("nan"), 2: True, 3: -4.0},  # type: ignore[dict-item]
            vix_level=float("nan"),
            round_trip_cost_bps=float("inf"),
            expected_move_pct=True,  # type: ignore[arg-type]
        )
        assert verdict.action == "BUY"
        assert verdict.overlay_metadata["vix_level"] is None
        assert verdict.overlay_metadata["cost_hurdle_pct"] is None
        _assert_json_safe_no_nan(verdict.model_dump())

    def test_alpha_risk_overlay_horizon_verdict_hit_rates_n_ge_5_guard(self) -> None:
        # Tiny n < 5 hit_rate=0.0 must be ignored so conviction stays 3.0 (>= 3.0)
        low_n = [
            {"name": "Supply Chain Analyst", "hit_rates": {20: {"hit_rate": 0.0, "n": 4}}, "horizons": {"medium": {"stance": "BUY", "conviction": 3}}},
            {"name": "Momentum Analyst", "hit_rates": {20: {"hit_rate": 0.0, "n": 3}}, "horizons": {"medium": {"stance": "BUY", "conviction": 3}}},
        ]
        res_pass = alpha_risk_overlay_horizon_verdict("NVDA", low_n, generated_at=TS)
        assert res_pass["action"] == "BUY"

        # Qualified n >= 5 hit_rate=0.0 penalizes weight to 0.5x -> effective conv 1.5 < 3.0 -> NO_EDGE
        high_n = [
            {"name": "Supply Chain Analyst", "hit_rates": {20: {"hit_rate": 0.0, "n": 8}}, "horizons": {"medium": {"stance": "BUY", "conviction": 3}}},
            {"name": "Momentum Analyst", "hit_rates": {20: {"hit_rate": 0.0, "n": 8}}, "horizons": {"medium": {"stance": "BUY", "conviction": 3}}},
        ]
        res_block = alpha_risk_overlay_horizon_verdict("NVDA", high_n, generated_at=TS)
        assert res_block["action"] == "NO_EDGE"
        assert res_block["risk_gate_reason"] == "low_alpha_conviction"

    def test_backward_compatibility_existing_verdict_engines_untouched(self) -> None:
        views = [
            _view("Supply Chain Analyst", "BULLISH", 4, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 4, agent_id=2),
            _view("Value Analyst", "NEUTRAL", 3, agent_id=3),
            _view("Risk Analyst", "BEARISH", 3, agent_id=4),
        ]
        # Legacy _rule_based_verdict still buys by weight (8 vs 3)
        legacy = _rule_based_verdict("NVDA", views, TS)
        assert legacy.action == "BUY"
        assert legacy.agreement == "split"

        # Legacy calibrated_rule_based_verdict STILL includes Risk Analyst in directional pool (2v1 -> net 1 < 2 -> NO_EDGE)
        quorum = calibrated_rule_based_verdict("NVDA", views, TS, policy=QuorumPolicy())
        assert quorum.action == "NO_EDGE"

        # New Alpha-Desk + Risk-Overlay cleanly separates Risk Analyst (conv 3 < 4 -> non-veto) -> BUY
        overlay = alpha_risk_overlay_verdict("NVDA", views, generated_at=TS)
        assert overlay.action == "BUY"
        assert overlay.overlay_metadata["alpha_agree"] == 2
        assert overlay.overlay_metadata["alpha_oppose"] == 0

        # Legacy calibrated_horizon_verdict remains untouched
        cal_h = calibrated_horizon_verdict(
            [
                {"name": "Supply Chain Analyst", "horizons": {"medium": {"stance": "BUY", "conviction": 4}}},
                {"name": "Momentum Analyst", "horizons": {"medium": {"stance": "BUY", "conviction": 4}}},
                {"name": "Risk Analyst", "horizons": {"medium": {"stance": "AVOID", "conviction": 3}}},
            ],
            "medium",
        )
        assert cal_h["stance"] == "NO_EDGE"


# ── 4. Calibrated Personas & PIT Filing Excerpts Rendering / Blinding ─


class TestPersonasAndFilingExcerpts:
    def test_value_analyst_persona_codifies_no_short_on_high_pe_alone(self) -> None:
        lower = VALUE_ANALYST_PROMPT.lower()
        assert "high trailing p/e multiple alone" in lower
        assert "not a" in lower and "valid short thesis" in lower
        assert "no_edge" in lower and "hold" in lower
        assert "deterioration" in lower or "compressing" in lower
        assert "balance-sheet stress" in lower or "balance-sheet" in lower
        assert "technical breakdown" in lower
        assert "5 trading days" in VALUE_ANALYST_PROMPT
        assert "20 trading days" in VALUE_ANALYST_PROMPT
        for banned in ("2026-", "0700.HK", "3690.HK", "9988.HK", "1299.HK", "TSLA", "LLY"):
            assert banned not in VALUE_ANALYST_PROMPT

    def test_risk_analyst_persona_reframed_as_chief_risk_officer_risk_overlay(self) -> None:
        lower = RISK_ANALYST_PROMPT.lower()
        assert "chief risk officer" in lower
        assert "risk overlay" in lower
        assert "bullish" in lower
        assert "support cushion" in lower
        assert "^vix" in lower and ">= 20" in lower
        assert "conviction >= 4" in lower
        assert "tail-risk" in lower
        assert "5 trading days" in RISK_ANALYST_PROMPT
        assert "20 trading days" in RISK_ANALYST_PROMPT
        assert "NO_EDGE" in RISK_ANALYST_PROMPT
        for banned in ("2026-", "0700.HK", "3690.HK", "9988.HK", "1299.HK", "TSLA", "LLY"):
            assert banned not in RISK_ANALYST_PROMPT
        # Builtin agent registry keeps exact name "Risk Analyst"
        names = [a.name for a in BUILTIN_AGENTS]
        assert names == [
            "Supply Chain Analyst",
            "Value Analyst",
            "Momentum Analyst",
            "Risk Analyst",
        ]

    def test_filing_excerpts_rendering_unblinded_via_build_and_format_market_data(self) -> None:
        excerpts = [
            {
                "form": "8-K",
                "filing_date": "2024-05-01",
                "accession": "0001018724-24-000045",
                "items": ["2.02"],
                "section": "Exhibit 99.1 Earnings Release",
                "excerpt": "AWS segment sales increased 17% year-over-year to $25.0 billion; operating income rose to $15.3 billion.",
            },
            {
                "form": "10-Q",
                "filing_date": "2024-05-01",
                "section": "MD&A Liquidity & Outlook",
                "excerpt": "Free cash flow improved to $50.1 billion for the trailing twelve months.",
            },
        ]
        pit_snapshot = {
            "ticker": "AMZN",
            "prices": [{"ticker": "AMZN", "price": 184.72, "change_1w_pct": 3.2, "change_1m_pct": 6.4}],
            "technicals": [{"ticker": "AMZN", "current_price": 184.72, "rsi_14": 58.0, "sma_50": 178.5, "above_sma_50": True}],
            "news": [],
            "filings": [],
            "filing_excerpts": excerpts,
        }

        rendered = format_market_data_for_prompt(pit_snapshot, blinded=False)
        assert "## POINT-IN-TIME SEC FILING EXCERPTS" in rendered
        assert "AMZN: 8-K (filed 2024-05-01, Items 2.02) — Exhibit 99.1 Earnings Release [SOURCE: SEC AMZN 8-K]" in rendered
        assert "AWS segment sales increased 17% year-over-year to $25.0 billion" in rendered
        assert "AMZN: 10-Q (filed 2024-05-01) — MD&A Liquidity & Outlook [SOURCE: SEC AMZN 10-Q]" in rendered
        assert "Free cash flow improved to $50.1 billion" in rendered

        # Also works directly via build_analysis_prompt(..., filing_excerpts=...)
        sector = {"name": "AMZN", "description": "Cloud & Retail", "tickers": ["AMZN"], "supply_chain_map": {}}
        direct = build_analysis_prompt(
            sector,
            [],
            pit_snapshot["prices"],
            [],
            pit_snapshot["technicals"],
            filing_excerpts=excerpts,
            blinded=False,
        )
        assert "## POINT-IN-TIME SEC FILING EXCERPTS" in direct
        assert "AWS segment sales increased 17% year-over-year" in direct

        # Empty/None filing_excerpts cleanly omits section
        without_excerpts = build_analysis_prompt(sector, [], pit_snapshot["prices"], [], pit_snapshot["technicals"])
        assert "## POINT-IN-TIME SEC FILING EXCERPTS" not in without_excerpts
        assert format_pit_filing_excerpts_section(None) == ""
        assert format_pit_filing_excerpts_section([]) == ""
        assert format_market_data_for_prompt(None) == ""
        assert format_market_data_for_prompt({}) == ""

    def test_filing_excerpts_completely_omitted_when_blinded_true(self) -> None:
        raw_excerpts = [
            {
                "form": "8-K",
                "filing_date": "2024-05-01",
                "items": ["2.02"],
                "section": "Exhibit 99.1 Earnings Release",
                "excerpt": "Amazon Web Services (AWS) CEO Andy Jassy highlighted Prime Video and Bedrock AI growth.",
            }
        ]
        # Direct helper must return empty string
        assert format_pit_filing_excerpts_section(raw_excerpts, ticker="AMZN", blinded=True) == ""

        # Even if raw filing_excerpts remain attached to pit_snapshot, blinded=True omits them 100%
        pit_snapshot = {
            "ticker": "ASSET_01",
            "prices": [{"ticker": "ASSET_01", "price": 210.5, "currency": "CCY", "change_1w_pct": 2.1, "change_1m_pct": 5.0}],
            "technicals": [{"ticker": "ASSET_01", "current_price": 210.5, "rsi_14": 55.0, "sma_50": 200.0, "above_sma_50": True}],
            "news": [],
            "filings": [],
            "filing_excerpts": raw_excerpts,
        }
        blinded_prompt = format_market_data_for_prompt(pit_snapshot, blinded=True)
        assert "ASSET_01" in blinded_prompt
        for forbidden in (
            "POINT-IN-TIME SEC FILING EXCERPTS",
            "Exhibit 99.1",
            "Amazon",
            "AWS",
            "Andy Jassy",
            "Prime Video",
            "Bedrock",
            "2024-05-01",
            "AMZN",
        ):
            assert forbidden not in blinded_prompt, f"Blinded prompt leaked: {forbidden!r}"
        assert re.search(r"\bSEC\b", blinded_prompt) is None

        # Also verify build_analysis_prompt(..., filing_excerpts=..., blinded=True) omits them 100%
        sector = {"name": "ASSET_01", "description": "Blinded Equity", "tickers": ["ASSET_01"], "supply_chain_map": {}}
        blinded_direct = build_analysis_prompt(
            sector,
            [],
            pit_snapshot["prices"],
            [],
            pit_snapshot["technicals"],
            filing_excerpts=raw_excerpts,
            blinded=True,
        )
        assert "POINT-IN-TIME SEC FILING EXCERPTS" not in blinded_direct
        assert "Amazon" not in blinded_direct
        assert "AWS" not in blinded_direct
        assert "Andy Jassy" not in blinded_direct
        assert re.search(r"\bSEC\b", blinded_direct) is None


# ── 5. Production Live Telemetry Helper & generate_verdict Integration ─


class TestLiveOverlayTelemetryAndGenerateVerdict:
    def test_evaluate_live_alpha_risk_overlay_auto_cost_bps_us_vs_hkex(self) -> None:
        views = [
            {"agent_name": "Supply Chain Analyst", "signal": "BULLISH", "conviction": 4, "expected_move_pct": 0.70, "probability_up": 0.64},
            {"agent_name": "Momentum Analyst", "signal": "BULLISH", "conviction": 4, "expected_move_pct": 0.70, "probability_up": 0.62},
            {"agent_name": "Value Analyst", "signal": "HOLD", "conviction": 3},
            {"agent_name": "Risk Analyst", "signal": "NEUTRAL", "conviction": 2},
        ]
        # US equity -> auto 15 bps (hurdle 0.375%); 0.70% clears -> BUY
        us_res = evaluate_live_alpha_risk_overlay("nvda", views, generated_at=TS)
        assert us_res["policy"] == "alpha_risk_overlay"
        assert us_res["ticker"] == "NVDA"
        assert us_res["market"] == "us"
        assert us_res["round_trip_cost_bps"] == pytest.approx(15.0)
        assert us_res["action"] == "BUY"
        assert us_res["gating_passed"] is True
        assert us_res["risk_gate_reason"] is None
        assert us_res["overlay_metadata"]["cost_hurdle_pct"] == pytest.approx(0.375)
        assert us_res["overlay_metadata"]["round_trip_cost_bps"] == pytest.approx(15.0)
        _assert_json_safe_no_nan(us_res)

        # HKEX equity (unpadded 700.hk -> 0700.HK) -> auto 40 bps (hurdle 1.00%); 0.70% blocked -> NO_EDGE
        hk_res = evaluate_live_alpha_risk_overlay("700.hk", views, generated_at=TS)
        assert hk_res["ticker"] == "0700.HK"
        assert hk_res["market"] == "hk"
        assert hk_res["round_trip_cost_bps"] == pytest.approx(40.0)
        assert hk_res["action"] == "NO_EDGE"
        assert hk_res["gating_passed"] is False
        assert hk_res["risk_gate_reason"] == "cost_hurdle_gate"
        assert hk_res["probability_up"] is None
        assert hk_res["expected_move_pct"] is None
        assert hk_res["overlay_metadata"]["cost_hurdle_pct"] == pytest.approx(1.0)
        _assert_json_safe_no_nan(hk_res)

    def test_evaluate_live_alpha_risk_overlay_extracts_vix_from_market_snapshot_macro(self) -> None:
        two_of_three = [
            _view("Supply Chain Analyst", "BULLISH", 4, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 4, agent_id=2),
            _view("Value Analyst", "HOLD", 3, agent_id=3),
            _view("Risk Analyst", "NEUTRAL", 2, agent_id=4),
        ]
        # FRED VIXCLS high-VIX snapshot -> auto-extracted 24.6 -> gates 2/3 BUY to NO_EDGE
        snap_high_fred = {"macro": {"VIXCLS": {"spot": 24.6, "value": 24.6, "date": "2026-06-26"}}}
        res_high = evaluate_live_alpha_risk_overlay(
            "NVDA", two_of_three, market_snapshot=snap_high_fred, generated_at=TS
        )
        assert res_high["vix_level"] == pytest.approx(24.6)
        assert res_high["action"] == "NO_EDGE"
        assert res_high["risk_gate_reason"] == "high_vix_gate"
        assert res_high["gating_passed"] is False
        assert res_high["probability_up"] is None
        assert res_high["expected_move_pct"] is None
        _assert_json_safe_no_nan(res_high)

        # Yahoo ^VIX nested calm snapshot -> auto-extracted 15.2 -> BUY passes
        snap_calm_yf = {"macro": {"_regime": {"^VIX": {"close": 15.2}}}}
        res_calm = evaluate_live_alpha_risk_overlay(
            "NVDA", two_of_three, market_snapshot=snap_calm_yf, generated_at=TS
        )
        assert res_calm["vix_level"] == pytest.approx(15.2)
        assert res_calm["action"] == "BUY"
        assert res_calm["gating_passed"] is True
        assert res_calm["risk_gate_reason"] is None
        _assert_json_safe_no_nan(res_calm)

    def test_evaluate_live_alpha_risk_overlay_explicit_vix_precedence_and_corrupt_sanitization(self) -> None:
        two_of_three = [
            _view("Supply Chain Analyst", "BULLISH", 4, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 4, agent_id=2),
            _view("Value Analyst", "NO_EDGE", 1, agent_id=3),
            _view("Risk Analyst", "NEUTRAL", 2, agent_id=4),
        ]
        # Explicit calm vix_level overrides high-VIX market_snapshot
        snap_high = {"macro": {"VIXCLS": {"spot": 29.5}}}
        res_override = evaluate_live_alpha_risk_overlay(
            "MSFT", two_of_three, vix_level=14.8, market_snapshot=snap_high, generated_at=TS
        )
        assert res_override["vix_level"] == pytest.approx(14.8)
        assert res_override["action"] == "BUY"

        # Corrupt NaN/negative/bool VIX safely sanitizes to None without crashing or emitting NaN
        res_nan = evaluate_live_alpha_risk_overlay(
            "MSFT",
            two_of_three,
            vix_level=float("nan"),
            market_snapshot={"macro": {"VIXCLS": {"spot": -10.0}}},
            generated_at=TS,
        )
        assert res_nan["vix_level"] is None
        assert res_nan["action"] == "BUY"
        _assert_json_safe_no_nan(res_nan)

    def test_evaluate_live_alpha_risk_overlay_respects_weights_and_custom_policy(self) -> None:
        views = [
            _view("Supply Chain Analyst", "BULLISH", 4, agent_id=1),
            _view("Momentum Analyst", "BULLISH", 4, agent_id=2),
            _view("Value Analyst", "NO_EDGE", 1, agent_id=3),
            _view("Risk Analyst", "NEUTRAL", 2, agent_id=4),
        ]
        # Penalized weight (0.5x on agent 1) drops alpha_weighted_share to 1.5/2.5 = 0.60 < 0.66 -> NO_EDGE
        res_penalized = evaluate_live_alpha_risk_overlay(
            "NVDA", views, weights={1: 0.5, 2: 1.0, 3: 1.0, 4: 1.0}, generated_at=TS
        )
        assert res_penalized["action"] == "NO_EDGE"
        assert res_penalized["risk_gate_reason"] == "insufficient_alpha_weighted_share"

        # Relaxed custom policy (min_alpha_weighted_share=0.55) allows BUY
        relaxed = AlphaRiskOverlayPolicy(min_alpha_weighted_share=0.55)
        res_relaxed = evaluate_live_alpha_risk_overlay(
            "NVDA", views, weights={1: 0.5, 2: 1.0, 3: 1.0, 4: 1.0}, policy=relaxed, generated_at=TS
        )
        assert res_relaxed["action"] == "BUY"
        assert res_relaxed["gating_passed"] is True

    def test_chief_verdict_response_risk_overlay_field_defaults_to_none(self) -> None:
        verdict = ChiefVerdictResponse(
            ticker="NVDA",
            action="BUY",
            conviction=4,
            deciding_reason="Aligned bench.",
            summary="Summary.",
            agreement="aligned",
        )
        assert verdict.risk_overlay is None
        dumped = verdict.model_dump()
        assert dumped["risk_overlay"] is None
        _assert_json_safe_no_nan(dumped)

    def test_generate_verdict_apply_risk_overlay_default_false_vs_enabled_true(self) -> None:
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
                conviction=4,
                confidence=0.90,
                one_line="CoWoS capacity expanding.",
                validation_score="PASSED",
                created_at=now_iso,
                horizons={"short": {"stance": "BUY", "conviction": 4, "probability_up": 0.68, "expected_move_pct": 2.4}},
            ),
            SignalCardSchema(
                id=2,
                ticker="NVDA",
                agent_id=11,
                signal="BULLISH",
                conviction=4,
                confidence=0.88,
                one_line="Breakout above SMA50.",
                validation_score="PASSED",
                created_at=now_iso,
                horizons={"short": {"stance": "BUY", "conviction": 4, "probability_up": 0.64, "expected_move_pct": 2.0}},
            ),
            SignalCardSchema(
                id=3,
                ticker="NVDA",
                agent_id=12,
                signal="NEUTRAL",
                conviction=3,
                confidence=0.80,
                one_line="Fair multiple.",
                validation_score="PASSED",
                created_at=now_iso,
            ),
            SignalCardSchema(
                id=4,
                ticker="NVDA",
                agent_id=13,
                signal="BEARISH",
                conviction=3,
                confidence=0.82,
                one_line="Elevated event risk.",
                validation_score="PASSED",
                created_at=now_iso,
            ),
        ]
        agents = [
            SimpleNamespace(id=10, name="Supply Chain Analyst"),
            SimpleNamespace(id=11, name="Momentum Analyst"),
            SimpleNamespace(id=12, name="Value Analyst"),
            SimpleNamespace(id=13, name="Risk Analyst"),
        ]

        with (
            patch.object(chief_strategist.signal_repo, "list_signal_cards", new=AsyncMock(return_value=(cards, len(cards)))),
            patch.object(chief_strategist.agent_repo, "list_agents", new=AsyncMock(return_value=agents)),
            patch.object(chief_strategist, "_is_verdict_llm_ready", new=AsyncMock(return_value=False)),
        ):
            # Default apply_risk_overlay=False -> risk_overlay MUST be None (100% backward compatible)
            v_default = asyncio.run(
                chief_strategist.generate_verdict(
                    db=MagicMock(),
                    ticker="NVDA",
                    user_email="desk@example.com",
                    persist=False,
                    use_lessons=False,
                )
            )
            # Opt-in apply_risk_overlay=True with calm VIX -> BUY passes & telemetry attached
            v_calm = asyncio.run(
                chief_strategist.generate_verdict(
                    db=MagicMock(),
                    ticker="NVDA",
                    user_email="desk@example.com",
                    persist=False,
                    use_lessons=False,
                    apply_risk_overlay=True,
                    market_snapshot={"macro": {"VIXCLS": {"spot": 16.5}}},
                )
            )
            # Opt-in apply_risk_overlay=True with High-VIX -> overlay gates 2/3 BUY to NO_EDGE alongside house BUY
            v_high_vix = asyncio.run(
                chief_strategist.generate_verdict(
                    db=MagicMock(),
                    ticker="NVDA",
                    user_email="desk@example.com",
                    persist=False,
                    use_lessons=False,
                    apply_risk_overlay=True,
                    market_snapshot={"macro": {"VIXCLS": {"spot": 25.4}}},
                )
            )

        assert v_default is not None
        assert v_default.action == "BUY"
        assert v_default.risk_overlay is None

        assert v_calm is not None
        assert v_calm.action == "BUY"
        assert v_calm.risk_overlay is not None
        assert v_calm.risk_overlay["action"] == "BUY"
        assert v_calm.risk_overlay["gating_passed"] is True
        assert v_calm.risk_overlay["round_trip_cost_bps"] == pytest.approx(15.0)
        assert v_calm.risk_overlay["vix_level"] == pytest.approx(16.5)
        assert v_calm.risk_overlay["probability_up"] == pytest.approx(0.66, abs=1e-4)
        assert v_calm.risk_overlay["expected_move_pct"] == pytest.approx(2.2, abs=1e-4)
        assert v_calm.risk_overlay["overlay_metadata"]["alpha_agree"] == 2
        _assert_json_safe_no_nan(v_calm.model_dump())

        assert v_high_vix is not None
        assert v_high_vix.action == "BUY"  # house verdict untouched
        assert v_high_vix.risk_overlay is not None
        assert v_high_vix.risk_overlay["action"] == "NO_EDGE"
        assert v_high_vix.risk_overlay["risk_gate_reason"] == "high_vix_gate"
        assert v_high_vix.risk_overlay["probability_up"] is None
        assert v_high_vix.risk_overlay["expected_move_pct"] is None
        _assert_json_safe_no_nan(v_high_vix.model_dump())

    def test_generate_verdict_apply_risk_overlay_hkex_40bps_and_stale_cards(self) -> None:
        import asyncio
        from datetime import datetime, timedelta, timezone
        from types import SimpleNamespace
        from unittest.mock import AsyncMock, MagicMock, patch

        from app.schemas.analysis import SignalCardSchema
        from app.services import chief_strategist

        now_iso = datetime.now(timezone.utc).isoformat()
        stale_iso = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()

        hk_cards = [
            SignalCardSchema(
                id=1,
                ticker="0700.HK",
                agent_id=10,
                signal="BULLISH",
                conviction=4,
                confidence=0.85,
                one_line="Gaming bookings stable.",
                validation_score="PASSED",
                created_at=now_iso,
                horizons={"short": {"stance": "BUY", "conviction": 4, "expected_move_pct": 0.6}},
            ),
            SignalCardSchema(
                id=2,
                ticker="0700.HK",
                agent_id=11,
                signal="BULLISH",
                conviction=4,
                confidence=0.85,
                one_line="Trend above SMA20.",
                validation_score="PASSED",
                created_at=now_iso,
                horizons={"short": {"stance": "BUY", "conviction": 4, "expected_move_pct": 0.8}},
            ),
            SignalCardSchema(
                id=3,
                ticker="0700.HK",
                agent_id=12,
                signal="NEUTRAL",
                conviction=3,
                confidence=0.80,
                one_line="Balanced valuation.",
                validation_score="PASSED",
                created_at=now_iso,
            ),
        ]
        stale_cards = [hk_cards[0].model_copy(update={"created_at": stale_iso})]
        agents = [
            SimpleNamespace(id=10, name="Supply Chain Analyst"),
            SimpleNamespace(id=11, name="Momentum Analyst"),
            SimpleNamespace(id=12, name="Value Analyst"),
        ]

        # 1. HKEX 0700.HK (passed as unpadded 700.hk) auto-applies 40 bps cost hurdle (1.00%) -> 0.70% gated
        with (
            patch.object(chief_strategist.signal_repo, "list_signal_cards", new=AsyncMock(return_value=(hk_cards, len(hk_cards)))),
            patch.object(chief_strategist.agent_repo, "list_agents", new=AsyncMock(return_value=agents)),
            patch.object(chief_strategist, "_is_verdict_llm_ready", new=AsyncMock(return_value=False)),
        ):
            v_hk = asyncio.run(
                chief_strategist.generate_verdict(
                    db=MagicMock(),
                    ticker="700.hk",
                    user_email="desk@example.com",
                    persist=False,
                    use_lessons=False,
                    apply_risk_overlay=True,
                    vix_level=15.0,
                )
            )
        assert v_hk is not None
        assert v_hk.ticker == "0700.HK"
        assert v_hk.risk_overlay is not None
        assert v_hk.risk_overlay["market"] == "hk"
        assert v_hk.risk_overlay["round_trip_cost_bps"] == pytest.approx(40.0)
        assert v_hk.risk_overlay["action"] == "NO_EDGE"
        assert v_hk.risk_overlay["risk_gate_reason"] == "cost_hurdle_gate"

        # 2. Stale cards path: apply_risk_overlay=True populates NO_EDGE telemetry; default False stays None
        with (
            patch.object(chief_strategist.signal_repo, "list_signal_cards", new=AsyncMock(return_value=(stale_cards, 1))),
            patch.object(chief_strategist.agent_repo, "list_agents", new=AsyncMock(return_value=agents)),
        ):
            v_stale_off = asyncio.run(
                chief_strategist.generate_verdict(
                    db=MagicMock(),
                    ticker="0700.HK",
                    user_email="desk@example.com",
                    persist=False,
                    use_lessons=False,
                )
            )
            v_stale_on = asyncio.run(
                chief_strategist.generate_verdict(
                    db=MagicMock(),
                    ticker="0700.HK",
                    user_email="desk@example.com",
                    persist=False,
                    use_lessons=False,
                    apply_risk_overlay=True,
                    vix_level=18.0,
                )
            )
        assert v_stale_off is not None and v_stale_off.risk_overlay is None
        assert v_stale_on is not None and v_stale_on.risk_overlay is not None
        assert v_stale_on.risk_overlay["action"] == "NO_EDGE"
        assert v_stale_on.risk_overlay["risk_gate_reason"] == "no_alpha_panel"
        assert v_stale_on.risk_overlay["round_trip_cost_bps"] == pytest.approx(40.0)
        _assert_json_safe_no_nan(v_stale_on.model_dump())
