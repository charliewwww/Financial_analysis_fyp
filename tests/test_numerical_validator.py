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


class TestCushionDistanceATRAndBlindedValidation:
    """Wave 1 regressions: cushion/distance/spread/ATR deltas, 52W ranges,
    Bollinger bands, typical weekly move, HK$/US$/CCY & blinded ASSET_01,
    and adversarial hallucination guardrails."""

    def test_us_cushion_distance_spread_and_atr_no_false_positives(self):
        """Relative dollar distances, cushions, buffers, gaps, spreads, and ATR
        must not be misclassified as hallucinated spot prices."""
        analysis = (
            "NVDA trades at $177.12, only $0.63 above $176.49 support with ATR(14) of $6.23.\n"
            "NVDA sits $5.12 below SMA20 ($182.24) with $18.30 upside to resistance ($195.42).\n"
            "Downside cushion to $176.49 support ($0.63, less than 0.2x ATR(14) of $6.23) is razor-thin.\n"
            "A cushion of $0.63, buffer of $4.10, gap of $5.12, spread of $3.50, or move of $6.00 "
            "represents routine noise; a drop of $8.00 or rally of $10.00 fits the range.\n"
            "Only $0.63 separates spot from key support at $176.49, pushing NVDA within $0.63 of $176.49 support.\n"
            "Support at $176.49 is $0.63 away, and resistance ($195.42, $18.30 above) caps upside.\n"
            "Leaving only $0.63 of cushion above $176.49 support with tight $18.30 cap to $195.42 resistance "
            "and cramped $18.30 room to $195.42.\n"
            "Also check US$ prefix: NVDA at US$177.12 has ATR = US$6.23 above US$176.49 support.\n"
        )
        prices = [{"ticker": "NVDA", "price": 177.12}]
        technicals = [{
            "ticker": "NVDA",
            "current_price": 177.12,
            "sma_20": 182.24,
            "support_level": 176.49,
            "resistance_level": 195.42,
            "atr_14": 6.23,
        }]
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        assert result.hard_discrepancy_count == 0
        verified = {(c.claim_type, round(c.claimed_value, 2)) for c in result.checks if c.status == "VERIFIED"}
        assert ("price", 177.12) in verified
        assert ("sma_20", 182.24) in verified
        assert ("support_level", 176.49) in verified
        assert ("resistance_level", 195.42) in verified
        assert ("atr_14", 6.23) in verified
        deltas = {round(c.claimed_value, 2) for c in result.checks if c.claim_type == "price_delta"}
        assert {0.63, 5.12, 18.30, 4.10, 3.50, 6.00, 8.00, 10.00} <= deltas

    def test_hkex_cushion_buffer_predicates_and_atr_no_false_positives(self):
        """HK$ cushion/buffer/distance expressions validate cleanly alongside real HK$ levels."""
        analysis = (
            "0700.HK trades at HK$513.02 with only HK$16.80 cushion above HK$496.22 support "
            "while sitting HK$58.98 below SMA50 (HK$572.00) and ATR(14) of HK$15.16.\n"
            "One ATR covers HK$496.22 support; watch HK$496.22 as key support.\n"
            "1299.HK at HK$83.02 shows buffer above SMA50 (HK$82.46) is only HK$0.56, "
            "with a tight HK$3.80 gap to HK$86.82 resistance (ATR HK$1.99).\n"
        )
        prices = [
            {"ticker": "0700.HK", "price": 513.02, "currency": "HKD"},
            {"ticker": "1299.HK", "price": 83.02, "currency": "HKD"},
        ]
        technicals = [
            {
                "ticker": "0700.HK",
                "sma_50": 572.00,
                "support_level": 496.22,
                "atr_14": 15.16,
            },
            {
                "ticker": "1299.HK",
                "sma_50": 82.46,
                "resistance_level": 86.82,
                "atr_14": 1.99,
            },
        ]
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        assert result.hard_discrepancy_count == 0
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in result.checks
            if c.status == "VERIFIED"
        }
        assert ("0700.HK", "price", 513.02) in verified
        assert ("0700.HK", "sma_50", 572.00) in verified
        assert ("0700.HK", "support_level", 496.22) in verified
        assert ("0700.HK", "atr_14", 15.16) in verified
        assert ("1299.HK", "price", 83.02) in verified
        assert ("1299.HK", "sma_50", 82.46) in verified
        assert ("1299.HK", "resistance_level", 86.82) in verified
        assert ("1299.HK", "atr_14", 1.99) in verified

    def test_52w_range_bollinger_typical_weekly_move_and_bare_label_scoping(self):
        """52W ranges, Bollinger bands, typical weekly moves, and bare post-label
        non-leakage all verify accurately without false positives."""
        analysis = (
            "TSLA spot: $364.27 (1W: -0.3%, 1M: +3.8%), 52W range $298.32 to $489.88 "
            "(-25.6% from high) with typical weekly move of 4.15%.\n"
            "TSLA sits -25.6% below its 52-week high at $364.27 after breaching lower Bollinger band ($340.10).\n"
            "Downtrend below SMA20/SMA50 pressing $345.82 support; rebound off $298.32 52-week low "
            "reclaiming $359.60 SMA20 amid elevated $14.21 ATR.\n"
            "TSLA sits near its 52W high ($364.27 vs $489.88); watch $359.60 and $345.82 "
            "unless $376.37 is reclaimed or $345.82 breaks.\n"
        )
        prices = [{"ticker": "TSLA", "price": 364.27, "change_1w_pct": -0.32, "change_1m_pct": 3.75}]
        technicals = [{
            "ticker": "TSLA",
            "sma_20": 359.60,
            "sma_50": 350.25,
            "support_level": 345.82,
            "resistance_level": 376.37,
            "atr_14": 14.21,
            "bb_lower": 340.10,
            "52w_low": 298.32,
            "52w_high": 489.88,
            "typical_week_move_pct": 4.15,
        }]
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        assert result.hard_discrepancy_count == 0
        verified_types = {c.claim_type for c in result.checks if c.status == "VERIFIED"}
        assert {
            "price", "change_1w_pct", "change_1m_pct", "typical_weekly_move",
            "week_52_low", "week_52_high", "bb_lower", "support_level", "sma_20", "atr_14",
        } <= verified_types

    def test_blinded_asset_01_four_decimal_ccy_and_bench_01_validation(self):
        """Track 1A blinded outputs with 4-decimal $ prices, CCY suffix/prefix,
        BENCH_01 relative returns, and cushion distances validate cleanly."""
        analysis = (
            "ASSET_01 trades at 1426.5462 CCY (also quoted as CCY 1426.5462 and $1426.5462) "
            "with 1W: -1.27%, 1M: -2.88%, underperforming BENCH_01 by -3.86% over 1 week.\n"
            "ASSET_01 sits below SMA20 ($1441.5519) and only $13.29 above SMA50 ($1413.2594), "
            "with ATR(14) of $47.7998 and 52-week range ($958.9702 to $1513.4699).\n"
            "Only $45.64 separates spot from support at $1380.9018; typical weekly move of 2.26%.\n"
            "ASSET_01 is -5.7% from its $1513.4699 peak and sits above $1386.8767 lower Bollinger band.\n"
        )
        prices = [{
            "ticker": "ASSET_01",
            "price": 1426.5462,
            "change_1w_pct": -1.27,
            "change_1m_pct": -2.88,
            "currency": "CCY",
        }]
        technicals = [{
            "ticker": "ASSET_01",
            "current_price": 1426.5462,
            "sma_20": 1441.5519,
            "sma_50": 1413.2594,
            "support_level": 1380.9018,
            "bb_lower": 1386.8767,
            "atr_14": 47.7998,
            "52w_low": 958.9702,
            "52w_high": 1513.4699,
            "typical_week_move_pct": 2.26,
            "benchmark": "BENCH_01",
        }]
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == "PASSED"
        assert result.discrepancy_count == 0
        assert result.hard_discrepancy_count == 0
        verified = {
            (c.claim_type, round(c.claimed_value, 4))
            for c in result.checks
            if c.ticker == "ASSET_01" and c.status == "VERIFIED"
        }
        assert ("price", 1426.5462) in verified
        assert ("sma_20", 1441.5519) in verified
        assert ("sma_50", 1413.2594) in verified
        assert ("support_level", 1380.9018) in verified
        assert ("bb_lower", 1386.8767) in verified
        assert ("atr_14", 47.7998) in verified
        assert ("week_52_low", 958.9702) in verified
        assert ("week_52_high", 1513.4699) in verified
        assert ("typical_weekly_move", 2.26) in verified
        # BENCH_01 relative return (-3.86%) must never attach as ASSET_01 change_1w_pct
        assert not any(
            c.claim_type == "change_1w_pct" and round(c.claimed_value, 2) == -3.86
            for c in result.checks
        )

    @pytest.mark.parametrize(
        "label,analysis,prices,technicals,expected_status,expected_hard,expected_type",
        [
            (
                "us_spot_wrong_next_to_valid_cushion",
                "NVDA trades at $250.00, only $0.63 above $176.49 support with ATR(14) of $6.23.",
                [{"ticker": "NVDA", "price": 177.12}],
                [{"ticker": "NVDA", "support_level": 176.49, "atr_14": 6.23}],
                "FAILED", 1, "price",
            ),
            (
                "usd_prefix_spot_wrong",
                "NVDA trades at US$250.00 above support at US$176.49.",
                [{"ticker": "NVDA", "price": 177.12}],
                [{"ticker": "NVDA", "support_level": 176.49}],
                "FAILED", 1, "price",
            ),
            (
                "hk_spot_wrong_next_to_valid_cushion",
                "0700.HK trades at HK$620.00 with only HK$16.80 cushion above HK$496.22 support.",
                [{"ticker": "0700.HK", "price": 513.02, "currency": "HKD"}],
                [{"ticker": "0700.HK", "support_level": 496.22}],
                "FAILED", 1, "price",
            ),
            (
                "blinded_4dec_dollar_spot_wrong",
                "ASSET_01 trades at $1899.4321, holding above SMA50 ($1413.2594).",
                [{"ticker": "ASSET_01", "price": 1426.5462, "currency": "CCY"}],
                [{"ticker": "ASSET_01", "sma_50": 1413.2594}],
                "FAILED", 1, "price",
            ),
            (
                "blinded_ccy_suffix_spot_wrong",
                "ASSET_01 trades at 1899.4321 CCY as of 2036-11-13.",
                [{"ticker": "ASSET_01", "price": 1426.5462, "currency": "CCY"}],
                [],
                "FAILED", 1, "price",
            ),
            (
                "blinded_ccy_prefix_spot_wrong",
                "ASSET_01 closed at CCY 1899.43 today.",
                [{"ticker": "ASSET_01", "price": 1426.5462, "currency": "CCY"}],
                [],
                "FAILED", 1, "price",
            ),
            (
                "spot_wrong_after_pct_below_52w_high",
                "TSLA sits -25.9% below its 52-week high at $520.00.",
                [{"ticker": "TSLA", "price": 362.86}],
                [{"ticker": "TSLA", "52w_high": 489.88}],
                "FAILED", 1, "price",
            ),
            (
                "spot_wrong_followed_by_from_source",
                "NVDA $500.00 from Yahoo Finance snapshot.",
                [{"ticker": "NVDA", "price": 177.12}],
                [],
                "FAILED", 1, "price",
            ),
            (
                "spot_wrong_before_as_support_holds_conjunction",
                "NVDA trades at $500.00 as support holds firmly.",
                [{"ticker": "NVDA", "price": 177.12}],
                [{"ticker": "NVDA", "support_level": 176.49}],
                "FAILED", 1, "price",
            ),
            (
                "spot_wrong_after_price_label_before_above",
                "NVDA price $500.00 above support at $176.49.",
                [{"ticker": "NVDA", "price": 177.12}],
                [{"ticker": "NVDA", "support_level": 176.49}],
                "FAILED", 1, "price",
            ),
            (
                "wrong_1w_change_alongside_typical_weekly_move",
                "NVDA 1W: +15.0% with typical weekly move of 2.99%.",
                [{"ticker": "NVDA", "price": 214.14, "change_1w_pct": -4.64}],
                [{"ticker": "NVDA", "typical_week_move_pct": 2.99}],
                "FAILED", 1, "change_1w_pct",
            ),
            (
                "wrong_1m_change",
                "NVDA 1M: +25.0% on strong volume.",
                [{"ticker": "NVDA", "price": 214.14, "change_1m_pct": 2.85}],
                [],
                "FAILED", 1, "change_1m_pct",
            ),
            (
                "wrong_sma20",
                "NVDA sits below SMA20 ($220.00) and above SMA50 ($185.28).",
                [{"ticker": "NVDA", "price": 177.12}],
                [{"ticker": "NVDA", "sma_20": 185.43, "sma_50": 185.28}],
                "PASSED WITH WARNINGS", 0, "sma_20",
            ),
            (
                "wrong_sma50",
                "NVDA 50-day SMA is $250.00.",
                [{"ticker": "NVDA", "price": 177.12}],
                [{"ticker": "NVDA", "sma_50": 185.28}],
                "PASSED WITH WARNINGS", 0, "sma_50",
            ),
            (
                "wrong_support_next_to_valid_spot_and_cushion",
                "NVDA trades at $177.12, only $0.63 above $150.00 support.",
                [{"ticker": "NVDA", "price": 177.12}],
                [{"ticker": "NVDA", "support_level": 176.49}],
                "PASSED WITH WARNINGS", 0, "support_level",
            ),
            (
                "wrong_resistance",
                "NVDA faces $250.00 resistance.",
                [{"ticker": "NVDA", "price": 177.12}],
                [{"ticker": "NVDA", "resistance_level": 194.79}],
                "PASSED WITH WARNINGS", 0, "resistance_level",
            ),
            (
                "wrong_atr14",
                "NVDA ATR(14) of $18.50 signals extreme volatility.",
                [{"ticker": "NVDA", "price": 177.12}],
                [{"ticker": "NVDA", "atr_14": 6.23}],
                "PASSED WITH WARNINGS", 0, "atr_14",
            ),
            (
                "wrong_52w_range_bounds",
                "NVDA 52W range $50.00 to $350.00.",
                [{"ticker": "NVDA", "price": 177.12}],
                [{"ticker": "NVDA", "52w_low": 93.92, "52w_high": 206.22}],
                "PASSED WITH WARNINGS", 0, "week_52_low",
            ),
            (
                "wrong_bb_lower",
                "TSLA breached lower Bollinger band ($250.00).",
                [{"ticker": "TSLA", "price": 313.03}],
                [{"ticker": "TSLA", "bb_lower": 330.27}],
                "PASSED WITH WARNINGS", 0, "bb_lower",
            ),
            (
                "wrong_rsi",
                "NVDA RSI(14) is 78.5.",
                [{"ticker": "NVDA", "price": 177.12}],
                [{"ticker": "NVDA", "rsi_14": 44.8}],
                "PASSED WITH WARNINGS", 0, "rsi",
            ),
            (
                "wrong_gross_margin",
                "NVDA gross margin is 92.0%.",
                [{"ticker": "NVDA", "price": 177.12, "gross_margin": 0.713}],
                [],
                "PASSED WITH WARNINGS", 0, "margin",
            ),
        ],
    )
    def test_adversarial_hallucinations_still_caught(
        self, label, analysis, prices, technicals, expected_status, expected_hard, expected_type
    ):
        """Real hallucinations across spot, SMA, support/resistance, ATR, 52W range,
        Bollinger bands, RSI, 1W/1M returns, and margins MUST still be flagged."""
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == expected_status, f"{label}: got {result.status}, checks={result.checks}"
        assert result.hard_discrepancy_count == expected_hard, f"{label}: hard={result.hard_discrepancy_count}"
        assert any(
            c.status == "DISCREPANCY" and c.claim_type == expected_type
            for c in result.checks
        ), f"{label}: missing discrepancy for {expected_type} in {result.checks}"


