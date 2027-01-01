"""Unit tests for app.pipeline.signal_extractor — pure functions, no DB."""

from __future__ import annotations

from types import SimpleNamespace

import pytest

from app.pipeline.signal_extractor import (
    SignalCardDraft,
    build_enriched_sources,
    build_numerical_claims,
    build_raw_pipeline_state,
    build_sources,
    extract_catalyst,
    extract_conviction,
    extract_one_line,
    extract_risk,
    extract_signal,
    extract_supply_chain_impact,
    from_pipeline_state,
    is_failed_validation_status,
    normalize_validation_status,
)


# ── extract_signal ─────────────────────────────────────────────────


def test_extract_signal_under_signal_heading() -> None:
    text = "## Signal\nBULLISH on NVDA into Q1 print.\n## Other"
    assert extract_signal(text) == "BULLISH"


def test_extract_signal_under_thesis_heading() -> None:
    text = "## Thesis\nThe setup looks BEARISH given the macro backdrop.\n"
    assert extract_signal(text) == "BEARISH"


def test_extract_signal_case_insensitive() -> None:
    assert extract_signal("Conclusion: bullish") == "BULLISH"


def test_extract_signal_default_neutral() -> None:
    assert extract_signal("nothing actionable here") == "NEUTRAL"


# ── extract_conviction ─────────────────────────────────────────────


@pytest.mark.parametrize(
    "text,expected",
    [
        ("conviction: 4/5", 4),
        ("Conviction = 2", 2),
        ("our conviction 5", 5),
        ("conviction: 9", 5),  # clamped to 5
        ("conviction: 0", 1),  # clamped to 1
        ("no number here", 3),  # default
    ],
)
def test_extract_conviction(text: str, expected: int) -> None:
    assert extract_conviction(text) == expected


# ── extract_one_line ───────────────────────────────────────────────


def test_extract_one_line_under_thesis() -> None:
    text = "## Thesis\nNVDA is the cheapest hyperscaler proxy.\nMore detail follows…"
    assert extract_one_line(text).startswith("NVDA is the cheapest")


def test_extract_one_line_truncated_to_280() -> None:
    long = "a" * 400
    text = f"## Signal\n{long}\n"
    assert len(extract_one_line(text)) == 280


def test_extract_one_line_falls_back_to_first_non_heading() -> None:
    text = "# Header\nFirst real sentence."
    assert extract_one_line(text) == "First real sentence."


def test_extract_one_line_skips_metadata_lines() -> None:
    text = "## Signal\n**Date:** May 6, 2026\n**Analyst:** Risk Analyst\nNVDA demand risk is now mixed."
    assert extract_one_line(text) == "NVDA demand risk is now mixed."


def test_extract_one_line_prefers_signal_card_contract() -> None:
    text = "## SIGNAL CARD\nSignal: BULLISH\nOne-line thesis: NVDA demand is supported by sourced AI orders.\n## THESIS\nFallback."
    assert extract_one_line(text) == "NVDA demand is supported by sourced AI orders."


def test_extract_one_line_skips_markdown_ticker_and_signal_stubs() -> None:
    text = (
        "## Signal Card\n"
        "**Ticker:** NVDA\n"
        "Ticker:** NVDA\n"
        "**Signal:** BULLISH\n"
        "Symbol: 0700.HK\n"
        "__Conviction:__ 4/5\n"
        "*Price:* $196.40\n"
        "Blackwell rack deliveries accelerate hyperscaler demand into Q2."
    )
    assert extract_one_line(text) == "Blackwell rack deliveries accelerate hyperscaler demand into Q2."


def test_extract_one_line_skips_extended_metadata_headers_and_preserves_prose() -> None:
    header_heavy = (
        "**Company:** NVIDIA Corp.\n"
        "**Stock:** NVDA\n"
        "**Horizon:** 3-6 months\n"
        "**Verdict:** BULLISH\n"
        "**Rating:** Outperform\n"
        "**Posture:** Long\n"
        "**Confidence:** 8/10\n"
        "**Market:** US\n"
        "**Exchange:** NASDAQ\n"
        "**Currency:** USD\n"
        "Margins expanding on Blackwell ramp across Tier-1 cloud buyers."
    )
    assert extract_one_line(header_heavy) == "Margins expanding on Blackwell ramp across Tier-1 cloud buyers."

    for sentence in (
        "Price action remains trapped below the 50-day SMA with oversold RSI.",
        "Market share gains in AI accelerators remain durable through FY27.",
        "Stock-based compensation declined 14% YoY on disciplined hiring.",
        "Signal strength improved across institutional options flow.",
    ):
        assert extract_one_line(f"## Thesis\n{sentence}\n") == sentence


