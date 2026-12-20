"""Contract tests for utils/prompts.py — structured signal card, decision JSON, and HKEX rules."""

from __future__ import annotations

import json
import re

from utils.prompts import (
    DECISION_JSON_CONTRACT,
    HKEX_CURRENCY_GUARDRAIL,
    SHARED_OUTPUT_CONTRACT,
    SIGNAL_CARD_OUTPUT_CONTRACT,
    SYSTEM_PROMPT_ANALYST,
    build_analysis_prompt,
)
from utils.structured_call import extract_structured_call


class TestSignalCardOutputContract:
    """Verify SIGNAL_CARD_OUTPUT_CONTRACT preserves keys and enforces plain-text hygiene."""

    def test_preserves_header_and_all_seven_field_labels(self) -> None:
        required_labels = [
            "## SIGNAL CARD",
            "Signal:",
            "Conviction:",
            "One-line thesis:",
            "Key catalyst:",
            "Invalidation risk:",
            "Supply-chain ripple:",
            "Decision note:",
        ]
        last_pos = -1
        for label in required_labels:
            pos = SIGNAL_CARD_OUTPUT_CONTRACT.find(label)
            assert pos > last_pos, f"Missing or out-of-order label: {label}"
            last_pos = pos

    def test_forbids_markdown_noise_and_double_periods(self) -> None:
        contract = SIGNAL_CARD_OUTPUT_CONTRACT
        lower = contract.lower()
        assert "plain-text" in lower
        assert "no markdown headings" in lower and "(##)" in contract
        assert "no bold markers" in lower and "(**)" in contract
        assert "no leading bullet dashes" in lower and "(- )" in contract
        assert "single period" in lower and ".." in contract

    def test_embedded_in_shared_and_analyst_prompts(self) -> None:
        assert SIGNAL_CARD_OUTPUT_CONTRACT in SHARED_OUTPUT_CONTRACT
        assert SIGNAL_CARD_OUTPUT_CONTRACT in SYSTEM_PROMPT_ANALYST

    def test_key_catalyst_requires_concrete_trigger_and_forbids_none_verified_prefix(self) -> None:
        catalyst_lines = [
            line for line in SIGNAL_CARD_OUTPUT_CONTRACT.splitlines()
            if line.startswith("Key catalyst:")
        ]
        assert len(catalyst_lines) == 1
        line = catalyst_lines[0]
        lower = line.lower()

        assert "concrete active catalyst" in lower
        assert "earnings/guidance inflection" in lower
        assert "technical breakout/breakdown trigger" in lower
        assert "Q3 earnings beat follow-through vs weak technical confirmation" in line
        assert "Daily close reclaiming 20-day SMA at HK$345.06" in line
        assert '"none verified" only when literally zero' in lower
        assert 'never start a substantive catalyst with "none verified; ..."' in lower


class TestDecisionJsonContract:
    """Verify DECISION_JSON_CONTRACT example JSON parses cleanly and enforces quantitative coherence."""

    def test_fenced_json_example_is_valid_and_preserves_schema(self) -> None:
        match = re.search(
            r"```json\s*(\{.*?\})\s*```",
            DECISION_JSON_CONTRACT,
            re.DOTALL,
        )
        assert match is not None, "DECISION_JSON_CONTRACT must contain a ```json fenced block"

        payload = json.loads(match.group(1))
        expected_top_keys = {
            "signal",
            "conviction",
            "probability_up",
            "expected_move_pct",
            "horizon_days",
            "catalyst",
            "risk",
            "invalidation_price",
            "horizons",
        }
        assert set(payload.keys()) == expected_top_keys

        # Example values themselves must obey the probability_up & sign coherence rules
        assert payload["signal"] == "BULLISH"
        assert payload["probability_up"] >= 0.56
        assert payload["expected_move_pct"] > 0
        assert payload["horizon_days"] == 5

        horizons = payload["horizons"]
        assert set(horizons.keys()) == {"short", "medium", "long"}
        for window_key in ("short", "medium", "long"):
            assert set(horizons[window_key].keys()) == {
                "window",
                "stance",
                "conviction",
                "why",
                "invalidated_if",
            }

        # Confirm downstream structured extractor parses the contract example identically
        extracted = extract_structured_call(DECISION_JSON_CONTRACT)
        assert extracted["signal"] == "BULLISH"
        assert extracted["probability_up"] == payload["probability_up"]
        assert extracted["expected_move_pct"] == payload["expected_move_pct"]
        assert set(extracted["horizons"].keys()) == {"short", "medium", "long"}

    def test_enforces_probability_up_coherence(self) -> None:
        text = DECISION_JSON_CONTRACT
        assert "probability_up" in text
        assert ">= 0.56" in text and "BULLISH" in text
        assert "<= 0.44" in text and "BEARISH" in text
        assert "0.45-0.55" in text and "NEUTRAL" in text

    def test_enforces_expected_move_sign_and_volatility_bounds(self) -> None:
        text = DECISION_JSON_CONTRACT
        lower = text.lower()
        assert "expected_move_pct" in text
        assert "> 0 for BULLISH" in text
        assert "< 0 for BEARISH" in text
        assert "5-trading-day volatility" in lower

    def test_enforces_invalidation_price_anchor_and_direction(self) -> None:
        text = DECISION_JSON_CONTRACT
        lower = text.lower()
        assert "invalidation_price" in text
        assert "20d/50d sma" in lower
        assert "support/resistance" in lower
        assert "strictly below spot for bullish" in lower
        assert "strictly above spot for bearish" in lower