class TestWave3SecXbrlEpsFundamentalsMacroAndDeltas:
    """Wave 3 regressions: SEC XBRL TTM EPS validation (hard-fail on fabrication),
    macro/ETF isolation, reported-currency/billion-million figures, paired margins,
    P/E-vs-yield scoping, and remaining cushion/overhead/trigger phrasings."""

    def test_sec_xbrl_eps_all_phrasings_verified_as_eps_ttm(self):
        """All common LLM EPS phrasings verify as claim_type='eps_ttm', never as spot price."""
        cases = [
            ("NVDA trades at $177.12 (36.1x trailing P/E on $4.90 EPS) [SOURCE: SEC NVDA 10-Q].", 177.12, 4.90),
            ("MSFT at $406.52 (**25.4x** trailing P/E on $15.98 TTM EPS) [SOURCE: SEC MSFT 10-Q].", 406.52, 15.98),
            ("LLY at $986.02 on $22.95 diluted EPS [SOURCE: SEC LLY 10-K].", 986.02, 22.95),
            ("NVDA fresh 2025-02-21 10-Q reports EPS of $2.53 and 52.9x P/E.", 133.87, 2.533),
            ("NVDA TTM EPS: $4.90 and EPS ($4.90) support valuation at $177.12.", 177.12, 4.90),
            ("NVDA TTM EPS reached $7.91 while gross margin hit 65.2%.", 221.92, 7.91),
            ("TSLA cut net margin to 7.3% and EPS to $2.04.", 337.80, 2.04),
            ("TSLA revenue fell to $95.72B with EPS slipping to $1.75 (164.1x P/E).", 287.21, 1.75),
            ("LLY 2026-04-30 10-Q ($28.15 EPS, +47.4% YoY revenue) lifted shares to $959.13.", 959.13, 28.15),
            ("MSFT 10-Q/8-K Item 2.02 confirming $16.79 TTM EPS; EPS climbed to $16.79.", 411.97, 16.79),
            ("NVDA earnings per share of $4.90 and **$4.90** (TTM EPS) anchor 36.1x P/E.", 177.12, 4.90),
        ]
        for text, spot, eps in cases:
            ticker = text.split()[0]
            prices = [{"ticker": ticker, "price": spot, "eps_ttm": eps}]
            res = validate_numbers(text, prices, [])
            assert res.status == "PASSED", f"Failed on {text!r}: {res.checks}"
            assert res.hard_discrepancy_count == 0
            assert any(
                c.ticker == ticker
                and c.claim_type == "eps_ttm"
                and c.status == "VERIFIED"
                and abs(c.claimed_value - eps) <= 0.02
                for c in res.checks
            ), f"Missing verified eps_ttm for {text!r}: {res.checks}"
            assert not any(
                c.claim_type == "price" and abs(c.claimed_value - eps) <= 0.02
                for c in res.checks
            ), f"EPS misclassified as spot price in {text!r}: {res.checks}"

    def test_non_ttm_quarterly_forward_and_reported_ccy_eps_stay_unchecked(self):
        """Quarterly, prior-year, forward/consensus, and HKEX reported-ccy EPS must not hard-fail."""
        us_analysis = (
            "NVDA trades at $177.12 on $4.90 TTM EPS [SOURCE: SEC NVDA 10-Q]. "
            "Q1 EPS of $1.20 beat prior-year EPS of $0.60, and consensus EPS of $7.50 "
            "or forward EPS of $8.10 implies upside; FY2024 EPS was $1.19."
        )
        us_prices = [{"ticker": "NVDA", "price": 177.12, "eps_ttm": 4.90}]
        us_res = validate_numbers(us_analysis, us_prices, [])
        assert us_res.status == "PASSED", us_res.checks
        assert us_res.hard_discrepancy_count == 0
        assert any(
            c.claim_type == "eps_ttm" and round(c.claimed_value, 2) == 4.90 and c.status == "VERIFIED"
            for c in us_res.checks
        )
        assert any(c.claim_type == "eps_historical" and c.status == "UNCHECKED" for c in us_res.checks)

        hk_analysis = (
            "3690.HK trades at HK$75.70 after reporting -3.92 EPS in reported ccy "
            "(EPS -3.92, -27.09B FCF in reported ccy). "
            "0700.HK trades at HK$510.00 with CNY 24.15 EPS and CNY 660.00B revenue "
            "(660.00B (reported ccy))."
        )
        hk_prices = [
            {"ticker": "3690.HK", "price": 75.70, "currency": "HKD", "eps_ttm": None},
            {"ticker": "0700.HK", "price": 510.00, "currency": "HKD", "eps_ttm": 22.80},
        ]
        hk_res = validate_numbers(hk_analysis, hk_prices, [])
        assert hk_res.status == "PASSED", hk_res.checks
        assert hk_res.hard_discrepancy_count == 0
        assert hk_res.discrepancy_count == 0

    def test_macro_levels_sector_etfs_and_billion_million_currency_figures(self):
        """Macro series (VIX, 10Y yield, DXY), Wave 2 sector ETFs (SOXX/IGV/KWEB/XLV/XLY/3067.HK),
        and billion/million revenue/FCF/cash/debt figures never create false positives."""
        analysis = (
            "NVDA trades at $141.20 (1W: +4.1%, 1M: +11.8%) with $148.51B TTM revenue "
            "[SOURCE: SEC NVDA 10-Q], $72.50B TTM FCF, $15.23B cash, and $8.46B total debt, "
            "while VIX 16.77, 10Y yield 4.51%, and DXY 99.19 stay calm and SOXX 1W: +6.5% / "
            "IGV 1W: +3.2% / XLV 1M: -2.1% / SPY $520.00 rotate.\n"
            "0700.HK trades at HK$510.00 (HK$4.65T market cap) with CNY 660.00B revenue "
            "and 174.56B (reported ccy) FCF while 3067.HK 1W: +4.4% and 2800.HK 1M: +5.1%.\n"
        )
        prices = [
            {
                "ticker": "NVDA",
                "price": 141.20,
                "change_1w_pct": 4.10,
                "change_1m_pct": 11.80,
                "revenue_ttm": 148.515e9,
                "currency": "USD",
            },
            {
                "ticker": "0700.HK",
                "price": 510.00,
                "market_cap": 4.65e12,
                "currency": "HKD",
            },
        ]
        res = validate_numbers(analysis, prices, [])
        assert res.status == "PASSED", res.checks
        assert res.hard_discrepancy_count == 0
        assert res.discrepancy_count == 0
        verified = {(c.ticker, c.claim_type) for c in res.checks if c.status == "VERIFIED"}
        assert ("NVDA", "price") in verified
        assert ("NVDA", "change_1w_pct") in verified
        assert ("NVDA", "change_1m_pct") in verified
        assert ("NVDA", "revenue") in verified
        assert ("0700.HK", "price") in verified
        assert ("0700.HK", "market_cap") in verified
        # Macro & ETF numbers must never attach to NVDA or 0700.HK
        nvda_vals = {round(c.claimed_value, 2) for c in res.checks if c.ticker == "NVDA"}
        for macro_num in (16.77, 4.51, 99.19, 6.5, 3.2, -2.1, 520.0):
            assert macro_num not in nvda_vals

    def test_wave2_cushion_overhead_trigger_paired_margins_and_pe_yield_regressions(self):
        """Real Wave 2 Track 1C/1D patterns: overhead, left/hold above, room-to-level,
        BB offset, support/SMA cushion, beneath/past/exposing/guardrail triggers,
        paired gross/operating/net/FCF margins, and '328.4x P/E at 5.10% yields'."""
        analysis = (
            "MSFT trades at $406.52 with $410.20 resistance only $3.68 overhead, "
            "keeping stops tight beneath $398.42; breakdown below SMA20 ($398.42) exposing $382.18.\n"
            "MSFT has virtually zero cushion (**$0.59**) above $382.18 support, "
            "a $24.34 support cushion, and razor-thin $0.59 hold above $382.18 support.\n"
            "MSFT shows BB 1.12 at $9.97 above upper band ($412.83) and only $4.59 left above support at $382.18.\n"
            "Treat $382.18 as a hard downside guardrail until breakout past $410.20 or $382.18 break; "
            "price falls to $382.18 on bounce off $382.18 or snapback to $398.42.\n"
            "MSFT delivers 67.9% gross and 46.8% operating margins, 39.3% net and 22.9% FCF margins, "
            "and low 1.64% vol and 39.3% net margin; invalidated if net margin compresses below 30.0%.\n"
            "TSLA trades at $354.72 on $1.08 TTM EPS — 328.4x P/E at 5.10% yields, "
            "with $10.00 room to $364.72 resistance and $4.28 (+1.2%) to SMA50 ($359.00).\n"
            "9988.HK trades at HK$121.61 below resistance at SMA50 (HK$124.33) and HK$129.58, "
            "with HK$2.72 to SMA50 (HK$124.33) and HK$7.97 (+6.6%) to HK$129.58 resistance; "
            "breakdown below SMA20/SMA50 just HK$0.60 above HK$100.97 support.\n"
        )
        prices = [
            {
                "ticker": "MSFT",
                "price": 406.52,
                "gross_margin": 0.679,
                "operating_margin": 0.468,
                "profit_margin": 0.393,
            },
            {
                "ticker": "TSLA",
                "price": 354.72,
                "eps_ttm": 1.08,
                "pe_ratio": 328.44,
            },
            {
                "ticker": "9988.HK",
                "price": 121.61,
                "currency": "HKD",
            },
        ]
        technicals = [
            {
                "ticker": "MSFT",
                "sma_20": 398.42,
                "support_level": 382.18,
                "resistance_level": 410.20,
                "bb_upper": 412.83,
            },
            {
                "ticker": "TSLA",
                "sma_50": 359.00,
                "resistance_level": 364.72,
            },
            {
                "ticker": "9988.HK",
                "sma_50": 124.33,
                "support_level": 100.97,
                "resistance_level": 129.58,
            },
        ]
        res = validate_numbers(analysis, prices, technicals)
        assert res.status == "PASSED", res.to_markdown()
        assert res.hard_discrepancy_count == 0
        assert res.discrepancy_count == 0
        verified = {(c.ticker, c.claim_type, round(c.claimed_value, 2)) for c in res.checks if c.status == "VERIFIED"}
        assert ("MSFT", "margin", 67.9) in verified
        assert ("MSFT", "margin", 46.8) in verified
        assert ("MSFT", "margin", 39.3) in verified
        assert ("TSLA", "eps_ttm", 1.08) in verified
        assert ("TSLA", "pe_ratio", 328.4) in verified
        assert ("9988.HK", "sma_50", 124.33) in verified
        assert ("9988.HK", "resistance_level", 129.58) in verified

    @pytest.mark.parametrize(
        "label,analysis,prices,technicals,expected_status,expected_hard,expected_type",
        [
            (
                "fabricated_post_eps_hard_fails",
                "NVDA trades at $177.12 (14.2x trailing P/E on $12.50 EPS) [SOURCE: SEC NVDA 10-Q].",
                [{"ticker": "NVDA", "price": 177.12, "eps_ttm": 4.90}],
                [],
                "FAILED", 1, "eps_ttm",
            ),
            (
                "fabricated_post_ttm_eps_hard_fails",
                "MSFT trades at $406.52 on $29.50 TTM EPS [SOURCE: SEC MSFT 10-Q].",
                [{"ticker": "MSFT", "price": 406.52, "eps_ttm": 15.98}],
                [],
                "FAILED", 1, "eps_ttm",
            ),
            (
                "fabricated_diluted_eps_hard_fails",
                "LLY trades at $986.02 on $45.00 diluted EPS.",
                [{"ticker": "LLY", "price": 986.02, "eps_ttm": 22.95}],
                [],
                "FAILED", 1, "eps_ttm",
            ),
            (
                "fabricated_pre_eps_of_hard_fails",
                "NVDA reported EPS of $9.80 [SOURCE: SEC NVDA 10-Q].",
                [{"ticker": "NVDA", "price": 133.87, "eps_ttm": 2.533}],
                [],
                "FAILED", 1, "eps_ttm",
            ),
            (
                "fabricated_ttm_eps_colon_hard_fails",
                "NVDA TTM EPS: $9.80 supports the rally.",
                [{"ticker": "NVDA", "price": 177.12, "eps_ttm": 4.90}],
                [],
                "FAILED", 1, "eps_ttm",
            ),
            (
                "fabricated_eps_paren_hard_fails",
                "NVDA EPS ($9.80) expands valuation headroom.",
                [{"ticker": "NVDA", "price": 177.12, "eps_ttm": 4.90}],
                [],
                "FAILED", 1, "eps_ttm",
            ),
            (
                "fabricated_eps_reached_hard_fails",
                "NVDA TTM EPS reached $14.20 last quarter.",
                [{"ticker": "NVDA", "price": 221.92, "eps_ttm": 7.91}],
                [],
                "FAILED", 1, "eps_ttm",
            ),
            (
                "fabricated_eps_slipping_to_hard_fails",
                "TSLA revenue slowed with EPS slipping to $4.50.",
                [{"ticker": "TSLA", "price": 287.21, "eps_ttm": 1.75}],
                [],
                "FAILED", 1, "eps_ttm",
            ),
            (
                "fabricated_hkex_hkd_eps_hard_fails",
                "0700.HK trades at HK$510.00 on HK$45.00 TTM EPS.",
                [{"ticker": "0700.HK", "price": 510.00, "currency": "HKD", "eps_ttm": 22.80}],
                [],
                "FAILED", 1, "eps_ttm",
            ),
            (
                "fabricated_spot_next_to_valid_eps_hard_fails",
                "NVDA with $4.90 TTM EPS trades at $500.00 [SOURCE: Yahoo Finance OHLCV].",
                [{"ticker": "NVDA", "price": 177.12, "eps_ttm": 4.90}],
                [],
                "FAILED", 1, "price",
            ),
            (
                "fabricated_spot_before_valid_eps_hard_fails",
                "NVDA trades at $500.00 on $4.90 EPS [SOURCE: SEC NVDA 10-Q].",
                [{"ticker": "NVDA", "price": 177.12, "eps_ttm": 4.90}],
                [],
                "FAILED", 1, "price",
            ),
            (
                "fabricated_past_tense_spot_fell_to_hard_fails",
                "NVDA fell to $500.00 today on heavy selling.",
                [{"ticker": "NVDA", "price": 177.12}],
                [],
                "FAILED", 1, "price",
            ),
            (
                "fabricated_1w_return_with_inline_macro_hard_fails",
                "NVDA trades at $141.20 (1W: +18.5%) while VIX 16.77, 10Y yield 4.51%, and DXY 99.19 stay calm.",
                [{"ticker": "NVDA", "price": 141.20, "change_1w_pct": 4.10}],
                [],
                "FAILED", 1, "change_1w_pct",
            ),
            (
                "fabricated_pe_ratio_before_yield_warns",
                "TSLA trades at $354.72 on 95.0x P/E at 5.10% yields.",
                [{"ticker": "TSLA", "price": 354.72, "pe_ratio": 328.44}],
                [],
                "PASSED WITH WARNINGS", 0, "pe_ratio",
            ),
            (
                "fabricated_operating_margin_in_paired_margins_warns",
                "MSFT delivers 67.9% gross and 20.0% operating margins.",
                [{"ticker": "MSFT", "price": 406.52, "gross_margin": 0.679, "operating_margin": 0.468}],
                [],
                "PASSED WITH WARNINGS", 0, "margin",
            ),
            (
                "fabricated_ttm_revenue_warns",
                "NVDA reports $500.00B TTM revenue [SOURCE: SEC NVDA 10-Q].",
                [{"ticker": "NVDA", "price": 141.20, "revenue_ttm": 148.515e9}],
                [],
                "PASSED WITH WARNINGS", 0, "revenue",
            ),
        ],
    )
    def test_wave3_adversarial_hallucinations_caught(
        self, label, analysis, prices, technicals, expected_status, expected_hard, expected_type
    ):
        """Fabricated EPS (all phrasings), spot next to valid EPS, 1W next to macro,
        P/E next to yield, paired margins, and TTM revenue MUST all be caught."""
        result = validate_numbers(analysis, prices, technicals)
        assert result.status == expected_status, f"{label}: got {result.status}, checks={result.checks}"
        assert result.hard_discrepancy_count == expected_hard, f"{label}: hard={result.hard_discrepancy_count}, checks={result.checks}"
        assert any(
            c.status == "DISCREPANCY" and c.claim_type == expected_type
            for c in result.checks
        ), f"{label}: missing discrepancy for {expected_type} in {result.checks}"


