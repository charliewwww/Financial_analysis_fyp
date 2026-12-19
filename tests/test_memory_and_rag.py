"""
Comprehensive offline tests for MarketPulse v2 RAG, PageIndex, Agent Memory,
and Verified Citation Grounding:

  1. Hierarchical PageIndex (`vectordb/page_index.py`) — SEC Item/page parsing,
     TOC construction, two-stage tree navigation, verbatim quote grounding.
  2. Hybrid BM25+ & Dense Vector RRF (`vectordb/hybrid_retriever.py`) — CJK bigram
     tokenization, dotted HKEX tickers (`0700.HK`), FRED codes (`DGS10`),
     reciprocal rank fusion, canonical URL/title dedup, recency decay, PIT cutoff.
  3. Persistent Multi-Tier Agent Memory (`vectordb/memory_store.py`) — disk
     round-trip persistence, episodic/semantic recall, strict zero-lookahead
     cutoff exclusion + unsettled-outcome masking before ranking.
  4. Multi-Hop Agentic RAG (`vectordb/agentic_rag.py`) — 4-pillar orchestration,
     automatic 2nd-hop alias reformulation on sparse CJK corpora, citation numbering.
  5. Verified Citation Grounder (`utils/citation_grounder.py`) — `[1]`,
     `[SOURCE: SEC NVDA 10-Q · p.14]`, `[SOURCE: FRED DGS10]`, compound tags,
     explicit `[ESTIMATE]`/`unverified` exemption, fabricated citation flagging.
"""

from __future__ import annotations

import tempfile
from pathlib import Path

from vectordb.page_index import build_page_index, build_page_index_from_filing
from vectordb.hybrid_retriever import (
    BM25Index,
    apply_recency_decay,
    hybrid_search,
    reciprocal_rank_fusion,
    tokenize_hybrid,
)
from vectordb.memory_store import AgentMemoryStore, EpisodicMemory, SemanticFact
from vectordb.agentic_rag import format_agentic_evidence_for_prompt, run_agentic_rag
from utils.citation_grounder import CitationRegistry, ground_and_verify_citations


SAMPLE_10Q_TEXT = (
    "--- Page 1 ---\n"
    "Item 1. Business Overview\n"
    "NVIDIA designs accelerated computing platforms for AI data centers and gaming.\n\n"
    "--- Page 14 ---\n"
    "Item 2. Management's Discussion and Analysis of Financial Condition and Results of Operations\n"
    "Data Center revenue reached $39.1 billion, up 42% year-over-year, driven by Blackwell "
    "architecture racks and InfiniBand networking. GAAP gross margin was 71.3%.\n\n"
    "--- Page 28 ---\n"
    "Item 1A. Risk Factors\n"
    "Export Controls and Customer Concentration: Four direct cloud customers represented 46% "
    "of total revenue. Additional U.S. BIS export licensing restrictions on China shipments "
    "could materially impact Data Center revenue.\n"
)


# ── 1. Hierarchical PageIndex ─────────────────────────────────────────

class TestPageIndex:
    def test_builds_section_tree_and_toc_with_exact_pages(self):
        tree = build_page_index(
            SAMPLE_10Q_TEXT,
            doc_id="nvda-10q",
            title="NVIDIA Form 10-Q",
            ticker="NVDA",
            filing_type="10-Q",
            published="2026-05-28",
            source_url="https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
        )
        pages = tree.all_pages()
        assert len(pages) >= 3
        assert {p.page_number for p in pages} >= {1, 14, 28}
        toc = tree.table_of_contents()
        assert isinstance(toc, list) and len(toc) >= 3
        titles = " | ".join(entry.get("title", "") for entry in toc)
        assert "Item 2" in titles
        assert "Item 1A" in titles

    def test_navigates_to_exact_section_and_page_with_quote(self):
        filing = {
            "ticker": "NVDA",
            "filing_type": "10-Q",
            "date": "2026-05-28",
            "url": "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
            "text": SAMPLE_10Q_TEXT,
        }
        tree = build_page_index_from_filing(filing)

        rev_hits = tree.navigate("Data Center revenue $39.1 billion GAAP gross margin 71.3%", top_k=2)
        assert rev_hits
        assert rev_hits[0]["page_number"] == 14
        assert "Item 2" in rev_hits[0]["section_path"]
        assert "39.1" in rev_hits[0]["quote"]

        risk_hits = tree.navigate("BIS export licensing restrictions four cloud customers 46%", top_k=2)
        assert risk_hits
        assert risk_hits[0]["page_number"] == 28
        assert "Item 1A" in risk_hits[0]["section_path"]
        assert "46%" in risk_hits[0]["quote"]