class TestSharedAndAnalystPromptContracts:
    """Verify required markdown headers and HKEX discipline in both system prompt contracts."""

    def test_shared_output_contract_preserves_required_sections(self) -> None:
        required_headers = [
            "## SIGNAL CARD",
            "## THESIS",
            "## WHAT CHANGED THIS WEEK",
            "## SECOND-ORDER READ",
            "## ANALYSIS THROUGH YOUR LENS",
            "## RISKS TO THE VIEW",
            "## 5-TRADING-DAY PRICE VIEW",
            "## CONFIDENCE SCORE",
            "## DECISION JSON",
        ]
        for header in required_headers:
            assert header in SHARED_OUTPUT_CONTRACT, f"Missing header in SHARED_OUTPUT_CONTRACT: {header}"

    def test_system_prompt_analyst_preserves_required_sections(self) -> None:
        required_headers = [
            "## SIGNAL CARD",
            "## THESIS",
            "## KEY DEVELOPMENTS THIS WEEK",
            "## DEEP CONTEXT ANALYSIS",
            "## MACRO ENVIRONMENT",
            "## SUPPLY CHAIN ANALYSIS",
            "## COMPANY SPOTLIGHT",
            "## RISK FACTORS",
            "## PRICE PREDICTIONS (5 TRADING DAYS)",
            "## CONFIDENCE SCORE",
            "## DECISION JSON",
        ]
        for header in required_headers:
            assert header in SYSTEM_PROMPT_ANALYST, f"Missing header in SYSTEM_PROMPT_ANALYST: {header}"

    def test_both_prompts_enforce_hkex_currency_and_catalyst_precision(self) -> None:
        for name, prompt in (
            ("SHARED_OUTPUT_CONTRACT", SHARED_OUTPUT_CONTRACT),
            ("SYSTEM_PROMPT_ANALYST", SYSTEM_PROMPT_ANALYST),
        ):
            assert ".HK" in prompt, f"{name} missing .HK scope"
            assert "HK$" in prompt, f"{name} missing HK$ currency requirement"
            assert "US$" in prompt, f"{name} missing US$ prohibition"
            assert "invalidation_price" in prompt, f"{name} missing invalidation_price currency note"
            assert "Hang Seng Tech" in prompt, f"{name} missing Hang Seng Tech regime cue"
            assert "Southbound Stock Connect" in prompt, f"{name} missing Southbound Stock Connect cue"
            assert "supported by provided evidence" in prompt.lower(), (
                f"{name} missing evidence-grounding constraint for HK catalysts"
            )

    def test_both_prompts_enforce_single_ticker_auditability(self) -> None:
        for name, prompt in (
            ("SHARED_OUTPUT_CONTRACT", SHARED_OUTPUT_CONTRACT),
            ("SYSTEM_PROMPT_ANALYST", SYSTEM_PROMPT_ANALYST),
        ):
            lower = prompt.lower()
            assert "single-ticker" in lower, f"{name} missing single-ticker auditability rule"
            assert "name the target ticker" in lower, f"{name} missing explicit ticker naming rule"
            assert "programmatic verification" in lower, f"{name} missing programmatic verification note"