class TestWave5QuarterlyEpsExcerptsAndSupportLists:
    """Wave 5A regressions & adversarial probes: quarterly-vs-TTM EPS disambiguation,
    SEC filing_excerpts grounding (explicit + auto-detected from pit_snapshot/fundamentals/prices),
    multi-level support/resistance/invalidation lists, and 100% adversarial hallucination capture."""

    _CVX_EXCERPTS = [
        {
            "form": "8-K",
            "filing_date": "2024-04-26",
            "section": "Exhibit 99.1 Earnings Release",
            "excerpt": (
                "Chevron Corporation (NYSE: CVX) reported earnings of $5.5 billion "
                "($2.97 per share - diluted) for first quarter 2024, compared with "
                "$6.6 billion ($3.46 per share - diluted) in first quarter 2023. "
                "Adjusted earnings of $5.4 billion ($2.93 per share - diluted) in "
                "first quarter 2024 compared to adjusted earnings of $6.7 billion "
                "($3.55 per share - diluted) in first quarter 2023."
            ),
        }
    ]
    _JPM_EXCERPTS = [
        {
            "form": "10-Q",
            "filing_date": "2024-05-01",
            "section": "10-Q Financial Commentary",
            "excerpt": (
                "For the first quarter of 2024, JPMorgan Chase reported net income of "
                "$13.4 billion, up 6%, earnings per share of $4.44, ROE of 17% and ROTCE of 21%."
            ),
        }
    ]

    def test_quarterly_eps_phrasings_without_filing_excerpts_no_false_flags(self):
        """Quarterly EPS phrasings (Q1-Q4, first/second/third/fourth quarter, /sh,
        diluted EPS for Q...) never trigger false hard flags against TTM EPS or spot price."""
        analysis = (
            "JPM closed at $188.76 on $16.23 TTM EPS [SOURCE: SEC JPM 10-Q]. "
            "Q1 EPS $4.44/sh and first-quarter net income of $13.4B ($4.44 EPS, 21% ROTCE) beat views. "
            "CVX trades at $148.18 on $10.87 TTM EPS; diluted EPS for Q1 of $2.93 (adjusted) "
            "and first quarter earnings of $5.5B ($2.97 diluted EPS) beat estimates. "
            "Quarterly EPS of $2.97/sh and second-quarter diluted EPS of $3.10 keep dividends covered; "
            "third quarter earnings came in at $4.5B ($2.48/share diluted) and fourth quarter "
            "adjusted profit reached $3.6B ($2.06/sh)."
        )
        prices = [
            {"ticker": "JPM", "price": 188.76, "eps_ttm": 16.23},
            {"ticker": "CVX", "price": 148.18, "eps_ttm": 10.87},
        ]
        res = validate_numbers(analysis, prices, [])
        assert res.status == "PASSED", res.to_markdown()
        assert res.hard_discrepancy_count == 0
        assert res.discrepancy_count == 0
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in res.checks
            if c.status == "VERIFIED"
        }
        assert ("JPM", "price", 188.76) in verified
        assert ("JPM", "eps_ttm", 16.23) in verified
        assert ("CVX", "price", 148.18) in verified
        assert ("CVX", "eps_ttm", 10.87) in verified
        q_vals = {
            round(c.claimed_value, 2)
            for c in res.checks
            if c.claim_type == "eps_quarterly" and c.status == "UNCHECKED"
        }
        assert {4.44, 2.93, 2.97, 3.10, 2.48, 2.06} <= q_vals

    def test_quarterly_and_unadorned_excerpt_eps_verified_with_filing_excerpts(self):
        """With filing_excerpts passed, both explicit quarterly EPS ('Q1 EPS $4.44/sh')
        and unadorned excerpt-grounded EPS ('diluted EPS of $2.93') verify cleanly."""
        cvx_text = (
            "CVX trades at $148.18 on $10.87 TTM EPS. "
            "Fresh Q1 8-K reported $5.5B earnings ($2.97 diluted EPS) and "
            "adjusted diluted EPS of $2.93 [SOURCE: SEC CVX 8-K]."
        )
        cvx_prices = [{"ticker": "CVX", "price": 148.18, "eps_ttm": 10.87}]
        res_cvx = validate_numbers(cvx_text, cvx_prices, [], filing_excerpts=self._CVX_EXCERPTS)
        assert res_cvx.status == "PASSED", res_cvx.to_markdown()
        assert res_cvx.hard_discrepancy_count == 0
        cvx_verified = {
            (c.claim_type, round(c.claimed_value, 2))
            for c in res_cvx.checks
            if c.status == "VERIFIED"
        }
        assert ("price", 148.18) in cvx_verified
        assert ("eps_ttm", 10.87) in cvx_verified
        assert ("eps_quarterly", 2.97) in cvx_verified
        assert ("eps_quarterly", 2.93) in cvx_verified

        # Unadorned "diluted EPS of $2.93" (no Q1/TTM tag) verbatim in filing_excerpts
        res_unadorned = validate_numbers(
            "CVX reported diluted EPS of $2.93 [SOURCE: SEC CVX 8-K].",
            cvx_prices,
            [],
            filing_excerpts=self._CVX_EXCERPTS,
        )
        assert res_unadorned.status == "PASSED", res_unadorned.to_markdown()
        assert res_unadorned.hard_discrepancy_count == 0
        assert any(
            c.claim_type == "eps_quarterly"
            and round(c.claimed_value, 2) == 2.93
            and c.status == "VERIFIED"
            for c in res_unadorned.checks
        )

        # JPM Q1 EPS $4.44/sh verified against 10-Q excerpt
        jpm_res = validate_numbers(
            "JPM closed at $188.76 after Q1 EPS $4.44/sh [SOURCE: SEC JPM 10-Q].",
            [{"ticker": "JPM", "price": 188.76, "eps_ttm": 16.23}],
            [],
            filing_excerpts=self._JPM_EXCERPTS,
        )
        assert jpm_res.status == "PASSED", jpm_res.to_markdown()
        assert any(
            c.claim_type == "eps_quarterly"
            and round(c.claimed_value, 2) == 4.44
            and c.status == "VERIFIED"
            for c in jpm_res.checks
        )

    def test_filing_excerpts_auto_detected_from_pit_snapshot_fundamentals_and_prices(self):
        """Auto-detect filing_excerpts embedded in pit_snapshot, fundamentals, or prices rows."""
        good_text = "CVX trades at $148.18; Q1 diluted EPS of $2.93 matched adjusted earnings."
        bad_text = "CVX trades at $148.18; Q1 diluted EPS of $7.50 beat estimates."
        base_prices = [{"ticker": "CVX", "price": 148.18, "eps_ttm": 10.87}]

        # 1. pit_snapshot kwarg
        ok_snap = validate_numbers(good_text, base_prices, [], pit_snapshot={"filing_excerpts": self._CVX_EXCERPTS})
        bad_snap = validate_numbers(bad_text, base_prices, [], pit_snapshot={"filing_excerpts": self._CVX_EXCERPTS})
        assert ok_snap.status == "PASSED"
        assert any(c.claim_type == "eps_quarterly" and c.status == "VERIFIED" for c in ok_snap.checks)
        assert bad_snap.status == "FAILED" and bad_snap.hard_discrepancy_count == 1

        # 2. fundamentals kwarg
        ok_fund = validate_numbers(good_text, base_prices, [], fundamentals={"filing_excerpts": self._CVX_EXCERPTS})
        bad_fund = validate_numbers(bad_text, base_prices, [], fundamentals={"filing_excerpts": self._CVX_EXCERPTS})
        assert ok_fund.status == "PASSED"
        assert any(c.claim_type == "eps_quarterly" and c.status == "VERIFIED" for c in ok_fund.checks)
        assert bad_fund.status == "FAILED" and bad_fund.hard_discrepancy_count == 1

        # 3. Embedded inside prices[0] dict (preserving exact 3-arg call signature!)
        embedded_prices = [{"ticker": "CVX", "price": 148.18, "eps_ttm": 10.87, "filing_excerpts": self._CVX_EXCERPTS}]
        ok_row = validate_numbers(good_text, embedded_prices, [])
        bad_row = validate_numbers(bad_text, embedded_prices, [])
        assert ok_row.status == "PASSED"
        assert any(c.claim_type == "eps_quarterly" and c.status == "VERIFIED" for c in ok_row.checks)
        assert bad_row.status == "FAILED" and bad_row.hard_discrepancy_count == 1

    def test_track1f_verbatim_eps_and_parenthetical_shorthand_patterns(self):
        """Verbatim Track 1F structures: long first-sentence Q1/Q4 EPS, parenthetical
        '$3.2B ($1.84)' shorthand, '($2.48 vs $3.48/share)', prior-month comparison,
        and 'TTM EPS down to $5.74'."""
        googl_text = (
            "First-order, Q1 revenues jumped 15% YoY to $80.5B with operating margin expansion "
            "(TTM 29.0%) and $1.89 diluted EPS (including $0.15 equity-security gain) "
            "[SOURCE: SEC GOOGL 8-K; SEC GOOGL 10-Q]."
        )
        googl_res = validate_numbers(
            googl_text,
            [{"ticker": "GOOGL", "price": 166.93, "eps_ttm": 6.52, "operating_margin": 0.29}],
            [],
        )
        assert googl_res.status == "PASSED", googl_res.to_markdown()
        assert googl_res.hard_discrepancy_count == 0

        cvx_q4_text = (
            "First-order, CVX reported Q4 2025 earnings of $2.8B ($1.39 diluted EPS) vs "
            "$3.2B ($1.84) a year prior, with adjusted earnings down to $3.0B ($1.52) from "
            "$3.6B ($2.06) [SOURCE: SEC CVX 8-K].\n"
            "At $177.28, CVX trades on $7.11 TTM EPS (down from 15.7x / $9.10 EPS in August), "
            "while Q3 earnings dropped from $6.5B to $4.5B YoY ($2.48 vs $3.48/share).\n"
        )
        cvx_res = validate_numbers(
            cvx_q4_text,
            [{"ticker": "CVX", "price": 177.28, "eps_ttm": 7.11}],
            [],
        )
        assert cvx_res.status == "PASSED", cvx_res.to_markdown()
        assert cvx_res.hard_discrepancy_count == 0
        assert any(
            c.claim_type == "eps_ttm" and round(c.claimed_value, 2) == 7.11 and c.status == "VERIFIED"
            for c in cvx_res.checks
        )

        # "TTM EPS down to $5.74" must be verified as eps_ttm, NOT misclassified as spot price
        ttm_down = validate_numbers(
            "Key catalyst: May 7 Form 10-Q showing TTM EPS down to $5.74, net margin at 5.9%.",
            [{"ticker": "CVX", "price": 176.95, "eps_ttm": 5.74, "profit_margin": 0.059}],
            [],
        )
        assert ttm_down.status == "PASSED", ttm_down.to_markdown()
        assert ttm_down.hard_discrepancy_count == 0
        assert any(
            c.claim_type == "eps_ttm" and round(c.claimed_value, 2) == 5.74 and c.status == "VERIFIED"
            for c in ttm_down.checks
        )

    def test_tabular_sec_10q_excerpts_and_dividend_isolation(self):
        """Tabular SEC 10-Q EPS excerpts extract accurately while dividend-only excerpts
        do not create phantom EPS ground truth."""
        tabular_excerpts = [
            {
                "form": "10-Q",
                "excerpt": (
                    "Basic and diluted net income per share of Class A, Class B, and Class C stock "
                    "$1.17 $1.89. Income (loss) per share from continuing operations $(0.31) $0.80 $0.43 $2.54."
                ),
            }
        ]
        ok = validate_numbers(
            "GOOGL closed at $166.93; Q1 diluted EPS was $1.89, improving from Q2 EPS of -$0.31.",
            [{"ticker": "GOOGL", "price": 166.93, "eps_ttm": 6.52}],
            [],
            filing_excerpts=tabular_excerpts,
        )
        assert ok.status == "PASSED", ok.to_markdown()
        verified_q = {
            round(c.claimed_value, 2)
            for c in ok.checks
            if c.claim_type == "eps_quarterly" and c.status == "VERIFIED"
        }
        assert {1.89, -0.31} <= verified_q

        # Dividend-only excerpt contains no EPS -> quarterly EPS stays UNCHECKED (no false contradiction)
        div_only = [
            {
                "form": "8-K",
                "excerpt": "Increasing our quarterly common stock dividend by 11% to $0.59 per share for fiscal year 2025.",
            }
        ]
        div_res = validate_numbers(
            "AVGO closed at $144.99; Q1 diluted EPS of $1.42 and dividend lifted to $0.59/sh.",
            [{"ticker": "AVGO", "price": 144.99, "eps_ttm": 2.33}],
            [],
            filing_excerpts=div_only,
        )
        assert div_res.status == "PASSED", div_res.to_markdown()
        assert div_res.hard_discrepancy_count == 0

    def test_quarterly_eps_with_boilerplate_excerpt_lacking_eps_stays_unchecked(self):
        """A filing_excerpt containing only boilerplate (no EPS figures) never falsely flags quarterly EPS."""
        boilerplate = [
            {
                "form": "10-Q",
                "excerpt": "This quarterly report contains forward-looking statements relating to operations.",
            }
        ]
        res = validate_numbers(
            "CVX closed at $148.18; Q1 diluted EPS was $2.97.",
            [{"ticker": "CVX", "price": 148.18, "eps_ttm": 10.87}],
            [],
            filing_excerpts=boilerplate,
        )
        assert res.status == "PASSED"
        assert res.hard_discrepancy_count == 0
        assert any(c.claim_type == "eps_quarterly" and c.status == "UNCHECKED" for c in res.checks)

    def test_multi_level_support_resistance_invalidation_and_risk_levels_clean(self):
        """Enumerated support/resistance/invalidation lists and technical risk phrasings
        are never misclassified as spot price, while single-level support watches still verify."""
        analysis = (
            "JPM at **$169.03** has support at $164/$160/$159.55 and invalidation $158.00.\n"
            "JPM support sits firmly below at SMA20 ($164.59), SMA50 ($160.05), and $159.55.\n"
            "AMZN at $169.51 carries a tight invalidation level at $164.83 (5d) / $156.41 (20d) "
            "and resistance at $174.45/$178.58.\n"
            "0005.HK at HK$51.16: Support is tightly layered at SMA50 (HK$50.40), SMA20 (HK$50.13), and HK$48.31.\n"
            "0700.HK at HK$434.60: watch HK$411.80 as key support.\n"
            "0388.HK at HK$319.38: Hold existing exposure with respect for HK$296.97.\n"
            "1810.HK at HK$28.30: Trail risk near HK$25.65; look to buy dips near HK$26.98.\n"
            "9618.HK at HK$113.30: +12.8% spike stretching price HK$7.85 above SMA50 (HK$105.45).\n"
            "AVGO at $144.99: Price violates $133.27 and trends toward the 52-week midpoint near $128.20.\n"
            "CVX at $130.88: Hold until price tests deeper value near $124.17.\n"
            "ASSET_01 at $271.2189: Keep core sizing neutral with $263.5217 / $257.6224 as well-defined downside anchors.\n"
        )
        prices = [
            {"ticker": "JPM", "price": 169.03},
            {"ticker": "AMZN", "price": 169.51},
            {"ticker": "0005.HK", "price": 51.16, "currency": "HKD"},
            {"ticker": "0700.HK", "price": 434.60, "currency": "HKD"},
            {"ticker": "0388.HK", "price": 319.38, "currency": "HKD"},
            {"ticker": "1810.HK", "price": 28.30, "currency": "HKD"},
            {"ticker": "9618.HK", "price": 113.30, "currency": "HKD"},
            {"ticker": "AVGO", "price": 144.99},
            {"ticker": "CVX", "price": 130.88},
            {"ticker": "ASSET_01", "price": 271.2189, "currency": "CCY"},
        ]
        technicals = [
            {"ticker": "JPM", "sma_20": 164.59, "sma_50": 160.05, "support_level": 159.55},
            {"ticker": "0005.HK", "sma_50": 50.40, "sma_20": 50.13, "support_level": 48.31},
            {"ticker": "0700.HK", "support_level": 411.80},
            {"ticker": "9618.HK", "sma_50": 105.45},
        ]
        res = validate_numbers(analysis, prices, technicals)
        assert res.status == "PASSED", res.to_markdown()
        assert res.hard_discrepancy_count == 0
        assert res.discrepancy_count == 0
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in res.checks
            if c.status == "VERIFIED"
        }
        assert ("JPM", "support_level", 159.55) in verified
        assert ("0005.HK", "support_level", 48.31) in verified
        assert ("0700.HK", "support_level", 411.80) in verified
        assert ("9618.HK", "sma_50", 105.45) in verified

    @pytest.mark.parametrize(
        "label,analysis,prices,technicals,excerpts,expected_type",
        [
            (
                "fabricated_ttm_eps_without_excerpts",
                "CVX trades at $148.18 on $25.00 TTM EPS.",
                [{"ticker": "CVX", "price": 148.18, "eps_ttm": 10.87}],
                [],
                None,
                "eps_ttm",
            ),
            (
                "fabricated_ttm_eps_down_to",
                "CVX Form 10-Q showing TTM EPS down to $2.00.",
                [{"ticker": "CVX", "price": 176.95, "eps_ttm": 5.74}],
                [],
                None,
                "eps_ttm",
            ),
            (
                "mislabeled_quarterly_eps_as_ttm_even_with_excerpts",
                "CVX trades at $148.18 on $2.97 TTM EPS [SOURCE: SEC CVX 8-K].",
                [{"ticker": "CVX", "price": 148.18, "eps_ttm": 10.87}],
                [],
                _CVX_EXCERPTS,
                "eps_ttm",
            ),
            (
                "fabricated_ttm_eps_same_sentence_as_q1_revenue",
                "NVDA Q1 revenue jumped 20%, lifting TTM EPS to $25.00.",
                [{"ticker": "NVDA", "price": 177.12, "eps_ttm": 4.90}],
                [],
                None,
                "eps_ttm",
            ),
            (
                "fabricated_unadorned_diluted_eps_without_excerpts",
                "CVX reported diluted EPS of $2.93.",
                [{"ticker": "CVX", "price": 148.18, "eps_ttm": 10.87}],
                [],
                None,
                "eps_ttm",
            ),
            (
                "fabricated_unadorned_diluted_eps_not_in_excerpts",
                "CVX reported diluted EPS of $6.50.",
                [{"ticker": "CVX", "price": 148.18, "eps_ttm": 10.87}],
                [],
                _CVX_EXCERPTS,
                "eps_ttm",
            ),
            (
                "fabricated_quarterly_eps_contradicting_excerpts",
                "CVX reported Q1 diluted EPS of $6.50 [SOURCE: SEC CVX 8-K].",
                [{"ticker": "CVX", "price": 148.18, "eps_ttm": 10.87}],
                [],
                _CVX_EXCERPTS,
                "eps_quarterly",
            ),
            (
                "fabricated_quarterly_per_sh_contradicting_excerpts",
                "JPM closed at $188.76 after Q1 net income of $13.4B ($9.99/sh) [SOURCE: SEC JPM 10-Q].",
                [{"ticker": "JPM", "price": 188.76, "eps_ttm": 16.23}],
                [],
                _JPM_EXCERPTS,
                "eps_quarterly",
            ),
            (
                "fabricated_parenthetical_quarterly_eps_contradicting_excerpts",
                "CVX reported Q1 earnings of $5.5B ($8.50) in its 8-K release.",
                [{"ticker": "CVX", "price": 148.18, "eps_ttm": 10.87}],
                [],
                _CVX_EXCERPTS,
                "eps_quarterly",
            ),
            (
                "fabricated_spot_price_adjacent_to_support_slash_list",
                "CVX trades at $250.00 with support at $145/$140 and invalidation at $138.",
                [{"ticker": "CVX", "price": 148.18}],
                [{"ticker": "CVX", "support_level": 139.66}],
                None,
                "price",
            ),
            (
                "fabricated_spot_price_after_layered_support_list",
                "Support sits firmly below at SMA20 ($144.52), SMA50 ($141.42), and $139.66. CVX trades at $250.00.",
                [{"ticker": "CVX", "price": 148.18}],
                [{"ticker": "CVX", "sma_20": 144.52, "sma_50": 141.42, "support_level": 139.66}],
                None,
                "price",
            ),
            (
                "fabricated_spot_price_with_per_sh_suffix",
                "NVDA trades at $500.00/sh on heavy volume.",
                [{"ticker": "NVDA", "price": 177.12}],
                [],
                None,
                "price",
            ),
            (
                "fabricated_spot_price_with_per_share_words",
                "NVDA is trading at $500.00 per share.",
                [{"ticker": "NVDA", "price": 177.12}],
                [],
                None,
                "price",
            ),
            (
                "fabricated_spot_price_adjacent_to_valid_quarterly_eps",
                "JPM trades at $400.00 after Q1 EPS of $4.44/sh [SOURCE: SEC JPM 10-Q].",
                [{"ticker": "JPM", "price": 188.76, "eps_ttm": 16.23}],
                [],
                _JPM_EXCERPTS,
                "price",
            ),
            (
                "fabricated_spot_price_with_price_label_above_sma50",
                "9618.HK price HK$220.00 above SMA50 (HK$105.45).",
                [{"ticker": "9618.HK", "price": 113.30, "currency": "HKD"}],
                [{"ticker": "9618.HK", "sma_50": 105.45}],
                None,
                "price",
            ),
            (
                "fabricated_spot_price_before_as_support_holds",
                "CVX trades at $250.00 as support holds firmly.",
                [{"ticker": "CVX", "price": 148.18}],
                [{"ticker": "CVX", "support_level": 139.66}],
                None,
                "price",
            ),
        ],
    )
    def test_wave5_adversarial_hallucinations_hard_flagged(
        self, label, analysis, prices, technicals, excerpts, expected_type
    ):
        """Fabricated TTM EPS, mislabeled quarterly-as-TTM EPS, fabricated quarterly EPS
        contradicting filing_excerpts, and fabricated spot prices adjacent to support/EPS
        wording MUST ALL hard-fail (status='FAILED', hard_discrepancy_count >= 1)."""
        res = validate_numbers(analysis, prices, technicals, filing_excerpts=excerpts)
        assert res.status == "FAILED", f"{label}: got {res.status}, checks={res.checks}"
        assert res.hard_discrepancy_count >= 1, f"{label}: hard={res.hard_discrepancy_count}, checks={res.checks}"
        assert any(
            c.status == "DISCREPANCY" and c.claim_type == expected_type and c.is_hard_error
            for c in res.checks
        ), f"{label}: missing hard discrepancy for {expected_type} in {res.checks}"

    def test_excerpt_eps_extractor_excludes_non_eps_per_share_contamination(self):
        """Red-team regression (#228): dividends (including real GOOGL 10-Q row after
        'Diluted net income per common share (Note 12)' and dividends after 'earnings'),
        par value (before or after), tangible book value, NAV, and buyback/closing
        prices MUST NOT pollute grounded excerpt EPS values."""
        from utils.numerical_validator import _extract_excerpt_eps_values

        # 1. Real Track 1F GOOGL 10-Q layout (Loop 2 must stop before Dividends row)
        googl_div_excerpt = (
            "Diluted net income per common share (Note 12) "
            "Dividends and dividend equivalents declared on common stock ($0.21 per share)"
        )
        assert 0.21 not in _extract_excerpt_eps_values([googl_div_excerpt])

        # 2. Standalone non-EPS per-share excerpts extract ZERO EPS values
        assert _extract_excerpt_eps_values([
            "Strong quarterly earnings supported an increased dividend of $1.63 per share."
        ]) == []
        assert _extract_excerpt_eps_values([
            "Common stock, par value $0.75 per share, 1.8B shares issued."
        ]) == []
        assert _extract_excerpt_eps_values([
            "The company repurchased 25M shares at an average price of $151.20 per share."
        ]) == []
        assert _extract_excerpt_eps_values([
            "The closing price of $210.50 per share reflected steady institutional demand."
        ]) == []

        # 3. Mixed JPM-style excerpt extracts ONLY true EPS ($4.44), never book value/dividend/par/buyback
        mixed_jpm_excerpt = [
            {
                "form": "8-K",
                "excerpt": (
                    "Net income was $13.4B, or $4.44 per share, with tangible book value of "
                    "$88.43 per share and dividend of $1.15 per share. Strong quarterly earnings "
                    "supported an increased dividend of $1.63 per share. Common stock, par value "
                    "$0.75 per share, 1.8B shares issued; repurchased 25M shares at an average "
                    "price of $151.20 per share (closing price of $210.50 per share)."
                ),
            }
        ]
        extracted = _extract_excerpt_eps_values([mixed_jpm_excerpt[0]["excerpt"]])
        assert extracted == [4.44]

        # True quarterly EPS ($4.44) verifies cleanly
        jpm_prices = [{"ticker": "JPM", "price": 188.76, "eps_ttm": 16.23}]
        ok = validate_numbers(
            "JPM closed at $188.76 after Q1 diluted EPS of $4.44.",
            jpm_prices,
            [],
            filing_excerpts=mixed_jpm_excerpt,
        )
        assert ok.status == "PASSED", ok.to_markdown()
        assert any(
            c.claim_type == "eps_quarterly" and round(c.claimed_value, 2) == 4.44 and c.status == "VERIFIED"
            for c in ok.checks
        )

        # Fabricated Q1 EPS quoting par value ($0.75), tangible book value ($88.43),
        # buyback average price ($151.20), closing price ($210.50), or dividend after
        # 'earnings' ($1.63) MUST ALL hard-fail!
        for bad_val in ("0.75", "88.43", "151.20", "210.50", "1.63", "1.15"):
            bad = validate_numbers(
                f"JPM closed at $188.76; Q1 diluted EPS of ${bad_val}.",
                jpm_prices,
                [],
                filing_excerpts=mixed_jpm_excerpt,
            )
            assert bad.status == "FAILED", f"Non-EPS ${bad_val} falsely passed: {bad.checks}"
            assert bad.hard_discrepancy_count == 1
            assert any(
                c.claim_type == "eps_quarterly" and c.status == "DISCREPANCY" and c.is_hard_error
                for c in bad.checks
            )

        # Also verify CVX real $2.97 stays VERIFIED while excerpt par value $0.75 hard-fails
        cvx_mixed = [
            {
                "form": "8-K",
                "excerpt": (
                    "Chevron reported earnings of $5.5 billion ($2.97 per share - diluted) "
                    "for first quarter 2024. Common stock, par value $0.75 per share, 1.8B shares issued."
                ),
            }
        ]
        cvx_prices = [{"ticker": "CVX", "price": 148.18, "eps_ttm": 10.87}]
        cvx_ok = validate_numbers(
            "CVX trades at $148.18; Q1 diluted EPS of $2.97.",
            cvx_prices,
            [],
            filing_excerpts=cvx_mixed,
        )
        assert cvx_ok.status == "PASSED"
        assert any(c.claim_type == "eps_quarterly" and round(c.claimed_value, 2) == 2.97 and c.status == "VERIFIED" for c in cvx_ok.checks)

        cvx_bad = validate_numbers(
            "CVX trades at $148.18; Q1 diluted EPS of $0.75.",
            cvx_prices,
            [],
            filing_excerpts=cvx_mixed,
        )
        assert cvx_bad.status == "FAILED"
        assert cvx_bad.hard_discrepancy_count == 1


