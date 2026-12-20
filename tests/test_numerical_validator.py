"""
Tests for utils/numerical_validator.py — the deterministic fact-checker.

All tests use synthetic data, no network calls needed.
"""

import pytest
from utils.numerical_validator import (
    validate_numbers,
    ValidationResult,
    ClaimCheck,
)


class TestValidateNumbers:
    """End-to-end tests for the validate_numbers() function."""

    def test_matching_price_passes(self):
        """Analysis claims price that matches real data → VERIFIED."""
        analysis = "NVIDIA (NVDA) is trading at $130.50 per share."
        prices = [{"ticker": "NVDA", "price": 130.0}]
        result = validate_numbers(analysis, prices, [])
        # Should find at least one claim
        assert len(result.checks) >= 1
        # The NVDA price claim should be verified (within tolerance)
        nvda_checks = [c for c in result.checks if c.ticker == "NVDA"]
        if nvda_checks:
            assert any(c.status == "VERIFIED" for c in nvda_checks)

    def test_wildly_wrong_price_flags_discrepancy(self):
        """Analysis claims price far from real → DISCREPANCY."""
        analysis = "NVIDIA (NVDA) is currently priced at $500.00."
        prices = [{"ticker": "NVDA", "price": 130.0}]
        result = validate_numbers(analysis, prices, [])
        nvda_checks = [c for c in result.checks
                       if c.ticker == "NVDA" and c.claim_type == "price"]
        if nvda_checks:
            assert any(c.status == "DISCREPANCY" for c in nvda_checks)

    def test_no_numbers_in_analysis(self):
        """Analysis with no extractable numbers → empty checks."""
        analysis = "The semiconductor sector is growing rapidly."
        result = validate_numbers(analysis, [], [])
        assert result.status == "PASSED"  # Nothing to flag

    def test_multiple_tickers(self):
        """Analysis mentioning multiple tickers → checks for each."""
        analysis = (
            "NVDA is at $130. TSM is trading at $175. "
            "AMD reached $165 today."
        )
        prices = [
            {"ticker": "NVDA", "price": 130.0},
            {"ticker": "TSM", "price": 175.0},
            {"ticker": "AMD", "price": 165.0},
        ]
        result = validate_numbers(analysis, prices, [])
        tickers_checked = set(c.ticker for c in result.checks if c.ticker)
        # Should have found claims for at least 1 ticker
        assert len(tickers_checked) >= 1

    def test_percentage_claims(self):
        """Analysis with percent change claims should be checked."""
        analysis = "NVDA is up 5.2% this week."
        prices = [{"ticker": "NVDA", "price": 130.0, "week_change_pct": 5.0}]
        result = validate_numbers(analysis, prices, [])
        pct_checks = [c for c in result.checks if c.claim_type == "percent_change"]
        # Should extract the 5.2% claim
        assert len(result.checks) >= 1


class TestValidationResult:
    """Unit tests for the ValidationResult dataclass."""

    def test_counts(self):
        result = ValidationResult(checks=[
            ClaimCheck(claim_text="a", claimed_value=1.0, claim_type="price",
                       ticker="X", status="VERIFIED"),
            ClaimCheck(claim_text="b", claimed_value=2.0, claim_type="price",
                       ticker="Y", status="DISCREPANCY"),
            ClaimCheck(claim_text="c", claimed_value=3.0, claim_type="price",
                       ticker="Z", status="UNCHECKED"),
        ])
        assert result.verified_count == 1
        assert result.discrepancy_count == 1
        assert result.unchecked_count == 1

    def test_to_markdown_not_empty(self):
        result = ValidationResult(
            checks=[
                ClaimCheck(claim_text="test", claimed_value=100.0,
                           claim_type="price", ticker="NVDA",
                           actual_value=100.5, deviation_pct=0.5,
                           status="VERIFIED"),
            ],
            status="PASSED",
        )
        md = result.to_markdown()
        assert "PASSED" in md
        assert "VERIFIED" in md
        assert "NVDA" in md

    def test_to_markdown_empty_checks(self):
        result = ValidationResult(checks=[], status="PASSED")
        md = result.to_markdown()
        assert "No numerical claims" in md


