"""
Tests for Stage-2 Full Research Dossier & Audit Proof Ledger:
  - Read-only GET /api/v1/signals/dossier/{ticker} returns 200 {exists: false, dossier: null} before Stage 2
  - POST /api/v1/signals/dossier/{ticker} returns 404 when no Stage-1 cards exist
  - POST /api/v1/signals/dossier/{ticker} synthesizes & persists 6-section institutional report
    (>= 800 words, 3 Bull/Base/Bear scenarios, verified audit_claims, 7-dimension evidence_math,
     raw_data_locker, and resolved 5d outcome_receipt)
  - Subsequent GET /api/v1/signals/dossier/{ticker} returns persisted dossier read-only (zero DB mutation)
  - HKEX (.HK) currency/benchmark handling, user-scope isolation, and DeepSeek block guardrail
"""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import httpx
import pytest
import pytest_asyncio
from sqlalchemy import func, insert, select, text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.core.auth import get_current_user
from app.db.engine import get_db
from app.db.repositories import agents as agent_repo
from app.db.repositories import chief_verdicts as verdict_repo
from app.db.repositories import signals as signal_repo
from app.db.tables import predictions, ticker_dossiers

TEST_USER = "alice@example.com"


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


def _make_app_client(
    db: AsyncConnection,
    *,
    user_email: str = TEST_USER,
) -> httpx.AsyncClient:
    from app.main import app

    async def _override_db():
        yield db

    async def _override_user():
        return user_email

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_current_user] = _override_user
    transport = httpx.ASGITransport(app=app)
    return httpx.AsyncClient(transport=transport, base_url="http://test")


async def _dossier_row_count(db: AsyncConnection) -> int:
    result = await db.execute(select(func.count()).select_from(ticker_dossiers))
    return int(result.scalar_one())


async def _seed_nvda_stage1_board(
    db: AsyncConnection,
    *,
    user_email: str = TEST_USER,
) -> list[int]:
    """Seed all 4 built-in specialist desks, House Verdict, and resolved 5d prediction for NVDA."""
    await agent_repo.ensure_builtin_agents(db)
    agents = await agent_repo.list_agents(db)
    by_name = {a.name: a.id for a in agents}

    price_snapshot = [
        {
            "ticker": "NVDA",
            "price": 196.40,
            "pe_ratio": 31.4,
            "market_cap": 4.82e12,
            "change_1w_pct": -2.4,
            "currency": "USD",
        }
    ]
    tech_snapshot = [
        {
            "ticker": "NVDA",
            "current_price": 196.40,
            "sma_20": 194.83,
            "sma_50": 192.10,
            "support_level": 186.34,
            "resistance_level": 207.20,
            "rsi_14": 54.2,
            "macd_signal": "bullish_turn",
            "trend": "uptrend",
        }
    ]
    sources = [
        {
            "id": "src-nvda-filing",
            "url": "https://www.sec.gov/edgar/browse/?ticker=NVDA",
            "title": "NVDA Form 10-Q (SEC EDGAR)",
            "domain": "sec.gov",
            "source_type": "sec_filing",
            "section_path": "Part I > Item 2 — MD&A > Data Center Segment",
            "page_number": 14,
            "quote": "Data Center revenue expanded on Blackwell rack ramp while consolidated gross margins held above 70%.",
            "summary": "Primary SEC filing disclosure confirming gross margin resilience.",
            "retrieval_method": "page_index",
            "published": "2026-06-05",
            "verified": True,
        },
        {
            "id": "src-nvda-market",
            "url": "https://finance.yahoo.com/quote/NVDA",
            "title": "NVDA Market & Institutional Flow Update",
            "domain": "finance.yahoo.com",
            "source_type": "web_news",
            "quote": "NVDA trading at $196.40 vs 50-day SMA $192.10 with RSI(14) at 54.2.",
            "summary": "Live market and technical telemetry snapshot.",
            "retrieval_method": "hybrid_rrf",
            "published": "2026-06-11",
            "verified": True,
        },
        {
            "id": "src-nvda-macro",
            "url": "https://fred.stlouisfed.org/series/DGS10",
            "title": "FRED 10-Year Treasury Yield (DGS10) & SPY Benchmark",
            "domain": "fred.stlouisfed.org",
            "source_type": "fred_macro",
            "quote": "Benchmark SPY 5d move +1.15%; elevated 10Y yields keep growth multiples disciplined.",
            "summary": "Macro discount-rate anchor.",
            "retrieval_method": "live_snapshot",
            "published": "2026-06-11",
            "verified": True,
        },
        {
            "id": "src-nvda-memory",
            "url": "",
            "title": "Prior Supply Chain Analyst Episode — NVDA",
            "domain": "agent_memory",
            "source_type": "episodic_memory",
            "quote": "Zero-lookahead recall requires explicit stop discipline below 50-day SMA ($192.10).",
            "summary": "Point-in-time episodic memory recalled strictly prior to cutoff.",
            "retrieval_method": "episodic_memory",
            "published": "2026-05-28",
            "verified": True,
        },
    ]
    numerical_claims = [
        {"claim": "NVDA spot price $196.40 vs 50-day SMA $192.10", "verified": True, "source": "Yahoo Finance OHLCV"},
        {"claim": "RSI(14) reading at 54.2", "verified": True, "source": "Technical Snapshot"},
        {"claim": "Trailing P/E multiple 31.4x", "verified": True, "source": "SEC 10-Q / Market Fundamentals"},
        {"claim": "Data-center gross margins above 70%", "verified": True, "source": "SEC NVDA 10-Q"},
    ]

    specs = [
        (
            "Supply Chain Analyst",
            "BULLISH",
            5,
            "TSMC CoWoS-L wafer allocation checks confirm sustained hyperscaler GPU demand.",
            "Hyperscaler capex revisions up 14% YoY [SOURCE: Yahoo Finance].",
            "Break below 50-day SMA ($192.10) on expanding volume.",
            0.93,
            {"news_coverage": 2.4, "price_data": 2.0, "technicals": 1.0, "filings": 0.5, "macro_data": 0.9, "source_diversity": 0.9, "validation": 1.6},
            [{"ticker": "TSM", "direction": "▲", "reason": "CoWoS-L advanced packaging expansion drives wafer utilization."}],
        ),
        (
            "Momentum Analyst",
            "BULLISH",
            4,
            "Reclaimed 20-day moving average with constructive MACD turn and neutral RSI (54.2).",
            "Institutional accumulation following post-pullback base.",
            "Close below $190.00 invalidates short-term breakout.",
            0.91,
            {"news_coverage": 2.2, "price_data": 2.0, "technicals": 1.0, "filings": 0.5, "macro_data": 0.8, "source_diversity": 0.9, "validation": 1.7},
            [],
        ),
        (
            "Value Analyst",
            "NEUTRAL",
            3,
            "31.4x trailing P/E prices in robust growth; margin of safety is modest near-term.",
            "Gross margins remain resilient above 70%.",
            "Data-center gross margin compression below 68%.",
            0.92,
            {"news_coverage": 2.3, "price_data": 2.0, "technicals": 1.0, "filings": 0.5, "macro_data": 0.9, "source_diversity": 0.9, "validation": 1.6},
            [],
        ),
        (
            "Risk Analyst",
            "BEARISH",
            3,
            "Export-control headlines and top-4 cloud customer concentration cap upside asymmetry.",
            "Elevated 10Y Treasury yields tighten growth multiples.",
            "Clarity on next-gen export licensing rules.",
            0.90,
            {"news_coverage": 2.3, "price_data": 2.0, "technicals": 1.0, "filings": 0.5, "macro_data": 0.9, "source_diversity": 0.8, "validation": 1.5},
            [],
        ),
    ]

    card_ids: list[int] = []
    for idx, (name, sig, conv, one_line, cat, risk, conf, breakdown, ripple) in enumerate(specs):
        card_id = await signal_repo.create_signal_card(
            db,
            ticker="NVDA",
            run_id=f"run-dossier-nvda-{idx}",
            agent_id=by_name[name],
            signal=sig,  # type: ignore[arg-type]
            conviction=conv,
            one_line=one_line,
            key_catalyst=cat,
            key_risk=risk,
            confidence=conf,
            signal_type="FUNDAMENTAL_SHIFT",
            validation_score="PASSED",
            numerical_claims=numerical_claims,
            sources=sources,
            supply_chain_impact=ripple,
            raw_pipeline_state={
                "analysis_text": f"## THESIS\n{one_line} [1]\n\n## KEY CATALYST\n{cat} [2]\n\n## RISKS\n{risk} [3]",
                "prices": price_snapshot,
                "technicals": tech_snapshot,
                "confidence_breakdown": breakdown,
                "horizons": {
                    "short": {"stance": "BUY" if sig == "BULLISH" else ("AVOID" if sig == "BEARISH" else "HOLD"), "conviction": conv, "why": one_line, "invalidated_if": risk},
                    "medium": {"stance": "BUY" if sig != "BEARISH" else "HOLD", "conviction": conv, "why": f"1-3m execution follows {cat}", "invalidated_if": risk},
                    "long": {"stance": "BUY" if sig != "BEARISH" else "HOLD", "conviction": conv, "why": "6-12m CUDA lock-in and sovereign AI expansion compound FCF.", "invalidated_if": risk},
                },
                "conviction_stated": True,
            },
            user_email=user_email,
        )
        card_ids.append(card_id)

    await verdict_repo.create(
        db,
        {
            "ticker": "NVDA",
            "user_email": user_email,
            "action": "BUY",
            "conviction": 4,
            "deciding_reason": "Hyperscaler CoWoS allocation and 70%+ margins outweigh bounded export noise.",
            "summary": "Constructive 4-desk house stance leaning BUY across short and medium horizons.",
            "agreement": "mixed",
            "dissent": "Risk Analyst highlights export licensing and customer concentration.",
            "risk_assessment": "Invalidated on weekly close below $190.00.",
            "analyst_count": 4,
            "analyst_snapshot": [
                {"agent_name": s[0], "signal": s[1], "conviction": s[2]} for s in specs
            ],
            "price_at_verdict": 196.40,
            "horizon_days": 5,
            "horizons": {
                "short": {"stance": "BUY", "conviction": 4, "why": "Near-term CoWoS demand momentum.", "invalidated_if": "Break below $190.00"},
                "medium": {"stance": "BUY", "conviction": 4, "why": "Blackwell shipments scale gross profit dollars.", "invalidated_if": "Gross margins slip under 68%"},
                "long": {"stance": "BUY", "conviction": 4, "why": "Full-stack ecosystem compounds FCF.", "invalidated_if": "Hyperscaler capex digestion"},
            },
        },
    )

    checked_at = datetime.now(timezone.utc) - timedelta(days=1)
    await db.execute(
        insert(predictions).values(
            signal_card_id=card_ids[0],
            ticker="NVDA",
            price_at_report=196.40,
            price_1w_later=204.85,
            actual_change_1w=4.30,
            checked_at=checked_at,
            prediction_correct=True,
            ai_direction="BULLISH",
            horizon_days=5,
            benchmark_ticker="SPY",
            benchmark_return_5d=1.15,
            excess_return_5d=3.15,
            resolution_status="resolved",
            user_email=user_email,
        )
    )
    return card_ids