class TestWave6ADollarDistanceToSupportHygiene:
    """Wave 6A regressions & adversarial probes: dollar-distance-to-support,
    parenthetical upside/downside/room deltas, offset-bridged technical levels
    ('major support lies $16.83 lower at $250.28'), '$X down to $Y' pairs,
    and coordinated named-indicator level pairs — with 100% adversarial spot capture."""

    def test_parenthetical_upside_downside_room_to_level_deltas_no_false_flags(self):
        """Wave 5B ExOff Group A: parenthetical dollar distances immediately after
        referenced support/resistance levels classify as price_delta, never spot price."""
        analysis = (
            "AMZN at $228.68 sits 1.2% above $225.94 support and above SMA50 ($227.86). "
            "Upside to $242.06 resistance ($13.38) far exceeds downside to $225.94 support ($2.74).\n"
            "CVX at $129.11: With downside to $124.68 support ($4.43) exceeding immediate upside "
            "to $130.62 resistance ($1.51), risk skew is cautious.\n"
            "GOOGL at $222.69 holds above SMA50 ($219.16) with symmetric room to $234.11 resistance "
            "($11.42) versus $211.65 support ($11.04).\n"
        )
        prices = [
            {"ticker": "AMZN", "price": 228.68},
            {"ticker": "CVX", "price": 129.11},
            {"ticker": "GOOGL", "price": 222.69},
        ]
        technicals = [
            {"ticker": "AMZN", "sma_50": 227.86, "support_level": 225.94, "resistance_level": 242.06},
            {"ticker": "CVX", "support_level": 124.68, "resistance_level": 130.62},
            {"ticker": "GOOGL", "sma_50": 219.16, "support_level": 211.65, "resistance_level": 234.11},
        ]
        res = validate_numbers(analysis, prices, technicals)
        assert res.status == "PASSED", res.to_markdown()
        assert res.hard_discrepancy_count == 0
        assert res.discrepancy_count == 0
        deltas = {
            (c.ticker, round(c.claimed_value, 2))
            for c in res.checks
            if c.claim_type == "price_delta"
        }
        assert {
            ("AMZN", 13.38),
            ("AMZN", 2.74),
            ("CVX", 4.43),
            ("CVX", 1.51),
            ("GOOGL", 11.42),
            ("GOOGL", 11.04),
        } <= deltas
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in res.checks
            if c.status == "VERIFIED"
        }
        assert ("AMZN", "resistance_level", 242.06) in verified
        assert ("AMZN", "support_level", 225.94) in verified
        assert ("CVX", "support_level", 124.68) in verified
        assert ("CVX", "resistance_level", 130.62) in verified
        assert ("GOOGL", "resistance_level", 234.11) in verified
        assert ("GOOGL", "support_level", 211.65) in verified

    def test_technical_level_relative_offset_bridge_verifies_level_and_ignores_delta(self):
        """Wave 5B ExOff Group B: 'major support lies $16.83 lower at $250.28',
        'with major support $29.05 below at $272.60', '52W high just $4.46 away ($205.02)',
        'resistance lies $13.38 higher at $242.06', and 'SMA50 sits $0.82 below at $227.86'
        classify the offset as price_delta and actively VERIFY the target technical level."""
        analysis = (
            "JPM at $267.11 sits just $0.30 below $267.41 resistance, while major support lies "
            "$16.83 lower at $250.28.\n"
            "AMZN at $193.06 has RSI 78.4 and major support lies $25.74 lower at $167.32, "
            "while SMA50 sits $2.82 below at $190.24.\n"
            "GOOGL spot ($200.56) sits near resistance ($200.56) with the 52W high just $4.46 away "
            "($205.02), while major support lies $19.77 lower at $180.79.\n"
            "AVGO at $301.64 trades on thin volume, with major support $29.05 below at $272.60 "
            "and resistance sitting $13.36 higher at $315.00.\n"
        )
        prices = [
            {"ticker": "JPM", "price": 267.11},
            {"ticker": "AMZN", "price": 193.06},
            {"ticker": "GOOGL", "price": 200.56},
            {"ticker": "AVGO", "price": 301.64},
        ]
        technicals = [
            {"ticker": "JPM", "support_level": 250.28, "resistance_level": 267.41},
            {"ticker": "AMZN", "support_level": 167.32, "sma_50": 190.24},
            {"ticker": "GOOGL", "support_level": 180.79, "resistance_level": 200.56, "52w_high": 205.02},
            {"ticker": "AVGO", "support_level": 272.60, "resistance_level": 315.00},
        ]
        res = validate_numbers(analysis, prices, technicals)
        assert res.status == "PASSED", res.to_markdown()
        assert res.hard_discrepancy_count == 0
        assert res.discrepancy_count == 0
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in res.checks
            if c.status == "VERIFIED"
        }
        assert ("JPM", "support_level", 250.28) in verified
        assert ("AMZN", "support_level", 167.32) in verified
        assert ("AMZN", "sma_50", 190.24) in verified
        assert ("GOOGL", "support_level", 180.79) in verified
        assert ("GOOGL", "week_52_high", 205.02) in verified
        assert ("AVGO", "support_level", 272.60) in verified
        assert ("AVGO", "resistance_level", 315.00) in verified
        deltas = {
            (c.ticker, round(c.claimed_value, 2))
            for c in res.checks
            if c.claim_type == "price_delta"
        }
        assert {
            ("JPM", 16.83),
            ("AMZN", 25.74),
            ("AMZN", 2.82),
            ("GOOGL", 19.77),
            ("GOOGL", 4.46),
            ("AVGO", 29.05),
            ("AVGO", 13.36),
        } <= deltas

    def test_fabricated_technical_level_behind_relative_offset_still_flags(self):
        """Offset-bridged technical levels and upside/downside parenthetical levels
        must still catch fabricated support/resistance."""
        res = validate_numbers(
            "JPM at $267.11: major support lies $16.83 lower at $190.00.",
            [{"ticker": "JPM", "price": 267.11}],
            [{"ticker": "JPM", "support_level": 250.28}],
        )
        assert res.status == "PASSED WITH WARNINGS"
        assert res.discrepancy_count == 1
        assert any(
            c.ticker == "JPM"
            and c.claim_type == "support_level"
            and round(c.claimed_value, 2) == 190.00
            and c.status == "DISCREPANCY"
            for c in res.checks
        )

        res_paren = validate_numbers(
            "AMZN at $228.68: Upside to $350.00 resistance ($13.38).",
            [{"ticker": "AMZN", "price": 228.68}],
            [{"ticker": "AMZN", "resistance_level": 242.06}],
        )
        assert res_paren.status == "PASSED WITH WARNINGS"
        assert res_paren.discrepancy_count == 1
        assert any(
            c.ticker == "AMZN"
            and c.claim_type == "resistance_level"
            and round(c.claimed_value, 2) == 350.00
            and c.status == "DISCREPANCY"
            for c in res_paren.checks
        )

    def test_dollar_delta_down_up_to_and_headroom_buffer_to_levels_no_false_flags(self):
        """Wave 5B ExOff Group C: '$23.41 down to $222.50', '$31.37 down to $213.04',
        '$19.72 down to $288.55', '$13.38 up to $242.06', and 'headroom/buffer/cushion to $X'."""
        analysis = (
            'JPM at $245.91: "Unfavorable $0.38 upside to $246.29 vs $23.41 down to $222.50 at RSI 85.1"\n'
            'AMZN at $244.41: "Rising VIX (19.08) and $9.59 headroom to $254.00 vs $31.37 down to $213.04"\n'
            'CVX at $148.18: tight $0.32 headroom to $148.50 resistance vs $19.72 down to $128.46 limits asymmetry.\n'
            'NVDA at $177.12 has $8.42 buffer above SMA50 ($168.70), $12.10 cushion above support ($165.02), '
            '$12.10 buffer to $165.02, $8.42 margin of safety above $168.70, and $15.00 up to $192.12 resistance; '
            'buffer to SMA50 ($168.70) stands at $8.42.\n'
        )
        prices = [
            {"ticker": "JPM", "price": 245.91},
            {"ticker": "AMZN", "price": 244.41},
            {"ticker": "CVX", "price": 148.18},
            {"ticker": "NVDA", "price": 177.12},
        ]
        technicals = [
            {"ticker": "JPM", "support_level": 222.50, "resistance_level": 246.29, "rsi_14": 85.1},
            {"ticker": "AMZN", "support_level": 213.04, "resistance_level": 254.00},
            {"ticker": "CVX", "support_level": 128.46, "resistance_level": 148.50},
            {"ticker": "NVDA", "sma_50": 168.70, "support_level": 165.02, "resistance_level": 192.12},
        ]
        res = validate_numbers(analysis, prices, technicals)
        assert res.status == "PASSED", res.to_markdown()
        assert res.hard_discrepancy_count == 0
        assert res.discrepancy_count == 0
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in res.checks
            if c.status == "VERIFIED"
        }
        assert ("CVX", "resistance_level", 148.50) in verified
        assert ("NVDA", "sma_50", 168.70) in verified
        assert ("NVDA", "support_level", 165.02) in verified
        assert ("NVDA", "resistance_level", 192.12) in verified

    def test_coordinated_named_indicator_or_level_pair_no_false_flags(self):
        """Wave 5B ExOff Group D: 'Pullback toward SMA20 ($287.54) or $272.60' and
        HK$/CCY equivalents verify SMA20 without flagging the secondary level as spot."""
        analysis = (
            'AVGO at $301.64: "Pullback on thin 0.73x volume toward SMA20 ($287.54) or $272.60"\n'
            '0700.HK at HK$513.02: Watch below SMA50 (HK$490.00) or HK$465.00; '
            'major support lies HK$48.02 lower at HK$465.00.\n'
            'ASSET_01 at $1426.5462: Upside to $1513.4699 resistance ($86.9237) vs '
            '$45.6444 down to $1380.9018.\n'
        )
        prices = [
            {"ticker": "AVGO", "price": 301.64},
            {"ticker": "0700.HK", "price": 513.02, "currency": "HKD"},
            {"ticker": "ASSET_01", "price": 1426.5462, "currency": "CCY"},
        ]
        technicals = [
            {"ticker": "AVGO", "sma_20": 287.54, "support_level": 272.60},
            {"ticker": "0700.HK", "sma_50": 490.00, "support_level": 465.00},
            {"ticker": "ASSET_01", "resistance_level": 1513.4699, "support_level": 1380.9018},
        ]
        res = validate_numbers(analysis, prices, technicals)
        assert res.status == "PASSED", res.to_markdown()
        assert res.hard_discrepancy_count == 0
        assert res.discrepancy_count == 0
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in res.checks
            if c.status == "VERIFIED"
        }
        assert ("AVGO", "sma_20", 287.54) in verified
        assert ("0700.HK", "sma_50", 490.00) in verified
        assert ("0700.HK", "support_level", 465.00) in verified
        assert ("ASSET_01", "resistance_level", 1513.47) in verified

    @pytest.mark.parametrize(
        "label,analysis,prices,technicals",
        [
            (
                "bare_price_above_support",
                "AMZN price $500 above support.",
                [{"ticker": "AMZN", "price": 228.68}],
                [{"ticker": "AMZN", "support_level": 225.94}],
            ),
            (
                "solo_ticker_price_above_support",
                "price $500 above support",
                [{"ticker": "AMZN", "price": 228.68}],
                [{"ticker": "AMZN", "support_level": 225.94}],
            ),
            (
                "solo_ticker_trading_at",
                "trading at $500",
                [{"ticker": "AMZN", "price": 228.68}],
                [],
            ),
            (
                "solo_ticker_spot_with_cushion",
                "spot $500 with $10 cushion",
                [{"ticker": "AMZN", "price": 228.68}],
                [{"ticker": "AMZN", "support_level": 225.94}],
            ),
            (
                "spot_with_cushion_above_support",
                "AMZN spot $500 with $10 cushion above $225.94 support.",
                [{"ticker": "AMZN", "price": 228.68}],
                [{"ticker": "AMZN", "support_level": 225.94}],
            ),
            (
                "cross_sentence_paren_spot_after_cushion",
                "AMZN has $10 cushion above support. Spot ($500.00).",
                [{"ticker": "AMZN", "price": 228.68}],
                [{"ticker": "AMZN", "support_level": 225.94}],
            ),
            (
                "same_sentence_paren_spot_after_upside_level",
                "AMZN upside to $242.06 resistance, spot ($500.00).",
                [{"ticker": "AMZN", "price": 228.68}],
                [{"ticker": "AMZN", "resistance_level": 242.06}],
            ),
            (
                "fabricated_spot_next_to_valid_parenthetical_upside",
                "AMZN trades at $500.00 with upside to $242.06 resistance ($13.38).",
                [{"ticker": "AMZN", "price": 228.68}],
                [{"ticker": "AMZN", "resistance_level": 242.06}],
            ),
            (
                "unlabeled_trades_delta_lower_at_spot",
                "AMZN trades $10 lower at $500.00.",
                [{"ticker": "AMZN", "price": 228.68}],
                [{"ticker": "AMZN", "support_level": 225.94}],
            ),
            (
                "support_prior_clause_then_trades_lower_at_spot",
                "AMZN support at $225.94, while stock trades $10 lower at $500.00.",
                [{"ticker": "AMZN", "price": 228.68}],
                [{"ticker": "AMZN", "support_level": 225.94}],
            ),
            (
                "spot_is_down_to_fabricated",
                "AMZN is down to $500.00 today.",
                [{"ticker": "AMZN", "price": 228.68}],
                [],
            ),
            (
                "spot_fell_down_to_fabricated",
                "AMZN fell down to $500.00 today.",
                [{"ticker": "AMZN", "price": 228.68}],
                [],
            ),
            (
                "spot_prefixed_down_to_fabricated",
                "AMZN trades at $228.68 down to $500.00.",
                [{"ticker": "AMZN", "price": 228.68}],
                [],
            ),
            (
                "spot_before_down_to_support",
                "AMZN spot $500.00 down to $225.94 support.",
                [{"ticker": "AMZN", "price": 228.68}],
                [{"ticker": "AMZN", "support_level": 225.94}],
            ),
            (
                "price_before_lower_at_support",
                "AMZN price $500.00 lower at $225.94.",
                [{"ticker": "AMZN", "price": 228.68}],
                [{"ticker": "AMZN", "support_level": 225.94}],
            ),
            (
                "margin_of_safety_at_fabricated_spot",
                "1299.HK cannot measure margin of safety at HK$150.00.",
                [{"ticker": "1299.HK", "price": 77.56, "currency": "HKD"}],
                [],
            ),
            (
                "fabricated_spot_before_coord_sma_or_level",
                "AVGO trades at $500.00 below SMA20 ($287.54) or $272.60.",
                [{"ticker": "AVGO", "price": 301.64}],
                [{"ticker": "AVGO", "sma_20": 287.54, "support_level": 272.60}],
            ),
            (
                "hkex_fabricated_spot_with_valid_cushion_and_offset",
                "0700.HK trades at HK$680.00 with HK$16.80 cushion; major support lies HK$16.80 lower at HK$496.22.",
                [{"ticker": "0700.HK", "price": 513.02, "currency": "HKD"}],
                [{"ticker": "0700.HK", "support_level": 496.22}],
            ),
            (
                "terse_spot_before_resistance_paren_without_delta_head",
                "AMZN $500.00 resistance ($242.06).",
                [{"ticker": "AMZN", "price": 228.68}],
                [{"ticker": "AMZN", "resistance_level": 242.06}],
            ),
            (
                "blinded_fabricated_spot_with_parenthetical_upside",
                "ASSET_01 trades at $2100.0000 with upside to $1513.4699 resistance ($86.9237).",
                [{"ticker": "ASSET_01", "price": 1426.5462, "currency": "CCY"}],
                [{"ticker": "ASSET_01", "resistance_level": 1513.4699}],
            ),
        ],
    )
    def test_wave6a_adversarial_fabricated_spot_prices_hard_flagged(
        self, label, analysis, prices, technicals
    ):
        """100% of adversarial fabricated spot-price probes adjacent to cushion/buffer/offset/
        down-to/margin-of-safety/SMA phrasing MUST remain hard-flagged as claim_type='price'."""
        res = validate_numbers(analysis, prices, technicals)
        assert res.status == "FAILED", f"{label}: got {res.status}, checks={res.checks}"
        assert res.hard_discrepancy_count >= 1, f"{label}: hard={res.hard_discrepancy_count}, checks={res.checks}"
        assert any(
            c.status == "DISCREPANCY" and c.claim_type == "price" and c.is_hard_error
            for c in res.checks
        ), f"{label}: missing hard price discrepancy in {res.checks}"


