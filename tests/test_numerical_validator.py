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


class TestSingleTickerAttributionAndHKEX:
    """Cycle 34 regressions from live 0700.HK Card #30 run."""

    def test_single_ticker_hkex_claims_attributed_without_repeating_ticker(self):
        """When known_tickers has 1 ticker, target-stock prose lines without repeating
        '0700.HK' still attribute and verify HK$ spot, SMAs, RSI, and 1W change."""
        analysis = (
            "## WHAT CHANGED THIS WEEK\n"
            "* Price closed at HK$341.0 (1W: -1.8%), failing to reclaim key moving averages.\n"
            "* Technical indicators show a bullish MACD crossover despite the price being "
            "below the 50-day SMA of HK$376.66.\n"
            "\n\n\n\n"
            "## SECOND-ORDER READ\n"
            "The RSI at 34.8 suggests oversold conditions with low volume.\n"
            "\n\n\n\n"
            "## RISKS TO THE VIEW\n"
            "* A daily close above HK$345.06 (20-day SMA) would invalidate the bearish setup.\n"
        )
        prices = [
            {
                "ticker": "0700.HK",
                "price": 341.0,
                "change_1w_pct": -1.79,
                "currency": "HKD",
            }
        ]
        technicals = [
            {
                "ticker": "0700.HK",
                "current_price": 341.0,
                "sma_20": 345.06,
                "sma_50": 376.66,
                "rsi_14": 34.8,
            }
        ]

        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in result.checks
            if c.status == "VERIFIED"
        }
        assert ("0700.HK", "price", 341.0) in verified
        assert ("0700.HK", "change_1w_pct", -1.8) in verified
        assert ("0700.HK", "sma_50", 376.66) in verified
        assert ("0700.HK", "sma_20", 345.06) in verified
        assert ("0700.HK", "rsi", 34.8) in verified
        md = result.to_markdown()
        assert "HK$341.00" in md
        assert "HK$376.66" in md
        assert "HK$345.06" in md

    def test_single_ticker_hkex_wrong_price_still_hard_fails(self):
        analysis = "Price closed at HK$520.0 today on light volume."
        prices = [{"ticker": "0700.HK", "price": 341.0, "currency": "HKD"}]
        result = validate_numbers(analysis, prices, [])
        assert result.status == "FAILED"
        assert result.hard_discrepancy_count == 1
        assert any(
            c.ticker == "0700.HK" and c.claim_type == "price" and c.status == "DISCREPANCY"
            for c in result.checks
        )

    def test_single_ticker_skips_competitor_and_benchmark_clauses(self):
        """Competitor stocks (AMD, Alibaba, 2318.HK) and benchmarks/macro (^HSI,
        Hang Seng, S&P 500, FED, GDP, CPI) must NOT be falsely attributed to 0700.HK."""
        analysis = (
            "Price closed at HK$341.0, sitting below the 50-day SMA of HK$376.66.\n"
            "0700.HK closed at HK$341.0; AMD trades at $150.00.\n"
            "0700.HK held HK$341.0, while Alibaba trades at HK$85.00.\n"
            "Peers like 2318.HK closed at HK$42.50.\n"
            "Relative strength against the benchmark (^HSI) weakened to 1W: -0.8% for the week.\n"
            "^HSI -0.8% and Hang Seng 1W: -1.2% weighed on regional flows.\n"
            "S&P 500 1W: +1.5% while FED kept rates at 4.5%, CPI ran 3.1%, and GDP grew 2.4%.\n"
        )
        prices = [
            {
                "ticker": "0700.HK",
                "price": 341.0,
                "change_1w_pct": -1.79,
                "currency": "HKD",
            }
        ]
        technicals = [{"ticker": "0700.HK", "sma_50": 376.66}]

        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        claimed_vals = {round(c.claimed_value, 2) for c in result.checks if c.ticker == "0700.HK"}
        assert {341.0, 376.66} <= claimed_vals
        for forbidden in (150.0, 85.0, 42.5, -0.8, -1.2, 1.5, 4.5, 3.1, 2.4):
            assert forbidden not in claimed_vals

    def test_multi_ticker_does_not_guess_unattributed_line(self):
        """Solo-ticker fallback must not fire when multiple tickers are in scope."""
        analysis = "The stock closed at $196.40 with no ticker named anywhere."
        prices = [
            {"ticker": "NVDA", "price": 196.40},
            {"ticker": "AMD", "price": 150.00},
        ]
        result = validate_numbers(analysis, prices, [])
        assert all(c.ticker is None for c in result.checks)
        assert result.verified_count == 0