@pytest.mark.asyncio
async def test_dossier_two_stage_lifecycle_and_readonly_get(db: AsyncConnection) -> None:
    """
    Verify complete Stage-2 lifecycle:
      1. GET /signals/dossier/NVDA before Stage 2 returns 200 {exists: false, dossier: null} (0 DB rows).
      2. POST /signals/dossier/UNKNOWN returns 404 when Stage 1 has not run.
      3. POST /signals/dossier/NVDA builds & persists full 6-section report + Audit Proof Ledger.
      4. Subsequent GET /signals/dossier/NVDA returns persisted dossier read-only without mutating DB.
    """
    from app.main import app

    card_ids = await _seed_nvda_stage1_board(db)
    assert await _dossier_row_count(db) == 0

    try:
        async with _make_app_client(db) as client:
            # 1. Pre-generation GET returns 200 OK with exists=False (zero 404 console noise!)
            pre_resp = await client.get("/api/v1/signals/dossier/NVDA")
            assert pre_resp.status_code == 200
            assert pre_resp.json() == {"exists": False, "dossier": None}
            assert await _dossier_row_count(db) == 0

            # 2. POST without Stage-1 cards returns 404
            missing_resp = await client.post("/api/v1/signals/dossier/UNKNOWN")
            assert missing_resp.status_code == 404

            # 3. POST triggers Stage-2 deterministic synthesis (must NEVER call DeepSeek/LLM by default)
            with patch("agents.llm_client.call_llm_fast") as llm_mock:
                post_resp = await client.post("/api/v1/signals/dossier/nvda")
                llm_mock.assert_not_called()

            assert post_resp.status_code == 200
            dossier = post_resp.json()
            assert await _dossier_row_count(db) == 1

            # Verify core metadata
            assert dossier["ticker"] == "NVDA"
            assert dossier["consensus_signal"] == "BULLISH"
            assert dossier["conviction"] == pytest.approx(3.75)
            assert dossier["model_used"] == "deterministic-stage2-synthesis"
            assert set(dossier["source_card_ids"]) == set(card_ids)
            assert dossier["generated_at"].endswith("Z")

            # Verify 6 deep sections & total word count >= 800
            sections = dossier["sections"]
            assert len(sections) == 6
            expected_titles = [
                "Executive Summary & Investment Thesis",
                "Business Model & Supply-Chain Deep Dive",
                "Financial Quality & Valuation Bridge",
                "Bull / Base / Bear Scenario Framework",
                "Technical Regime, Positioning & Entry Geometry",
                "Pre-Mortem, Adversarial Risks & Catalyst Watchlist",
            ]
            assert [s["title"] for s in sections] == expected_titles
            total_words = sum(s["word_count"] for s in sections)
            assert total_words >= 800, f"Expected >= 800 words, got {total_words}"

            # Verify structured Institutional Tear-Sheet fields on ALL 6 sections
            for sec in sections:
                assert sec["key_takeaway"], f"Missing key_takeaway in {sec['id']}"
                assert 3 <= len(sec["metrics"]) <= 4, f"Expected 3-4 metrics in {sec['id']}"
                assert len(sec["tables"]) >= 1, f"Expected >= 1 table in {sec['id']}"
                for tbl in sec["tables"]:
                    assert len(tbl["columns"]) >= 3
                    assert len(tbl["rows"]) >= 1
                    for row in tbl["rows"]:
                        assert len(row) == len(tbl["columns"])
                assert 3 <= len(sec["bullets"]) <= 5, f"Expected 3-5 bullets in {sec['id']}"
                for bullet in sec["bullets"]:
                    assert bullet["lead"] and bullet["detail"]
                    assert isinstance(bullet["citation_ids"], list)

            # Section 1 has Bull vs Bear comparison columns + Multi-Desk Verdict Ledger
            sec1 = sections[0]
            assert len(sec1["columns"]) == 2
            assert sec1["columns"][0]["tone"] == "bull"
            assert sec1["columns"][1]["tone"] == "bear"
            assert sec1["tables"][0]["title"] == "Multi-Desk Verdict Ledger"
            assert len(sec1["tables"][0]["rows"]) == 4

            # Expected institutional tables across sections 2..6
            assert sections[1]["tables"][0]["title"] == "Supply-Chain & Ecosystem Ripple Matrix"
            assert sections[2]["tables"][0]["title"] == "Valuation & Quality Bridge"
            assert sections[3]["tables"][0]["title"] == "Scenario Catalyst & Re-Rating Triggers"
            assert sections[4]["tables"][0]["title"] == "Key Price Levels & Execution Map"
            assert sections[5]["tables"][0]["title"] == "Pre-Mortem Failure Modes Register"

            # Verify inline clickable citations map to real sources
            assert "[1]" in dossier["full_markdown"]
            assert len(dossier["sources"]) == 4

            # Verify 3 Bull/Base/Bear scenarios anchored to real levels & zero '..'
            scenarios = dossier["scenarios"]
            assert [sc["case"] for sc in scenarios] == ["Bull", "Base", "Bear"]
            assert sum(sc["probability_pct"] for sc in scenarios) == 100
            bull, base, bear = scenarios
            assert bull["target_price"] > base["target_price"] > bear["target_price"]
            assert bull["expected_return_pct"] > 0
            assert bear["expected_return_pct"] < 0
            for sc in scenarios:
                assert sc["trigger"] and sc["invalidation"]
                assert ".." not in sc["trigger"], f"Double period in trigger: {sc['trigger']}"
                assert ".." not in sc["invalidation"], f"Double period in invalidation: {sc['invalidation']}"

            # Verify deterministic Audit Claims table
            audit_claims = dossier["audit_claims"]
            assert len(audit_claims) >= 7
            claim_labels = [c["claim"] for c in audit_claims]
            assert "NVDA Spot Price" in claim_labels
            assert "NVDA 50-day SMA" in claim_labels
            assert "NVDA RSI(14)" in claim_labels
            assert "NVDA Trailing P/E" in claim_labels
            assert all(c["status"] == "VERIFIED" for c in audit_claims)

            # Verify exact 7-dimension Evidence Math matching workflows/nodes.py
            math_dims = dossier["evidence_math"]
            assert len(math_dims) == 7
            expected_max = {
                "news_coverage": 2.5,
                "price_data": 2.0,
                "technicals": 1.0,
                "filings": 0.5,
                "macro_data": 1.0,
                "source_diversity": 1.0,
                "validation": 2.0,
            }
            assert {d["key"]: d["max"] for d in math_dims} == expected_max
            sum_earned = sum(d["earned"] for d in math_dims)
            assert dossier["evidence_score_pct"] == int(round((sum_earned / 10.0) * 100))

            # Verify Raw Data Locker
            locker = dossier["raw_data_locker"]
            assert len(locker["prices"]) == 1
            assert locker["prices"][0]["price"] == pytest.approx(196.40)
            assert len(locker["technicals"]) == 1
            assert locker["technicals"][0]["sma_50"] == pytest.approx(192.10)
            assert len(locker["filings"]) == 1
            assert len(locker["news_macro"]) == 3
            assert len(locker["specialist_cards"]) == 4

            # Verify honest 5-day Outcome Receipt
            receipt = dossier["outcome_receipt"]
            assert receipt is not None
            assert receipt["entry_price"] == pytest.approx(196.40)
            assert receipt["exit_price"] == pytest.approx(204.85)
            assert receipt["actual_change_pct"] == pytest.approx(4.30)
            assert receipt["benchmark_ticker"] == "SPY"
            assert receipt["benchmark_change_pct"] == pytest.approx(1.15)
            assert receipt["excess_return_pct"] == pytest.approx(3.15)
            assert receipt["correct"] is True
            assert receipt["horizon_days"] == 5
            assert receipt["zero_lookahead_cutoff"]

            # 4. Subsequent GET returns persisted dossier read-only (ZERO DB mutation)
            post_get = await client.get("/api/v1/signals/dossier/NVDA")
            assert post_get.status_code == 200
            envelope = post_get.json()
            assert envelope["exists"] is True
            assert envelope["dossier"]["id"] == dossier["id"]
            assert envelope["dossier"]["full_markdown"] == dossier["full_markdown"]
            assert await _dossier_row_count(db) == 1
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_dossier_hkex_currency_user_isolation_and_deepseek_block(
    db: AsyncConnection,
) -> None:
    """HK tickers format in HK$, user scope isolates dossiers, and DeepSeek headers are blocked."""
    from app.main import app

    await agent_repo.ensure_builtin_agents(db)
    agents = await agent_repo.list_agents(db)
    agent_id = agents[0].id

    await signal_repo.create_signal_card(
        db,
        ticker="0700.HK",
        agent_id=agent_id,
        signal="BULLISH",
        conviction=4,
        one_line="Tencent gaming and WeChat Video Account ads drive high-margin mix.",
        key_catalyst="Ongoing HK$100B+ buyback program shrinks share count.",
        key_risk="Close below HK$372.00 breaks intermediate support.",
        confidence=0.88,
        validation_score="PASSED",
        numerical_claims=[
            {"claim": "0700.HK spot price HK$388.40 vs 50-day SMA HK$374.20", "verified": True, "source": "Yahoo Finance OHLCV"},
        ],
        sources=[
            {
                "id": "src-0700-hkex",
                "url": "https://www1.hkexnews.hk/search/titlesearch.xhtml?stock=0700",
                "title": "0700.HK Interim Results Filing (HKEX)",
                "domain": "hkexnews.hk",
                "source_type": "sec_filing",
                "section_path": "Management Discussion & Analysis > Core Segment Revenue",
                "page_number": 8,
                "quote": "Domestic and international gaming billings re-accelerated alongside HK$100B+ share buybacks.",
                "retrieval_method": "page_index",
                "verified": True,
            }
        ],
        raw_pipeline_state={
            "prices": [{"ticker": "0700.HK", "price": 388.40, "pe_ratio": 17.6, "market_cap": 3.61e12, "currency": "HKD"}],
            "technicals": [{"ticker": "0700.HK", "current_price": 388.40, "sma_20": 385.29, "sma_50": 374.20, "support_level": 362.97, "resistance_level": 409.76, "rsi_14": 56.8}],
        },
        user_email=TEST_USER,
    )

    try:
        async with _make_app_client(db, user_email=TEST_USER) as alice_client:
            # Passing a DeepSeek model header must NEVER invoke LLM
            with patch("agents.llm_client.call_llm_fast") as llm_mock:
                resp = await alice_client.post(
                    "/api/v1/signals/dossier/0700.HK",
                    headers={
                        "X-LLM-API-Key": "sk-fake",
                        "X-LLM-Model": "deepseek-reasoner",
                    },
                )
                llm_mock.assert_not_called()

            assert resp.status_code == 200
            data = resp.json()
            assert data["ticker"] == "0700.HK"
            assert data["model_used"] == "deterministic-stage2-synthesis"
            assert "HK$388.40" in data["full_markdown"]
            assert data["outcome_receipt"] is None  # Honest: no resolved prediction seeded
            assert len(re.findall(r"\b\w+\b", data["full_markdown"])) >= 800

        # Bob must not see Alice's user-scoped dossier
        async with _make_app_client(db, user_email="bob@example.com") as bob_client:
            bob_resp = await bob_client.get("/api/v1/signals/dossier/0700.HK")
            assert bob_resp.status_code == 200
            assert bob_resp.json() == {"exists": False, "dossier": None}
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_dossier_outcome_receipt_prefers_house_verdict_and_no_double_periods(
    db: AsyncConnection,
) -> None:
    """
    Regression test for P1 Outcome Proof Receipt alignment & prose punctuation:
      - When a newer bearish Risk Analyst prediction row (prediction_correct=False) exists
        alongside a resolved bullish House Verdict (verdict_correct=True), the dossier's
        outcome_receipt must reflect the canonical House Verdict HIT rather than the dissenting
        specialist MISS.
      - Synthesized executive_summary & sections must not contain stray '..' double periods.
    """
    from app.main import app
    from app.db.tables import chief_verdicts
    from sqlalchemy import update

    card_ids = await _seed_nvda_stage1_board(db)
    checked_at = datetime.now(timezone.utc)

    # Insert a newer bearish Risk Analyst prediction (MISS on positive +4.30% move)
    await db.execute(
        insert(predictions).values(
            signal_card_id=card_ids[-1],  # Risk Analyst (BEARISH)
            ticker="NVDA",
            price_at_report=196.40,
            price_1w_later=204.85,
            actual_change_1w=4.30,
            checked_at=checked_at,
            prediction_correct=False,
            ai_direction="BEARISH",
            horizon_days=5,
            benchmark_ticker="SPY",
            benchmark_return_5d=1.15,
            excess_return_5d=3.15,
            resolution_status="resolved",
            user_email=TEST_USER,
        )
    )
    # Mark the Chief Strategist House Verdict BUY row as resolved HIT (+4.30%)
    await db.execute(
        update(chief_verdicts)
        .where(chief_verdicts.c.ticker == "NVDA")
        .values(
            price_1w_later=204.85,
            actual_change_1w=4.30,
            benchmark_ticker="SPY",
            benchmark_return_5d=1.15,
            excess_return_5d=3.15,
            verdict_correct=True,
            checked_at=checked_at,
        )
    )

    try:
        async with _make_app_client(db) as client:
            resp = await client.post("/api/v1/signals/dossier/NVDA")
            assert resp.status_code == 200
            dossier = resp.json()

            assert dossier["consensus_signal"] == "BULLISH"
            assert dossier["outcome_receipt"] is not None
            assert dossier["outcome_receipt"]["correct"] is True
            assert dossier["outcome_receipt"]["actual_change_pct"] == pytest.approx(4.30)

            assert ".." not in dossier["executive_summary"]
            assert ".." not in dossier["full_markdown"]
            for sc in dossier["scenarios"]:
                assert ".." not in sc["trigger"]
                assert ".." not in sc["invalidation"]
            for claim in dossier["audit_claims"]:
                for field in ("claim", "claimed_value", "observed_value", "delta", "tolerance_rule", "source"):
                    assert ".." not in claim[field]
            for sec in dossier["sections"]:
                assert ".." not in sec["summary"]
                assert ".." not in sec["key_takeaway"]
                assert ".." not in sec["markdown"]
                for m in sec["metrics"]:
                    assert ".." not in m["label"]
                    assert ".." not in m["value"]
                    assert ".." not in m["sub"]
                for tbl in sec["tables"]:
                    assert ".." not in tbl["title"]
                    for col in tbl["columns"]:
                        assert ".." not in col
                    for row in tbl["rows"]:
                        for cell in row:
                            assert ".." not in cell
                for b in sec["bullets"]:
                    assert ".." not in b["lead"]
                    assert ".." not in b["detail"]
                for col_card in sec["columns"]:
                    assert ".." not in col_card["title"]
                    for item in col_card["items"]:
                        assert ".." not in item
    finally:
        app.dependency_overrides.clear()