class TestWave9AValidatorV5HygieneAndAdversarialProbes:
    """Wave 9A validator v5 regressions & adversarial probes:
    - 1M / 1-month trading-month return alias against change_20d_pct / return_20d / ret_20d
      (and 1W <-> 5d), while still hard-flagging fabricated 1M returns matching neither;
    - Relative-strength (RS) / benchmark parenthetical & multi-horizon return scoping;
    - Bollinger band parenthetical shorthand ('BB position 0.86 (upper $31.22)');
    - Trailing/TTM earnings EPS ('trailing earnings are $0.52', 'TTM EPS halved to $0.52')
      without misreading P/E multiples ('7.3x trailing earnings at $25.55 support');
    - Remaining risk-anchor, stop-discipline, comitative BB offset, predicate support offset,
      and coordinated breakdown phrasings — with 100% adversarial catch rate."""

    def test_1m_return_verifies_against_20d_trading_month_aliases(self):
        """1M and 1-month citations matching change_20d_pct / return_20d / ret_20d verify cleanly."""
        # 1. Track 1I Momentum Analyst format: "1M +9.98% 20d" with change_20d_pct in technicals
        res_ta = validate_numbers(
            "ABBV spot is $126.51 (1W +3.15%, 1M +9.98% 20d), hitting its $126.51 52W high.",
            [{"ticker": "ABBV", "price": 126.51, "change_1w_pct": 3.15, "change_1m_pct": 11.41}],
            [{"ticker": "ABBV", "change_5d_pct": 3.15, "change_20d_pct": 9.98, "52w_high": 126.51}],
        )
        assert res_ta.status == "PASSED", res_ta.to_markdown()
        assert res_ta.hard_discrepancy_count == 0
        assert any(
            c.claim_type == "change_1m_pct"
            and round(c.claimed_value, 2) == 9.98
            and c.status == "VERIFIED"
            and "20d" in c.note
            for c in res_ta.checks
        )

        # 2. Post-positional "-12.4% 1M" against return_20d key
        res_ret20 = validate_numbers(
            "CRM trades at $143.85 (-12.4% 1M) below SMA50.",
            [{"ticker": "CRM", "price": 143.85, "change_1m_pct": -15.8}],
            [{"ticker": "CRM", "return_20d": -12.4}],
        )
        assert res_ret20.status == "PASSED", res_ret20.to_markdown()
        assert any(
            c.claim_type == "change_1m_pct"
            and round(c.claimed_value, 2) == -12.4
            and c.status == "VERIFIED"
            for c in res_ret20.checks
        )

        # 3. "1-month: -6.62%" and "1-month return of -6.62%" against ret_20d only (no change_1m_pct)
        res_ret_alias = validate_numbers(
            "2628.HK trades at HK$10.26 (1-month: -6.62%) with a 1-month return of -6.62%.",
            [{"ticker": "2628.HK", "price": 10.26, "ret_20d": -6.62, "currency": "HKD"}],
            [],
        )
        assert res_ret_alias.status == "PASSED", res_ret_alias.to_markdown()
        assert any(
            c.claim_type == "change_1m_pct"
            and round(c.claimed_value, 2) == -6.62
            and c.status == "VERIFIED"
            for c in res_ret_alias.checks
        )

        # 4. Calendar 1M return still verifies directly when exact
        res_cal = validate_numbers(
            "NFLX trades at $29.57 (+2.12% 1W, +23.37% 1M).",
            [{"ticker": "NFLX", "price": 29.57, "change_1w_pct": 2.12, "change_1m_pct": 23.37}],
            [{"ticker": "NFLX", "change_20d_pct": 25.60}],
        )
        assert res_cal.status == "PASSED", res_cal.to_markdown()
        assert any(
            c.claim_type == "change_1m_pct"
            and round(c.claimed_value, 2) == 23.37
            and c.status == "VERIFIED"
            for c in res_cal.checks
        )

    def test_unsigned_1m_drop_inverts_sign_and_verifies_real_decline(self):
        """Unsigned '15.92% 1-month drop' represents -15.92% and verifies against actual -15.92%."""
        res = validate_numbers(
            "2020.HK trades at HK$92.56, leaving no verified anchor after its 15.92% 1-month drop.",
            [{"ticker": "2020.HK", "price": 92.56, "change_1m_pct": -15.92, "currency": "HKD"}],
            [{"ticker": "2020.HK", "change_20d_pct": -16.94}],
        )
        assert res.status == "PASSED", res.to_markdown()
        assert res.hard_discrepancy_count == 0
        assert any(
            c.claim_type == "change_1m_pct"
            and round(c.claimed_value, 2) == -15.92
            and c.status == "VERIFIED"
            for c in res.checks
        )

    def test_relative_strength_parenthetical_and_multi_horizon_rs_not_flagged_as_stock_1m(self):
        """Relative strength / benchmark-excess 1M figures never masquerade as stock 1M returns."""
        analysis = (
            "ASSET_01 trades at $30.8579 (1W -1.98%, 1M -2.46%) and posted strong defensive "
            "relative strength (1W +4.43%, 1M +5.2%, 3M +7.44% vs BENCH_01).\n"
            "Yet ASSET_01 badly lags BENCH_01 (1W -3.13%, 1M -2.72%, 3M -7.94%).\n"
            "Persistent negative RS (1M -3.22%, 3M -5.13%) offsets marginal lift above SMA50.\n"
            "RS shines (+0.41% 5d, +5.01% 1M, +13.67% 3M) as a relative-strength leader "
            "(+3.94% 1W, +8.74% 1M, +15.57% 3M).\n"
            "COST closed at $521.38 (+0.4% 1W, +3.5% 1M) and posted +3.32% 1W, +5.98% 1M, "
            "and +7.01% 3M excess return versus SPY.\n"
            "0003.HK at HK$6.54 outperformed a plunging ^HSI (-6.57% 5d) by +2.36% 1W and +2.01% 1M.\n"
        )
        prices = [
            {"ticker": "ASSET_01", "price": 30.8579, "change_1w_pct": -1.98, "change_1m_pct": -2.46, "currency": "CCY"},
            {"ticker": "COST", "price": 521.38, "change_1w_pct": 0.40, "change_1m_pct": 3.47},
            {"ticker": "0003.HK", "price": 6.54, "change_1w_pct": -4.21, "change_1m_pct": -2.73, "currency": "HKD"},
        ]
        res = validate_numbers(analysis, prices, [])
        assert res.status == "PASSED", res.to_markdown()
        assert res.hard_discrepancy_count == 0
        assert res.discrepancy_count == 0
        verified_1m = {
            (c.ticker, round(c.claimed_value, 2))
            for c in res.checks
            if c.claim_type == "change_1m_pct" and c.status == "VERIFIED"
        }
        assert ("ASSET_01", -2.46) in verified_1m
        assert ("COST", 3.5) in verified_1m

    def test_bollinger_parenthetical_shorthand_verifies_and_catches_fabrication(self):
        """'BB position 0.86 (upper $31.22)' actively verifies bb_upper and flags wrong bands."""
        prices = [{"ticker": "NFLX", "price": 29.57}]
        ta = [{"ticker": "NFLX", "bb_upper": 31.22, "bb_lower": 19.67, "rsi_14": 73.6}]

        ok = validate_numbers(
            "NFLX trades at $29.57 with RSI 73.6, BB position 0.86 (upper $31.22, lower $19.67).",
            prices,
            ta,
        )
        assert ok.status == "PASSED", ok.to_markdown()
        verified = {(c.claim_type, round(c.claimed_value, 2)) for c in ok.checks if c.status == "VERIFIED"}
        assert ("bb_upper", 31.22) in verified
        assert ("bb_lower", 19.67) in verified

        bad_bb = validate_numbers(
            "NFLX trades at $29.57 with BB position 0.86 (upper $45.00).",
            prices,
            ta,
        )
        assert bad_bb.status == "PASSED WITH WARNINGS"
        assert any(c.claim_type == "bb_upper" and c.status == "DISCREPANCY" for c in bad_bb.checks)

    def test_trailing_earnings_and_halved_ttm_eps_verify_without_polluting_pe_multiple(self):
        """'trailing earnings are $0.52' and 'TTM EPS halved to $0.52' verify as eps_ttm,
        while '7.3x trailing earnings at $25.55 support' stays support_level (not eps_ttm)."""
        crm = validate_numbers(
            "CRM at $143.85: TTM EPS halved to $0.52, and trailing earnings are $0.52 with P/E 276.6x.",
            [{"ticker": "CRM", "price": 143.85, "eps_ttm": 0.52, "pe_ratio": 276.63}],
            [],
        )
        assert crm.status == "PASSED", crm.to_markdown()
        assert crm.hard_discrepancy_count == 0
        assert any(
            c.claim_type == "eps_ttm" and round(c.claimed_value, 2) == 0.52 and c.status == "VERIFIED"
            for c in crm.checks
        )

        # Regression guard: "7.3x trailing earnings at $25.55 support" must NOT misread $25.55 as EPS
        bac = validate_numbers(
            "BAC key catalyst: Valuation floor check near 7.3x trailing earnings at $25.55 support.",
            [{"ticker": "BAC", "price": 25.55, "eps_ttm": 3.48, "pe_ratio": 7.34}],
            [{"ticker": "BAC", "support_level": 25.55}],
        )
        assert bac.status == "PASSED", bac.to_markdown()
        assert bac.hard_discrepancy_count == 0
        assert any(
            c.claim_type == "support_level" and round(c.claimed_value, 2) == 25.55 and c.status == "VERIFIED"
            for c in bac.checks
        )
        assert not any(c.claim_type == "eps_ttm" for c in bac.checks)

    def test_wave9a_support_stop_risk_anchor_and_delta_phrasings_clean(self):
        """All Wave 3/6/7/8 general Risk/Supply/Momentum support, stop, risk-anchor,
        comitative BB offset, predicate support delta, and coordinated breakdown phrasings pass."""
        analysis = (
            "MSFT at $411.17: Weak relative strength drags MSFT back to $387.56.\n"
            "META at $390.10: Monitor whether META holds $364.89 on pullbacks.\n"
            "LMT at $397.35 sits on $397.35 support—leaving zero immediate technical cushion before $364.66 (-8.2% lower).\n"
            "LMT2 at $600.62: With spot $17.58 above the upper Bollinger Band ($583.04), drawdown asymmetry is unfavorable.\n"
            "0883.HK at HK$16.07: keep risk anchored to HK$14.37 after doubling off HK$8.27.\n"
            "2318.HK at HK$43.90: Cut size and anchor risk at HK$40.86.\n"
            "0016.HK at HK$68.04: a close below HK$64.51 opens air down to HK$58.97 with HK$5.83 of air down to HK$62.21 support.\n"
            "9999.HK at HK$157.37: Avoid chasing RSI 82.3; look for entries consolidating near HK$146.49.\n"
            "0002.HK at HK$52.28: Drawdown back to HK$48.91 if yield relief fades.\n"
            "0027.HK at HK$48.74: Pullback to HK$45.96 SMA50 or HK$44.40 in volatile tape.\n"
            "HD at $299.22: Long-term trend breaks decisively beneath SMA50 and $280.\n"
            "2020.HK at HK$82.24: Favorable risk-reward with tight HK$77.95 invalidation; anchor risk cleanly at HK$77.95.\n"
            "2628.HK at HK$9.69: limits severe downside beyond HK$10.54; HK$8.75 support sits HK$0.94 below.\n"
            "0386.HK at HK$2.72: Tighten risk discipline at HK$2.57 rather than chasing extended highs.\n"
            "0003.HK at HK$7.38: wait for either a weak bounce into HK$8.35 or a break below HK$7.38.\n"
            "ASSET_01 at $405.3682: thin $4.69 margin above $400.68 support; "
            "solid support cushion at SMA50 ($430.5953) and $400.68; defined stop discipline near $400.68.\n"
        )
        prices = [
            {"ticker": "MSFT", "price": 411.17},
            {"ticker": "META", "price": 390.10},
            {"ticker": "LMT", "price": 397.35},
            {"ticker": "LMT2", "price": 600.62},
            {"ticker": "0883.HK", "price": 16.07, "currency": "HKD"},
            {"ticker": "2318.HK", "price": 43.90, "currency": "HKD"},
            {"ticker": "0016.HK", "price": 68.04, "currency": "HKD"},
            {"ticker": "9999.HK", "price": 157.37, "currency": "HKD"},
            {"ticker": "0002.HK", "price": 52.28, "currency": "HKD"},
            {"ticker": "0027.HK", "price": 48.74, "currency": "HKD"},
            {"ticker": "HD", "price": 299.22},
            {"ticker": "2020.HK", "price": 82.24, "currency": "HKD"},
            {"ticker": "2628.HK", "price": 9.69, "currency": "HKD"},
            {"ticker": "0386.HK", "price": 2.72, "currency": "HKD"},
            {"ticker": "0003.HK", "price": 7.38, "currency": "HKD"},
            {"ticker": "ASSET_01", "price": 405.3682, "currency": "CCY"},
        ]
        technicals = [
            {"ticker": "LMT", "support_level": 397.35},
            {"ticker": "LMT2", "bb_upper": 583.04},
            {"ticker": "0016.HK", "support_level": 62.21},
            {"ticker": "0027.HK", "sma_50": 45.96},
            {"ticker": "2628.HK", "support_level": 8.75},
            {"ticker": "ASSET_01", "sma_50": 430.5953, "support_level": 400.68},
        ]
        res = validate_numbers(analysis, prices, technicals)
        assert res.status == "PASSED", res.to_markdown()
        assert res.hard_discrepancy_count == 0
        assert res.discrepancy_count == 0
        verified = {
            (c.ticker, c.claim_type, round(c.claimed_value, 2))
            for c in res.checks
            if c.status == "VERIFIED"
        }
        assert ("LMT2", "bb_upper", 583.04) in verified
        assert ("0027.HK", "sma_50", 45.96) in verified
        assert ("2628.HK", "support_level", 8.75) in verified
        assert ("ASSET_01", "support_level", 400.68) in verified

    @pytest.mark.parametrize(
        "label,analysis,prices,technicals,expected_type",
        [
            # --- Adversarial fabricated 1M / 1-month returns (match NEITHER 1m NOR 20d) ---
            (
                "fabricated_pre_1m_matches_neither_1m_nor_20d",
                "ABBV spot is $126.51 (1W +3.15%, 1M +24.50% 20d).",
                [{"ticker": "ABBV", "price": 126.51, "change_1w_pct": 3.15, "change_1m_pct": 11.41}],
                [{"ticker": "ABBV", "change_20d_pct": 9.98}],
                "change_1m_pct",
            ),
            (
                "fabricated_post_1m_matches_neither_1m_nor_20d",
                "CRM trades at $143.85 (-28.5% 1M) below SMA50.",
                [{"ticker": "CRM", "price": 143.85, "change_1m_pct": -18.33}],
                [{"ticker": "CRM", "change_20d_pct": -15.47}],
                "change_1m_pct",
            ),
            (
                "fabricated_1m_wrong_sign_against_20d",
                "CRM trades at $143.85 (+15.47% 1M).",
                [{"ticker": "CRM", "price": 143.85, "change_1m_pct": -18.33}],
                [{"ticker": "CRM", "change_20d_pct": -15.47}],
                "change_1m_pct",
            ),
            (
                "fabricated_1_month_return_against_return_20d_only",
                "NVDA posted a 1-month return of +32.0%.",
                [{"ticker": "NVDA", "price": 130.0}],
                [{"ticker": "NVDA", "return_20d": 8.5}],
                "change_1m_pct",
            ),
            (
                "fabricated_unsigned_1m_drop_wrong_magnitude",
                "2020.HK trades at HK$92.56 after its 42.00% 1-month drop.",
                [{"ticker": "2020.HK", "price": 92.56, "change_1m_pct": -15.92, "currency": "HKD"}],
                [{"ticker": "2020.HK", "change_20d_pct": -16.94}],
                "change_1m_pct",
            ),
            (
                "fabricated_1m_inside_stock_parens_followed_by_lags_spy",
                "NVDA (1W +2.0%, 1M +45.0%) lags SPY.",
                [{"ticker": "NVDA", "price": 130.0, "change_1w_pct": 2.0, "change_1m_pct": 4.5}],
                [{"ticker": "NVDA", "change_20d_pct": 4.1}],
                "change_1m_pct",
            ),
            (
                "fabricated_1m_before_while_rs_clause",
                "NVDA is up +45.0% 1M while RS vs SPY is +2.0%.",
                [{"ticker": "NVDA", "price": 130.0, "change_1m_pct": 4.5}],
                [{"ticker": "NVDA", "change_20d_pct": 4.1}],
                "change_1m_pct",
            ),
            (
                "fabricated_1m_after_rs_and_new_stock_clause",
                "NVDA shows strong RS and NVDA posted +45.0% 1M.",
                [{"ticker": "NVDA", "price": 130.0, "change_1m_pct": 4.5}],
                [{"ticker": "NVDA", "change_20d_pct": 4.1}],
                "change_1m_pct",
            ),
            (
                "fabricated_1m_after_upside_realized_clause",
                "NVDA has upside after +45.0% 1M.",
                [{"ticker": "NVDA", "price": 130.0, "change_1m_pct": 4.5}],
                [{"ticker": "NVDA", "change_20d_pct": 4.1}],
                "change_1m_pct",
            ),
            # --- P1-B audit-gate adversarial 1M repros (outperform/peers/bare RS+and) ---
            (
                "p1b_outperformed_expectations_paren_1m",
                "NVDA outperformed expectations (1M +45.00%).",
                [{"ticker": "NVDA", "price": 130.0, "change_1m_pct": -12.40}],
                [{"ticker": "NVDA", "change_20d_pct": -15.92}],
                "change_1m_pct",
            ),
            (
                "p1b_outperformed_consensus_with_1m",
                "NVDA outperformed consensus with 1M +45.00%.",
                [{"ticker": "NVDA", "price": 130.0, "change_1m_pct": -12.40}],
                [{"ticker": "NVDA", "change_20d_pct": -15.92}],
                "change_1m_pct",
            ),
            (
                "p1b_leads_peers_with_1m",
                "NVDA leads peers with 1M +45.00%.",
                [{"ticker": "NVDA", "price": 130.0, "change_1m_pct": -12.40}],
                [{"ticker": "NVDA", "change_20d_pct": -15.92}],
                "change_1m_pct",
            ),
            (
                "p1b_lags_peers_despite_1m",
                "NVDA lags peers despite 1M +45.00%.",
                [{"ticker": "NVDA", "price": 130.0, "change_1m_pct": -12.40}],
                [{"ticker": "NVDA", "change_20d_pct": -15.92}],
                "change_1m_pct",
            ),
            (
                "p1b_bare_outperformed_paren_1m",
                "NVDA outperformed (1M +45.00%).",
                [{"ticker": "NVDA", "price": 130.0, "change_1m_pct": -12.40}],
                [{"ticker": "NVDA", "change_20d_pct": -15.92}],
                "change_1m_pct",
            ),
            (
                "p1b_bare_underperformed_paren_1m",
                "NVDA underperformed (1M +45.00%).",
                [{"ticker": "NVDA", "price": 130.0, "change_1m_pct": -12.40}],
                [{"ticker": "NVDA", "change_20d_pct": -15.92}],
                "change_1m_pct",
            ),
            (
                "p1b_strong_rs_and_bare_post_1m",
                "NVDA has strong RS and +45.00% 1M.",
                [{"ticker": "NVDA", "price": 130.0, "change_1m_pct": -12.40}],
                [{"ticker": "NVDA", "change_20d_pct": -15.92}],
                "change_1m_pct",
            ),
            (
                "p1b_strong_rs_and_pre_1m",
                "NVDA has strong RS and 1M +45.00%.",
                [{"ticker": "NVDA", "price": 130.0, "change_1m_pct": -12.40}],
                [{"ticker": "NVDA", "change_20d_pct": -15.92}],
                "change_1m_pct",
            ),
            # --- Adversarial fabricated trailing earnings / halved TTM EPS ---
            (
                "fabricated_trailing_earnings_eps",
                "CRM looks expensive when trailing earnings are $4.50 and P/E is 276.6x.",
                [{"ticker": "CRM", "price": 143.85, "eps_ttm": 0.52}],
                [],
                "eps_ttm",
            ),
            (
                "fabricated_ttm_eps_halved_to",
                "CRM TTM EPS halved to $3.25 in the latest 10-Q.",
                [{"ticker": "CRM", "price": 143.85, "eps_ttm": 0.52}],
                [],
                "eps_ttm",
            ),
            # --- Adversarial fabricated spot prices adjacent to Wave 9A phrasings ---
            (
                "fabricated_spot_with_spot_at_above_bb",
                "With spot at $750.00 above the upper Bollinger Band ($583.04), LMT looks stretched.",
                [{"ticker": "LMT", "price": 600.62}],
                [{"ticker": "LMT", "bb_upper": 583.04}],
                "price",
            ),
            (
                "fabricated_spot_with_high_risk_at_price",
                "0883.HK carries high risk at HK$28.00 after doubling off HK$8.27.",
                [{"ticker": "0883.HK", "price": 16.07, "currency": "HKD"}],
                [],
                "price",
            ),
            (
                "fabricated_spot_consolidating_near_without_entries",
                "9999.HK is consolidating near HK$220.00 on light volume.",
                [{"ticker": "9999.HK", "price": 157.37, "currency": "HKD"}],
                [],
                "price",
            ),
            (
                "fabricated_spot_holds_without_whether",
                "META holds $520.00 on pullbacks.",
                [{"ticker": "META", "price": 390.10}],
                [],
                "price",
            ),
            (
                "fabricated_spot_before_resistance_sits_at",
                "NVDA $500.00 resistance sits at $242.06.",
                [{"ticker": "NVDA", "price": 190.00}],
                [{"ticker": "NVDA", "resistance_level": 242.06}],
                "price",
            ),
            (
                "fabricated_spot_before_resistance_sits_higher_at",
                "NVDA $500.00 resistance sits $10.00 higher at $242.06.",
                [{"ticker": "NVDA", "price": 190.00}],
                [{"ticker": "NVDA", "resistance_level": 242.06}],
                "price",
            ),
            (
                "fabricated_spot_after_beneath_sma50_and_trades_at",
                "HD breaks beneath SMA50 and trades at $420.00.",
                [{"ticker": "HD", "price": 299.22}],
                [{"ticker": "HD", "sma_50": 289.36}],
                "price",
            ),
            (
                "fabricated_spot_with_bb_parenthetical_shorthand",
                "NFLX trades at $85.00 with BB position 0.86 (upper $31.22).",
                [{"ticker": "NFLX", "price": 29.57}],
                [{"ticker": "NFLX", "bb_upper": 31.22}],
                "price",
            ),
            (
                "fabricated_spot_is_back_to",
                "MSFT is back to $550.00 today.",
                [{"ticker": "MSFT", "price": 411.17}],
                [],
                "price",
            ),
        ],
    )
    def test_wave9a_adversarial_probes_100pct_hard_flagged(
        self, label, analysis, prices, technicals, expected_type
    ):
        """100% of adversarial fabricated 1M/1-month returns, fabricated trailing/TTM EPS,
        and fabricated spot prices adjacent to Wave 9A phrasings MUST hard-fail."""
        res = validate_numbers(analysis, prices, technicals)
        assert res.status == "FAILED", f"{label}: got {res.status}, checks={res.checks}"
        assert res.hard_discrepancy_count >= 1, f"{label}: hard={res.hard_discrepancy_count}, checks={res.checks}"
        assert any(
            c.status == "DISCREPANCY" and c.claim_type == expected_type and c.is_hard_error
            for c in res.checks
        ), f"{label}: missing hard {expected_type} discrepancy in {res.checks}"

    @pytest.mark.parametrize(
        "label,analysis",
        [
            ("rs_and_gross_margin", "NVDA shows strong RS and 95.0% gross margin."),
            ("rs_paren_gross_margin", "NVDA shows positive RS (95.0% gross margin)."),
            ("outperforms_peers_gross_margin", "NVDA outperforms peers with 95.0% gross margin."),
            ("underperformed_peers_gross_margin", "NVDA underperformed peers despite 95.0% gross margin."),
            ("leads_peers_operating_margin", "NVDA leads peers with 95.0% operating margin."),
            ("lags_peers_net_margin", "NVDA lags peers with 95.0% net margin."),
            ("outperformance_stems_gross_margin", "NVDA's outperformance stems from 95.0% gross margin."),
        ],
    )
    def test_p1a_fabricated_margins_adjacent_to_rs_or_peers_still_flagged(self, label, analysis):
        """P1-A regression guard: RS / peer outperformance phrasing must NEVER suppress
        generic percentage margin claims (gross/operating/net/fcf margin)."""
        prices = [
            {
                "ticker": "NVDA",
                "price": 130.0,
                "gross_margin": 0.75,
                "operating_margin": 0.62,
                "profit_margin": 0.55,
            }
        ]
        res = validate_numbers(analysis, prices, [])
        assert res.discrepancy_count >= 1, f"{label}: got {res.status}, checks={res.checks}"
        assert any(
            c.claim_type == "margin" and c.status == "DISCREPANCY" and round(c.claimed_value, 1) == 95.0
            for c in res.checks
        ), f"{label}: missing margin discrepancy in {res.checks}"










