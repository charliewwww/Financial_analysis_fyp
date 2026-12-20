"""
Tests for data_sources/rss_fetcher.py — with mocked HTTP requests.

No real network calls — all feeds are mocked.
"""

import pytest
from unittest.mock import MagicMock, patch
from datetime import datetime, timezone, timedelta

# Use a recent date so articles aren't filtered by NEWS_MAX_AGE_DAYS
_now = datetime.now(timezone.utc) - timedelta(hours=6)
_RECENT_DATE = (_now.year, _now.month, _now.day, _now.hour, 0, 0, 0, 0, 0)


class TestFetchNewsForSector:
    @patch("data_sources.rss_fetcher._fetch_google_news_for_ticker")
    @patch("data_sources.rss_fetcher._fetch_feed_with_timeout")
    def test_filters_by_keywords(self, mock_fetch_feed, mock_google):
        """Should only return articles that match sector keywords."""
        from data_sources.rss_fetcher import fetch_news_for_sector

        # Mock RSS feed with one relevant and one irrelevant article
        mock_entry_relevant = MagicMock()
        mock_entry_relevant.title = "NVIDIA launches new AI chip for data centers"
        mock_entry_relevant.summary = "Semiconductor giant NVIDIA unveils next-gen GPU"
        mock_entry_relevant.published_parsed = _RECENT_DATE
        mock_entry_relevant.link = "https://example.com/nvidia"

        mock_entry_irrelevant = MagicMock()
        mock_entry_irrelevant.title = "Weather forecast for Florida"
        mock_entry_irrelevant.summary = "Sunny skies expected all week"
        mock_entry_irrelevant.published_parsed = _RECENT_DATE
        mock_entry_irrelevant.link = "https://example.com/weather"

        mock_feed = MagicMock()
        mock_feed.entries = [mock_entry_relevant, mock_entry_irrelevant]
        mock_fetch_feed.return_value = mock_feed
        mock_google.return_value = []

        sector = {
            "name": "AI & Semiconductors",
            "tickers": ["NVDA"],
            "keywords": ["nvidia", "semiconductor", "ai chip"],
        }
        result = fetch_news_for_sector(sector)

        # The NVIDIA article should match (ticker mention), weather should not
        titles = [a["title"] for a in result]
        assert any("NVIDIA" in t for t in titles)
        assert not any("Weather" in t for t in titles)

    @patch("data_sources.rss_fetcher._fetch_google_news_for_ticker")
    @patch("data_sources.rss_fetcher._fetch_feed_with_timeout")
    def test_handles_feed_failure_gracefully(self, mock_fetch_feed, mock_google):
        """Should not crash when a feed is unreachable."""
        from data_sources.rss_fetcher import fetch_news_for_sector

        mock_fetch_feed.return_value = None  # Feed failed
        mock_google.return_value = []

        sector = {
            "name": "Test",
            "tickers": ["NVDA"],
            "keywords": ["nvidia"],
        }
        result = fetch_news_for_sector(sector)
        assert isinstance(result, list)  # Should not raise

    @patch("data_sources.rss_fetcher._fetch_google_news_for_ticker")
    @patch("data_sources.rss_fetcher._fetch_feed_with_timeout")
    def test_deduplicates_articles(self, mock_fetch_feed, mock_google):
        """Should remove duplicate articles by title."""
        from data_sources.rss_fetcher import fetch_news_for_sector

        mock_entry = MagicMock()
        mock_entry.title = "NVDA stock surges on AI demand"
        mock_entry.summary = "NVIDIA shares jump 5%"
        mock_entry.published_parsed = _RECENT_DATE
        mock_entry.link = "https://example.com/nvda"

        mock_feed = MagicMock()
        # Same entry appears twice
        mock_feed.entries = [mock_entry, mock_entry]
        mock_fetch_feed.return_value = mock_feed
        mock_google.return_value = []

        sector = {"name": "Test", "tickers": ["NVDA"], "keywords": []}
        result = fetch_news_for_sector(sector)
        # Should be deduplicated
        assert len([a for a in result if a["title"] == "NVDA stock surges on AI demand"]) <= 1


