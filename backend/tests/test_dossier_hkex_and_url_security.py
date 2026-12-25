"""Cycle 247 Track 247B — HKEX ticker canonicalization, citation URL XSS hardening,
blank-ticker DB guard, and zero-DeepSeek enforcement for app.services.dossier_service
(exact count: 5 pytest tests).
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any
from unittest.mock import patch

import pytest
import pytest_asyncio
from sqlalchemy import insert, text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.repositories import agents as agent_repo
from app.db.repositories import chief_verdicts as verdict_repo
from app.db.repositories import signals as signal_repo
from app.db.tables import predictions
from app.schemas.analysis import DossierSection
from app.services.dossier_service import (
    _fetch_outcome_receipt,
    _optional_byo_enrich_executive_summary,
    generate_ticker_dossier,
)

TEST_USER = "analyst@marketpulse.test"


@pytest_asyncio.fixture(autouse=True)
async def _ensure_ticker_dossiers_table(db: AsyncConnection) -> None:
    """Create ticker_dossiers in the in-memory test DB without modifying conftest.py."""
    await db.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS ticker_dossiers (
                id                 INTEGER PRIMARY KEY AUTOINCREMENT,
                ticker             TEXT NOT NULL,
                user_email         TEXT,
                consensus_signal   TEXT NOT NULL,
                conviction         REAL NOT NULL,
                evidence_score_pct INTEGER NOT NULL,
                executive_summary  TEXT NOT NULL,
                full_markdown      TEXT NOT NULL,
                sections           TEXT NOT NULL,
                scenarios          TEXT NOT NULL,
                audit_claims       TEXT NOT NULL,
                evidence_math      TEXT NOT NULL,
                raw_data_locker    TEXT NOT NULL,
                outcome_receipt    TEXT,
                sources            TEXT NOT NULL,
                source_card_ids    TEXT NOT NULL,
                model_used         TEXT NOT NULL,
                generated_at       TEXT NOT NULL
            )
            """
        )
    )