class TestBuildAnalysisPromptHkexGuardrail:
    """Verify build_analysis_prompt injects the HKEX currency guardrail only for .HK baskets."""

    def test_injects_hkex_guardrail_when_sector_tickers_contain_hk(self) -> None:
        sector = {
            "name": "Hong Kong Tech",
            "description": "HKEX-listed internet leaders",
            "tickers": ["0700.HK", "9988.HK"],
            "supply_chain_map": {},
        }
        prompt = build_analysis_prompt(sector, [], [], [], [])
        assert HKEX_CURRENCY_GUARDRAIL in prompt
        assert (
            "CURRENCY GUARDRAIL: All .HK tickers are quoted in HK$ — "
            "keep price targets and invalidation_price strictly in HK$."
        ) in prompt

    def test_injects_hkex_guardrail_when_prices_contain_hk_and_formats_hk_dollar(self) -> None:
        sector = {
            "name": "Single Equity",
            "description": "Tencent coverage",
            "tickers": [],
            "supply_chain_map": {},
        }
        prices = [
            {
                "ticker": "0700.HK",
                "price": 420.5,
                "change_1w_pct": 2.3,
                "change_1m_pct": 5.1,
                "market_cap": 3.9e12,
            }
        ]
        technicals = [
            {
                "ticker": "0700.HK",
                "current_price": 420.5,
                "rsi_14": 58.2,
                "sma_20": 410.0,
                "sma_50": 395.0,
                "support_level": 390.0,
                "resistance_level": 435.0,
                "52w_low": 290.0,
                "52w_high": 460.0,
                "atr_14": 9.2,
            }
        ]
        prompt = build_analysis_prompt(sector, [], prices, [], technicals)
        assert HKEX_CURRENCY_GUARDRAIL in prompt
        assert "- 0700.HK: HK$420.5" in prompt
        assert "MCap: HK$3900.0B" in prompt
        assert "- Price: HK$420.5" in prompt
        assert "SMA20=HK$410.0, SMA50=HK$395.0" in prompt
        assert "Support: HK$390.0 | Resistance: HK$435.0" in prompt
        assert "ATR(14): HK$9.2" in prompt

    def test_injects_guardrail_for_lowercase_hk_and_mixed_basket(self) -> None:
        sector = {
            "name": "Global AI & Cloud",
            "description": "Cross-listed US and HK leaders",
            "tickers": ["NVDA", "9988.hk"],
            "supply_chain_map": {},
        }
        prices = [
            {"ticker": "NVDA", "price": 135.0},
            {"ticker": "9988.HK", "price": 108.4},
        ]
        prompt = build_analysis_prompt(sector, [], prices, [], [])
        assert HKEX_CURRENCY_GUARDRAIL in prompt
        assert "- NVDA: $135.0" in prompt
        assert "- 9988.HK: HK$108.4" in prompt

    def test_omits_hkex_guardrail_for_pure_us_basket(self) -> None:
        sector = {
            "name": "AI & Semiconductors",
            "description": "US chip leaders",
            "tickers": ["NVDA", "AMD", "AVGO"],
            "supply_chain_map": {},
        }
        prices = [
            {
                "ticker": "NVDA",
                "price": 135.0,
                "change_1w_pct": 1.8,
                "change_1m_pct": 4.2,
                "market_cap": 3.3e12,
            }
        ]
        technicals = [
            {
                "ticker": "NVDA",
                "current_price": 135.0,
                "rsi_14": 61.0,
                "sma_20": 130.0,
                "sma_50": 124.0,
            }
        ]
        prompt = build_analysis_prompt(sector, [], prices, [], technicals)
        assert "CURRENCY GUARDRAIL" not in prompt
        assert "HK$" not in prompt
        assert "- NVDA: $135.0" in prompt
        assert "SINGLE-TICKER AUDITABILITY" not in prompt

    def test_injects_single_ticker_auditability_reminder_with_symbol(self) -> None:
        hk_sector = {
            "name": "Tencent",
            "description": "Single-stock HKEX coverage",
            "tickers": ["0700.HK"],
            "supply_chain_map": {},
        }
        hk_prompt = build_analysis_prompt(hk_sector, [], [], [], [])
        assert "SINGLE-TICKER AUDITABILITY" in hk_prompt
        assert "Name 0700.HK explicitly" in hk_prompt
        assert HKEX_CURRENCY_GUARDRAIL in hk_prompt

        us_sector = {
            "name": "NVIDIA",
            "description": "Single-stock US coverage",
            "tickers": ["NVDA"],
            "supply_chain_map": {},
        }
        us_prompt = build_analysis_prompt(us_sector, [], [], [], [])
        assert "SINGLE-TICKER AUDITABILITY" in us_prompt
        assert "Name NVDA explicitly" in us_prompt
        assert "CURRENCY GUARDRAIL" not in us_prompt
        assert "HK$" not in us_prompt