class TestIsRelevant:
    def test_ticker_match(self):
        """Should match on direct ticker mention."""
        from data_sources.rss_fetcher import _is_relevant

        article = {"title": "NVDA beats earnings", "summary": ""}
        assert _is_relevant(article, [], ["NVDA"])

    def test_keyword_threshold(self):
        """Should require 2+ keyword matches to avoid false positives."""
        from data_sources.rss_fetcher import _is_relevant

        article = {"title": "rocket launch delayed by weather", "summary": "Space mission postponed"}
        # Only 1 keyword match — should not be enough
        assert not _is_relevant(article, ["rocket", "semiconductor"], [])

        # 2 keyword matches — should pass
        article2 = {"title": "SpaceX rocket launch success", "summary": "Space mission completed"}
        assert _is_relevant(article2, ["rocket", "space"], [])

    def test_no_match(self):
        """Should return False when nothing matches."""
        from data_sources.rss_fetcher import _is_relevant

        article = {"title": "Cooking recipe", "summary": "Pasta with tomato sauce"}
        assert not _is_relevant(article, ["nvidia", "semiconductor"], ["NVDA"])


class TestDeduplicate:
    def test_removes_duplicates(self):
        """Should keep only first occurrence of duplicate titles."""
        from data_sources.rss_fetcher import _deduplicate

        articles = [
            {"title": "Article A", "source": "Feed1"},
            {"title": "Article B", "source": "Feed1"},
            {"title": "Article A", "source": "Feed2"},  # duplicate
        ]
        result = _deduplicate(articles)
        assert len(result) == 2

    def test_preserves_order(self):
        """Should maintain the original order."""
        from data_sources.rss_fetcher import _deduplicate

        articles = [
            {"title": "First", "source": "A"},
            {"title": "Second", "source": "B"},
        ]
        result = _deduplicate(articles)
        assert result[0]["title"] == "First"


class TestParseEntry:
    def test_valid_entry(self):
        """Should parse a valid RSS entry into article dict."""
        from data_sources.rss_fetcher import _parse_entry

        entry = MagicMock()
        entry.title = "Test Article"
        entry.summary = "<p>Some <b>HTML</b> content</p>"
        entry.published_parsed = _RECENT_DATE
        entry.link = "https://example.com"

        result = _parse_entry(entry, "TestFeed")
        assert result["title"] == "Test Article"
        assert "<" not in result["summary"]  # HTML should be stripped
        assert result["source"] == "TestFeed"
        assert result["link"] == "https://example.com"

    def test_google_news_entry_uses_publisher_source(self):
        """Google News fallback should not collapse all coverage into one source."""
        from data_sources.rss_fetcher import _parse_entry

        entry = MagicMock()
        entry.title = "NVDA stock rises on AI demand - CNBC"
        entry.summary = "<p>Nvidia shares moved higher.</p>"
        entry.published_parsed = _RECENT_DATE
        entry.link = "https://news.google.com/rss/articles/example"
        entry.source = {"title": "CNBC", "href": "https://www.cnbc.com"}

        result = _parse_entry(entry, "Google News (NVDA)")
        assert result["title"] == "NVDA stock rises on AI demand"
        assert result["source"] == "CNBC"
        assert result["aggregator"] == "Google News (NVDA)"
        assert result["source_url"] == "https://www.cnbc.com"

    def test_empty_title_returns_none(self):
        """Should return None for entries with no title."""
        from data_sources.rss_fetcher import _parse_entry

        entry = MagicMock()
        entry.title = ""

        result = _parse_entry(entry, "TestFeed")
        assert result is None