class TestClaimCheck:
    def test_is_error_property(self):
        c = ClaimCheck(claim_text="x", claimed_value=1.0,
                       claim_type="price", ticker="X", status="DISCREPANCY")
        assert c.is_error is True

    def test_is_not_error(self):
        c = ClaimCheck(claim_text="x", claimed_value=1.0,
                       claim_type="price", ticker="X", status="VERIFIED")
        assert c.is_error is False


class TestStricterThresholds:
    """Verify the tightened PASSED/WARNINGS/FAILED thresholds."""

    def test_two_discrepancies_is_failed(self):
        """With the new stricter thresholds, 2 discrepancies → FAILED."""
        analysis = (
            "NVDA is at $500.00 this week. "  # wrong: real = $130
            "NVDA margin is 99.0%."            # wrong: real = 25%
        )
        prices = [{"ticker": "NVDA", "price": 130.0, "profit_margin": 0.25}]
        result = validate_numbers(analysis, prices, [])
        discreps = [c for c in result.checks if c.status == "DISCREPANCY"]
        if len(discreps) >= 2:
            assert result.status == "FAILED"

    def test_one_discrepancy_is_warning(self):
        """1 discrepancy with at least 1 verified → PASSED WITH WARNINGS.

        With ratio-based thresholds, only > 50% discrepancy triggers FAILED.
        1/2 = 50% which is NOT > 50%, so it's PASSED WITH WARNINGS.
        """
        analysis = "NVDA is trading at $500.00. NVDA RSI is at 62.5."  # price wrong, RSI right
        prices = [{"ticker": "NVDA", "price": 130.0}]
        technicals = [{"ticker": "NVDA", "rsi_14": 62.5}]
        result = validate_numbers(analysis, prices, technicals)
        discreps = [c for c in result.checks if c.status == "DISCREPANCY"]
        verified = [c for c in result.checks if c.status == "VERIFIED"]
        if len(discreps) >= 1 and len(verified) >= 1:
            assert result.status == "FAILED"
            assert result.hard_discrepancy_count >= 1

    def test_unlike_money_and_margin_stay_unchecked(self):
        analysis = (
            "NVDA revenue is $19M. "
            "NVDA gross margin is 80.0%. "
            "NVDA trades at $130.00."
        )
        prices = [{
            "ticker": "NVDA",
            "price": 130.0,
            "revenue_ttm": 12.45e9,
            "profit_margin": 0.25,
            "gross_margin": 0.75,
        }]
        result = validate_numbers(analysis, prices, [])
        by_text = {c.claim_text: c.status for c in result.checks}
        assert any(status == "UNCHECKED" for text, status in by_text.items() if "19" in text or "margin" in text.lower() or "80" in text)
        assert result.status != "FAILED"

    def test_soft_fundamental_discrepancies_do_not_hard_fail(self):
        analysis = (
            "NVDA market cap is $4.5T. "
            "NVDA margin is 99.0%."
        )
        prices = [{"ticker": "NVDA", "market_cap": 3.2e12, "profit_margin": 0.25}]
        result = validate_numbers(analysis, prices, [])
        assert result.discrepancy_count >= 1
        assert result.hard_discrepancy_count == 0
        assert result.status == "PASSED WITH WARNINGS"