def test_extract_one_line_skips_bare_ticker_or_stance_lines() -> None:
    text = (
        "## Signal\n"
        "NVDA\n"
        "BULLISH\n"
        "0700.HK\n"
        "TSMC CoWoS checks confirm sustained hyperscaler order visibility."
    )
    assert extract_one_line(text) == "TSMC CoWoS checks confirm sustained hyperscaler order visibility."
    assert extract_signal("## Signal Card\n**Signal:** BULLISH\n**Ticker:** NVDA\n") == "BULLISH"


def test_from_pipeline_state_skips_broken_markdown_ticker_stub_end_to_end() -> None:
    state = SimpleNamespace(
        analysis_text=(
            "## SIGNAL CARD\n"
            "**Ticker:** NVDA\n"
            "Ticker:** NVDA\n"
            "**Signal:** BULLISH\n"
            "**Conviction:** 4/5\n"
            "Blackwell rack ramp drives 42% YoY data center revenue growth.\n"
            "Key catalyst: Hyperscaler capex revisions rose 18% YoY.\n"
            "Invalidation risk: Export curbs widen to mid-tier accelerators.\n"
        ),
        confidence_score=8,
        validation_status="PASSED",
        articles=[SimpleNamespace(link="https://sec.gov/nvda-10q", title="NVDA 10-Q")],
        validation_issues=[],
    )
    draft = from_pipeline_state(
        state=state,
        run_id="r-197a",
        ticker="NVDA",
        user_email="dev@local",
        agent_id=1,
    )
    assert draft.one_line == "Blackwell rack ramp drives 42% YoY data center revenue growth."
    assert "**" not in draft.one_line
    assert not draft.one_line.lower().startswith("ticker:")
    assert draft.signal == "BULLISH"
    assert draft.conviction == 4


# ── catalyst & risk ────────────────────────────────────────────────


def test_extract_catalyst_section() -> None:
    text = "## Key Catalyst\nQ1 earnings on Feb 26.\n## Next"
    assert extract_catalyst(text) == "Q1 earnings on Feb 26."


def test_extract_catalyst_inline_label() -> None:
    text = "- **Primary Catalyst:** Blackwell demand is accelerating into the next earnings print."
    assert extract_catalyst(text).startswith("Blackwell demand")


def test_extract_risk_section() -> None:
    text = "## Risk Assessment\nGuidance miss risk.\n## Other"
    assert extract_risk(text) == "Guidance miss risk."


def test_extract_risk_inline_label() -> None:
    text = "Invalidation risk: Export controls could pressure China revenue."
    assert extract_risk(text).startswith("Export controls")


def test_extract_catalyst_missing() -> None:
    assert extract_catalyst("nothing") == ""


def test_extract_supply_chain_impact_from_signal_card_contract() -> None:
    text = "## SIGNAL CARD\nSupply-chain ripple: TSM ▲ advanced packaging demand; SMCI ▼ rack margin pressure"
    assert extract_supply_chain_impact(text, ticker="NVDA") == [
        {"ticker": "TSM", "direction": "▲", "reason": "advanced packaging demand"},
        {"ticker": "SMCI", "direction": "▼", "reason": "rack margin pressure"},
    ]


def test_extract_supply_chain_impact_strips_non_ticker_acronyms_and_keeps_real_tickers() -> None:
    text = (
        "## SIGNAL CARD\n"
        "Supply-chain ripple: NY ◆ grid permits; AI ◆ capex cycle; GPU ◆ tight allocation; "
        "SEC ◆ filing review; USD ◆ FX drag; TSM ▲ CoWoS ramp; NVDA ◆ rack supply; "
        "MU ▲ HBM3E demand; 0700.HK ▲ WeChat AI ads"
    )
    impacts = extract_supply_chain_impact(text, ticker="MSFT")
    tickers = [item["ticker"] for item in impacts]
    assert tickers == ["TSM", "NVDA", "MU", "0700.HK"]
    for noisy in ("NY", "AI", "GPU", "SEC", "USD", "HK"):
        assert noisy not in tickers
    assert impacts[0] == {
        "ticker": "TSM",
        "direction": "▲",
        "reason": "CoWoS ramp",
    }
    assert impacts[3] == {
        "ticker": "0700.HK",
        "direction": "▲",
        "reason": "WeChat AI ads",
    }


