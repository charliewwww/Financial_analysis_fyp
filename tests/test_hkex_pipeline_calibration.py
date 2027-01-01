"""Calibration tests for HKEX-aware reflection, scoring, and reasoning_scores normalization."""

from __future__ import annotations

from unittest.mock import patch

import pytest

from models.state import Article, PipelineState
from workflows.nodes import (
    _normalize_reasoning_scores,
    _parse_reasoning_scores,
    reflect_node,
    score_node,
    validate_node,
)


def _hkex_state(
    tickers: list[str] | None = None,
    prices: list[dict] | None = None,
    technicals: list[dict] | None = None,
    filings: list[dict] | None = None,
    articles: list[Article] | None = None,
) -> PipelineState:
    tickers = tickers if tickers is not None else ["0700.HK"]
    state = PipelineState.from_sector(
        "hkex_tech",
        {
            "name": "Hong Kong Tech",
            "description": "HKEX-listed internet leaders",
            "tickers": tickers,
            "keywords": ["tencent", "hkex", "gaming"],
            "supply_chain_map": {},
        },
    )
    state.prices = prices if prices is not None else [
        {
            "ticker": "0700.HK",
            "price": 420.5,
            "pe_ratio": 18.4,
            "forward_pe": 15.2,
            "revenue_ttm": 6.4e11,
            "eps_ttm": 22.8,
            "profit_margin": 0.27,
            "currency": "HKD",
        }
    ]
    state.technicals = technicals if technicals is not None else [
        {"ticker": "0700.HK", "rsi_14": 54.0, "sma_20": 412.0}
    ]
    state.filings = filings if filings is not None else []
    state.articles = articles if articles is not None else [
        Article(
            title="Tencent cloud revenue grows",
            source="Reuters",
            link="https://example.com/1",
            published="2026-04-01",
            raw_summary="Tencent reported cloud growth.",
        )
    ]
    state.news_summary = "Tencent posted solid gaming and cloud momentum."
    state.macro_data = {"_meta": {"api_status": "ok", "indicators_fetched": 6}}
    state.validation_status = "PASSED"
    return state


class TestHkexReflectNode:
    """Verify reflect_node adapts rubric and inventory for HKEX-only (.HK) runs."""

    @patch("workflows.nodes.call_llm_fast")
    def test_hkex_only_reflect_uses_hkex_fundamentals_and_no_sec_zero_penalty(self, mock_llm):
        mock_llm.return_value = (
            "VERDICT: SUFFICIENT\n"
            "GAPS: None\n"
            "REASONING: Core HKEX market, technical, and fundamental telemetry are present."
        )
        state = _hkex_state()
        result = reflect_node(state)

        assert result.data_sufficiency == "sufficient"
        mock_llm.assert_called_once()
        kwargs = mock_llm.call_args.kwargs
        user_prompt = kwargs["prompt"]
        system_prompt = kwargs["system_prompt"]

        # Rubric item 4 must explain HKEX (.HK) equities do not file US SEC forms
        assert "4. SEC FILINGS: Any recent filings for context?" not in system_prompt
        assert (
            "4. FUNDAMENTALS & FILINGS: Note that HKEX-listed equities (.HK) do not file "
            "US SEC 10-K/10-Q forms; judge fundamental depth using Yahoo Finance "
            "financials/earnings telemetry and HKEX news coverage rather than penalizing "
            "for 0 SEC filings."
        ) in system_prompt

        # Data inventory must show HKEX fundamentals telemetry and US SEC N/A, not "- SEC filings: 0"
        assert (
            "- HKEX fundamentals telemetry: 1/1 tickers (US SEC EDGAR N/A for .HK equities)"
        ) in user_prompt
        assert "- SEC filings: 0" not in user_prompt

    @patch("workflows.nodes.call_llm_fast")
    def test_hkex_multi_ticker_reflect_counts_verified_fundamentals_accurately(self, mock_llm):
        mock_llm.return_value = (
            "VERDICT: SUFFICIENT\nGAPS: Partial fundamentals\nREASONING: Acceptable."
        )
        state = _hkex_state(
            tickers=["0700.HK", "9988.HK", "1299.HK", "0005.HK"],
            prices=[
                {"ticker": "0700.HK", "price": 420.5, "pe_ratio": 18.4, "profit_margin": 0.27},
                {"ticker": "9988.HK", "price": 108.2, "eps_ttm": 7.5},
                {"ticker": "1299.HK", "price": 62.0, "pe_ratio": None, "revenue_ttm": None},
                {"ticker": "0005.HK", "error": "timeout", "pe_ratio": 9.1},
            ],
            technicals=[
                {"ticker": "0700.HK", "rsi_14": 54.0},
                {"ticker": "9988.HK", "rsi_14": 48.0},
            ],
        )
        reflect_node(state)

        user_prompt = mock_llm.call_args.kwargs["prompt"]
        assert (
            "- HKEX fundamentals telemetry: 2/4 tickers (US SEC EDGAR N/A for .HK equities)"
        ) in user_prompt
        assert "- SEC filings: 0" not in user_prompt

    @patch("workflows.nodes.call_llm_fast")
    def test_hkex_reflect_still_shows_valid_filings_count_when_present(self, mock_llm):
        mock_llm.return_value = "VERDICT: SUFFICIENT\nGAPS: None\nREASONING: Complete."
        state = _hkex_state(
            filings=[
                {"ticker": "0700.HK", "type": "HKEX-RESULTS", "text_total_chars": 3200},
                {"ticker": "0700.HK", "type": "HKEX-ANNOUNCEMENT", "text_total_chars": 1500},
            ]
        )
        reflect_node(state)

        user_prompt = mock_llm.call_args.kwargs["prompt"]
        assert (
            "- HKEX fundamentals telemetry: 1/1 tickers (US SEC EDGAR N/A for .HK equities)"
        ) in user_prompt
        assert "- HKEX filing snippets: 2" in user_prompt

    @patch("workflows.nodes.call_llm_fast")
    def test_us_and_mixed_baskets_preserve_sec_filings_rubric_and_inventory(self, mock_llm):
        mock_llm.return_value = "VERDICT: SUFFICIENT\nGAPS: None\nREASONING: Ok."
        for tickers in (["NVDA", "AMD"], ["NVDA", "0700.HK"]):
            mock_llm.reset_mock()
            state = _hkex_state(
                tickers=tickers,
                prices=[{"ticker": tickers[0], "price": 135.0, "pe_ratio": 45.0}],
                technicals=[{"ticker": tickers[0], "rsi_14": 60.0}],
                filings=[],
            )
            reflect_node(state)
            kwargs = mock_llm.call_args.kwargs
            assert "4. SEC FILINGS: Any recent filings for context?" in kwargs["system_prompt"]
            assert "- SEC filings: 0" in kwargs["prompt"]
            assert "HKEX fundamentals telemetry" not in kwargs["prompt"]