# ── 2. Hybrid BM25+ & Dense Vector RRF ───────────────────────────────

class TestHybridRetriever:
    def test_tokenizes_hkex_tickers_fred_codes_and_cjk_bigrams(self):
        tokens = tokenize_hybrid("騰訊控股 0700.HK 遊戲收入 DGS10 10-Q")
        assert "0700.hk" in tokens
        assert "dgs10" in tokens
        assert "10-q" in tokens
        assert "騰訊" in tokens
        assert "遊戲" in tokens

    def test_bm25_and_rrf_recover_exact_hkex_cjk_and_macro_codes(self):
        corpus = [
            {"id": "a", "title": "騰訊控股 (0700.HK) 首季遊戲流水按年增14%", "text": "微信視頻號廣告收入急升，持續回購", "published": "2026-06-10", "url": "https://hket.com/0700"},
            {"id": "b", "title": "FRED DGS10 10-Year Treasury Yield climbs to 4.55%", "text": "Macro series DGS10 rose on sticky CPIAUCSL", "published": "2026-06-10", "url": "https://fred.stlouisfed.org/series/DGS10"},
            {"id": "c", "title": "Broad China internet ETFs trade flat", "text": "Generic Asian tech flows unchanged", "published": "2026-06-09", "url": "https://reuters.com/china-etf"},
        ]
        bm25 = BM25Index()
        bm25.add_documents(corpus)

        cjk_hits = bm25.search("騰訊 0700.HK 遊戲", top_k=3)
        assert cjk_hits and cjk_hits[0]["id"] == "a"

        fred_hits = bm25.search("FRED DGS10 CPIAUCSL", top_k=3)
        assert fred_hits and fred_hits[0]["id"] == "b"

        fused = reciprocal_rank_fusion([cjk_hits, [{"id": "c", "score": 0.9}, {"id": "a", "score": 0.6}]])
        assert fused[0]["id"] == "a"
        assert fused[0]["retrieval_method"] == "hybrid_rrf"

    def test_hybrid_search_deduplicates_and_enforces_pit_cutoff(self):
        corpus = [
            {"id": "ok1", "title": "NVDA Blackwell rack orders surge", "text": "TSMC CoWoS demand rises", "published": "2026-06-10", "url": "https://reuters.com/nvda?utm_source=x"},
            {"id": "dup1", "title": "NVDA Blackwell rack orders surge", "text": "TSMC CoWoS demand rises", "published": "2026-06-10", "url": "https://reuters.com/nvda"},
            {"id": "future1", "title": "NVDA July 8 Q3 surprise rally", "text": "NVDA jumped 3.47% on July 8", "published": "2026-07-08", "url": "https://tradingkey.com/nvda-future"},
        ]
        results = hybrid_search("NVDA Blackwell July 8", corpus=corpus, as_of_date="2026-06-11", top_k=5)
        ids = [r["id"] for r in results]
        assert "future1" not in ids
        assert len(ids) == 1
        assert ids[0] == "ok1"

    def test_recency_decay_prefers_fresher_equal_score_doc(self):
        hits = [
            {"id": "old", "score": 0.8, "published": "2026-01-01"},
            {"id": "fresh", "score": 0.8, "published": "2026-06-10"},
        ]
        ranked = apply_recency_decay(hits, reference_date="2026-06-11", half_life_days=14)
        assert ranked[0]["id"] == "fresh"
        assert ranked[0]["score"] > ranked[1]["score"]


# ── 3. Persistent Multi-Tier Agent Memory (Zero-Lookahead) ───────────