def test_extract_supply_chain_impact_skips_leading_acronyms_and_drops_pure_noise() -> None:
    mixed = (
        "## SIGNAL CARD\n"
        "Supply-chain ripple: US AI cloud spend lifts NVDA ▲ orders; "
        "NYSE: BA ▼ delivery delays; NY ◆ power limits; FED ◆ rates"
    )
    impacts = extract_supply_chain_impact(mixed, ticker="MSFT")
    assert [item["ticker"] for item in impacts] == ["NVDA", "BA"]
    assert impacts[0]["direction"] == "▲"
    assert impacts[1]["direction"] == "▼"

    noise_only = "## SIGNAL CARD\nSupply-chain ripple: NY ◆ power; AI ◆ demand; GPU ◆ supply; SEC ◆ rule; USD ◆ FX"
    assert extract_supply_chain_impact(noise_only, ticker="MSFT") == []


# ── sources & numerical_claims ─────────────────────────────────────


def test_build_sources_extracts_domain() -> None:
    arts = [
        SimpleNamespace(link="https://www.bloomberg.com/news/x", title="A"),
        SimpleNamespace(link="https://reuters.com/y", title="B"),
    ]
    out = build_sources(arts)
    assert out[0]["domain"] == "bloomberg.com"
    assert out[1]["title"] == "B"


def test_build_sources_uses_google_news_publisher_domain() -> None:
    arts = [
        SimpleNamespace(
            link="https://news.google.com/rss/articles/x",
            title="Nvidia demand rises",
            source="CNBC",
            publisher_url="https://www.cnbc.com",
        )
    ]
    out = build_sources(arts)
    assert out[0]["domain"] == "cnbc.com"


def test_build_sources_caps_at_10() -> None:
    arts = [SimpleNamespace(link=f"https://x.com/{i}", title=str(i)) for i in range(20)]
    assert len(build_sources(arts)) == 10


def test_build_numerical_claims_filters_dicts() -> None:
    state = SimpleNamespace(
        validation_issues=[
            {"claim": "rev +20%", "verified": True, "source": "10-Q"},
            "not a dict, ignored",  # type: ignore[list-item]
        ]
    )
    out = build_numerical_claims(state)
    assert len(out) == 1
    assert out[0]["verified"] is True


def test_build_numerical_claims_empty() -> None:
    assert build_numerical_claims(SimpleNamespace(validation_issues=None)) == []


# ── validation status helpers ─────────────────────────────────────


@pytest.mark.parametrize(
    "status,expected",
    [
        ("FAILED", True),
        ("validation failed after retry", True),
        ("PASSED", False),
        ("PASSED WITH WARNINGS", False),
        (None, False),
    ],
)
def test_is_failed_validation_status(status: str | None, expected: bool) -> None:
    assert is_failed_validation_status(status) is expected


def test_normalize_validation_status_handles_none() -> None:
    assert normalize_validation_status(None) == ""


# ── from_pipeline_state — end-to-end ───────────────────────────────


def test_from_pipeline_state_full() -> None:
    state = SimpleNamespace(
        analysis_text=(
            "## SIGNAL CARD\n"
            "Signal: BULLISH\n"
            "One-line thesis: The data centre cycle is intact.\n"
            "Key catalyst: Q1 print Feb 26.\n"
            "Invalidation risk: China export curbs.\n"
            "Supply-chain ripple: TSM ▲ packaging capacity demand\n"
            "Conviction: 4/5\n"
            "## Thesis\nThe data centre cycle is intact.\n"
        ),
        confidence_score=8,
        validation_status="PASS",
        articles=[SimpleNamespace(link="https://x.com/a", title="t")],
        validation_issues=[],
        sector_id="ai_semiconductors",
        sector_name="AI & Semiconductors",
    )
    draft = from_pipeline_state(
        state=state,
        run_id="r-1",
        ticker="NVDA",
        user_email="dev@local",
        agent_id=1,
    )
    assert isinstance(draft, SignalCardDraft)
    assert draft.signal == "BULLISH"
    assert draft.conviction == 4
    assert draft.key_catalyst.startswith("Q1 print")
    assert draft.key_risk.startswith("China export")
    assert draft.supply_chain_impact == [
        {"ticker": "TSM", "direction": "▲", "reason": "packaging capacity demand"}
    ]
    assert draft.confidence == pytest.approx(0.8)
    assert draft.agent_id == 1
    assert draft.validation_score == "PASS"
    assert draft.sources[0]["domain"] == "x.com"
    assert draft.sector_context["sector_id"] == "ai_semiconductors"