class TestParseYfinanceNewsItem:
    def test_parses_nested_content_schema_hkex_and_us(self):
        """Should parse yfinance >= 0.2.50 nested content payloads cleanly."""
        from data_sources.rss_fetcher import _parse_yfinance_news_item

        # 0700.HK nested payload with canonicalUrl, provider, and HTML summary
        raw_tencent = {
            "id": "abc-0700",
            "content": {
                "title": "Tencent expands WeChat AI assistant across mini-programs",
                "summary": "<p>Tencent <b>Holdings</b> reported strong AI ad conversion.</p>",
                "pubDate": "2026-12-20T03:02:32Z",
                "provider": {
                    "displayName": "Reuters",
                    "url": "https://www.reuters.com",
                },
                "canonicalUrl": {
                    "url": "https://www.reuters.com/technology/tencent-ai-2026",
                },
                "clickThroughUrl": {
                    "url": "https://finance.yahoo.com/news/tencent-ai-2026.html",
                },
            },
        }
        parsed = _parse_yfinance_news_item(raw_tencent, "0700.hk")
        assert parsed is not None
        assert parsed["title"] == "Tencent expands WeChat AI assistant across mini-programs"
        assert parsed["summary"] == "Tencent Holdings reported strong AI ad conversion."
        assert "<" not in parsed["summary"]
        assert parsed["source"] == "Reuters"
        assert parsed["aggregator"] == "Yahoo Finance News"
        assert parsed["source_url"] == "https://www.reuters.com"
        assert parsed["link"] == "https://www.reuters.com/technology/tencent-ai-2026"
        assert parsed["published"] == "2026-12-20T03:02:32+00:00"
        assert parsed["relevance"] == "ticker-yf:0700.HK"

        # 9988.HK nested payload using description, clickThroughUrl, and default provider
        raw_baba = {
            "content": {
                "title": "Alibaba Cloud unveils new Qwen enterprise tier",
                "summary": "   ",
                "description": "Cloud &amp; AI margins widen in Q3.",
                "pubDate": "2026-12-20T11:02:32+08:00",
                "clickThroughUrl": {
                    "url": "https://finance.yahoo.com/news/alibaba-cloud.html",
                },
            },
        }
        parsed_baba = _parse_yfinance_news_item(raw_baba, "9988.HK")
        assert parsed_baba is not None
        assert parsed_baba["summary"] == "Cloud & AI margins widen in Q3."
        assert parsed_baba["source"] == "Yahoo Finance"
        assert parsed_baba["source_url"] == ""
        assert parsed_baba["link"] == "https://finance.yahoo.com/news/alibaba-cloud.html"
        assert parsed_baba["published"] == "2026-12-20T03:02:32+00:00"
        assert parsed_baba["relevance"] == "ticker-yf:9988.HK"

        # NVDA nested payload clamps overly long summaries to 500 chars
        raw_nvda = {
            "content": {
                "title": "NVIDIA Rubin rack shipments accelerate",
                "summary": "A" * 700,
                "pubDate": "2026-12-20T05:00:00Z",
                "provider": {"displayName": "TIKR", "url": "https://tikr.com"},
                "canonicalUrl": {"url": "https://tikr.com/nvda-rubin"},
            }
        }
        parsed_nvda = _parse_yfinance_news_item(raw_nvda, "nvda")
        assert parsed_nvda is not None
        assert len(parsed_nvda["summary"]) == 500
        assert parsed_nvda["source"] == "TIKR"
        assert parsed_nvda["relevance"] == "ticker-yf:NVDA"

    def test_parses_legacy_flat_schema(self):
        """Should parse legacy flat yfinance news dicts (< 0.2.50)."""
        from data_sources.rss_fetcher import _parse_yfinance_news_item

        epoch = int(datetime(2026, 12, 20, 4, 30, 0, tzinfo=timezone.utc).timestamp())
        raw_legacy = {
            "title": "Tencent shares climb after gaming approval batch",
            "summary": "<p>Regulators approved <b>new titles</b> for Q4.</p>",
            "publisher": "Investing.com",
            "link": "https://www.investing.com/news/tencent-gaming",
            "providerPublishTime": epoch,
        }
        parsed = _parse_yfinance_news_item(raw_legacy, "0700.HK")
        assert parsed is not None
        assert parsed["title"] == "Tencent shares climb after gaming approval batch"
        assert parsed["summary"] == "Regulators approved new titles for Q4."
        assert parsed["source"] == "Investing.com"
        assert parsed["aggregator"] == "Yahoo Finance News"
        assert parsed["link"] == "https://www.investing.com/news/tencent-gaming"
        assert parsed["published"] == "2026-12-20T04:30:00+00:00"
        assert parsed["relevance"] == "ticker-yf:0700.HK"

        # Fallback publisher and missing publish timestamp
        minimal = {"title": "NVDA analyst note"}
        parsed_min = _parse_yfinance_news_item(minimal, "NVDA")
        assert parsed_min is not None
        assert parsed_min["source"] == "Yahoo Finance"
        assert parsed_min["published"] == "unknown"
        assert parsed_min["relevance"] == "ticker-yf:NVDA"

    def test_skips_malformed_and_empty_titles(self):
        """Should skip non-dict items and items missing a non-empty title."""
        from data_sources.rss_fetcher import _parse_yfinance_news_item

        assert _parse_yfinance_news_item(None, "0700.HK") is None  # type: ignore[arg-type]
        assert _parse_yfinance_news_item("bad", "0700.HK") is None  # type: ignore[arg-type]
        assert _parse_yfinance_news_item({}, "0700.HK") is None
        assert _parse_yfinance_news_item({"title": "   "}, "0700.HK") is None
        assert _parse_yfinance_news_item({"content": {"title": ""}}, "0700.HK") is None
        assert _parse_yfinance_news_item({"content": {"title": "   "}}, "0700.HK") is None
        assert _parse_yfinance_news_item({"content": {"title": 123}}, "0700.HK") is None

        # Malformed pubDate still keeps the article with published="unknown"
        bad_date = {
            "content": {
                "title": "Tencent buyback update",
                "pubDate": "not-a-valid-date",
            }
        }
        parsed = _parse_yfinance_news_item(bad_date, "0700.HK")
        assert parsed is not None
        assert parsed["published"] == "unknown"