class TestHkexConfidenceScoring:
    """Verify HKEX-fair breakdown['filings'] scoring without altering US/mixed scoring."""

    def test_hkex_only_full_fundamentals_awards_0_5(self):
        state = _hkex_state(
            tickers=["0700.HK"],
            prices=[
                {
                    "ticker": "0700.HK",
                    "price": 420.5,
                    "revenue_ttm": 6.4e11,
                    "eps_ttm": 22.8,
                }
            ],
            filings=[],
        )
        result = score_node(state)
        assert result.confidence_breakdown["filings"] == pytest.approx(0.5)

    def test_hkex_only_multi_ticker_full_fundamentals_using_margin_fields_awards_0_5(self):
        state = _hkex_state(
            tickers=["0700.HK", "9988.HK"],
            prices=[
                {"ticker": "0700.HK", "price": 420.5, "gross_margin": 0.53, "operating_margin": 0.31},
                {"ticker": "9988.HK", "price": 108.4, "pe_ratio": 14.2, "forward_pe": 11.8},
            ],
            filings=[],
        )
        result = score_node(state)
        assert result.confidence_breakdown["filings"] == pytest.approx(0.5)

    def test_hkex_only_partial_fundamentals_awards_0_25(self):
        # 1 of 2 tickers covered (>= half) -> 0.25
        state_half = _hkex_state(
            tickers=["0700.HK", "9988.HK"],
            prices=[
                {"ticker": "0700.HK", "price": 420.5, "pe_ratio": 18.4, "profit_margin": 0.27},
                {"ticker": "9988.HK", "price": 108.4, "pe_ratio": 14.2},  # only 1 field
            ],
            filings=[],
        )
        assert score_node(state_half).confidence_breakdown["filings"] == pytest.approx(0.25)

        # 2 of 3 tickers covered (>= half) -> 0.25
        state_two_thirds = _hkex_state(
            tickers=["0700.HK", "9988.HK", "1299.HK"],
            prices=[
                {"ticker": "0700.HK", "price": 420.5, "revenue_ttm": 6.4e11, "eps_ttm": 22.8},
                {"ticker": "9988.HK", "price": 108.4, "pe_ratio": 14.2, "forward_pe": 11.8},
                {"ticker": "1299.HK", "price": 62.0},
            ],
            filings=[],
        )
        assert score_node(state_two_thirds).confidence_breakdown["filings"] == pytest.approx(0.25)

    def test_hkex_only_absent_or_below_threshold_fundamentals_awards_0_0(self):
        # 0 fundamentals
        state_none = _hkex_state(
            tickers=["0700.HK"],
            prices=[{"ticker": "0700.HK", "price": 420.5}],
            filings=[],
        )
        assert score_node(state_none).confidence_breakdown["filings"] == pytest.approx(0.0)

        # Only 1 verified fundamental (NaN and None ignored)
        state_one_field = _hkex_state(
            tickers=["0700.HK"],
            prices=[
                {
                    "ticker": "0700.HK",
                    "price": 420.5,
                    "pe_ratio": 18.4,
                    "forward_pe": None,
                    "profit_margin": float("nan"),
                }
            ],
            filings=[],
        )
        assert score_node(state_one_field).confidence_breakdown["filings"] == pytest.approx(0.0)

        # Less than half (1 of 3)
        state_one_third = _hkex_state(
            tickers=["0700.HK", "9988.HK", "1299.HK"],
            prices=[
                {"ticker": "0700.HK", "price": 420.5, "pe_ratio": 18.4, "profit_margin": 0.27},
                {"ticker": "9988.HK", "price": 108.4},
                {"ticker": "1299.HK", "price": 62.0, "error": "timeout", "pe_ratio": 12.0, "eps_ttm": 5.0},
            ],
            filings=[],
        )
        assert score_node(state_one_third).confidence_breakdown["filings"] == pytest.approx(0.0)

    def test_us_only_zero_sec_filings_still_awards_0_0_unchanged(self):
        state = _hkex_state(
            tickers=["NVDA"],
            prices=[
                {
                    "ticker": "NVDA",
                    "price": 135.0,
                    "pe_ratio": 45.0,
                    "forward_pe": 32.0,
                    "revenue_ttm": 1.3e11,
                    "eps_ttm": 2.95,
                    "profit_margin": 0.55,
                    "gross_margin": 0.74,
                    "operating_margin": 0.62,
                }
            ],
            technicals=[{"ticker": "NVDA", "rsi_14": 60.0}],
            filings=[],
        )
        assert score_node(state).confidence_breakdown["filings"] == pytest.approx(0.0)

    def test_mixed_us_hk_zero_sec_filings_still_awards_0_0_unchanged(self):
        state = _hkex_state(
            tickers=["NVDA", "0700.HK"],
            prices=[
                {"ticker": "NVDA", "price": 135.0, "pe_ratio": 45.0, "profit_margin": 0.55},
                {"ticker": "0700.HK", "price": 420.5, "pe_ratio": 18.4, "profit_margin": 0.27},
            ],
            filings=[],
        )
        assert score_node(state).confidence_breakdown["filings"] == pytest.approx(0.0)

    def test_hkex_with_valid_filings_awards_0_5(self):
        state = _hkex_state(
            tickers=["0700.HK"],
            prices=[{"ticker": "0700.HK", "price": 420.5}],
            filings=[{"ticker": "0700.HK", "type": "HKEX-RESULTS"}],
        )
        assert score_node(state).confidence_breakdown["filings"] == pytest.approx(0.5)