# ── build_raw_pipeline_state — token accounting ────────────────────


def test_build_raw_pipeline_state_captures_token_usage() -> None:
    state = SimpleNamespace(
        analysis_text="Signal: BULLISH",
        total_llm_prompt_tokens=15423,
        total_llm_completion_tokens=5707,
        model_override="",
        node_executions=[
            {"node_name": "fetch", "llm_model": None},
            {"node_name": "summarize", "llm_model": "deepseek-v4-flash"},
            {"node_name": "analyze", "llm_model": "deepseek-v4-pro"},
        ],
    )
    raw = build_raw_pipeline_state(state)
    assert raw["total_llm_prompt_tokens"] == 15423
    assert raw["total_llm_completion_tokens"] == 5707
    # The analyze node's model wins (it does the bulk of the work).
    assert raw["llm_model"] == "deepseek-v4-pro"


def test_build_raw_pipeline_state_defaults_when_no_tokens() -> None:
    state = SimpleNamespace(analysis_text="x")
    raw = build_raw_pipeline_state(state)
    assert raw["total_llm_prompt_tokens"] == 0
    assert raw["total_llm_completion_tokens"] == 0
    assert raw["llm_model"] == ""


def test_from_pipeline_state_handles_missing_fields() -> None:
    state = SimpleNamespace(
        analysis_text="",
        confidence_score=None,
        validation_status=None,
        articles=None,
        validation_issues=None,
    )
    draft = from_pipeline_state(
        state=state, run_id="r-2", ticker="AMD", user_email=None
    )
    assert draft.signal == "NEUTRAL"
    assert draft.conviction == 3
    assert draft.confidence == 0.0
    assert draft.sources == []
    assert draft.validation_score == ""


def test_from_pipeline_state_caps_confidence_when_evidence_missing() -> None:
    state = SimpleNamespace(
        analysis_text="## Signal\n**Date:** May 6, 2026\nBULLISH on NVDA.\nConviction: 5/5",
        confidence_score=9,
        validation_status="PASSED",
        articles=[SimpleNamespace(link="https://x.com/a", title="t")],
        validation_issues=[],
    )
    draft = from_pipeline_state(
        state=state, run_id="r-3", ticker="NVDA", user_email="dev@local"
    )
    assert draft.one_line == "BULLISH on NVDA."
    assert draft.key_catalyst == ""
    assert draft.key_risk == ""
    assert draft.confidence == pytest.approx(0.65)


def test_from_pipeline_state_caps_confidence_at_40_when_sources_missing() -> None:
    state = SimpleNamespace(
        analysis_text=(
            "## Signal\nBULLISH on NVDA.\n"
            "Primary Catalyst: Blackwell demand.\n"
            "Invalidation risk: Export controls.\n"
        ),
        confidence_score=9,
        validation_status="PASSED",
        articles=[],
        validation_issues=[],
    )
    draft = from_pipeline_state(
        state=state, run_id="r-4", ticker="NVDA", user_email="dev@local"
    )
    assert draft.confidence == pytest.approx(0.4)


# ── conviction_was_stated ──────────────────────────────────────────


@pytest.mark.parametrize(
    "text,expected",
    [
        ("Conviction: 4/5", True),
        ("our conviction 5", True),
        ("no number here", False),
        ("", False),
    ],
)
def test_conviction_was_stated(text: str, expected: bool) -> None:
    from app.pipeline.signal_extractor import conviction_was_stated

    assert conviction_was_stated(text) is expected