def test_dossier_section_schema_backward_compatible_with_legacy_rows() -> None:
    """Older persisted DossierSection rows without structured fields must still validate cleanly."""
    from app.schemas.analysis import DossierSection

    legacy = DossierSection.model_validate(
        {
            "id": "executive-summary",
            "title": "Executive Summary & Investment Thesis",
            "summary": "Legacy summary",
            "markdown": "Legacy markdown content.",
            "word_count": 3,
        }
    )
    assert legacy.key_takeaway == ""
    assert legacy.metrics == []
    assert legacy.tables == []
    assert legacy.bullets == []
    assert legacy.columns == []


@pytest.mark.asyncio
async def test_dossier_coherent_snapshot_selection_and_no_runaway_ellipses(
    db: AsyncConnection,
) -> None:
    """
    Cycle 16A regression test:
      (a) When a newer specialist card carries only a partial price snapshot ($141.22 with
          sma_20=None, sma_50=None) while sibling cards carry a complete paired price+technical
          snapshot ($196.40, pe_ratio=31.4, sma_20=194.83, sma_50=192.10, support=186.34,
          resistance=207.20, rsi_14=54.2), Stage-2 selects the richest complete coherent pair
          so Spot, P/E, SMAs, Support, Resistance, and Raw Data Locker[0] match TickerBoard 1:1.
      (b) Trailing ellipses ('...', '....') and concise-truncated clauses NEVER produce '....'
          (4+ dots), '..', or '….' anywhere in the generated dossier.
    """
    from app.main import app
    from app.schemas.analysis import SignalCardSchema
    from app.services.dossier_service import (
        _ensure_sentence,
        _extract_coherent_snapshots,
        _normalize_prose_punctuation,
    )

    # Direct unit assertions on punctuation helpers
    assert _ensure_sentence("NVDA compounds on a 6-12m...") == "NVDA compounds on a 6-12m…"
    assert _ensure_sentence("NVDA compounds on a 6-12m....") == "NVDA compounds on a 6-12m…"
    assert _ensure_sentence("NVDA compounds on a 6-12m…") == "NVDA compounds on a 6-12m…"
    assert _normalize_prose_punctuation("on a 6-12m.... next.. end….") == "on a 6-12m… next. end…"

    # Direct unit check: richest card wins & coherent sibling fills missing keys (divergent partial card ignored)
    card_partial_divergent = SignalCardSchema(
        id=1,
        ticker="NVDA",
        signal="BEARISH",
        conviction=3,
        confidence=0.89,
        one_line="Partial card",
        price_snapshot=[{"ticker": "NVDA", "price": 141.22, "pe_ratio": 19.9, "change_1w_pct": -12.0}],
        technical_snapshot=[{"ticker": "NVDA", "current_price": 141.22, "sma_20": None, "sma_50": None}],
    )
    card_richest_missing_pe = SignalCardSchema(
        id=2,
        ticker="NVDA",
        signal="BULLISH",
        conviction=5,
        confidence=0.93,
        one_line="Richest card missing pe_ratio",
        price_snapshot=[{"ticker": "NVDA", "price": 196.40, "market_cap": 4.82e12, "currency": "USD"}],
        technical_snapshot=[
            {
                "ticker": "NVDA",
                "current_price": 196.40,
                "sma_20": 194.83,
                "sma_50": 192.10,
                "support_level": 186.34,
                "resistance_level": 207.20,
                "rsi_14": 54.2,
            }
        ],
    )
    card_coherent_sibling = SignalCardSchema(
        id=3,
        ticker="NVDA",
        signal="NEUTRAL",
        conviction=3,
        confidence=0.91,
        one_line="Coherent sibling with pe_ratio",
        price_snapshot=[{"ticker": "NVDA", "price": 196.40, "pe_ratio": 31.4, "change_1w_pct": -2.4}],
        technical_snapshot=[{"ticker": "NVDA", "current_price": 196.40, "sma_50": 192.10}],
    )
    picked_price, picked_tech = _extract_coherent_snapshots(
        [card_partial_divergent, card_richest_missing_pe, card_coherent_sibling],
        "NVDA",
    )
    assert picked_price is not None and picked_tech is not None
    assert picked_price["price"] == pytest.approx(196.40)
    assert picked_price["pe_ratio"] == pytest.approx(31.4)
    assert picked_price["change_1w_pct"] == pytest.approx(-2.4)
    assert picked_tech["sma_20"] == pytest.approx(194.83)
    assert picked_tech["sma_50"] == pytest.approx(192.10)

    await _seed_nvda_stage1_board(db)
    agents = await agent_repo.list_agents(db)
    by_name = {a.name: a.id for a in agents}

    # Insert a NEWER Risk Analyst card with a partial/divergent snapshot ($141.22, no SMAs)
    # AND trailing ellipses / long prose to exercise both snapshot selection & punctuation rules.
    await signal_repo.create_signal_card(
        db,
        ticker="NVDA",
        run_id="run-dossier-nvda-partial-newer",
        agent_id=by_name["Risk Analyst"],
        signal="BEARISH",
        conviction=3,
        one_line="Export licensing overhang and top-4 cloud concentration remain material on a 6-12m...",
        key_catalyst="Elevated sovereign yields keep multiple expansion capped across high-beta AI peers over the next several quarters...",
        key_risk="Clarity on export rules or hyperscaler capex upside on a 6-12m....",
        confidence=0.89,
        signal_type="RISK_UPDATE",
        validation_score="PASSED",
        numerical_claims=[
            {"claim": "NVDA trailing multiple stays 31.4x on a 6-12m...", "verified": True, "source": "SEC 10-Q"},
        ],
        raw_pipeline_state={
            "prices": [{"ticker": "NVDA", "price": 141.22, "currency": "USD"}],
            "technicals": [{"ticker": "NVDA", "current_price": 141.22, "sma_20": None, "sma_50": None}],
            "horizons": {
                "short": {"stance": "AVOID", "conviction": 3, "why": "Near-term headline risk on a 1-2w...", "invalidated_if": "Break above resistance..."},
                "medium": {"stance": "HOLD", "conviction": 3, "why": "Margin normalization watch on a 1-3m...", "invalidated_if": "Gross margin >70%..."},
                "long": {"stance": "HOLD", "conviction": 3, "why": "Ecosystem moat endures on a 6-12m....", "invalidated_if": "Capex deceleration..."},
            },
        },
        user_email=TEST_USER,
    )

    try:
        async with _make_app_client(db) as client:
            resp = await client.post("/api/v1/signals/dossier/NVDA")
            assert resp.status_code == 200
            dossier = resp.json()

            # (a) Stage-2 must anchor strictly on the richest complete coherent snapshot ($196.40)
            claims_by_name = {c["claim"]: c for c in dossier["audit_claims"]}
            assert claims_by_name["NVDA Spot Price"]["observed_value"] == "$196.40"
            assert claims_by_name["NVDA Trailing P/E"]["observed_value"] == "31.4x"
            assert claims_by_name["NVDA 20-day SMA"]["observed_value"] == "$194.83"
            assert claims_by_name["NVDA 50-day SMA"]["observed_value"] == "$192.10"
            assert claims_by_name["NVDA Support Level"]["observed_value"] == "$186.34"
            assert claims_by_name["NVDA Resistance Level"]["observed_value"] == "$207.20"
            assert claims_by_name["NVDA RSI(14)"]["observed_value"] == "54.2"

            # Raw Data Locker[0] must expose the canonical complete snapshot first
            locker = dossier["raw_data_locker"]
            assert locker["prices"][0]["price"] == pytest.approx(196.40)
            assert locker["prices"][0]["pe_ratio"] == pytest.approx(31.4)
            assert locker["technicals"][0]["sma_20"] == pytest.approx(194.83)
            assert locker["technicals"][0]["sma_50"] == pytest.approx(192.10)

            # Full markdown must reflect $196.40 / 31.4x / $194.83 / $192.10, NOT clobbered by $141.22
            assert "$196.40" in dossier["full_markdown"]
            assert "31.4x" in dossier["full_markdown"]
            assert "$194.83" in dossier["full_markdown"]
            assert "$192.10" in dossier["full_markdown"]
            assert "$141.22" not in dossier["full_markdown"]

            # (b) Zero '....' (4+ dots), zero '..', and zero '….' anywhere in the dossier
            def _assert_clean_punct(text: str, ctx: str) -> None:
                assert "...." not in text, f"Found '....' in {ctx}: {text}"
                assert ".." not in text, f"Found '..' in {ctx}: {text}"
                assert "…." not in text, f"Found '….' in {ctx}: {text}"

            _assert_clean_punct(dossier["executive_summary"], "executive_summary")
            _assert_clean_punct(dossier["full_markdown"], "full_markdown")
            for sc in dossier["scenarios"]:
                _assert_clean_punct(sc["trigger"], f"scenario.{sc['case']}.trigger")
                _assert_clean_punct(sc["invalidation"], f"scenario.{sc['case']}.invalidation")
            for claim in dossier["audit_claims"]:
                for field in ("claim", "claimed_value", "observed_value", "delta", "tolerance_rule", "source"):
                    _assert_clean_punct(claim[field], f"audit_claim.{field}")
            for sec in dossier["sections"]:
                _assert_clean_punct(sec["title"], f"{sec['id']}.title")
                _assert_clean_punct(sec["summary"], f"{sec['id']}.summary")
                _assert_clean_punct(sec["key_takeaway"], f"{sec['id']}.key_takeaway")
                _assert_clean_punct(sec["markdown"], f"{sec['id']}.markdown")
                for m in sec["metrics"]:
                    _assert_clean_punct(m["label"], f"{sec['id']}.metric.label")
                    _assert_clean_punct(m["value"], f"{sec['id']}.metric.value")
                    _assert_clean_punct(m["sub"], f"{sec['id']}.metric.sub")
                for tbl in sec["tables"]:
                    _assert_clean_punct(tbl["title"], f"{sec['id']}.table.title")
                    for row in tbl["rows"]:
                        for cell in row:
                            _assert_clean_punct(cell, f"{sec['id']}.table.cell")
                for b in sec["bullets"]:
                    _assert_clean_punct(b["lead"], f"{sec['id']}.bullet.lead")
                    _assert_clean_punct(b["detail"], f"{sec['id']}.bullet.detail")
                for col_card in sec["columns"]:
                    _assert_clean_punct(col_card["title"], f"{sec['id']}.col.title")
                    for item in col_card["items"]:
                        _assert_clean_punct(item, f"{sec['id']}.col.item")
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_dossier_sanitizes_noisy_live_llm_markdown_across_scenarios_and_tearsheet(
    db: AsyncConnection,
) -> None:
    """
    Track 22C regression test:
      Live local LLM runs (e.g., Ollama qwen3.5:9b) occasionally emit markdown headers
      ('## THESIS'), bullet prefixes ('- ' / '* '), backticks, unbalanced '**' / '__',
      legacy '[SOURCE: ...]' brackets, or double/runaway periods inside specialist
      one_line / key_catalyst / key_risk / deciding_reason fields.

      Verify that ALL Scenario Matrix cells (trigger, invalidation), executive_summary,
      key_takeaways, metrics, structured tables, bullets, columns, and audit_claims
      contain zero '##', zero '**', zero '[SOURCE:', zero '..', and zero '....'.
    """
    from app.main import app
    from app.services.dossier_service import _clean_text, _concise

    # Direct unit assertions on _clean_text and _concise
    assert (
        _clean_text("## THESIS\n- **NVDA** accelerates Blackwell ramp [SOURCE: Yahoo Finance]..")
        == "NVDA accelerates Blackwell ramp."
    )
    assert _clean_text("* **Capex** up 14% YoY...") == "Capex up 14% YoY…"
    assert _clean_text("- **Break** below $190.00..") == "Break below $190.00."
    assert (
        _clean_text("### Catalyst\n• __Unbalanced **bold on `NVDA` [SOURCE: SEC 10-Q]....")
        == "Unbalanced bold on NVDA…"
    )
    assert (
        _concise("## THESIS\n- **NVDA** accelerates `Blackwell` ramp [SOURCE: Yahoo Finance]..", 12)
        == "NVDA accelerates Blackwell ramp"
    )
    # Negative percentage values must NOT be mangled by list-bullet stripping
    assert _clean_text("-2.40%") == "-2.40%"

    await agent_repo.ensure_builtin_agents(db)
    agents = await agent_repo.list_agents(db)
    by_name = {a.name: a.id for a in agents}

    price_snapshot = [
        {
            "ticker": "NVDA",
            "price": 196.40,
            "pe_ratio": 31.4,
            "market_cap": 4.82e12,
            "change_1w_pct": -2.4,
            "currency": "USD",
        }
    ]
    tech_snapshot = [
        {
            "ticker": "NVDA",
            "current_price": 196.40,
            "sma_20": 194.83,
            "sma_50": 192.10,
            "support_level": 186.34,
            "resistance_level": 207.20,
            "rsi_14": 54.2,
            "macd_signal": "bullish_turn",
            "trend": "uptrend",
        }
    ]
    sources = [
        {
            "id": "src-nvda-10q",
            "url": "https://www.sec.gov/edgar/browse/?ticker=NVDA",
            "title": "NVDA Form 10-Q (SEC EDGAR)",
            "domain": "sec.gov",
            "source_type": "sec_filing",
            "section_path": "Part I > Item 2 — MD&A",
            "page_number": 14,
            "quote": "Data Center revenue expanded on Blackwell rack ramp.",
            "retrieval_method": "page_index",
            "verified": True,
        },
        {
            "id": "src-nvda-yahoo",
            "url": "https://finance.yahoo.com/quote/NVDA",
            "title": "Yahoo Finance NVDA Snapshot",
            "domain": "finance.yahoo.com",
            "source_type": "web_news",
            "quote": "NVDA trading at $196.40 above 50-day SMA $192.10.",
            "retrieval_method": "hybrid_rrf",
            "verified": True,
        },
    ]

    noisy_specs = [
        (
            "Supply Chain Analyst",
            "BULLISH",
            5,
            "## THESIS\n- **NVDA** accelerates Blackwell ramp [SOURCE: Yahoo Finance]..",
            "* **Capex** up 14% YoY...",
            "- **Break** below $190.00..",
        ),
        (
            "Momentum Analyst",
            "BULLISH",
            4,
            "### MOMENTUM\n- **Reclaimed** `20d SMA` with constructive MACD [SOURCE: Technicals]..",
            "- **Volume** expansion on breakout [SOURCE: Yahoo Finance]...",
            "* **Break** below $190.00....",
        ),
        (
            "Value Analyst",
            "NEUTRAL",
            3,
            "## SUMMARY\n• __31.4x__ trailing P/E prices in **strong** growth [SOURCE: SEC 10-Q]..",
            "- **Gross margins** hold above 70%...",
            "- **Margin** compression under `68%` [SOURCE: SEC 10-Q]..",
        ),
        (
            "Risk Analyst",
            "BEARISH",
            3,
            "## RISKS\n- **Export** licensing overhang caps upside [SOURCE: Reuters]....",
            "* **10Y yields** weigh on multiples...",
            "- **Policy** clarity removes overhang..",
        ),
    ]

    for idx, (name, sig, conv, one_line, cat, risk) in enumerate(noisy_specs):
        await signal_repo.create_signal_card(
            db,
            ticker="NVDA",
            run_id=f"run-noisy-llm-{idx}",
            agent_id=by_name[name],
            signal=sig,  # type: ignore[arg-type]
            conviction=conv,
            one_line=one_line,
            key_catalyst=cat,
            key_risk=risk,
            confidence=0.90,
            signal_type="FUNDAMENTAL_SHIFT",
            validation_score="PASSED",
            numerical_claims=[
                {
                    "claim": "- **NVDA** spot price `$196.40` [SOURCE: Yahoo Finance]..",
                    "verified": True,
                    "source": "**Yahoo Finance** OHLCV..",
                },
            ],
            sources=sources,
            supply_chain_impact=[
                {
                    "ticker": "TSM",
                    "direction": "▲",
                    "reason": "- **CoWoS-L** wafer expansion [SOURCE: Reuters]..",
                }
            ]
            if idx == 0
            else [],
            raw_pipeline_state={
                "prices": price_snapshot,
                "technicals": tech_snapshot,
                "horizons": {
                    "short": {
                        "stance": "BUY" if sig == "BULLISH" else "HOLD",
                        "conviction": conv,
                        "why": one_line,
                        "invalidated_if": risk,
                    },
                    "medium": {
                        "stance": "BUY" if sig != "BEARISH" else "HOLD",
                        "conviction": conv,
                        "why": cat,
                        "invalidated_if": risk,
                    },
                    "long": {
                        "stance": "BUY" if sig != "BEARISH" else "HOLD",
                        "conviction": conv,
                        "why": "## OUTLOOK\n- **CUDA** moat compounds FCF [SOURCE: SEC 10-Q]..",
                        "invalidated_if": risk,
                    },
                },
            },
            user_email=TEST_USER,
        )

    await verdict_repo.create(
        db,
        {
            "ticker": "NVDA",
            "user_email": TEST_USER,
            "action": "BUY",
            "conviction": 4,
            "deciding_reason": "## VERDICT\n- **NVDA** Blackwell ramp and **Capex** growth outweigh risk [SOURCE: Yahoo Finance]..",
            "summary": "## SUMMARY\n- **Constructive** multi-desk stance..",
            "agreement": "mixed",
            "dissent": "- **Risk Analyst** flags export rules [SOURCE: Reuters]...",
            "risk_assessment": "* **Break** below `$190.00` invalidates..",
            "analyst_count": 4,
            "analyst_snapshot": [
                {"agent_name": s[0], "signal": s[1], "conviction": s[2]} for s in noisy_specs
            ],
            "price_at_verdict": 196.40,
            "horizon_days": 5,
            "horizons": {
                "short": {
                    "stance": "BUY",
                    "conviction": 4,
                    "why": "- **Blackwell** order momentum [SOURCE: Yahoo Finance]..",
                    "invalidated_if": "- **Break** below $190.00..",
                },
                "medium": {
                    "stance": "BUY",
                    "conviction": 4,
                    "why": "* **Capex** up 14% YoY...",
                    "invalidated_if": "- **Margins** below 68%..",
                },
                "long": {
                    "stance": "BUY",
                    "conviction": 4,
                    "why": "## THESIS\n- **Full-stack** AI moat..",
                    "invalidated_if": "* **Capex** slowdown....",
                },
            },
        },
    )

    try:
        async with _make_app_client(db) as client:
            resp = await client.post("/api/v1/signals/dossier/NVDA")
            assert resp.status_code == 200
            dossier = resp.json()

            def _assert_no_raw_markup(text: str, ctx: str) -> None:
                assert "##" not in text, f"Raw '##' leaked into {ctx}: {text}"
                assert "**" not in text, f"Raw '**' leaked into {ctx}: {text}"
                assert "__" not in text, f"Raw '__' leaked into {ctx}: {text}"
                assert "`" not in text, f"Raw backtick leaked into {ctx}: {text}"
                assert "[SOURCE:" not in text.upper(), f"Raw '[SOURCE:' leaked into {ctx}: {text}"
                assert "...." not in text, f"Runaway '....' leaked into {ctx}: {text}"
                assert ".." not in text, f"Double '..' leaked into {ctx}: {text}"
                assert "…." not in text, f"Broken '….' leaked into {ctx}: {text}"
                assert not text.startswith(("- ", "* ", "• ")), f"Raw bullet prefix leaked into {ctx}: {text}"

            _assert_no_raw_markup(dossier["executive_summary"], "executive_summary")

            for sc in dossier["scenarios"]:
                _assert_no_raw_markup(sc["trigger"], f"scenario.{sc['case']}.trigger")
                _assert_no_raw_markup(sc["invalidation"], f"scenario.{sc['case']}.invalidation")

            for claim in dossier["audit_claims"]:
                for field in ("claim", "claimed_value", "observed_value", "delta", "tolerance_rule", "source"):
                    _assert_no_raw_markup(claim[field], f"audit_claim.{field}")

            for sec in dossier["sections"]:
                _assert_no_raw_markup(sec["title"], f"{sec['id']}.title")
                _assert_no_raw_markup(sec["summary"], f"{sec['id']}.summary")
                _assert_no_raw_markup(sec["key_takeaway"], f"{sec['id']}.key_takeaway")
                for m in sec["metrics"]:
                    _assert_no_raw_markup(m["label"], f"{sec['id']}.metric.label")
                    _assert_no_raw_markup(m["value"], f"{sec['id']}.metric.value")
                    _assert_no_raw_markup(m["sub"], f"{sec['id']}.metric.sub")
                for tbl in sec["tables"]:
                    _assert_no_raw_markup(tbl["title"], f"{sec['id']}.table.title")
                    for col in tbl["columns"]:
                        _assert_no_raw_markup(col, f"{sec['id']}.table.col")
                    for row in tbl["rows"]:
                        for cell in row:
                            _assert_no_raw_markup(cell, f"{sec['id']}.table.cell")
                for b in sec["bullets"]:
                    _assert_no_raw_markup(b["lead"], f"{sec['id']}.bullet.lead")
                    _assert_no_raw_markup(b["detail"], f"{sec['id']}.bullet.detail")
                for col_card in sec["columns"]:
                    _assert_no_raw_markup(col_card["title"], f"{sec['id']}.col.title")
                    for item in col_card["items"]:
                        _assert_no_raw_markup(item, f"{sec['id']}.col.item")

            # Also verify full_markdown never leaks [SOURCE:], ## THESIS, .., or ....
            assert "[SOURCE:" not in dossier["full_markdown"].upper()
            assert "## THESIS" not in dossier["full_markdown"]
            assert ".." not in dossier["full_markdown"]
            assert "...." not in dossier["full_markdown"]
            # Sanity-check substantive content survived sanitization intact
            assert "NVDA accelerates Blackwell ramp" in dossier["full_markdown"]
            assert "Capex up 14% YoY" in dossier["full_markdown"]
            assert "$190.00" in dossier["full_markdown"]
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_dossier_eliminates_trailing_four_dots_in_executive_bottom_line(
    db: AsyncConnection,
) -> None:
    """
    Cycle 30A regression test:
      Feeding 'beyond the current range....' (plus '..' and '….') through
      verdict.deciding_reason, specialist cards, and punctuation helpers must NEVER
      produce '....', '..', '….', '!. ', or '?.' in executive_summary, key_takeaway,
      summary, bullets, scenarios, or full_markdown.
    """
    from app.main import app
    from app.services.dossier_service import (
        _concise,
        _ensure_sentence,
        _normalize_prose_punctuation,
    )

    assert _normalize_prose_punctuation("beyond the current range....") == "beyond the current range…"
    assert _normalize_prose_punctuation("beyond the current range…. next..") == "beyond the current range… next."
    assert _normalize_prose_punctuation("beyond the current range. ...") == "beyond the current range…"
    assert _normalize_prose_punctuation("confirmed breakout!.") == "confirmed breakout!"
    assert _ensure_sentence("beyond the current range....") == "beyond the current range…"
    assert _ensure_sentence("Is upside beyond the current range?") == "Is upside beyond the current range?"
    assert _concise("Momentum extends beyond the current range....", 12) == "Momentum extends beyond the current range…"

    await _seed_nvda_stage1_board(db)
    # Seed a newer House Verdict whose deciding_reason ends with 'beyond the current range....'
    await verdict_repo.create(
        db,
        {
            "ticker": "NVDA",
            "user_email": TEST_USER,
            "action": "BUY",
            "conviction": 4,
            "deciding_reason": "Blackwell ramp and CoWoS demand push upside beyond the current range....",
            "summary": "Constructive thesis extending beyond the current range....",
            "agreement": "mixed",
            "dissent": "Risk desk flags export rules beyond the current range….",
            "risk_assessment": "Invalidated on weekly close below $190.00..",
            "analyst_count": 4,
            "analyst_snapshot": [],
            "price_at_verdict": 196.40,
            "horizon_days": 5,
        },
    )

    try:
        async with _make_app_client(db) as client:
            resp = await client.post("/api/v1/signals/dossier/NVDA")
            assert resp.status_code == 200
            dossier = resp.json()

            def _assert_spotless_punct(text: str, ctx: str) -> None:
                assert "...." not in text, f"Found '....' in {ctx}: {text}"
                assert ".." not in text, f"Found '..' in {ctx}: {text}"
                assert "…." not in text, f"Found '….' in {ctx}: {text}"
                assert "!." not in text, f"Found '!.' in {ctx}: {text}"
                assert "?." not in text, f"Found '?.' in {ctx}: {text}"

            exec_summary = dossier["executive_summary"]
            assert "beyond the current range…" in exec_summary
            _assert_spotless_punct(exec_summary, "executive_summary")
            _assert_spotless_punct(dossier["full_markdown"], "full_markdown")

            for sc in dossier["scenarios"]:
                _assert_spotless_punct(sc["trigger"], f"scenario.{sc['case']}.trigger")
                _assert_spotless_punct(sc["invalidation"], f"scenario.{sc['case']}.invalidation")

            for sec in dossier["sections"]:
                _assert_spotless_punct(sec["summary"], f"{sec['id']}.summary")
                _assert_spotless_punct(sec["key_takeaway"], f"{sec['id']}.key_takeaway")
                _assert_spotless_punct(sec["markdown"], f"{sec['id']}.markdown")
                for b in sec["bullets"]:
                    _assert_spotless_punct(b["lead"], f"{sec['id']}.bullet.lead")
                    _assert_spotless_punct(b["detail"], f"{sec['id']}.bullet.detail")
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_dossier_normalizes_legacy_supply_chain_ripples_and_dirty_source_excerpts(
    db: AsyncConnection,
) -> None:
    """
    Cycle 37B regression test (0700.HK Card #32 live QA defect):
      - Legacy split ripple `{ticker: "SK", reason: "Hynix ▼ order cuts from Tencent/Alibaba [SOURCE: TIKR]"}`
        must promote cleanly to Entity `"SK Hynix"` and Impact `"Order cuts from Tencent/Alibaba"`
        with ZERO split `"SK"` entity, ZERO `▼` inside Impact, ZERO `[SOURCE:`, and ZERO `**`.
      - Non-entity stopwords (`NY`, `AI`, `US`, `HK`, `EPS`, `PE`, `RSI`, `SMA`, `MACD`) are filtered out.
      - Dirty source excerpts (`"**Product Launch:** Super AI Office [SOURCE: 香港文匯報]."`) are
        sanitized across Section 02, `dossier["sources"]`, and `raw_data_locker`.
    """
    from app.main import app
    from app.services.dossier_service import _clean_text, _normalize_supply_chain_entry

    # Direct unit checks on _normalize_supply_chain_entry and _clean_text
    assert _normalize_supply_chain_entry(
        "SK",
        "Hynix ▼ order cuts from Tencent/Alibaba [SOURCE: TIKR]",
    ) == ("SK Hynix", "Order cuts from Tencent/Alibaba")
    assert _normalize_supply_chain_entry(
        "SK",
        "hynix — **memory** demand pressure ▼ [SOURCE: TIKR]..",
    ) == ("SK Hynix", "Memory demand pressure.")
    assert _normalize_supply_chain_entry(
        "SK",
        "Telecom: ▲ 5G network capex expansion [SOURCE: Reuters]....",
    ) == ("SK Telecom", "5G network capex expansion…")
    assert _normalize_supply_chain_entry(
        "TSM",
        "▲ __CoWoS__ wafer allocation ▼ tightens [SOURCE: DigiTimes]..",
    ) == ("TSM", "CoWoS wafer allocation tightens.")
    for stopword in ("NY", "AI", "US", "HK", "EPS", "PE", "RSI", "SMA", "MACD", "u.s."):
        assert _normalize_supply_chain_entry(stopword, "spurious ripple") is None
    assert (
        _clean_text("**Product Launch:** Super AI Office [SOURCE: 香港文匯報].")
        == "Product Launch: Super AI Office."
    )

    await agent_repo.ensure_builtin_agents(db)
    agents = await agent_repo.list_agents(db)
    by_name = {a.name: a.id for a in agents}
    supply_agent_id = by_name.get("Supply Chain Analyst", agents[0].id)

    dirty_excerpt = "**Product Launch:** Super AI Office [SOURCE: 香港文匯報]."
    await signal_repo.create_signal_card(
        db,
        ticker="0700.HK",
        run_id="run-cycle37b-0700hk",
        agent_id=supply_agent_id,
        signal="BULLISH",
        conviction=4,
        one_line="Tencent cloud AI monetization offsets hardware capex discipline.",
        key_catalyst="Super AI Office enterprise adoption accelerates SaaS billings.",
        key_risk="Close below HK$372.00 invalidates near-term range breakout.",
        confidence=0.89,
        signal_type="FUNDAMENTAL_SHIFT",
        validation_score="PASSED",
        numerical_claims=[
            {
                "claim": "0700.HK spot price HK$388.40 vs 50-day SMA HK$374.20",
                "verified": True,
                "source": "Yahoo Finance OHLCV",
            },
        ],
        supply_chain_impact=[
            {
                "ticker": "SK",
                "direction": "◆",
                "reason": "Hynix ▼ order cuts from Tencent/Alibaba [SOURCE: TIKR]",
            },
            {
                "ticker": "SK",
                "direction": "▲",
                "reason": "Telecom — **enterprise** AI cloud partnership [SOURCE: Yonhap]..",
            },
            {"ticker": "NY", "direction": "◆", "reason": "Session headline noise"},
            {"ticker": "AI", "direction": "▲", "reason": "Generic acronym"},
            {"ticker": "US", "direction": "▼", "reason": "Macro region"},
            {"ticker": "HK", "direction": "◆", "reason": "Exchange code"},
            {"ticker": "EPS", "direction": "▲", "reason": "Earnings metric"},
            {"ticker": "PE", "direction": "◆", "reason": "Valuation multiple"},
            {"ticker": "RSI", "direction": "◆", "reason": "Oscillator reading"},
            {"ticker": "SMA", "direction": "◆", "reason": "Moving average"},
            {"ticker": "MACD", "direction": "◆", "reason": "Momentum indicator"},
        ],
        sources=[
            {
                "id": "src-0700-hkex-dirty",
                "url": "https://www1.hkexnews.hk/search/titlesearch.xhtml?stock=0700",
                "title": "**0700.HK** Interim Filing [SOURCE: HKEX]",
                "domain": "hkexnews.hk",
                "source_type": "sec_filing",
                "section_path": "**MD&A** > AI & Cloud [SOURCE: HKEX]",
                "page_number": 9,
                "quote": dirty_excerpt,
                "summary": dirty_excerpt,
                "retrieval_method": "page_index",
                "verified": True,
            },
            {
                "id": "src-0700-wenweipo-dirty",
                "url": "https://www.wenweipo.com/a/202606/12/tencent-ai-office.html",
                "title": "**Tencent** Enterprise AI Launch [SOURCE: 香港文匯報]",
                "domain": "wenweipo.com",
                "source_type": "web_news",
                "quote": dirty_excerpt,
                "summary": dirty_excerpt,
                "retrieval_method": "hybrid_rrf",
                "published": "2026-06-12",
                "verified": True,
            },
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
                    "sma_20": 385.29,
                    "sma_50": 374.20,
                    "support_level": 362.97,
                    "resistance_level": 409.76,
                    "rsi_14": 56.8,
                }
            ],
            "articles": [
                {
                    "title": "**Super AI Office** Launch Coverage [SOURCE: 香港文匯報]",
                    "source": "香港文匯報",
                    "link": "https://www.wenweipo.com/a/202606/12/super-ai-office.html",
                    "published": "2026-06-12",
                    "condensed_summary": dirty_excerpt,
                }
            ],
        },
        user_email=TEST_USER,
    )

    try:
        async with _make_app_client(db) as client:
            resp = await client.post("/api/v1/signals/dossier/0700.HK")
            assert resp.status_code == 200
            dossier = resp.json()

            # Locate Section 02: Business Model & Supply-Chain Deep Dive
            sec2 = dossier["sections"][1]
            assert sec2["id"] == "business-supply-chain"
            ripple_table = sec2["tables"][0]
            assert ripple_table["title"] == "Supply-Chain & Ecosystem Ripple Matrix"

            entities = [row[0] for row in ripple_table["rows"]]
            assert "SK Hynix" in entities
            assert "SK Telecom" in entities
            assert "SK" not in entities
            for stopword in ("NY", "AI", "US", "HK", "EPS", "PE", "RSI", "SMA", "MACD"):
                assert stopword not in [e.upper() for e in entities]

            sk_hynix_row = next(row for row in ripple_table["rows"] if row[0] == "SK Hynix")
            assert sk_hynix_row[1] == "▼ HEADWIND"
            assert "Order cuts from Tencent/Alibaba" in sk_hynix_row[2]
            assert "Hynix" not in sk_hynix_row[2]

            # Every row's Impact / Transmission Mechanism column must contain ZERO stray arrows or markup
            for row in ripple_table["rows"]:
                impact_cell = row[2]
                for arrow in ("▼", "▲", "◆"):
                    assert arrow not in impact_cell, f"Stray arrow {arrow!r} in impact cell: {impact_cell}"
                assert "[SOURCE:" not in impact_cell.upper()
                assert "**" not in impact_cell
                assert "__" not in impact_cell

            # Section 02 structured fields & filing quote must be free of [SOURCE: and **
            def _assert_clean_plain(value: str | None, ctx: str) -> None:
                if not value:
                    return
                assert "[SOURCE:" not in value.upper(), f"Leaked [SOURCE: in {ctx}: {value}"
                assert "**" not in value, f"Leaked ** in {ctx}: {value}"
                assert "__" not in value, f"Leaked __ in {ctx}: {value}"

            _assert_clean_plain(sec2["title"], "sec2.title")
            _assert_clean_plain(sec2["summary"], "sec2.summary")
            _assert_clean_plain(sec2["key_takeaway"], "sec2.key_takeaway")
            for m in sec2["metrics"]:
                _assert_clean_plain(m["label"], "sec2.metric.label")
                _assert_clean_plain(m["value"], "sec2.metric.value")
                _assert_clean_plain(m["sub"], "sec2.metric.sub")
            for tbl in sec2["tables"]:
                _assert_clean_plain(tbl["title"], "sec2.table.title")
                for row in tbl["rows"]:
                    for cell in row:
                        _assert_clean_plain(cell, "sec2.table.cell")
            for b in sec2["bullets"]:
                _assert_clean_plain(b["lead"], "sec2.bullet.lead")
                _assert_clean_plain(b["detail"], "sec2.bullet.detail")
            for col_card in sec2["columns"]:
                _assert_clean_plain(col_card["title"], "sec2.col.title")
                for item in col_card["items"]:
                    _assert_clean_plain(item, "sec2.col.item")

            # Verify cleaned filing excerpt surfaced cleanly in Section 02
            assert any(
                "Product Launch: Super AI Office" in b["detail"] for b in sec2["bullets"]
            )

            # Verify dossier["sources"] and raw_data_locker sanitized all source summaries/quotes
            assert len(dossier["sources"]) >= 2
            for src in dossier["sources"]:
                _assert_clean_plain(src.get("title"), "dossier.source.title")
                _assert_clean_plain(src.get("summary"), "dossier.source.summary")
                _assert_clean_plain(src.get("quote"), "dossier.source.quote")
                _assert_clean_plain(src.get("section_path"), "dossier.source.section_path")
            assert any(
                src.get("summary") == "Product Launch: Super AI Office."
                for src in dossier["sources"]
            )

            locker = dossier["raw_data_locker"]
            for bucket in ("filings", "news_macro"):
                assert len(locker[bucket]) >= 1
                for item in locker[bucket]:
                    _assert_clean_plain(item.get("title"), f"locker.{bucket}.title")
                    _assert_clean_plain(item.get("summary"), f"locker.{bucket}.summary")
                    _assert_clean_plain(item.get("quote"), f"locker.{bucket}.quote")
                    _assert_clean_plain(item.get("section_path"), f"locker.{bucket}.section_path")
                assert any(
                    item.get("quote") == "Product Launch: Super AI Office."
                    for item in locker[bucket]
                )

            # Verify full_markdown reflects SK Hynix cleanly with zero split SK or [SOURCE:
            assert "| SK Hynix | ▼ HEADWIND | Order cuts from Tencent/Alibaba" in dossier["full_markdown"]
            assert "| SK |" not in dossier["full_markdown"]
            assert "[SOURCE:" not in dossier["full_markdown"].upper()
            assert "**Product Launch:**" not in dossier["full_markdown"]
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_dossier_rebound_below_sma50_directional_price_coherence(
    db: AsyncConnection,
) -> None:
    """
    Cycle 55 Track 55A regression test (Cycle 54 live QA finding on NVDA):
      When spot ($141.22) sits above SMA20 ($139.31) and support ($119.22) but below
      SMA50 ($173.92) and resistance ($164.79):
        - Bull Invalidation MUST sit strictly below spot ($139.31, NEVER $173.92!).
        - Base Invalidation MUST sit strictly below spot ($119.22).
        - Bear Invalidation MUST sit strictly above spot ($164.79, upside reclaim phrasing,
          NEVER a stale/inverted 'Close below $190.00' card risk!).
        - bull_target > spot > bear_target and bull_target > base_target > bear_target hold
          across BULLISH, NEUTRAL, and BEARISH consensus regimes.
    """
    from app.main import app
    from app.schemas.analysis import SignalCardSchema
    from app.services.dossier_service import (
        _build_scenarios,
        _select_base_invalidation_level,
        _select_bear_invalidation_level,
        _select_bull_invalidation_level,
    )

    # 1. Direct unit checks on directional anchor selection & fallback ladders
    assert (
        _select_bull_invalidation_level(141.22, sma_20=139.31, sma_50=173.92, support=119.22)
        == pytest.approx(139.31)
    )
    assert (
        _select_bull_invalidation_level(195.00, sma_20=202.00, sma_50=192.00, support=186.00)
        == pytest.approx(192.00)
    )
    assert (
        _select_bull_invalidation_level(135.00, sma_20=139.31, sma_50=173.92, support=119.22)
        == pytest.approx(119.22)
    )
    assert (
        _select_bull_invalidation_level(110.00, sma_20=139.31, sma_50=173.92, support=119.22)
        == pytest.approx(round(110.00 * 0.96, 2))
    )

    assert (
        _select_base_invalidation_level(141.22, support=119.22, sma_20=139.31)
        == pytest.approx(119.22)
    )
    assert (
        _select_base_invalidation_level(141.22, support=None, sma_20=139.31)
        == pytest.approx(139.31)
    )
    assert (
        _select_base_invalidation_level(135.00, support=140.00, sma_20=139.31)
        == pytest.approx(round(135.00 * 0.92, 2))
    )

    assert (
        _select_bear_invalidation_level(141.22, resistance=164.79, sma_50=173.92, sma_20=139.31)
        == pytest.approx(164.79)
    )
    assert (
        _select_bear_invalidation_level(141.22, resistance=None, sma_50=173.92, sma_20=139.31)
        == pytest.approx(173.92)
    )
    assert (
        _select_bear_invalidation_level(135.00, resistance=None, sma_50=None, sma_20=139.31)
        == pytest.approx(139.31)
    )
    assert (
        _select_bear_invalidation_level(230.00, resistance=225.00, sma_50=192.00, sma_20=202.00)
        == pytest.approx(round(230.00 * 1.05, 2))
    )

    # 2. Direct _build_scenarios checks across BULLISH / NEUTRAL / BEARISH regimes
    spot = 141.22
    price_row = {"ticker": "NVDA", "price": spot, "pe_ratio": 29.8, "currency": "USD"}
    tech_row = {
        "ticker": "NVDA",
        "current_price": spot,
        "sma_20": 139.31,
        "sma_50": 173.92,
        "support_level": 119.22,
        "resistance_level": 164.79,
        "rsi_14": 46.5,
    }
    sample_cards = [
        SignalCardSchema(
            id=1,
            ticker="NVDA",
            signal="BULLISH",
            conviction=4,
            confidence=0.88,
            one_line="CoWoS packaging ramp supports AI server demand recovery.",
            key_catalyst="Hyperscaler rack shipments accelerate in 2H.",
            key_risk="Close below $190.00 invalidates short-term breakout.",
            price_snapshot=[price_row],
            technical_snapshot=[tech_row],
        ),
        SignalCardSchema(
            id=2,
            ticker="NVDA",
            signal="BEARISH",
            conviction=3,
            confidence=0.84,
            one_line="Export curbs and macro rates weigh on near-term multiple expansion.",
            key_catalyst="Higher sovereign yields compress semiconductor multiples.",
            key_risk="Rebound above resistance clears technical overhang.",
            price_snapshot=[price_row],
            technical_snapshot=[tech_row],
        ),
    ]
    cards_by_role = {
        "supply_chain": sample_cards[0],
        "momentum": sample_cards[0],
        "value": sample_cards[0],
        "risk": sample_cards[1],
    }

    for consensus in ("BULLISH", "NEUTRAL", "BEARISH"):
        scenarios = _build_scenarios(
            "NVDA", consensus, cards_by_role, sample_cards, None, price_row, tech_row
        )
        assert [sc.case for sc in scenarios] == ["Bull", "Base", "Bear"]
        assert sum(sc.probability_pct for sc in scenarios) == 100
        bull, base, bear = scenarios

        assert bull.target_price is not None and base.target_price is not None and bear.target_price is not None
        assert bull.target_price > base.target_price > bear.target_price
        assert bull.target_price > spot > bear.target_price
        assert bull.expected_return_pct is not None and bull.expected_return_pct > 0
        assert bear.expected_return_pct is not None and bear.expected_return_pct < 0

        # Probability-weighted EV sits cleanly within [bear, bull]
        ev = sum((sc.target_price or 0.0) * (sc.probability_pct / 100.0) for sc in scenarios)
        assert bear.target_price < ev < bull.target_price

        # Directional invalidation assertions
        assert "$139.31" in bull.invalidation
        assert "$173.92" not in bull.invalidation
        assert "$119.22" in base.invalidation
        assert "$173.92" not in base.invalidation
        assert "$164.79" in bear.invalidation
        assert "above $164.79" in bear.invalidation.lower()
        assert "close below" not in bear.invalidation.lower()
        assert "$190.00" not in bear.invalidation

    # 3. End-to-end Stage-2 synthesis via FastAPI route in rebound-below-SMA50 regime
    await agent_repo.ensure_builtin_agents(db)
    agents = await agent_repo.list_agents(db)
    by_name = {a.name: a.id for a in agents}

    for idx, (desk_name, sig, conv, risk_txt) in enumerate(
        [
            ("Supply Chain Analyst", "BULLISH", 4, "Order deferrals across hyperscale OEMs."),
            ("Momentum Analyst", "BULLISH", 4, "Close below $190.00 invalidates short-term breakout."),
            ("Value Analyst", "NEUTRAL", 3, "Gross margin slippage below 68%."),
            ("Risk Analyst", "BEARISH", 3, "Export-licensing clarity clears overhang."),
        ]
    ):
        await signal_repo.create_signal_card(
            db,
            ticker="NVDA",
            run_id=f"run-rebound-55a-{idx}",
            agent_id=by_name[desk_name],
            signal=sig,  # type: ignore[arg-type]
            conviction=conv,
            one_line=f"{desk_name} notes NVDA rebounding off $139.31 20-day SMA.",
            key_catalyst="AI server demand remains resilient after pullback.",
            key_risk=risk_txt,
            confidence=0.88,
            validation_score="PASSED",
            raw_pipeline_state={
                "prices": [price_row],
                "technicals": [tech_row],
            },
            user_email=TEST_USER,
        )

    try:
        async with _make_app_client(db) as client:
            resp = await client.post("/api/v1/signals/dossier/NVDA")
            assert resp.status_code == 200
            dossier = resp.json()

            bull, base, bear = dossier["scenarios"]
            assert "$139.31" in bull["invalidation"]
            assert "$173.92" not in bull["invalidation"]
            assert "$119.22" in base["invalidation"]
            assert "$164.79" in bear["invalidation"]
            assert "close below" not in bear["invalidation"].lower()
            assert bull["target_price"] > spot > bear["target_price"]
            assert bull["target_price"] > base["target_price"] > bear["target_price"]

            # No section or markdown may cite 'below $173.92' when spot ($141.22) is already below SMA50
            assert "below $173.92" not in dossier["full_markdown"].lower()
            assert "below 20d/50d sma ($173.92)" not in dossier["full_markdown"].lower()
            assert "breach 50d sma ($173.92)" not in dossier["full_markdown"].lower()
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_dossier_cross_run_newest_snapshot_precedence(
    db: AsyncConnection,
) -> None:
    """
    Cycle 55 Track 55A regression test:
      When an older high-conviction seeded run ($196.40, SMA50 $192.10, 8/8 fields)
      coexists with a newer valid live run ($141.22, SMA20 $139.31, SMA50 $173.92,
      support $119.22, resistance $164.79, lower conviction & missing P/E), Stage-2
      MUST anchor spot, SMAs, support, resistance, audit claims, raw data locker, and
      scenarios strictly on the newest card's snapshot ($141.22).
    """
    from sqlalchemy import update

    from app.db.tables import signal_cards
    from app.main import app
    from app.schemas.analysis import SignalCardSchema
    from app.services.dossier_service import _extract_coherent_snapshots

    # 1. Direct unit checks (both list orderings & id tie-breaking)
    older_rich_card = SignalCardSchema(
        id=10,
        ticker="NVDA",
        signal="BULLISH",
        conviction=5,
        confidence=0.95,
        one_line="Older seeded high-conviction thesis at $196.40.",
        created_at="2026-06-11T09:00:00Z",
        price_snapshot=[
            {
                "ticker": "NVDA",
                "price": 196.40,
                "pe_ratio": 31.4,
                "market_cap": 4.82e12,
                "change_1w_pct": -2.4,
                "currency": "USD",
            }
        ],
        technical_snapshot=[
            {
                "ticker": "NVDA",
                "current_price": 196.40,
                "sma_20": 194.83,
                "sma_50": 192.10,
                "support_level": 186.34,
                "resistance_level": 207.20,
                "rsi_14": 54.2,
                "trend": "uptrend",
            }
        ],
    )
    newer_live_card = SignalCardSchema(
        id=11,
        ticker="NVDA",
        signal="NEUTRAL",
        conviction=3,
        confidence=0.85,
        one_line="Newer live pullback thesis at $141.22.",
        created_at="2026-06-12T09:00:00Z",
        price_snapshot=[{"ticker": "NVDA", "price": 141.22, "currency": "USD"}],
        technical_snapshot=[
            {
                "ticker": "NVDA",
                "current_price": 141.22,
                "sma_20": 139.31,
                "sma_50": 173.92,
                "support_level": 119.22,
                "resistance_level": 164.79,
                "rsi_14": 46.1,
            }
        ],
    )

    for ordered_pair in ([older_rich_card, newer_live_card], [newer_live_card, older_rich_card]):
        p_row, t_row = _extract_coherent_snapshots(ordered_pair, "NVDA")
        assert p_row is not None and t_row is not None
        assert p_row["price"] == pytest.approx(141.22)
        assert "pe_ratio" not in p_row  # Must NOT bleed stale $196.40 P/E across >15% price shift
        assert t_row["sma_20"] == pytest.approx(139.31)
        assert t_row["sma_50"] == pytest.approx(173.92)
        assert t_row["support_level"] == pytest.approx(119.22)
        assert t_row["resistance_level"] == pytest.approx(164.79)

    # Same created_at timestamp -> higher card.id wins deterministically
    same_ts_older = older_rich_card.model_copy(update={"id": 20, "created_at": "2026-06-12T09:00:00Z"})
    same_ts_newer = newer_live_card.model_copy(update={"id": 21, "created_at": "2026-06-12T09:00:00Z"})
    p_tie, t_tie = _extract_coherent_snapshots([same_ts_older, same_ts_newer], "NVDA")
    assert p_tie is not None and t_tie is not None
    assert p_tie["price"] == pytest.approx(141.22)
    assert t_tie["sma_20"] == pytest.approx(139.31)

    # 2. End-to-end DB + API check: older seeded board ($196.40) + newer live card ($141.22)
    older_ids = await _seed_nvda_stage1_board(db)
    yesterday = datetime.now(timezone.utc) - timedelta(days=1)
    await db.execute(
        update(signal_cards)
        .where(signal_cards.c.id.in_(older_ids))
        .values(created_at=yesterday)
    )

    agents = await agent_repo.list_agents(db)
    by_name = {a.name: a.id for a in agents}
    await signal_repo.create_signal_card(
        db,
        ticker="NVDA",
        run_id="run-live-nvda-141",
        agent_id=by_name["Momentum Analyst"],
        signal="NEUTRAL",
        conviction=3,
        one_line="Live session bounce stabilizes above 20d SMA ($139.31) below 50d SMA ($173.92).",
        key_catalyst="Intraday buyers defend $139.31 shelf.",
        key_risk="Weekly close below $119.22 breaks pullback base.",
        confidence=0.87,
        validation_score="PASSED",
        raw_pipeline_state={
            "prices": [{"ticker": "NVDA", "price": 141.22, "currency": "USD"}],
            "technicals": [
                {
                    "ticker": "NVDA",
                    "current_price": 141.22,
                    "sma_20": 139.31,
                    "sma_50": 173.92,
                    "support_level": 119.22,
                    "resistance_level": 164.79,
                    "rsi_14": 46.1,
                }
            ],
        },
        user_email=TEST_USER,
    )

    try:
        async with _make_app_client(db) as client:
            resp = await client.post("/api/v1/signals/dossier/NVDA")
            assert resp.status_code == 200
            dossier = resp.json()

            claims_by_name = {c["claim"]: c for c in dossier["audit_claims"]}
            assert claims_by_name["NVDA Spot Price"]["observed_value"] == "$141.22"
            assert claims_by_name["NVDA 20-day SMA"]["observed_value"] == "$139.31"
            assert claims_by_name["NVDA 50-day SMA"]["observed_value"] == "$173.92"
            assert claims_by_name["NVDA Support Level"]["observed_value"] == "$119.22"
            assert claims_by_name["NVDA Resistance Level"]["observed_value"] == "$164.79"

            locker = dossier["raw_data_locker"]
            assert locker["prices"][0]["price"] == pytest.approx(141.22)
            assert locker["technicals"][0]["sma_20"] == pytest.approx(139.31)
            assert locker["technicals"][0]["sma_50"] == pytest.approx(173.92)
            assert locker["technicals"][0]["support_level"] == pytest.approx(119.22)
            assert locker["technicals"][0]["resistance_level"] == pytest.approx(164.79)

            bull, base, bear = dossier["scenarios"]
            assert "$139.31" in bull["invalidation"]
            assert "$173.92" not in bull["invalidation"]
            assert "$192.10" not in bull["invalidation"]
            assert "$119.22" in base["invalidation"]
            assert "$164.79" in bear["invalidation"]
            assert "close below" not in bear["invalidation"].lower()
            assert "$190.00" not in bear["invalidation"]
            assert bull["target_price"] > 141.22 > bear["target_price"]
            assert bull["target_price"] > base["target_price"] > bear["target_price"]
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_dossier_standard_uptrend_regime_usd_and_hkd_currencies(
    db: AsyncConnection,
) -> None:
    """
    Cycle 55 Track 55A regression test:
      Standard uptrend regime (spot=210, sma_20=202, sma_50=192, support=186, resistance=225)
      must preserve crisp directional coherence and currency formatting for both US ($) and
      HKEX (HK$) tickers.
    """
    from app.main import app

    await agent_repo.ensure_builtin_agents(db)
    agents = await agent_repo.list_agents(db)
    by_name = {a.name: a.id for a in agents}

    cases = [
        ("NVDA", "USD", "$"),
        ("0700.HK", "HKD", "HK$"),
    ]

    for ticker, currency, prefix in cases:
        for idx, (desk_name, sig, conv) in enumerate(
            [
                ("Supply Chain Analyst", "BULLISH", 5),
                ("Momentum Analyst", "BULLISH", 4),
                ("Value Analyst", "NEUTRAL", 3),
                ("Risk Analyst", "BEARISH", 3),
            ]
        ):
            await signal_repo.create_signal_card(
                db,
                ticker=ticker,
                run_id=f"run-uptrend-{ticker}-{idx}",
                agent_id=by_name[desk_name],
                signal=sig,  # type: ignore[arg-type]
                conviction=conv,
                one_line=f"{ticker} trends cleanly above 20d ({prefix}202.00) and 50d ({prefix}192.00) SMAs.",
                key_catalyst="Sustained institutional accumulation and earnings momentum.",
                key_risk=f"Close below {prefix}186.00 breaks structural uptrend support.",
                confidence=0.90,
                validation_score="PASSED",
                raw_pipeline_state={
                    "prices": [
                        {
                            "ticker": ticker,
                            "price": 210.00,
                            "pe_ratio": 24.5,
                            "market_cap": 2.40e12,
                            "currency": currency,
                        }
                    ],
                    "technicals": [
                        {
                            "ticker": ticker,
                            "current_price": 210.00,
                            "sma_20": 202.00,
                            "sma_50": 192.00,
                            "support_level": 186.00,
                            "resistance_level": 225.00,
                            "rsi_14": 58.4,
                            "trend": "uptrend",
                        }
                    ],
                },
                user_email=TEST_USER,
            )

    try:
        async with _make_app_client(db) as client:
            for ticker, _currency, prefix in cases:
                resp = await client.post(f"/api/v1/signals/dossier/{ticker}")
                assert resp.status_code == 200
                dossier = resp.json()

                bull, base, bear = dossier["scenarios"]
                assert sum(sc["probability_pct"] for sc in dossier["scenarios"]) == 100
                assert bull["target_price"] > base["target_price"] > bear["target_price"]
                assert bull["target_price"] > 210.00 > bear["target_price"]
                assert bull["expected_return_pct"] > 0
                assert bear["expected_return_pct"] < 0

                assert f"{prefix}202.00" in bull["invalidation"]
                assert f"{prefix}186.00" in base["invalidation"]
                assert f"{prefix}225.00" in bear["invalidation"]
                assert f"above {prefix}225.00" in bear["invalidation"]
                assert f"{prefix}225.00" in bull["trigger"]
                assert f"{prefix}186.00" in bear["trigger"]

                # Currency prefix consistency in full_markdown
                assert f"{prefix}210.00" in dossier["full_markdown"]
                assert f"{prefix}202.00" in dossier["full_markdown"]
                assert f"{prefix}192.00" in dossier["full_markdown"]
                assert f"{prefix}186.00" in dossier["full_markdown"]
                assert f"{prefix}225.00" in dossier["full_markdown"]
                if prefix == "HK$":
                    # Ensure HK$ ticker scenarios never drop the HK prefix on price levels
                    for sc in dossier["scenarios"]:
                        assert not re.search(r"(?<!HK)\$\d", sc["trigger"])
                        assert not re.search(r"(?<!HK)\$\d", sc["invalidation"])
    finally:
        app.dependency_overrides.clear()