@pytest.mark.asyncio
async def test_generate_ticker_dossier_canonicalizes_hkex_ticker_and_company_name(
    db: AsyncConnection,
) -> None:
    """Test 1: generate_ticker_dossier() canonicalizes '700.hk' -> '0700.HK' and ' 5.HK ' -> '0005.HK'."""
    await agent_repo.ensure_builtin_agents(db)
    agents = await agent_repo.list_agents(db)
    agent_id = agents[0].id

    await signal_repo.create_signal_card(
        db,
        ticker="0700.HK",
        run_id="run-hkex-0700-canon",
        agent_id=agent_id,
        signal="BULLISH",
        conviction=4,
        one_line="WeChat Video Accounts AI ad load lifts gross margin above 54%.",
        key_catalyst="HK$100B+ annual buyback shrinks float alongside gaming re-acceleration.",
        key_risk="Weekly close below HK$370.00 breaks intermediate support.",
        confidence=0.89,
        validation_score="PASSED",
        sources=[
            {
                "id": "src-hkex-700",
                "url": "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/0700.pdf",
                "title": "Tencent 0700.HK Interim Results Filing (HKEX)",
                "domain": "www1.hkexnews.hk",
                "source_type": "hkex_filing",
                "section_path": "MD&A > Core Segment Revenue",
                "page_number": 9,
                "quote": "Domestic gaming and AI-driven advertising drove operating leverage.",
                "retrieval_method": "page_index",
                "verified": True,
            }
        ],
        raw_pipeline_state={
            "prices": [
                {
                    "ticker": "0700.HK",
                    "price": 388.40,
                    "pe_ratio": 17.6,
                    "market_cap": 3.61e12,
                    "currency": "HKD",
                }
            ],
            "technicals": [
                {
                    "ticker": "0700.HK",
                    "current_price": 388.40,
                    "sma_20": 384.10,
                    "sma_50": 374.20,
                    "support_level": 362.50,
                    "resistance_level": 410.00,
                    "rsi_14": 57.1,
                }
            ],
        },
        user_email=TEST_USER,
    )

    await verdict_repo.create(
        db,
        {
            "ticker": "0700.HK",
            "user_email": TEST_USER,
            "action": "BUY",
            "conviction": 4,
            "deciding_reason": "AI ad monetization and buyback yield anchor 0700.HK upside.",
            "summary": "House BUY stance backed by HKEX interim results.",
            "agreement": "aligned",
            "analyst_count": 1,
            "price_at_verdict": 388.40,
            "horizon_days": 5,
        },
    )

    await signal_repo.create_signal_card(
        db,
        ticker="0005.HK",
        run_id="run-hkex-0005-canon",
        agent_id=agent_id,
        signal="BULLISH",
        conviction=4,
        one_line="HSBC wealth fee growth and buybacks sustain double-digit RoTE.",
        key_catalyst="Asia wealth management net new invested assets accelerate.",
        key_risk="Sharp policy rate cuts compress net interest margin below guidance.",
        confidence=0.86,
        validation_score="PASSED",
        raw_pipeline_state={
            "prices": [{"ticker": "0005.HK", "price": 84.50, "pe_ratio": 9.4, "currency": "HKD"}],
            "technicals": [
                {
                    "ticker": "0005.HK",
                    "current_price": 84.50,
                    "sma_20": 83.20,
                    "sma_50": 80.10,
                    "support_level": 78.50,
                    "resistance_level": 89.00,
                    "rsi_14": 55.0,
                }
            ],
        },
        user_email=TEST_USER,
    )

    tencent_dossier = await generate_ticker_dossier(db, "700.hk", TEST_USER)
    assert tencent_dossier is not None
    assert tencent_dossier.ticker == "0700.HK"
    assert tencent_dossier.consensus_signal == "BULLISH"
    assert "Tencent Holdings Limited" in tencent_dossier.executive_summary
    assert "Tencent Holdings Limited" in tencent_dossier.full_markdown
    assert "AI ad monetization and buyback yield anchor 0700.HK upside" in tencent_dossier.executive_summary
    assert "HK$388.40" in tencent_dossier.full_markdown

    hsbc_dossier = await generate_ticker_dossier(db, " 5.HK ", TEST_USER)
    assert hsbc_dossier is not None
    assert hsbc_dossier.ticker == "0005.HK"
    assert "HSBC Holdings plc" in hsbc_dossier.executive_summary
    assert "HK$84.50" in hsbc_dossier.full_markdown


@pytest.mark.asyncio
async def test_fetch_outcome_receipt_canonicalizes_hkex_ticker(
    db: AsyncConnection,
) -> None:
    """Test 2: _fetch_outcome_receipt() canonicalizes '700.hk' -> '0700.HK' for stored 5-day outcomes."""
    await agent_repo.ensure_builtin_agents(db)
    agents = await agent_repo.list_agents(db)

    card_id = await signal_repo.create_signal_card(
        db,
        ticker="0700.HK",
        run_id="run-hkex-outcome-0700",
        agent_id=agents[0].id,
        signal="BULLISH",
        conviction=4,
        one_line="Tencent margins expand on AI ad conversion.",
        confidence=0.88,
        validation_score="PASSED",
        user_email=TEST_USER,
    )

    checked_at = datetime.now(timezone.utc) - timedelta(days=1)
    await db.execute(
        insert(predictions).values(
            signal_card_id=card_id,
            ticker="0700.HK",
            price_at_report=388.40,
            price_1w_later=405.10,
            actual_change_1w=4.30,
            checked_at=checked_at,
            prediction_correct=True,
            ai_direction="BULLISH",
            horizon_days=5,
            benchmark_ticker="^HSI",
            benchmark_return_5d=1.20,
            excess_return_5d=3.10,
            resolution_status="resolved",
            user_email=TEST_USER,
        )
    )

    receipt = await _fetch_outcome_receipt(
        db,
        "700.hk",
        TEST_USER,
        preferred_signal="BULLISH",
    )
    assert receipt is not None
    assert receipt.entry_price == pytest.approx(388.40)
    assert receipt.exit_price == pytest.approx(405.10)
    assert receipt.actual_change_pct == pytest.approx(4.30)
    assert receipt.benchmark_ticker == "^HSI"
    assert receipt.benchmark_change_pct == pytest.approx(1.20)
    assert receipt.excess_return_pct == pytest.approx(3.10)
    assert receipt.correct is True
    assert receipt.horizon_days == 5