def test_from_pipeline_state_marks_conviction_not_stated() -> None:
    """When the model omits conviction, the draft flags it as unstated."""
    state = SimpleNamespace(
        analysis_text="## Signal\nBULLISH on NVDA. Strong demand.",
        confidence_score=8,
        validation_status="PASSED",
        articles=[SimpleNamespace(link="https://x.com/a", title="t")],
        validation_issues=[],
    )
    draft = from_pipeline_state(
        state=state, run_id="r-5", ticker="NVDA", user_email="dev@local"
    )
    assert draft.conviction == 3  # default fallback persisted for the NOT NULL column
    assert draft.raw_pipeline_state["conviction_stated"] is False


# ── classify_signal_type ───────────────────────────────────────────


def test_classify_signal_type_fundamental_from_filings() -> None:
    from app.pipeline.signal_extractor import classify_signal_type

    out = classify_signal_type(
        analysis_text="Q1 earnings beat with revenue and margin expansion.",
        key_catalyst="Earnings beat; raised guidance",
        one_line="Fundamentals are improving",
        filings=[{"form": "10-Q"}],
        articles=[],
        technicals=[],
        anomaly_alerts=[],
    )
    assert out == "FUNDAMENTAL_SHIFT"


def test_classify_signal_type_technical_only() -> None:
    from app.pipeline.signal_extractor import classify_signal_type

    out = classify_signal_type(
        analysis_text="RSI is oversold and MACD just crossed; watch the support level.",
        key_catalyst="Oversold RSI bounce off support level",
        one_line="Technical breakout setup",
        filings=[],
        articles=[],
        technicals=[{"rsi_14": 22, "macd_bullish": True}],
        anomaly_alerts=[],
    )
    assert out == "TECHNICAL_ONLY"


def test_classify_signal_type_media_narrative() -> None:
    from app.pipeline.signal_extractor import classify_signal_type

    out = classify_signal_type(
        analysis_text="Reportedly social-media buzz and an analyst upgrade drove sentiment.",
        key_catalyst="Analyst upgrade and price target hike amid social media hype",
        one_line="Narrative-driven move on rumor",
        filings=[],
        articles=[SimpleNamespace(title=str(i)) for i in range(8)],
        technicals=[],
        anomaly_alerts=[],
    )
    assert out == "MEDIA_NARRATIVE"


def test_classify_signal_type_empty_falls_back() -> None:
    from app.pipeline.signal_extractor import classify_signal_type

    # No textual signal, but filings exist → fundamental.
    assert (
        classify_signal_type(
            analysis_text="",
            key_catalyst="",
            one_line="",
            filings=[{"form": "8-K"}],
            articles=[],
            technicals=[],
            anomaly_alerts=[],
        )
        == "FUNDAMENTAL_SHIFT"
    )
    # Nothing at all → technical-only (most conservative, least claim).
    assert (
        classify_signal_type(
            analysis_text="",
            key_catalyst="",
            one_line="",
            filings=[],
            articles=[],
            technicals=[],
            anomaly_alerts=[],
        )
        == "TECHNICAL_ONLY"
    )


# ── Cycle 34 regressions (HKEX source currency, catalyst hedge, numerical_claims) ──