# ── Optional BYO LLM Preflight Resilience (Cycle 212A) ─────────────


@pytest.mark.asyncio
async def test_optional_byo_enrich_skips_call_llm_fast_when_preflight_offline() -> None:
    """When check_llm_health fails, _optional_byo_enrich_executive_summary returns None immediately without calling call_llm_fast."""
    from agents.llm_client import LLMHealthCheckError
    from app.schemas.analysis import DossierSection
    from app.services.dossier_service import _optional_byo_enrich_executive_summary

    sections = [
        DossierSection(
            id="executive-summary",
            title="Executive Summary & Investment Thesis",
            summary="Consensus overview.",
            markdown="Spot $196.40 sits above 50-day SMA $192.10.",
            word_count=200,
        )
    ]
    llm_creds = {
        "api_key": "ollama",
        "base_url": "http://127.0.0.1:11434/v1",
        "model": "qwen2.5:7b",
    }

    with (
        patch(
            "agents.llm_client.check_llm_health",
            side_effect=LLMHealthCheckError("Cannot connect to local engine at http://127.0.0.1:11434/v1."),
        ) as health_mock,
        patch("agents.llm_client.call_llm_fast") as llm_mock,
    ):
        result = await _optional_byo_enrich_executive_summary(
            ticker="NVDA",
            base_summary="NVDA carries a BULLISH consensus across 4 specialist desks.",
            sections=sections,
            llm_creds=llm_creds,
        )

    assert result is None
    health_mock.assert_called_once_with(
        timeout=3,
        api_key="ollama",
        base_url="http://127.0.0.1:11434/v1",
        model="qwen2.5:7b",
    )
    llm_mock.assert_not_called()


