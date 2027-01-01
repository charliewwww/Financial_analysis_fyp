"""Regression tests ensuring list_signal_cards() exposes lightweight LLM spend
telemetry while omitting heavy rich pipeline blobs.
"""

from __future__ import annotations

import pytest

from app.db.repositories import signals as signal_repo


@pytest.mark.asyncio
async def test_list_signal_cards_includes_llm_spend_fields_without_heavy_blobs(db):
    """GET /signals (/spend) relies on list_signal_cards() returning token & model
    accounting while keeping heavy analysis/evidence blobs empty."""
    card_cloud_id = await signal_repo.create_signal_card(
        db,
        ticker="NVDA",
        run_id="run-cloud-1",
        signal="BULLISH",
        conviction=4,
        one_line="CoWoS checks remain constructive.",
        confidence=0.85,
        raw_pipeline_state={
            "analysis_text": "## SIGNAL CARD\nLong detailed prose that must stay off list payloads.",
            "news_summary": "Extensive news digest text.",
            "data_sufficiency": "sufficient",
            "sufficiency_reasoning": "All inputs present.",
            "articles": [{"title": "NVDA supply check", "source": "Reuters"}],
            "prices": [{"ticker": "NVDA", "price": 196.4}],
            "technicals": [{"ticker": "NVDA", "rsi_14": 54.2}],
            "rag_metadata": {"total_results": 4, "citation_grounding_rate": 1.0},
            "confidence_breakdown": {"news_coverage": 2.0},
            "horizons": {"short": {"stance": "BUY", "conviction": 4}},
            "conviction_stated": True,
            "total_llm_prompt_tokens": 7350,
            "total_llm_completion_tokens": 1580,
            "llm_model": "gemini-2.5-flash",
        },
    )
    await signal_repo.create_signal_card(
        db,
        ticker="0700.HK",
        run_id="run-local-2",
        signal="BULLISH",
        conviction=4,
        one_line="Active buybacks anchor valuation floor.",
        confidence=0.82,
        raw_pipeline_state={
            "analysis_text": "Local Ollama valuation memo.",
            "total_llm_prompt_tokens": 5700,
            "total_llm_completion_tokens": 1190,
            "llm_model": "ollama/qwen2.5:14b",
        },
    )
    await signal_repo.create_signal_card(
        db,
        ticker="MSFT",
        run_id="run-legacy-3",
        signal="NEUTRAL",
        conviction=3,
        one_line="Legacy row without token fields.",
        confidence=0.70,
        raw_pipeline_state={
            "analysis_text": "Legacy analysis prose.",
        },
    )

    items, total = await signal_repo.list_signal_cards(db, page=1, page_size=10)
    assert total == 3
    assert len(items) == 3

    by_ticker = {card.ticker: card for card in items}

    nvda = by_ticker["NVDA"]
    assert nvda.llm_prompt_tokens == 7350
    assert nvda.llm_completion_tokens == 1580
    assert nvda.llm_model == "gemini-2.5-flash"
    assert nvda.horizons == {"short": {"stance": "BUY", "conviction": 4}}
    assert nvda.conviction_stated is True
    # Heavy blobs MUST remain omitted on list payloads.
    assert nvda.analysis_text == ""
    assert nvda.news_summary == ""
    assert nvda.data_sufficiency == ""
    assert nvda.article_evidence == []
    assert nvda.price_snapshot == []
    assert nvda.technical_snapshot == []
    assert nvda.rag_metadata == {}
    assert nvda.confidence_breakdown == {}

    tencent = by_ticker["0700.HK"]
    assert tencent.llm_prompt_tokens == 5700
    assert tencent.llm_completion_tokens == 1190
    assert tencent.llm_model == "ollama/qwen2.5:14b"
    assert tencent.analysis_text == ""

    msft = by_ticker["MSFT"]
    assert msft.llm_prompt_tokens == 0
    assert msft.llm_completion_tokens == 0
    assert msft.llm_model == ""
    assert msft.analysis_text == ""

    # Single-card detail fetch still includes BOTH rich blobs and spend accounting.
    detail = await signal_repo.get_signal_card(db, card_cloud_id)
    assert detail is not None
    assert detail.llm_prompt_tokens == 7350
    assert detail.llm_completion_tokens == 1580
    assert detail.llm_model == "gemini-2.5-flash"
    assert "Long detailed prose" in detail.analysis_text
    assert len(detail.article_evidence) == 1
    assert len(detail.price_snapshot) == 1
