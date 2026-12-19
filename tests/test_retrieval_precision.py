"""Retrieval precision, canonical deduplication, and HKEX CJK matching tests.

Runs 100% offline with zero ChromaDB network or LLM dependencies.
"""

from __future__ import annotations

from data_sources.rss_fetcher import _google_news_queries, _title_tokens
from vectordb.chroma_store import (
    _canonical_link,
    _canonical_title,
    _tickers_mentioned,
    filter_retrieved_hits,
)


_TWENTY_TICKER_FIXTURES = [
    ("NVDA", "NVIDIA", "NVIDIA launches next-gen Rubin AI rack"),
    ("TSM", "TSMC", "TSMC expands 2nm CoWoS packaging capacity"),
    ("AMD", "Advanced Micro", "AMD MI350 accelerator gains cloud orders"),
    ("MSFT", "Microsoft", "Microsoft Azure AI growth accelerates"),
    ("GOOGL", "Alphabet", "Alphabet cloud revenue beats consensus"),
    ("META", "Meta Platforms", "Meta Platforms lifts datacenter capex"),
    ("AMZN", "Amazon", "Amazon AWS custom Trainium rollout"),
    ("AAPL", "Apple", "Apple services margin hits record"),
    ("TSLA", "Tesla", "Tesla Q2 deliveries top estimates"),
    ("LLY", "Eli Lilly", "Eli Lilly GLP-1 supply expands"),
    ("AVGO", "Broadcom", "Broadcom custom ASIC backlog grows"),
    ("CRWD", "CrowdStrike", "CrowdStrike annual recurring revenue rises"),
    ("PANW", "Palo Alto", "Palo Alto Networks platformization wins"),
    ("0700.HK", "騰訊", "騰訊遊戲與微信廣告收入增長強勁"),
    ("9988.HK", "阿里巴巴", "阿里巴巴雲端AI業務帶動盈利改善"),
    ("1299.HK", "友邦", "友邦保險香港新業務價值錄得雙位數增長"),
    ("0005.HK", "滙豐", "滙豐公布新一輪股份回購計劃"),
    ("3690.HK", "美團", "美團外賣訂單量創季度新高"),
    ("1810.HK", "小米", "小米電動車交付量超市場預期"),
    ("1211.HK", "比亞迪", "比亞迪海外新能源車銷量持續攀升"),
]


class TestRetrievalPrecision20Tickers:
    def test_zero_cross_ticker_contamination_across_20_tickers(self):
        """Every focus ticker should retain only its own hits and drop decoy hits."""
        for idx, (ticker, alias, headline) in enumerate(_TWENTY_TICKER_FIXTURES):
            decoy_ticker, _decoy_alias, decoy_headline = _TWENTY_TICKER_FIXTURES[(idx + 1) % len(_TWENTY_TICKER_FIXTURES)]
            hits = [
                # Valid primary hit
                {
                    "ticker": ticker,
                    "title": f"{headline} - Reuters",
                    "link": f"https://example.com/{ticker.lower()}/1?utm_source=gn&oc=5",
                    "score": 0.82,
                    "text": f"{alias} quarterly update",
                },
                # Syndicated duplicate with tracking params and different publisher suffix
                {
                    "ticker": ticker,
                    "title": f"{headline} - Yahoo Finance",
                    "link": f"https://example.com/{ticker.lower()}/1?fbclid=abc123",
                    "score": 0.78,
                    "text": f"{alias} quarterly update",
                },
                # Cross-ticker decoy that should be filtered out
                {
                    "ticker": decoy_ticker,
                    "title": decoy_headline,
                    "link": f"https://example.com/{decoy_ticker.lower()}/9",
                    "score": 0.95,
                    "text": decoy_headline,
                },
                # Low-similarity noise hit below floor
                {
                    "ticker": ticker,
                    "title": f"{headline} peripheral mention",
                    "link": f"https://example.com/{ticker.lower()}/noise",
                    "score": 0.15,
                    "text": "weak match",
                },
            ]
            kept, dropped = filter_retrieved_hits(hits, tickers=[ticker], kind="news")
            assert len(kept) == 1, f"{ticker}: expected 1 kept hit, got {kept}"
            assert kept[0]["ticker"] == ticker
            assert dropped == 1, f"{ticker}: expected 1 duplicate dropped, got {dropped}"

    def test_cjk_company_names_resolve_to_hk_tickers(self):
        assert "0700.HK" in _tickers_mentioned("騰訊控股公布季度業績")
        assert "9988.HK" in _tickers_mentioned("阿里巴巴回購股份")
        assert "1299.HK" in _tickers_mentioned("友邦新業務價值上升")
        assert "0005.HK" in _tickers_mentioned("滙豐宣派中期息")


class TestCanonicalDeduplication:
    def test_canonical_link_strips_tracking_params_and_fragment(self):
        a = _canonical_link("https://www.reuters.com/tech/nvda/?utm_source=rss&utm_medium=feed&oc=5#top")
        b = _canonical_link("https://www.reuters.com/tech/nvda?fbclid=xyz")
        assert a == b
        assert "utm_source" not in a
        assert "fbclid" not in a

    def test_canonical_title_strips_publisher_suffix(self):
        t1 = _canonical_title("NVIDIA beats Q4 revenue estimates - Reuters")
        t2 = _canonical_title("NVIDIA beats Q4 revenue estimates | Bloomberg")
        assert t1 == t2


class TestRssCjkTokenizationAndHkQueries:
    def test_title_tokens_generates_cjk_bigrams(self):
        tokens = _title_tokens("騰訊遊戲收入增長")
        assert "騰訊" in tokens
        assert "遊戲" in tokens
        assert len(tokens) >= 5

    def test_hk_google_news_queries_include_english_and_cjk_aliases(self):
        from urllib.parse import unquote

        queries = _google_news_queries("0700.HK")
        decoded_urls = [unquote(url) for url, _label in queries]
        assert any("Tencent" in u for u in decoded_urls)
        assert any("騰訊" in u for u in decoded_urls)