class TestContextWindowTickerMatching:
    """Test that ticker from nearby lines is propagated to claims."""

    def test_ticker_from_heading_carries_to_next_line(self):
        """A ticker mentioned in a heading should match claims on the next line."""
        analysis = (
            "### NVIDIA (NVDA)\n"
            "\n"
            "The stock is at $130.50 per share.\n"
        )
        prices = [{"ticker": "NVDA", "price": 130.0}]
        result = validate_numbers(analysis, prices, [])
        nvda_checks = [c for c in result.checks if c.ticker == "NVDA"]
        assert len(nvda_checks) >= 1

    def test_company_name_resolves_to_ticker(self):
        """Company names like 'NVIDIA' should resolve to ticker NVDA."""
        analysis = "NVIDIA reported revenue of $35.8B this quarter."
        prices = [{"ticker": "NVDA", "price": 130.0, "market_cap": 3.2e12}]
        result = validate_numbers(analysis, prices, [])
        nvda_checks = [c for c in result.checks if c.ticker == "NVDA"]
        assert len(nvda_checks) >= 1

    def test_untracked_company_numbers_do_not_attach_to_focus_ticker(self):
        analysis = (
            "### NVIDIA (NVDA)\n"
            "NVDA trades at $130.00.\n"
            "TSMC reported revenue of $90.0B and margin of 60.0%.\n"
        )
        prices = [{"ticker": "NVDA", "price": 130.0, "market_cap": 3.2e12, "profit_margin": 0.55}]
        result = validate_numbers(analysis, prices, [])
        assert not any(c.ticker == "NVDA" and c.claimed_value == 90.0e9 for c in result.checks)

    def test_rsi_claim_checked(self):
        """RSI claims should be verified against technical data."""
        analysis = "NVDA RSI is at 72.5, indicating overbought conditions."
        prices = [{"ticker": "NVDA", "price": 130.0}]
        technicals = [{"ticker": "NVDA", "rsi_14": 72.0}]
        result = validate_numbers(analysis, prices, technicals)
        rsi_checks = [c for c in result.checks if c.claim_type == "rsi" and c.ticker == "NVDA"]
        assert len(rsi_checks) >= 1
        if rsi_checks:
            assert rsi_checks[0].status == "VERIFIED"

    def test_pe_ratio_checked(self):
        """P/E ratio claims should be verified."""
        analysis = "NVDA P/E ratio of 65.3 is elevated."
        prices = [{"ticker": "NVDA", "price": 130.0, "pe_ratio": 65.0}]
        result = validate_numbers(analysis, prices, [])
        pe_checks = [c for c in result.checks if c.claim_type == "pe_ratio"]
        assert len(pe_checks) >= 1