def test_build_enriched_sources_formats_hkd_currency_and_preserves_usd() -> None:
    hk_state = SimpleNamespace(
        prices=[{"ticker": "0700.HK", "price": 341.0, "currency": "HKD"}],
        citation_audit={
            "referenced_sources": [
                {
                    "id": "3",
                    "url": "https://finance.yahoo.com/quote/0700.HK",
                    "title": "Yahoo Finance OHLCV/Technicals (0700.HK)",
                    "domain": "finance.yahoo.com",
                    "summary": "0700.HK: $341.00, 1W -1.8%, RSI(14) 34.8, MACD bullish",
                    "quote": "0700.HK: $341.00, 1W -1.8%, RSI(14) 34.8, MACD bullish",
                    "source_type": "market_data",
                    "verified": True,
                },
                {
                    "id": "1",
                    "url": "https://reuters.com/tech/tencent",
                    "title": "Tencent cloud expansion",
                    "domain": "reuters.com",
                    "summary": "Global AI spend tops $200B this year.",
                    "quote": "Global AI spend tops $200B this year.",
                    "source_type": "web",
                    "verified": True,
                },
            ]
        },
        articles=[],
    )
    hk_sources = build_enriched_sources(hk_state, ticker="0700.HK")
    assert hk_sources[0]["summary"] == "0700.HK: HK$341.00, 1W -1.8%, RSI(14) 34.8, MACD bullish"
    assert hk_sources[0]["quote"] == "0700.HK: HK$341.00, 1W -1.8%, RSI(14) 34.8, MACD bullish"
    # Non-market web article keeps USD intact
    assert hk_sources[1]["summary"] == "Global AI spend tops $200B this year."

    # Idempotent if HK$ is already present
    hk_state.citation_audit["referenced_sources"][0]["summary"] = (
        "0700.HK: HK$341.00, 1W -1.8%, RSI(14) 34.8, MACD bullish"
    )
    assert build_enriched_sources(hk_state, ticker="0700.HK")[0]["summary"] == (
        "0700.HK: HK$341.00, 1W -1.8%, RSI(14) 34.8, MACD bullish"
    )

    # US ticker keeps plain $
    us_state = SimpleNamespace(
        prices=[{"ticker": "NVDA", "price": 196.40, "currency": "USD"}],
        citation_audit={
            "referenced_sources": [
                {
                    "id": "1",
                    "url": "https://finance.yahoo.com/quote/NVDA",
                    "title": "Yahoo Finance OHLCV/Technicals (NVDA)",
                    "domain": "finance.yahoo.com",
                    "summary": "NVDA: $196.40, 1W +2.1%, RSI(14) 58.2, MACD bullish",
                    "quote": "NVDA: $196.40, 1W +2.1%, RSI(14) 58.2, MACD bullish",
                    "source_type": "market_data",
                    "verified": True,
                }
            ]
        },
        articles=[],
    )
    us_sources = build_enriched_sources(us_state, ticker="NVDA")
    assert us_sources[0]["summary"] == "NVDA: $196.40, 1W +2.1%, RSI(14) 58.2, MACD bullish"

    # Multi-ticker market_data summary converts HKEX segment only and leaves US segment in $
    mixed_state = SimpleNamespace(
        prices=[
            {"ticker": "0700.HK", "price": 341.0, "currency": "HKD"},
            {"ticker": "NVDA", "price": 196.40, "currency": "USD"},
        ],
        citation_audit={
            "referenced_sources": [
                {
                    "id": "1",
                    "url": "https://finance.yahoo.com",
                    "title": "Yahoo Finance OHLCV/Technicals (0700.HK, NVDA)",
                    "domain": "finance.yahoo.com",
                    "summary": "0700.HK: $341.00, 1W -1.8%; NVDA: $196.40, 1W +2.1%",
                    "quote": "0700.HK: $341.00, 1W -1.8%; NVDA: $196.40, 1W +2.1%",
                    "source_type": "market_data",
                    "verified": True,
                }
            ]
        },
        articles=[],
    )
    mixed_sources = build_enriched_sources(mixed_state)
    assert mixed_sources[0]["summary"] == "0700.HK: HK$341.00, 1W -1.8%; NVDA: $196.40, 1W +2.1%"


@pytest.mark.parametrize(
    "raw_line,expected",
    [
        (
            "Key catalyst: None verified; recent earnings beat is priced in and lacks immediate technical follow-through.",
            "Recent earnings beat is priced in and lacks immediate technical follow-through.",
        ),
        (
            "Key catalyst: None verified — Q3 buyback acceleration supports downside floor.",
            "Q3 buyback acceleration supports downside floor.",
        ),
        (
            "Key catalyst: None verified: gaming revenue reaccelerated in recent quarter.",
            "Gaming revenue reaccelerated in recent quarter.",
        ),
        (
            "Key catalyst: None verified - domestic ad share gains offset macro drag.",
            "Domestic ad share gains offset macro drag.",
        ),
        (
            "Key catalyst: none verified",
            "none verified",
        ),
        (
            "Key catalyst: None verified; N/A",
            "none verified",
        ),
    ],
)
def test_extract_catalyst_strips_leading_hedge_when_substantive(raw_line: str, expected: str) -> None:
    assert extract_catalyst(f"## SIGNAL CARD\n{raw_line}\n") == expected