class TestReasoningScoresNormalization:
    """Verify hyphenated prediction-evidence_alignment normalizes cleanly to snake_case."""

    @patch("workflows.nodes.call_llm")
    def test_validate_node_normalizes_prediction_evidence_alignment_key(self, mock_llm):
        mock_llm.return_value = (
            "## DIMENSION SCORES\n"
            "- Logical Consistency: 4\n"
            "- Citation Completeness: 3\n"
            "- Supply Chain Depth: 4\n"
            "- Prediction-Evidence Alignment: 2\n\n"
            "## OVERALL STATUS\n"
            "PASSED WITH WARNINGS\n"
        )
        state = _hkex_state()
        state.analysis_text = "0700.HK trades at HK$420.5 [SOURCE: Yahoo Finance OHLCV/Technicals]."

        result = validate_node(state)

        assert result.reasoning_scores == {
            "logical_consistency": 4,
            "citation_completeness": 3,
            "supply_chain_depth": 4,
            "prediction_evidence_alignment": 2,
        }
        assert "prediction-evidence_alignment" not in result.reasoning_scores

    @pytest.mark.parametrize(
        "line,expected",
        [
            ("- prediction-evidence_alignment: 2", 2),
            ("- prediction-evidence alignment: 3", 3),
            ("- **Prediction-Evidence Alignment:** 4/5", 4),
            ("- **Prediction-Evidence Alignment**: **5**/5", 5),
            ("- Prediction.Evidence Alignment = 3", 3),
            ("- Prediction–Evidence Alignment: 4", 4),
        ],
    )
    def test_parse_reasoning_scores_handles_hyphen_and_markdown_variants(self, line: str, expected: int):
        parsed = _parse_reasoning_scores(line)
        assert parsed == {"prediction_evidence_alignment": expected}
        assert "prediction-evidence_alignment" not in parsed

    def test_parse_reasoning_scores_ignores_template_range_placeholder(self):
        parsed = _parse_reasoning_scores("- Prediction-Evidence Alignment: [1-5]")
        assert parsed == {}

    def test_normalize_and_score_node_clean_legacy_hyphenated_key(self):
        normalized = _normalize_reasoning_scores(
            {"logical_consistency": 4, "prediction-evidence_alignment": 2}
        )
        assert normalized == {
            "logical_consistency": 4,
            "prediction_evidence_alignment": 2,
        }

        state = _hkex_state()
        state.validation_status = "PASSED"
        state.reasoning_scores = {"logical_consistency": 4, "prediction-evidence_alignment": 2}
        result = score_node(state)

        assert result.reasoning_scores == {
            "logical_consistency": 4,
            "prediction_evidence_alignment": 2,
        }
        assert "prediction-evidence_alignment" not in result.reasoning_scores
        # avg = (4 + 2) / 2 = 3.0 -> (3.0 - 1) / 4 * 2 = 1.0
        assert result.confidence_breakdown["validation"] == pytest.approx(1.0)