class TestFetchYfinanceNewsForTicker:
    def test_load_yfinance_raw_news_skips_network_under_pytest(self):
        """Unit tests should remain offline unless _load_yfinance_raw_news is patched."""
        from data_sources.rss_fetcher import _load_yfinance_raw_news

        assert _load_yfinance_raw_news("0700.HK") == []

    def test_load_yfinance_raw_news_uses_yfinance_outside_pytest(self, monkeypatch):
        """Outside pytest, _load_yfinance_raw_news lazily imports yfinance and returns [] on error."""
        import sys
        import types
        from data_sources.rss_fetcher import _load_yfinance_raw_news

        monkeypatch.delenv("PYTEST_CURRENT_TEST", raising=False)

        fake_yf = types.ModuleType("yfinance")
        fake_ticker = MagicMock()
        fake_ticker.news = [{"content": {"title": "Tencent AI Cloud update"}}]
        fake_yf.Ticker = MagicMock(return_value=fake_ticker)  # type: ignore[attr-defined]
        monkeypatch.setitem(sys.modules, "yfinance", fake_yf)

        raw = _load_yfinance_raw_news("0700.HK")
        assert len(raw) == 1
        fake_yf.Ticker.assert_called_once_with("0700.HK")

        # Exception path returns [] cleanly
        fake_yf.Ticker = MagicMock(side_effect=RuntimeError("yf down"))  # type: ignore[attr-defined]
        assert _load_yfinance_raw_news("0700.HK") == []

    def test_respects_max_items_and_skips_malformed(self, monkeypatch):
        from data_sources import rss_fetcher

        recent_iso = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat().replace("+00:00", "Z")
        monkeypatch.setattr(
            rss_fetcher,
            "_load_yfinance_raw_news",
            lambda _ticker: [
                {"content": {"title": ""}},  # skipped
                "not-a-dict",  # skipped
                {"content": {"title": "Story 1", "pubDate": recent_iso, "provider": {"displayName": "TIKR"}}},
                {"title": "Story 2", "publisher": "Reuters"},
                {"content": {"title": "Story 3", "pubDate": recent_iso}},
            ],
        )
        items = rss_fetcher._fetch_yfinance_news_for_ticker("0700.HK", max_items=2)
        assert [a["title"] for a in items] == ["Story 1", "Story 2"]
        assert [a["source"] for a in items] == ["TIKR", "Reuters"]

    def test_handles_loader_exception_gracefully(self, monkeypatch):
        from data_sources import rss_fetcher

        def _boom(_ticker):
            raise RuntimeError("network down")

        monkeypatch.setattr(rss_fetcher, "_load_yfinance_raw_news", _boom)
        assert rss_fetcher._fetch_yfinance_news_for_ticker("0700.HK") == []