@pytest.mark.asyncio
async def test_optional_byo_enrich_returns_polished_prose_when_preflight_succeeds() -> None:
    """When check_llm_health succeeds, _optional_byo_enrich_executive_summary invokes call_llm_fast and returns enriched prose."""
    from app.schemas.analysis import DossierSection
    from app.services.dossier_service import _optional_byo_enrich_executive_summary

    sections = [
        DossierSection(
            id="executive-summary",
            title="Executive Summary & Investment Thesis",
            summary="Consensus overview.",
            markdown="Spot $196.40 sits above 50-day SMA $192.10.",
            word_count=200,
        )
    ]
    llm_creds = {
        "api_key": "sk-byo-test-key",
        "base_url": "https://api.openai.com/v1",
        "model": "gpt-4o-mini",
    }
    polished_text = (
        "NVIDIA Corporation (NVDA) carries a BULLISH 4-desk consensus at $196.40 with 92% audited evidence [1]. "
        "TSMC CoWoS-L allocation and 70%+ gross margins underpin upside above $207.20 [2]. "
        "Strict invalidation discipline sits at $190.00 support."
    )

    with (
        patch("agents.llm_client.check_llm_health", return_value=True) as health_mock,
        patch("agents.llm_client.call_llm_fast", return_value=polished_text) as llm_mock,
    ):
        result = await _optional_byo_enrich_executive_summary(
            ticker="NVDA",
            base_summary="NVDA carries a BULLISH consensus across 4 specialist desks.",
            sections=sections,
            llm_creds=llm_creds,
        )

    assert result == (polished_text, "gpt-4o-mini")
    health_mock.assert_called_once_with(
        timeout=3,
        api_key="sk-byo-test-key",
        base_url="https://api.openai.com/v1",
        model="gpt-4o-mini",
    )
    llm_mock.assert_called_once()