class TestAgentMemoryStore:
    def test_persistence_round_trip_and_strict_zero_lookahead(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            mem_path = Path(tmpdir) / "agent_memory.json"
            store = AgentMemoryStore(mem_path)

            # Settled prior episode (May 28 + 7d = June 4 <= June 11)
            store.add_episode(EpisodicMemory(
                memory_id="ep-settled",
                ticker="NVDA",
                agent_name="Supply Chain Analyst",
                created_at="2026-05-28",
                signal="BULLISH",
                conviction=4,
                thesis="CoWoS capacity ramp supports data center shipments.",
                catalyst="TSMC packaging checks",
                invalidation="Close below $190",
                outcome_change_pct=4.1,
                outcome_correct=True,
                lesson="Confirmed foundry checks paired with volume >1.1x have high follow-through.",
            ))
            # Unsettled recent episode (June 8 + 7d = June 15 > June 11 -> outcome MUST be masked!)
            store.add_episode(EpisodicMemory(
                memory_id="ep-unsettled",
                ticker="NVDA",
                agent_name="Momentum Analyst",
                created_at="2026-06-08",
                signal="BULLISH",
                conviction=3,
                thesis="MACD bullish crossover near 50-day SMA.",
                catalyst="Momentum recovery",
                invalidation="Close below $192",
                outcome_change_pct=-7.1,
                outcome_correct=False,
                lesson="SECRET FUTURE OUTCOME LESSON MUST BE MASKED",
            ))
            # Future episode (June 18 > June 11 -> MUST be completely excluded!)
            store.add_episode(EpisodicMemory(
                memory_id="ep-future",
                ticker="NVDA",
                agent_name="Risk Analyst",
                created_at="2026-06-18",
                signal="BEARISH",
                conviction=4,
                thesis="FUTURE EPISODE MUST NOT APPEAR",
                catalyst="Post-cutoff event",
                invalidation="N/A",
                outcome_change_pct=-5.0,
                outcome_correct=True,
                lesson="FUTURE LESSON",
            ))
            store.upsert_fact(SemanticFact(
                fact_id="sf-old",
                ticker="NVDA",
                category="supply_chain",
                fact="TSMC is sole advanced CoWoS supplier for Blackwell GPUs.",
                source="SEC 10-K",
                confidence=0.95,
                created_at="2026-04-01",
                updated_at="2026-04-01",
            ))
            store.upsert_fact(SemanticFact(
                fact_id="sf-future",
                ticker="NVDA",
                category="risk",
                fact="FUTURE SEMANTIC FACT",
                source="Future",
                confidence=0.9,
                created_at="2026-06-20",
                updated_at="2026-06-20",
            ))

            # Reload from disk into a fresh instance
            reloaded = AgentMemoryStore(mem_path)
            assert reloaded.stats()["total_episodes"] == 3
            assert reloaded.stats()["total_facts"] == 2

            episodes = reloaded.recall_episodic("NVDA", query="CoWoS MACD", as_of_date="2026-06-11", limit=10)
            by_id = {e.memory_id: e for e in episodes}
            assert "ep-future" not in by_id
            assert "ep-settled" in by_id
            assert by_id["ep-settled"].outcome_correct is True
            assert "foundry checks" in by_id["ep-settled"].lesson

            assert "ep-unsettled" in by_id
            assert by_id["ep-unsettled"].outcome_change_pct is None
            assert by_id["ep-unsettled"].outcome_correct is None
            assert by_id["ep-unsettled"].lesson == ""

            facts = reloaded.recall_semantic("NVDA", as_of_date="2026-06-11", limit=10)
            assert [f.fact_id for f in facts] == ["sf-old"]


# ── 4. Multi-Hop Agentic RAG ─────────────────────────────────────────

class TestAgenticRag:
    def test_four_pillars_and_second_hop_cjk_recovery(self):
        cjk_articles = [
            {
                "title": "騰訊首季遊戲業務強勁復甦，微信視頻號廣告收入急升",
                "summary": "騰訊持續執行每日股份回購，高毛利廣告業務拉動整體盈利。",
                "source": "HKET",
                "link": "https://hket.com/tencent-q1",
                "published": "2026-06-10",
            }
        ]
        filings = [
            {
                "ticker": "0700.HK",
                "filing_type": "HKEX-Q1",
                "date": "2026-05-15",
                "url": "https://www1.hkexnews.hk/0700-q1.pdf",
                "text": "--- Page 8 ---\n# Management Discussion and Analysis\nWeChat Video Accounts gross margin reached 53.1%.",
            }
        ]
        mem = AgentMemoryStore()
        mem.add_episode(EpisodicMemory(
            memory_id="ep-hk-1",
            ticker="0700.HK",
            agent_name="Value Analyst",
            created_at="2026-05-20",
            signal="BULLISH",
            conviction=4,
            thesis="Buybacks anchor downside.",
            catalyst="HK$100B buyback",
            invalidation="Close below HK$360",
            outcome_change_pct=3.1,
            outcome_correct=True,
            lesson="Consistent buybacks support HK mega-cap tech.",
        ))

        bundle = run_agentic_rag(
            "0700.HK",
            sector_name="HK China Tech",
            sector_keywords=["gaming"],
            articles=cjk_articles,
            filings=filings,
            memory_store=mem,
            as_of_date="2026-06-11",
            max_items=10,
        )

        assert bundle.stats["second_hop_triggers"] >= 1
        assert bundle.stats["page_index"] >= 1
        assert bundle.stats["episodic_memory"] >= 1
        assert any("騰訊" in str(it.get("title", "")) for it in bundle.evidence_items)

        prompt_block = format_agentic_evidence_for_prompt(bundle, max_chars=4000)
        assert "[1]" in prompt_block
        assert "PageIndex" in prompt_block


# ── 5. Verified Citation Grounder ────────────────────────────────────

class TestCitationGrounder:
    def test_verifies_multi_channel_citations_and_flags_fabricated_ones(self):
        articles = [
            {
                "title": "TSMC ramps CoWoS capacity for NVIDIA Blackwell",
                "source": "Reuters",
                "link": "https://www.reuters.com/tech/tsmc-cowos",
                "published": "2026-06-10",
                "summary": "CoWoS-L packaging output expands 80% YoY.",
            }
        ]
        filings = [
            {
                "ticker": "NVDA",
                "filing_type": "10-Q",
                "date": "2026-05-28",
                "url": "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
                "text": SAMPLE_10Q_TEXT,
            }
        ]
        prices = [{"ticker": "NVDA", "price": 204.87, "change_1w_pct": 2.1}]
        technicals = [{"ticker": "NVDA", "rsi_14": 54.2, "sma_50": 192.10}]
        macro = {
            "_meta": {"api_status": "ok"},
            "treasury_10y": {"value": 4.55, "name": "10-Year Treasury Yield", "date": "2026-06-10"},
        }

        bundle = run_agentic_rag(
            "NVDA",
            sector_name="AI & Semiconductors",
            articles=articles,
            filings=filings,
            as_of_date="2026-06-11",
        )
        analysis = (
            "NVIDIA Data Center revenue hit $39.1B [SOURCE: SEC NVDA 10-Q · p.14] "
            "supported by TSMC packaging checks [1] and [SOURCE: Reuters]. "
            "Technicals show RSI at 54.2 [SOURCE: Yahoo Finance OHLCV/Technicals], "
            "while 10Y yields sit at 4.55% [SOURCE: FRED DGS10]. "
            "Next-quarter channel check [SOURCE: estimate]. "
            "Rumored merger talks [SOURCE: Totally Fabricated Daily]."
        )
        report = ground_and_verify_citations(
            analysis,
            articles=articles,
            filings=filings,
            prices=prices,
            technicals=technicals,
            macro_data=macro,
            evidence_items=bundle.evidence_items,
        )

        # 5 verified real sources, 1 fabricated flagged, 1 explicit estimate exempted
        assert report.verified_count == 5
        assert report.unverified_count == 1
        assert any("Totally Fabricated Daily" in lbl for lbl in report.unverified_labels)
        assert not any("estimate" in lbl.lower() for lbl in report.unverified_labels)
        assert report.grounding_rate is not None and 0.8 <= report.grounding_rate < 0.9

        # Check referenced_sources carries rich PageIndex metadata
        sec_sources = [s for s in report.referenced_sources if s.get("source_type") in ("filing", "sec_filing")]
        assert sec_sources
        assert any(s.get("page_number") == 14 for s in sec_sources)