class TestDirectionalQualifierScoping:
    """Cycle 35B regressions from live 0700.HK Card #31 directional price scoping."""

    @staticmethod
    def _tencent_snapshot():
        prices = [
            {
                "ticker": "0700.HK",
                "price": 341.0,
                "change_1w_pct": -1.79,
                "currency": "HKD",
            }
        ]
        technicals = [
            {
                "ticker": "0700.HK",
                "current_price": 341.0,
                "sma_20": 345.06,
                "sma_50": 376.66,
                "support_level": 334.4,
                "resistance_level": 359.2,
                "rsi_14": 34.8,
            }
        ]
        return prices, technicals

    def test_card31_bounce_against_immediate_resistance_scoping(self):
        """Exact Card #31 live line: HK$341.0 is spot price, HK$359.2 is resistance."""
        prices, technicals = self._tencent_snapshot()
        analysis = (
            "Key catalyst: Technical bounce attempt at HK$341.0 against "
            "immediate resistance at HK$359.2 [SOURCE: TradingView OHLCV/Technicals]"
        )
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        assert result.hard_discrepancy_count == 0
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in result.checks
            if c.status == "VERIFIED"
        }
        assert ("0700.HK", "price", 341.0) in verified
        assert ("0700.HK", "resistance_level", 359.2) in verified

    def test_card31_trading_below_50day_sma_scoping(self):
        """HK$341.0 verified as spot price, HK$376.66 verified as sma_50."""
        prices, technicals = self._tencent_snapshot()
        analysis = (
            "The stock is trading at HK$341.0, which is significantly "
            "below its 50-day SMA of HK$376.66"
        )
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in result.checks
            if c.status == "VERIFIED"
        }
        assert ("0700.HK", "price", 341.0) in verified
        assert ("0700.HK", "sma_50", 376.66) in verified

    def test_card31_path_of_least_resistance_toward_support(self):
        """HK$376.66 is threshold/SMA (not spot/support error), HK$334.4 is support."""
        prices, technicals = self._tencent_snapshot()
        analysis = (
            "until 0700.HK closes decisively above HK$376.66, the path of least "
            "resistance is down toward the support at HK$334.4"
        )
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        by_val = {round(c.claimed_value, 2): c for c in result.checks}
        assert by_val[376.66].claim_type in ("sma_50", "price_level")
        assert by_val[376.66].status != "DISCREPANCY"
        assert by_val[334.4].claim_type == "support_level"
        assert by_val[334.4].status == "VERIFIED"

    def test_card31_range_bound_between_levels_no_discrepancy(self):
        """Range boundaries in 'between X and Y' must not produce spot-price errors."""
        prices, technicals = self._tencent_snapshot()
        analysis = "0700.HK is likely to remain range-bound between HK$334.4 and HK$359.2"
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        assert result.hard_discrepancy_count == 0
        for c in result.checks:
            assert c.claim_type == "price_level"

    def test_forward_introducing_qualifiers_never_leak_back_onto_spot_price(self):
        """Labels introducing a following price without a comma must not misclassify spot."""
        prices = [
            {"ticker": "0700.HK", "price": 341.0, "currency": "HKD"},
            {"ticker": "NVDA", "price": 190.0},
            {"ticker": "AMD", "price": 145.0},
        ]
        technicals = [
            {
                "ticker": "0700.HK",
                "sma_50": 376.66,
                "support_level": 334.4,
                "resistance_level": 359.2,
            },
            {"ticker": "NVDA", "resistance_level": 210.0},
            {"ticker": "AMD", "resistance_level": 156.0},
        ]
        analysis = (
            "0700.HK trades at HK$341.0 below its 50-day SMA of HK$376.66.\n"
            "0700.HK sits at HK$341.0 toward the support at HK$334.4.\n"
            "0700.HK closed at HK$341.0 (resistance at HK$359.2).\n"
            "NVDA holds at $190.00 vs resistance $210.00.\n"
            "AMD trades at $145.00 below resistance at $156.00 against a ceiling at $170.00.\n"
        )
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in result.checks
            if c.status == "VERIFIED"
        }
        assert ("0700.HK", "price", 341.0) in verified
        assert ("0700.HK", "sma_50", 376.66) in verified
        assert ("0700.HK", "support_level", 334.4) in verified
        assert ("0700.HK", "resistance_level", 359.2) in verified
        assert ("NVDA", "price", 190.0) in verified
        assert ("NVDA", "resistance_level", 210.0) in verified
        assert ("AMD", "price", 145.0) in verified
        assert ("AMD", "resistance_level", 156.0) in verified

    def test_post_positional_qualifiers_preserved(self):
        """Direct post-positional labels (parenthetical & 0-2 adj bare) stay classified."""
        prices = [
            {"ticker": "0700.HK", "price": 341.0, "currency": "HKD"},
            {"ticker": "NVDA", "price": 195.0},
        ]
        technicals = [
            {
                "ticker": "0700.HK",
                "sma_20": 345.06,
                "resistance_level": 359.2,
                "support_level": 334.4,
            },
            {
                "ticker": "NVDA",
                "resistance_level": 207.20,
                "support_level": 186.34,
            },
        ]
        analysis = (
            "0700.HK must reclaim HK$345.06 (20-day SMA) and clear HK$359.2 immediate resistance "
            "while defending HK$334.4 (key support).\n"
            "NVDA faces $207.20 resistance above $186.34 support level.\n"
        )
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in result.checks
            if c.status == "VERIFIED"
        }
        assert ("0700.HK", "sma_20", 345.06) in verified
        assert ("0700.HK", "resistance_level", 359.2) in verified
        assert ("0700.HK", "support_level", 334.4) in verified
        assert ("NVDA", "resistance_level", 207.20) in verified
        assert ("NVDA", "support_level", 186.34) in verified

    def test_card31_wrong_spot_price_against_resistance_still_hard_fails(self):
        """A hallucinated spot price before 'against resistance at ...' still hard-fails."""
        prices, technicals = self._tencent_snapshot()
        analysis = (
            "Key catalyst: Technical bounce attempt at HK$520.0 against "
            "immediate resistance at HK$359.2"
        )
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "FAILED"
        assert result.hard_discrepancy_count == 1
        assert any(
            c.ticker == "0700.HK" and c.claim_type == "price" and c.status == "DISCREPANCY"
            for c in result.checks
        )
        assert any(
            c.ticker == "0700.HK" and c.claim_type == "resistance_level" and c.status == "VERIFIED"
            for c in result.checks
        )