@pytest.mark.asyncio
async def test_generate_ticker_dossier_strips_unsafe_citation_urls_and_preserves_https(
    db: AsyncConnection,
) -> None:
    """Test 3: generate_ticker_dossier() strips javascript:/data:/vbscript:/file: URLs while preserving valid https:// URLs."""
    await agent_repo.ensure_builtin_agents(db)
    agents = await agent_repo.list_agents(db)

    await signal_repo.create_signal_card(
        db,
        ticker="NVDA",
        run_id="run-xss-url-sanitize",
        agent_id=agents[0].id,
        signal="BULLISH",
        conviction=5,
        one_line="Blackwell rack shipments sustain hyperscaler datacenter revenue expansion.",
        key_catalyst="CoWoS-L packaging ramp raises FY27 wafer supply.",
        key_risk="Close below $186.00 breaks intermediate support.",
        confidence=0.92,
        validation_score="PASSED",
        numerical_claims=[
            {
                "claim": "Data-center gross margin held above 70%",
                "verified": True,
                "source": "javascript:alert('claim-xss')",
            },
            {
                "claim": "Blackwell revenue accelerated 42% YoY",
                "verified": True,
                "source": "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
            },
        ],
        sources=[
            {
                "id": "src-sec-valid",
                "url": "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
                "title": "NVDA Form 10-Q (SEC EDGAR)",
                "domain": "sec.gov",
                "source_type": "sec_filing",
                "section_path": "Part I > Item 2 — MD&A",
                "page_number": 14,
                "quote": "Data Center revenue expanded on Blackwell architecture shipments.",
                "retrieval_method": "page_index",
                "verified": True,
            },
            {
                "id": "src-hkex-valid",
                "url": "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/peer.pdf",
                "title": "HKEX AI Server Supply Chain Filing",
                "domain": "www1.hkexnews.hk",
                "source_type": "hkex_filing",
                "quote": "Server assembly orders expanded 38% YoY.",
                "retrieval_method": "page_index",
                "verified": True,
            },
            {
                "id": "src-js-xss",
                "url": "javascript:alert(1)",
                "title": "Injected JavaScript Citation",
                "domain": "javascript:alert(1)",
                "source_type": "web_news",
                "quote": "Unsafe script scheme must be stripped cleanly.",
                "retrieval_method": "hybrid_rrf",
                "verified": False,
            },
            {
                "id": "src-data-xss",
                "url": "data:text/html,<script>alert(1)</script>",
                "title": "Injected Data URI Citation",
                "domain": "data:text/html,xss",
                "source_type": "web_news",
                "quote": "Unsafe data URI scheme must be stripped cleanly.",
                "retrieval_method": "hybrid_rrf",
                "verified": False,
            },
            {
                "id": "src-vbscript-xss",
                "url": "vbscript:msgbox(1)",
                "title": "Injected VBScript Citation",
                "domain": "bad.example",
                "source_type": "web_news",
                "quote": "Unsafe vbscript scheme must be stripped cleanly.",
                "retrieval_method": "hybrid_rrf",
                "verified": False,
            },
            {
                "id": "src-file-xss",
                "url": "file:///etc/passwd",
                "title": "Injected File URI Citation",
                "domain": "bad.example",
                "source_type": "web_news",
                "quote": "Unsafe file scheme must be stripped cleanly.",
                "retrieval_method": "hybrid_rrf",
                "verified": False,
            },
        ],
        raw_pipeline_state={
            "prices": [{"ticker": "NVDA", "price": 196.40, "pe_ratio": 31.4, "currency": "USD"}],
            "technicals": [
                {
                    "ticker": "NVDA",
                    "current_price": 196.40,
                    "sma_20": 194.20,
                    "sma_50": 190.10,
                    "support_level": 186.00,
                    "resistance_level": 208.00,
                    "rsi_14": 55.4,
                }
            ],
            "articles": [
                {
                    "title": "Reuters Clean Fallback Article",
                    "source": "Reuters",
                    "link": "javascript:alert(2)",
                    "url": "https://www.reuters.com/technology/nvda-cowos-2026",
                    "condensed_summary": "CoWoS allocation remains tight through year-end.",
                },
                {
                    "title": "Data URI Article",
                    "source": "Feed",
                    "link": "data:text/html,<svg/onload=alert(1)>",
                    "condensed_summary": "Only the unsafe link is stripped.",
                },
            ],
        },
        user_email=TEST_USER,
    )

    dossier = await generate_ticker_dossier(db, "NVDA", TEST_USER)
    assert dossier is not None

    by_title = {src.title: src for src in dossier.sources}
    assert by_title["NVDA Form 10-Q (SEC EDGAR)"].url == "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm"
    assert by_title["HKEX AI Server Supply Chain Filing"].url == "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/peer.pdf"
    assert by_title["Reuters Clean Fallback Article"].url == "https://www.reuters.com/technology/nvda-cowos-2026"

    for unsafe_title in (
        "Injected JavaScript Citation",
        "Injected Data URI Citation",
        "Injected VBScript Citation",
        "Injected File URI Citation",
        "Data URI Article",
    ):
        assert by_title[unsafe_title].url == ""
        assert not by_title[unsafe_title].domain.lower().startswith(("javascript:", "data:"))

    lower_md = dossier.full_markdown.lower()
    for bad_scheme in ("javascript:", "data:text/html", "vbscript:", "file:///"):
        assert bad_scheme not in lower_md
        assert all(bad_scheme not in (s.url or "").lower() for s in dossier.sources)
        assert all(bad_scheme not in (c.source or "").lower() for c in dossier.audit_claims)

    claim_sources = [c.source for c in dossier.audit_claims]
    assert "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm" in claim_sources


