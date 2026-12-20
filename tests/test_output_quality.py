"""Unit tests for utils/output_quality.py — deterministic output quality gate."""

from __future__ import annotations

from utils.output_quality import check_output_quality


class TestOutputQualityGate:
    def test_clean_substantive_report_passes(self):
        report = (
            "## SIGNAL CARD\n"
            "Signal: BULLISH\n"
            "Conviction: 3/5\n\n"
            "## THESIS\n"
            "NVIDIA retains strong datacenter demand supported by hyperscaler capex [SOURCE: Yahoo Finance].\n\n"
            "## ANALYSIS\n"
            + ("Constructive volume above 50-day SMA with steady margins [SOURCE: SEC NVDA 10-Q]. " * 6)
            + "\n```json\n"
            '{"signal": "BULLISH", "conviction": 3, "invalidation_price": 188.0, '
            '"horizons": {'
            '"short": {"stance": "BUY", "conviction": 3, "why": "Momentum reclaimed SMA20 on rising volume", "invalidated_if": "Close below $188"}, '
            '"medium": {"stance": "HOLD", "conviction": 2, "why": "Earnings revisions stable ahead of next quarter", "invalidated_if": "Guidance cut"}, '
            '"long": {"stance": "BUY", "conviction": 4, "why": "Structural AI inference demand and high gross margins", "invalidated_if": "Margin < 65%"}'
            "}}\n```\n"
        )
        res = check_output_quality(report, entry_price=204.12)
        assert res.status == "PASSED"
        assert not res.issues

    def test_catches_single_token_repetition_loop_as_hard_failure(self):
        # Mirrors the saved Gemma-4 NVDA @ 2026-06-25 collapse
        degenerate = "## THESIS\nNVDA looks strong. //C. Wait, I have " + ("a " * 25)
        res = check_output_quality(degenerate)
        assert res.status == "FAILED"
        assert res.has_hard_failure
        assert any(i.code == "REPETITION_LOOP" for i in res.issues)

    def test_catches_phrase_repetition_loop_as_hard_failure(self):
        degenerate = "## THESIS\n" + ("strong momentum ahead " * 7)
        res = check_output_quality(degenerate)
        assert res.status == "FAILED"
        assert any(i.code == "REPETITION_LOOP" for i in res.issues)

    def test_catches_symbol_flood_as_hard_failure(self):
        degenerate = "## THESIS\nNormal intro " + ("?" * 30)
        res = check_output_quality(degenerate)
        assert res.status == "FAILED"
        assert any(i.code == "REPETITION_LOOP" for i in res.issues)

    def test_markdown_dividers_do_not_trigger_symbol_flood(self):
        report = "## THESIS\n" + ("-" * 40) + "\nSolid thesis [SOURCE: Yahoo Finance]."
        res = check_output_quality(report)
        assert not res.has_hard_failure

    def test_catches_copy_pasted_horizon_rationales(self):
        decision = {
            "signal": "BULLISH",
            "horizons": {
                "short": {"stance": "BUY", "conviction": 3, "why": "Strong demand and rising margins support upside"},
                "medium": {"stance": "BUY", "conviction": 3, "why": "Strong demand and rising margins support upside"},
                "long": {"stance": "HOLD", "conviction": 2, "why": "Valuation multiple is already near historical peak"},
            },
        }
        res = check_output_quality("Short note [SOURCE: Reuters].", structured_decision=decision)
        assert res.status == "PASSED WITH WARNINGS"
        assert not res.has_hard_failure
        assert any(i.code == "HORIZON_COPY_PASTE" for i in res.issues)

    def test_no_edge_horizons_exempt_from_copy_paste_check(self):
        decision = {
            "signal": "NEUTRAL",
            "horizons": {
                "short": {"stance": "NO_EDGE", "conviction": 1, "why": "Insufficient evidence for this window"},
                "medium": {"stance": "NO_EDGE", "conviction": 1, "why": "Insufficient evidence for this window"},
                "long": {"stance": "NO_EDGE", "conviction": 1, "why": "Insufficient evidence for this window"},
            },
        }
        res = check_output_quality("Short note [SOURCE: Reuters].", structured_decision=decision)
        assert res.status == "PASSED"

    def test_catches_contradictory_invalidation_price_bullish_and_bearish(self):
        bull_bad = check_output_quality(
            "Note [SOURCE: Yahoo Finance].",
            structured_decision={"signal": "BULLISH", "invalidation_price": 220.0},
            entry_price=204.12,
        )
        assert any(i.code == "INVALIDATION_CONTRADICTION" for i in bull_bad.issues)

        bear_bad = check_output_quality(
            "Note [SOURCE: Yahoo Finance].",
            structured_decision={"signal": "BEARISH", "invalidation_price": 180.0},
            entry_price=204.12,
        )
        assert any(i.code == "INVALIDATION_CONTRADICTION" for i in bear_bad.issues)

        bear_good = check_output_quality(
            "Note [SOURCE: Yahoo Finance].",
            structured_decision={"signal": "BEARISH", "invalidation_price": 225.0},
            entry_price=204.12,
        )
        assert not bear_good.issues

    def test_catches_missing_citations_on_substantive_report(self):
        uncited = "## THESIS\n" + ("Detailed equity commentary without any source tags at all. " * 12)
        res = check_output_quality(uncited)
        assert res.status == "PASSED WITH WARNINGS"
        assert any(i.code == "MISSING_CITATIONS" for i in res.issues)

    def test_numeric_catalog_citations_satisfy_citation_gate(self):
        cited = (
            "## THESIS\n"
            + ("HKEX filing confirms VONB grew 21% CER on stable margins [1][2]. " * 10)
        )
        res = check_output_quality(cited)
        assert res.status == "PASSED"
        assert not any(i.code == "MISSING_CITATIONS" for i in res.issues)