class TestFetchNewsForSectorYfinanceIntegration:
    @patch("data_sources.rss_fetcher._fetch_google_news_for_ticker")
    @patch("data_sources.rss_fetcher._fetch_feed_with_timeout")
    def test_merges_multi_publisher_yfinance_for_0700_hk(
        self, mock_fetch_feed, mock_google, monkeypatch
    ):
        """0700.HK should merge Yahoo Finance + Google News, dedup, filter stale, and track stats."""
        from data_sources import rss_fetcher

        now_utc = datetime.now(timezone.utc)
        fresh_1 = (now_utc - timedelta(hours=2)).isoformat().replace("+00:00", "Z")
        fresh_2 = (now_utc - timedelta(hours=4)).isoformat().replace("+00:00", "Z")
        fresh_3 = (now_utc - timedelta(hours=6)).isoformat().replace("+00:00", "Z")
        stale_iso = (now_utc - timedelta(days=30)).isoformat().replace("+00:00", "Z")

        # General US RSS feeds have nothing for 0700.HK
        mock_fetch_feed.return_value = None

        # Google News returns one overlapping headline and one unique HK headline
        mock_google.return_value = [
            {
                "title": "Tencent cloud revenue accelerates on enterprise AI adoption",
                "summary": "Short Google News blurb",
                "source": "Reuters",
                "aggregator": "Google News (0700.HK)",
                "source_url": "https://www.reuters.com",
                "published": (now_utc - timedelta(hours=3)).isoformat(),
                "link": "https://news.google.com/rss/articles/dup-reuters",
                "relevance": "ticker-search:0700.HK",
            },
            {
                "title": "騰訊公布新一輪股份回購計劃",
                "summary": "港交所披露騰訊回購詳情。",
                "source": "SCMP",
                "aggregator": "Google News (0700.HK)",
                "source_url": "https://www.scmp.com",
                "published": (now_utc - timedelta(hours=5)).isoformat(),
                "link": "https://news.google.com/rss/articles/hk-buyback",
                "relevance": "ticker-search:0700.HK",
            },
        ]

        # Yahoo Finance returns 3 fresh multi-publisher articles + 1 stale + 1 malformed
        monkeypatch.setattr(
            rss_fetcher,
            "_load_yfinance_raw_news",
            lambda _ticker: [
                {
                    "content": {
                        "title": "Tencent valuation check after Q3 margin expansion",
                        "summary": "TIKR deep-dive on Tencent operating leverage.",
                        "pubDate": fresh_1,
                        "provider": {"displayName": "TIKR", "url": "https://tikr.com"},
                        "canonicalUrl": {"url": "https://tikr.com/tencent-q3"},
                    }
                },
                {
                    "content": {
                        "title": "Tencent cloud revenue accelerates on enterprise AI adoption",
                        "summary": "Detailed Reuters report on Tencent enterprise AI monetization and cloud margin growth.",
                        "pubDate": fresh_2,
                        "provider": {"displayName": "Reuters", "url": "https://www.reuters.com"},
                        "canonicalUrl": {"url": "https://www.reuters.com/tech/tencent-cloud-ai"},
                    }
                },
                {
                    "content": {
                        "title": "Hang Seng tech rally lifts Tencent and peers",
                        "summary": "Hong Kong tech stocks gain on southbound inflows.",
                        "pubDate": fresh_3,
                        "provider": {"displayName": "Investing.com", "url": "https://www.investing.com"},
                        "canonicalUrl": {"url": "https://www.investing.com/news/tencent-hstech"},
                    }
                },
                {
                    "content": {
                        "title": "Old Tencent story from last month",
                        "summary": "Should be dropped as stale.",
                        "pubDate": stale_iso,
                        "provider": {"displayName": "Yahoo Finance"},
                        "canonicalUrl": {"url": "https://finance.yahoo.com/news/old-tencent"},
                    }
                },
                {"content": {"title": ""}},
            ],
        )

        sector = {
            "name": "China & HK Internet",
            "tickers": ["0700.HK"],
            "keywords": ["tencent", "wechat"],
            "news_max_age_days": 7,
        }
        articles = rss_fetcher.fetch_news_for_sector(sector)

        titles = [a["title"] for a in articles]
        sources = {a["source"] for a in articles}
        assert len(articles) == 4
        assert sources == {"TIKR", "Reuters", "Investing.com", "SCMP"}
        assert "Old Tencent story from last month" not in titles
        # Overlapping headline deduplicated cleanly, keeping richer Yahoo Finance canonical URL
        reuters_hits = [a for a in articles if a["title"].startswith("Tencent cloud revenue accelerates")]
        assert len(reuters_hits) == 1
        assert reuters_hits[0]["link"] == "https://www.reuters.com/tech/tencent-cloud-ai"
        assert reuters_hits[0]["relevance"] == "ticker-yf:0700.HK"

        stats = rss_fetcher.fetch_news_for_sector.last_stats
        assert stats["articles"] == 4
        assert stats["google"] == 1
        assert stats["yfinance"] == 3
        assert stats["rss"] == 0
        assert stats["dropped_stale"] == 1
        assert stats["ticker_tagged"] == 4
        assert stats["keyword_tagged"] == 0
        assert stats["widened"] is False
        assert stats["max_age_days"] == 7

    @patch("data_sources.rss_fetcher._fetch_google_news_for_ticker")
    @patch("data_sources.rss_fetcher._fetch_feed_with_timeout")
    def test_enrichment_gating_for_us_vs_hkex_and_widen(
        self, mock_fetch_feed, mock_google, monkeypatch
    ):
        """Well-covered US ticker skips yfinance unless widened; HKEX always fetches it."""
        from data_sources import rss_fetcher

        mock_google.return_value = []
        recent_iso = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat().replace("+00:00", "Z")
        yf_calls: list[str] = []

        def _fake_yf(ticker: str):
            yf_calls.append(ticker)
            return [
                {
                    "content": {
                        "title": f"{ticker} multi-publisher update from Yahoo Finance",
                        "summary": f"Fresh update for {ticker}.",
                        "pubDate": recent_iso,
                        "provider": {"displayName": "TIKR"},
                        "canonicalUrl": {"url": f"https://tikr.com/{ticker.lower()}"},
                    }
                }
            ]

        monkeypatch.setattr(rss_fetcher, "_load_yfinance_raw_news", _fake_yf)

        def _make_entries(ticker: str, count: int):
            entries = []
            for i in range(count):
                e = MagicMock()
                e.title = f"{ticker} general RSS headline number {i} market wrap"
                e.summary = f"Coverage of {ticker} story {i}"
                e.published_parsed = _RECENT_DATE
                e.link = f"https://example.com/{ticker}/{i}"
                entries.append(e)
            feed = MagicMock()
            feed.entries = entries
            return feed

        # 5 distinct RSS articles for NVDA -> meets MIN_PER_TICKER, skip enrichment when not widened
        mock_fetch_feed.return_value = _make_entries("NVDA", rss_fetcher.MIN_PER_TICKER)
        rss_fetcher.fetch_news_for_sector({"name": "AI", "tickers": ["NVDA"], "keywords": []})
        assert yf_calls == []

        # Same 5 RSS articles for NVDA, but widen_search=True -> enrichment runs
        rss_fetcher.fetch_news_for_sector(
            {"name": "AI", "tickers": ["NVDA"], "keywords": [], "widen_search": True}
        )
        assert yf_calls == ["NVDA"]

        # Even with 5 RSS articles for 0700.HK -> HKEX ticker ALWAYS fetches Yahoo Finance + Google News
        yf_calls.clear()
        mock_fetch_feed.return_value = _make_entries("0700.HK", rss_fetcher.MIN_PER_TICKER)
        rss_fetcher.fetch_news_for_sector({"name": "HK", "tickers": ["0700.HK"], "keywords": []})
        assert yf_calls == ["0700.HK"]