def test_from_pipeline_state_card30_hkex_catalyst_currency_and_claims() -> None:
    """End-to-end replay of live 0700.HK Card #30 structure:
    1. Substantive prose Key catalyst survives JSON `"catalyst": "none verified"`.
    2. Yahoo Finance OHLCV/Technicals summary renders HK$341.00.
    3. Single-ticker verified numerical claims populate instead of [].
    """
    state = SimpleNamespace(
        analysis_text=(
            "## SIGNAL CARD\n"
            "Signal: BEARISH\n"
            "Conviction: 3/5\n"
            "One-line thesis: Price action remains trapped below the 50-day SMA with oversold RSI.\n"
            "Key catalyst: None verified; recent earnings beat is priced in and lacks immediate technical follow-through.\n"
            "Invalidation risk: A daily close above HK$345.06 (20-day SMA).\n"
            "Supply-chain ripple: none verified\n\n"
            "## WHAT CHANGED THIS WEEK\n"
            "* Price closed at HK$341.0 (1W: -1.8%), below the 50-day SMA of HK$376.66.\n"
            "* Relative strength against the benchmark (^HSI) weakened to -0.8% for the week.\n"
            "* The RSI at 34.8 signals oversold conditions.\n\n"
            "## DECISION JSON\n"
            "```json\n"
            '{"signal": "BEARISH", "conviction": 3, "catalyst": "none verified", '
            '"risk": "break above 20-day SMA at HK$345.06"}\n'
            "```\n"
        ),
        confidence_score=6,
        validation_status="PASSED WITH WARNINGS",
        validation_issues=[
            "⚠️ Citation grounding: 1/9 citation(s) could not be matched to retrieved sources.",
        ],
        prices=[
            {
                "ticker": "0700.HK",
                "price": 341.0,
                "change_1w_pct": -1.79,
                "currency": "HKD",
            }
        ],
        technicals=[
            {
                "ticker": "0700.HK",
                "current_price": 341.0,
                "sma_20": 345.06,
                "sma_50": 376.66,
                "rsi_14": 34.8,
                "macd_bullish": True,
            }
        ],
        citation_audit={
            "referenced_sources": [
                {
                    "id": "3",
                    "url": "https://finance.yahoo.com/quote/0700.HK",
                    "title": "Yahoo Finance OHLCV/Technicals (0700.HK)",
                    "domain": "finance.yahoo.com",
                    "summary": "0700.HK: $341.00, 1W -1.8%, RSI(14) 34.8, MACD bullish",
                    "quote": "0700.HK: $341.00, 1W -1.8%, RSI(14) 34.8, MACD bullish",
                    "source_type": "market_data",
                    "verified": True,
                }
            ]
        },
        articles=[],
        sector_id="hk_china_tech",
        sector_name="HK & China Tech",
    )

    draft = from_pipeline_state(
        state=state,
        run_id="r-30",
        ticker="0700.HK",
        user_email="dev@local",
        agent_id=1,
    )
    assert draft.key_catalyst == (
        "Recent earnings beat is priced in and lacks immediate technical follow-through."
    )
    assert draft.sources[0]["summary"] == "0700.HK: HK$341.00, 1W -1.8%, RSI(14) 34.8, MACD bullish"
    assert len(draft.numerical_claims) >= 4
    assert all(c["verified"] is True for c in draft.numerical_claims)
    claim_texts = [c["claim"] for c in draft.numerical_claims]
    assert any("HK$341.00" in text for text in claim_texts)
    assert any("HK$376.66" in text for text in claim_texts)
    assert any("HK$345.06" in text for text in claim_texts)
    assert any("34.8" in text for text in claim_texts)


def test_from_pipeline_state_keeps_bare_none_verified_when_no_substance() -> None:
    state = SimpleNamespace(
        analysis_text=(
            "## SIGNAL CARD\n"
            "Signal: NEUTRAL\n"
            "One-line thesis: Range-bound action awaiting earnings.\n"
            "Key catalyst: none verified\n"
            "Invalidation risk: Break below support.\n"
            "```json\n"
            '{"signal": "NEUTRAL", "conviction": 2, "catalyst": "none verified", "risk": "Break below support."}\n'
            "```\n"
        ),
        confidence_score=6,
        validation_status="PASSED",
        articles=[SimpleNamespace(link="https://x.com/a", title="t")],
        validation_issues=[],
    )
    draft = from_pipeline_state(
        state=state, run_id="r-31", ticker="0700.HK", user_email="dev@local"
    )
    assert draft.key_catalyst == "none verified"