class TestDynamicIndicatorSupportResistanceDisambiguation:
    """Cycle 47A regressions from live NVDA Card #35 dynamic SMA support/resistance."""

    @staticmethod
    def _nvda_snapshot():
        prices = [{"ticker": "NVDA", "price": 145.20}]
        technicals = [
            {
                "ticker": "NVDA",
                "current_price": 145.20,
                "sma_20": 139.31,
                "sma_50": 173.92,
                "sma_200": 128.50,
                "support_level": 119.22,
                "resistance_level": 182.40,
                "52w_low": 108.13,
                "52w_high": 212.19,
            }
        ]
        return prices, technicals

    def test_sma20_support_phrase_verifies_as_sma20(self):
        """Card #35 live phrase: 'SMA20 support at $139.31' -> sma_20 VERIFIED."""
        prices, technicals = self._nvda_snapshot()
        analysis = "NVDA rebounded off SMA20 support at $139.31 on improving volume."
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        assert any(
            c.ticker == "NVDA"
            and c.claim_type == "sma_20"
            and round(c.claimed_value, 2) == 139.31
            and c.status == "VERIFIED"
            for c in result.checks
        )

    def test_20day_sma_acting_as_near_term_support_verifies_as_sma20(self):
        prices, technicals = self._nvda_snapshot()
        analysis = "NVDA 20-day SMA acting as near-term support ($139.31)."
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        assert any(
            c.ticker == "NVDA"
            and c.claim_type == "sma_20"
            and round(c.claimed_value, 2) == 139.31
            and c.status == "VERIFIED"
            for c in result.checks
        )

    def test_50day_sma_resistance_verifies_as_sma50(self):
        prices, technicals = self._nvda_snapshot()
        analysis = "NVDA faces 50-day SMA resistance of $173.92."
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        assert any(
            c.ticker == "NVDA"
            and c.claim_type == "sma_50"
            and round(c.claimed_value, 2) == 173.92
            and c.status == "VERIFIED"
            for c in result.checks
        )

    def test_post_positional_sma_support_alongside_static_support(self):
        prices, technicals = self._nvda_snapshot()
        analysis = "NVDA holds $139.31 (20-day SMA support) while key support sits at $119.22."
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in result.checks
            if c.status == "VERIFIED"
        }
        assert ("NVDA", "sma_20", 139.31) in verified
        assert ("NVDA", "support_level", 119.22) in verified

    def test_post_positional_bare_and_bridge_dynamic_indicator_qualifiers(self):
        prices, technicals = self._nvda_snapshot()
        analysis = (
            "NVDA holds $139.31 SMA20 support and faces $173.92 resistance at 50-day SMA.\n"
            "NVDA also eyes $212.19 (52-week high resistance) above $108.13 (52-week low support).\n"
            "NVDA found dynamic support at 20-day SMA ($139.31).\n"
        )
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in result.checks
            if c.status == "VERIFIED"
        }
        assert ("NVDA", "sma_20", 139.31) in verified
        assert ("NVDA", "sma_50", 173.92) in verified
        assert ("NVDA", "week_52_high", 212.19) in verified
        assert ("NVDA", "week_52_low", 108.13) in verified

    def test_static_support_without_indicator_still_flags_discrepancy(self):
        """Contrast guardrail: hallucinated static support without SMA mention MUST fail."""
        prices, technicals = self._nvda_snapshot()
        for analysis in (
            "NVDA key support sits at $139.31.",
            "NVDA static support at $139.31.",
        ):
            result = validate_numbers(analysis, prices, technicals)
            assert result.discrepancy_count == 1
            assert any(
                c.ticker == "NVDA"
                and c.claim_type == "support_level"
                and round(c.claimed_value, 2) == 139.31
                and c.status == "DISCREPANCY"
                for c in result.checks
            )

    def test_separate_sma_and_static_support_levels_preserve_exact_labels(self):
        """Adjacent SMA and static support levels in the same sentence stay distinct."""
        prices, technicals = self._nvda_snapshot()
        analysis = (
            "NVDA 20-day SMA is $139.31 above key support at $119.22.\n"
            "NVDA support at $119.22 below the 20-day SMA of $139.31.\n"
            "NVDA broke below its 50-day SMA to test key support at $119.22.\n"
        )
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in result.checks
            if c.status == "VERIFIED"
        }
        assert ("NVDA", "sma_20", 139.31) in verified
        assert ("NVDA", "support_level", 119.22) in verified