class TestHkexGoogleNewsQueries:
    def test_0700_hk_uses_sharpened_queries_and_both_hk_editions(self):
        from urllib.parse import unquote
        from data_sources.rss_fetcher import _google_news_queries

        queries = _google_news_queries("0700.HK")
        assert len(queries) == 2
        assert all(label == "Google News (0700.HK)" for _url, label in queries)

        decoded = [unquote(url) for url, _label in queries]
        zh_url, en_url = decoded

        assert "hl=zh-HK&gl=HK&ceid=HK:zh-Hant" in zh_url
        assert 'q="騰訊" (股價 OR 業績 OR 港股 OR 財報 OR 股份) OR 0700.HK&' in zh_url

        assert "hl=en-HK&gl=HK&ceid=HK:en" in en_url
        assert 'q="Tencent" (stock OR earnings OR HKEX OR shares)&' in en_url

    def test_unknown_hk_ticker_fallback_queries(self):
        from urllib.parse import unquote
        from data_sources.rss_fetcher import _google_news_queries

        queries = _google_news_queries("9999.HK")
        assert len(queries) == 2
        decoded = [unquote(url) for url, _label in queries]
        zh_url, en_url = decoded

        assert "hl=zh-HK&gl=HK&ceid=HK:zh-Hant" in zh_url
        assert "q=9999.HK OR 9999 股份&" in zh_url

        assert "hl=en-HK&gl=HK&ceid=HK:en" in en_url
        assert 'q="9999.HK" stock OR HKEX&' in en_url