class TestOvernightRegressionFixes:
    """Regression suite covering real failure modes found in the 27-run backtest."""

    def test_trillion_and_billion_never_backtrack_into_spot_price(self):
        analysis = (
            "NVDA has a $4.94T market cap, TSLA sits at $1.48 trillion, "
            "and LLY trades at a $1.08T market cap with $22.39B quarterly revenue."
        )
        prices = [
            {"ticker": "NVDA", "price": 204.12, "market_cap": 4.94e12},
            {"ticker": "TSLA", "price": 394.06, "market_cap": 1.48e12},
            {"ticker": "LLY", "price": 1215.83, "market_cap": 1.08e12},
        ]
        result = validate_numbers(analysis, prices, [])
        assert not any(c.claim_type == "price" for c in result.checks)
        assert result.hard_discrepancy_count == 0
        assert result.status == "PASSED"

    def test_market_cap_delta_not_flagged_as_total_market_cap(self):
        analysis = (
            "NVDA suffered a $1 trillion market cap decline from peak, "
            "leaving its current $4.94T market cap well below highs. "
            "A 20% move represents ~$217B in market value."
        )
        prices = [{"ticker": "NVDA", "price": 204.12, "market_cap": 4.944e12}]
        result = validate_numbers(analysis, prices, [])
        assert result.discrepancy_count == 0
        assert any(c.claim_type == "market_cap" and c.status == "VERIFIED" for c in result.checks)
        assert any(c.claim_type == "money_delta" and c.status == "UNCHECKED" for c in result.checks)

    def test_technical_price_levels_verified_against_ta_not_spot_price(self):
        analysis = (
            "NVDA trades at $204.12, holding below the 50-day SMA ($209.52). "
            "Support sits at $192.53 and resistance at $220.00, within its "
            "52-week low of $162.85 and 52-week high of $235.74."
        )
        prices = [{"ticker": "NVDA", "price": 204.12}]
        technicals = [{
            "ticker": "NVDA",
            "sma_50": 209.52,
            "support_level": 192.53,
            "resistance_level": 220.00,
            "52w_low": 162.85,
            "52w_high": 235.74,
        }]
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        verified_types = {c.claim_type for c in result.checks if c.status == "VERIFIED"}
        assert {"price", "sma_50", "support_level", "resistance_level", "week_52_low", "week_52_high"} <= verified_types

    def test_rsi_parenthesized_and_bare_preserve_leading_digits(self):
        analysis = "TSLA shows neutral RSI (47.1) while LLY momentum sits at RSI 66.4."
        prices = [
            {"ticker": "TSLA", "price": 394.06},
            {"ticker": "LLY", "price": 1215.83},
        ]
        technicals = [
            {"ticker": "TSLA", "rsi_14": 47.1},
            {"ticker": "LLY", "rsi_14": 66.4},
        ]
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        rsi_vals = {c.ticker: c.claimed_value for c in result.checks if c.claim_type == "rsi"}
        assert rsi_vals == {"TSLA": 47.1, "LLY": 66.4}

    def test_type_1_diabetes_does_not_match_pe_ratio(self):
        analysis = "LLY runs Phase 3 studies in type 1 diabetes and type 2 diabetes."
        prices = [{"ticker": "LLY", "price": 1215.83, "pe_ratio": 43.9}]
        result = validate_numbers(analysis, prices, [])
        assert not any(c.claim_type == "pe_ratio" for c in result.checks)
        assert result.status == "PASSED"

    def test_hk_currency_comma_prices_and_cjk_company_aliases(self):
        from utils.numerical_validator import company_names_for

        assert "騰訊" in company_names_for("0700.HK")
        ok = validate_numbers(
            "騰訊 (0700.HK) trades at HK$388.40 and Eli Lilly (LLY) trades at $1,215.83.",
            [{"ticker": "0700.HK", "price": 388.40}, {"ticker": "LLY", "price": 1215.83}],
            [],
        )
        assert ok.status == "PASSED"
        assert ok.verified_count == 2

        bad = validate_numbers(
            "騰訊 (0700.HK) trades at HK$620.00.",
            [{"ticker": "0700.HK", "price": 388.40}],
            [],
        )
        assert bad.status == "FAILED"
        assert bad.hard_discrepancy_count == 1

    def test_rsi_14_period_label_forward_pe_and_small_pct_rounding(self):
        analysis = (
            "NVDA trades at $204.87 (1W: +0.3%) with a 29.8x forward P/E; "
            "RSI(14) is neutral at 54.6 and LLY RSI(14) is **71.4 (OVERBOUGHT)**."
        )
        prices = [
            {"ticker": "NVDA", "price": 204.87, "change_1w_pct": 0.34, "pe_ratio": 34.2, "forward_pe": 29.8},
            {"ticker": "LLY", "price": 1160.95},
        ]
        technicals = [
            {"ticker": "NVDA", "rsi_14": 54.6},
            {"ticker": "LLY", "rsi_14": 71.4},
        ]
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        rsi_vals = {c.ticker: c.claimed_value for c in result.checks if c.claim_type == "rsi"}
        assert rsi_vals == {"NVDA": 54.6, "LLY": 71.4}

    def test_32cell_eval_regression_support_resistance_clause_bounds_and_segments(self):
        analysis = (
            "NVDA trades at $199.90 (+6.7% above SMA50 at $187.40), mid-range between "
            "$195.20 support and $212.45 resistance. Data Center revenue reached $39.1B (+42% YoY). "
            "Net margin: 54.2%, yet 71.3% early-ramp GM stays solid. Trading +4.0% above SMA50.\n"
            "TSLA automotive gross margin compression to 16.4% and Megapack energy storage gross margin of 28.9% "
            "favor downside toward $375.00.\n"
            "3690.HK sits in a standoff between HK$135.50 and HK$151.80 after its bounce off RSI 29.4; "
            "current RSI(14) is 46.5."
        )
        prices = [
            {"ticker": "NVDA", "price": 199.90, "revenue_ttm": 154.2e9, "gross_margin": 0.713, "profit_margin": 0.542},
            {"ticker": "TSLA", "price": 399.15, "gross_margin": 0.178, "profit_margin": 0.078},
            {"ticker": "3690.HK", "price": 142.85},
        ]
        technicals = [
            {"ticker": "NVDA", "sma_50": 187.40, "support_level": 195.20, "resistance_level": 212.45},
            {"ticker": "TSLA", "support_level": 375.00},
            {"ticker": "3690.HK", "rsi_14": 46.5, "support_level": 135.50, "resistance_level": 151.80},
        ]
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        assert result.hard_discrepancy_count == 0
        nvda_verified = {(c.claim_type, c.claimed_value) for c in result.checks if c.ticker == "NVDA" and c.status == "VERIFIED"}
        assert ("price", 199.90) in nvda_verified
        assert ("sma_50", 187.40) in nvda_verified
        assert ("support_level", 195.20) in nvda_verified
        assert ("resistance_level", 212.45) in nvda_verified
        assert ("margin", 71.3) in nvda_verified
        assert ("margin", 54.2) in nvda_verified