@pytest.mark.asyncio
async def test_generate_ticker_dossier_returns_none_for_blank_tickers_without_touching_db() -> None:
    """Test 4: blank/whitespace tickers return None cleanly without touching the DB."""

    class _FailOnUseDB:
        async def execute(self, *_args: Any, **_kwargs: Any) -> Any:
            raise AssertionError("DB.execute must never be called for blank tickers")

    fail_db: Any = _FailOnUseDB()

    for blank in ("", "   ", "\t\n  ", None):
        assert await generate_ticker_dossier(fail_db, blank, TEST_USER) is None
        assert await _fetch_outcome_receipt(fail_db, blank, TEST_USER) is None


@pytest.mark.asyncio
async def test_optional_byo_enrich_refuses_deepseek_models_and_urls() -> None:
    """Test 5: _optional_byo_enrich_executive_summary() strictly refuses DeepSeek models and URLs."""
    sections = [
        DossierSection(
            id="executive-summary",
            title="Executive Summary & Investment Thesis",
            summary="Consensus overview.",
            markdown="Spot $196.40 sits above 50-day SMA $190.10.",
            word_count=120,
        )
    ]

    deepseek_creds_cases: list[dict[str, str | None]] = [
        {
            "api_key": "sk-live-test-key",
            "base_url": "https://api.openai.com/v1",
            "model": "deepseek-chat",
        },
        {
            "api_key": "sk-live-test-key",
            "base_url": "https://api.deepseek.com/v1",
            "model": "gpt-4o-mini",
        },
        {
            "api_key": "sk-live-test-key",
            "base_url": "https://API.DEEPSEEK.COM",
            "model": "DEEPSEEK-REASONER",
        },
        {
            "api_key": "ollama",
            "base_url": "http://127.0.0.1:11434/v1",
            "model": "deepseek-r1:7b",
        },
    ]

    with (
        patch("agents.llm_client.check_llm_health") as health_mock,
        patch("agents.llm_client.call_llm_fast") as llm_mock,
    ):
        for creds in deepseek_creds_cases:
            result = await _optional_byo_enrich_executive_summary(
                ticker="NVDA",
                base_summary="NVDA holds a BULLISH consensus across 4 desks.",
                sections=sections,
                llm_creds=creds,
            )
            assert result is None

        health_mock.assert_not_called()
        llm_mock.assert_not_called()