class TestOfftopicEntertainmentFilter:
    def test_filters_drama_gossip_and_keeps_financial_or_business_stories(self):
        from data_sources.rss_fetcher import _is_offtopic_entertainment

        # Off-topic TV drama awards gossip (Cycle 35 regression) -> filtered OUT
        drama_awards = {
            "title": "譚松韻劉學義《蘭香如故》橫掃8獎奪「年度劇集」",
            "summary": "古裝劇於頒獎典禮奪得年度劇集及最佳男主角、女主角等獎項。",
        }
        assert _is_offtopic_entertainment(drama_awards) is True
        assert _is_offtopic_entertainment({"title": drama_awards["title"], "summary": ""}) is True

        # English entertainment gossip without financial cues -> filtered OUT
        en_gossip = {
            "title": "Top stars hit red carpet at TV drama awards ceremony",
            "summary": "Celebrity gossip dominates fan reactions.",
        }
        assert _is_offtopic_entertainment(en_gossip) is True

        # Product/business announcement (kept even if summary mentions entertainment)
        agent_day = {
            "title": "騰訊「Tencent Agent Day」將於香港舉行「超級AI辦公室」開放體驗",
            "summary": "展示企業AI工具與娛樂內容創作能力。",
        }
        assert _is_offtopic_entertainment(agent_day) is False

        # HKEX earnings / analyst target price (kept even if summary mentions dramas)
        earnings_note = {
            "title": "騰訊(00700.HK)業績勝預期大行上調目標價",
            "summary": "騰訊視頻熱門劇集帶動廣告及付費會員增長。",
        }
        assert _is_offtopic_entertainment(earnings_note) is False

        # English streaming business impact -> KEPT
        streaming_rev = {
            "title": "Tencent Video drama boost drives Q3 streaming revenue growth",
            "summary": "Hit TV drama slate lifted quarterly advertising revenue.",
        }
        assert _is_offtopic_entertainment(streaming_rev) is False

    @patch("data_sources.rss_fetcher._fetch_feed_with_timeout")
    def test_google_news_hk_filters_offtopic_entertainment(self, mock_fetch_feed):
        from data_sources.rss_fetcher import _fetch_google_news_for_ticker

        def _make_entry(title: str, summary: str, publisher: str):
            e = MagicMock()
            e.title = f"{title} - {publisher}"
            e.summary = summary
            e.published_parsed = _RECENT_DATE
            e.link = f"https://news.google.com/rss/articles/{abs(hash(title))}"
            e.source = {"title": publisher, "href": "https://example.com"}
            return e

        zh_feed = MagicMock()
        zh_feed.entries = [
            _make_entry(
                "譚松韻劉學義《蘭香如故》橫掃8獎奪「年度劇集」",
                "騰訊視頻古裝劇橫掃頒獎典禮獎項。",
                "香港01",
            ),
            _make_entry(
                "騰訊「Tencent Agent Day」將於香港舉行「超級AI辦公室」開放體驗",
                "騰訊在香港展示AI辦公室方案。",
                "信報",
            ),
            _make_entry(
                "騰訊(00700.HK)業績勝預期大行上調目標價",
                "多家大行上調騰訊目標價。",
                "AASTOCKS",
            ),
        ]
        en_feed = MagicMock()
        en_feed.entries = [
            _make_entry(
                "Tencent Video drama boost drives Q3 streaming revenue growth",
                "Hit TV drama boosted quarterly revenue.",
                "Reuters",
            ),
        ]
        mock_fetch_feed.side_effect = [zh_feed, en_feed]

        articles = _fetch_google_news_for_ticker("0700.HK")
        titles = [a["title"] for a in articles]

        assert "譚松韻劉學義《蘭香如故》橫掃8獎奪「年度劇集」" not in titles
        assert "騰訊「Tencent Agent Day」將於香港舉行「超級AI辦公室」開放體驗" in titles
        assert "騰訊(00700.HK)業績勝預期大行上調目標價" in titles
        assert "Tencent Video drama boost drives Q3 streaming revenue growth" in titles

    def test_yfinance_hk_filters_offtopic_entertainment(self, monkeypatch):
        from data_sources import rss_fetcher

        recent_iso = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat().replace("+00:00", "Z")
        monkeypatch.setattr(
            rss_fetcher,
            "_load_yfinance_raw_news",
            lambda _ticker: [
                {
                    "content": {
                        "title": "譚松韻劉學義《蘭香如故》橫掃8獎奪「年度劇集」",
                        "summary": "古裝劇於頒獎典禮橫掃八獎。",
                        "pubDate": recent_iso,
                        "provider": {"displayName": "HK01"},
                    }
                },
                {
                    "content": {
                        "title": "騰訊(00700.HK)業績勝預期大行上調目標價",
                        "summary": "大行唱好騰訊盈利表現。",
                        "pubDate": recent_iso,
                        "provider": {"displayName": "AASTOCKS"},
                    }
                },
                {
                    "content": {
                        "title": "Tencent Video drama boost drives Q3 streaming revenue growth",
                        "summary": "Streaming revenue beat consensus.",
                        "pubDate": recent_iso,
                        "provider": {"displayName": "Reuters"},
                    }
                },
            ],
        )

        articles = rss_fetcher._fetch_yfinance_news_for_ticker("0700.HK", max_items=5)
        titles = [a["title"] for a in articles]

        assert "譚松韻劉學義《蘭香如故》橫掃8獎奪「年度劇集」" not in titles
        assert "騰訊(00700.HK)業績勝預期大行上調目標價" in titles
        assert "Tencent Video drama boost drives Q3 streaming revenue growth" in titles

    @patch("data_sources.rss_fetcher._fetch_google_news_for_ticker")
    @patch("data_sources.rss_fetcher._fetch_feed_with_timeout")
    def test_fetch_news_for_sector_drops_offtopic_entertainment_in_cleanup(
        self, mock_fetch_feed, mock_google, monkeypatch
    ):
        from data_sources import rss_fetcher

        now_utc = datetime.now(timezone.utc)
        rss_gossip = MagicMock()
        rss_gossip.title = "Tencent Video TV drama awards red carpet celebrity gossip"
        rss_gossip.summary = "Fans debate best drama awards winners."
        rss_gossip.published_parsed = _RECENT_DATE
        rss_gossip.link = "https://example.com/tencent-video-gossip"
        rss_feed = MagicMock()
        rss_feed.entries = [rss_gossip]
        mock_fetch_feed.return_value = rss_feed

        monkeypatch.setattr(rss_fetcher, "_load_yfinance_raw_news", lambda _ticker: [])
        mock_google.return_value = [
            {
                "title": "譚松韻劉學義《蘭香如故》橫掃8獎奪「年度劇集」",
                "summary": "年度劇集頒獎典禮成為娛樂焦點。",
                "source": "香港01",
                "aggregator": "Google News (0700.HK)",
                "source_url": "https://www.hk01.com",
                "published": (now_utc - timedelta(hours=1)).isoformat(),
                "link": "https://www.hk01.com/drama-awards",
                "relevance": "ticker-search:0700.HK",
            },
            {
                "title": "騰訊「Tencent Agent Day」將於香港舉行「超級AI辦公室」開放體驗",
                "summary": "展示騰訊超級AI辦公室最新功能。",
                "source": "信報",
                "aggregator": "Google News (0700.HK)",
                "source_url": "https://www.hkej.com",
                "published": (now_utc - timedelta(hours=2)).isoformat(),
                "link": "https://www.hkej.com/tencent-agent-day",
                "relevance": "ticker-search:0700.HK",
            },
            {
                "title": "騰訊(00700.HK)業績勝預期大行上調目標價",
                "summary": "騰訊季度業績超預期。",
                "source": "AASTOCKS",
                "aggregator": "Google News (0700.HK)",
                "source_url": "https://www.aastocks.com",
                "published": (now_utc - timedelta(hours=3)).isoformat(),
                "link": "https://www.aastocks.com/00700-earnings",
                "relevance": "ticker-search:0700.HK",
            },
            {
                "title": "Tencent Video drama boost drives Q3 streaming revenue growth",
                "summary": "Streaming revenue climbed on hit TV drama engagement.",
                "source": "Reuters",
                "aggregator": "Google News (0700.HK)",
                "source_url": "https://www.reuters.com",
                "published": (now_utc - timedelta(hours=4)).isoformat(),
                "link": "https://www.reuters.com/tencent-streaming-rev",
                "relevance": "ticker-search:0700.HK",
            },
        ]

        articles = rss_fetcher.fetch_news_for_sector(
            {
                "name": "China & HK Internet",
                "tickers": ["0700.HK"],
                "keywords": ["tencent", "video", "騰訊"],
                "news_max_age_days": 7,
            }
        )
        titles = [a["title"] for a in articles]

        assert "譚松韻劉學義《蘭香如故》橫掃8獎奪「年度劇集」" not in titles
        assert "Tencent Video TV drama awards red carpet celebrity gossip" not in titles
        assert titles == [
            "騰訊「Tencent Agent Day」將於香港舉行「超級AI辦公室」開放體驗",
            "騰訊(00700.HK)業績勝預期大行上調目標價",
            "Tencent Video drama boost drives Q3 streaming revenue growth",
        ]
        assert rss_fetcher.fetch_news_for_sector.last_stats["dropped_stale"] == 0