def test_build_numerical_claims_records_discrepancy_as_unverified() -> None:
    state = SimpleNamespace(
        analysis_text="Price closed at HK$520.0 today.",
        prices=[{"ticker": "0700.HK", "price": 341.0, "currency": "HKD"}],
        technicals=[],
        validation_issues=["⚠️ 0700.HK: price claimed=520.0 actual=341.0"],
    )
    claims = build_numerical_claims(state)
    assert len(claims) == 1
    assert claims[0]["verified"] is False
    assert "HK$520.00" in claims[0]["claim"]
    assert "HK$341.00" in claims[0]["claim"]


# ── Cycle 36A regressions (Card #32 supply-chain SK Hynix + source markup sanitization) ──


def test_extract_supply_chain_impact_keeps_sk_hynix_intact_and_strips_source_tags() -> None:
    text = (
        "## SIGNAL CARD\n"
        "Supply-chain ripple: SK Hynix ▼ order cuts expected [SOURCE: TIKR]\n"
    )
    impacts = extract_supply_chain_impact(text, ticker="0700.HK")
    assert impacts == [
        {
            "ticker": "SK Hynix",
            "direction": "▼",
            "reason": "order cuts expected",
        }
    ]

    # Also handles markdown bold, em-dash/colon separators, and other multi-word entities
    rich_text = (
        "## SIGNAL CARD\n"
        "Supply-chain ripple: **SK Hynix** — ▼ **order cuts** in HBM [SOURCE: TIKR]; "
        "China Mobile ▲ enterprise AI cloud contracts [SOURCE: SCMP]; "
        "Hong Kong ▼ southbound tech outflows [SOURCE: HKEX]\n"
    )
    rich_impacts = extract_supply_chain_impact(rich_text, ticker="0700.HK")
    assert rich_impacts == [
        {"ticker": "SK Hynix", "direction": "▼", "reason": "order cuts in HBM"},
        {"ticker": "China Mobile", "direction": "▲", "reason": "enterprise AI cloud contracts"},
        {"ticker": "Hong Kong", "direction": "▼", "reason": "southbound tech outflows"},
    ]
    for item in rich_impacts:
        assert "[SOURCE:" not in item["reason"]
        assert "**" not in item["reason"]
        assert "▼" not in item["reason"]
        assert "▲" not in item["reason"]

    # Real ticker at start still takes priority over trailing geographic phrase
    hk_text = "## SIGNAL CARD\nSupply-chain ripple: 0700.HK ▲ WeChat AI ads in Hong Kong [SOURCE: Reuters]\n"
    assert extract_supply_chain_impact(hk_text, ticker="NVDA") == [
        {"ticker": "0700.HK", "direction": "▲", "reason": "WeChat AI ads in Hong Kong"}
    ]


def test_build_enriched_sources_strips_markdown_and_source_tags_from_excerpts() -> None:
    state = SimpleNamespace(
        prices=[{"ticker": "0700.HK", "price": 341.0, "currency": "HKD"}],
        citation_audit={
            "referenced_sources": [
                {
                    "id": "1",
                    "url": "https://www.wenweipo.com/a/202606/12/tencent.html",
                    "title": "Tencent debuts Super AI Office",
                    "domain": "wenweipo.com",
                    "summary": "**Product Launch:** Super AI Office rolls out to enterprise teams [SOURCE: 香港文匯報].",
                    "quote": "* **Product Launch:** Super AI Office rolls out to __enterprise__ teams [SOURCE: 香港文匯報] .",
                    "source_type": "web_news",
                    "verified": True,
                }
            ]
        },
        articles=[
            SimpleNamespace(
                link="https://www.tikr.com/news/tencent-hynix",
                title="Memory channel check",
                source="TIKR",
                condensed_summary="**Channel Check:** Order pacing softened in Q2 [SOURCE: TIKR].",
            )
        ],
    )
    sources = build_enriched_sources(state, ticker="0700.HK")
    assert len(sources) == 2
    assert sources[0]["summary"] == "Product Launch: Super AI Office rolls out to enterprise teams."
    assert sources[0]["quote"] == "Product Launch: Super AI Office rolls out to enterprise teams."
    assert sources[1]["summary"] == "Channel Check: Order pacing softened in Q2."
    for src in sources:
        for field in (src.get("summary") or "", src.get("quote") or ""):
            assert "[SOURCE:" not in field
            assert "**" not in field
            assert "__" not in field


