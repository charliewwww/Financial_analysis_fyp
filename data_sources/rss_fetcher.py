"""
RSS News Fetcher — pulls financial news from free RSS feeds.

Covers: CNBC, Reuters, MarketWatch, Yahoo Finance, and more.
Returns clean article dicts with title, summary, source, date, and link.

Performance note: Each feed has a 8-second timeout. Unreachable feeds
are skipped gracefully. Total fetch time should be ~5-15s, not 40+.
"""

import feedparser
import logging
import re
import requests
from datetime import datetime, timedelta, timezone
from config.settings import MAX_ARTICLES_PER_FEED, NEWS_MAX_AGE_DAYS

# Each ticker should have at least this many articles before Google News is skipped.
MIN_PER_TICKER = 5

logger = logging.getLogger(__name__)

# Timeout per feed in seconds — if a feed doesn't respond in this time, skip it
FEED_TIMEOUT = 5


# ── Feed definitions ──────────────────────────────────────────────
# Prioritized by reliability. Dead/flaky feeds (404 Yahoo rssindex & slow Nasdaq) removed.
RSS_FEEDS = [
    {
        "name": "CNBC Top News",
        "url": "https://www.cnbc.com/id/100003114/device/rss/rss.html",
    },
    {
        "name": "CNBC Business",
        "url": "https://www.cnbc.com/id/10001147/device/rss/rss.html",
    },
    {
        "name": "MarketWatch",
        "url": "https://feeds.marketwatch.com/marketwatch/topstories/",
    },
    {
        "name": "Seeking Alpha",
        "url": "https://seekingalpha.com/market_currents.xml",
    },
    {
        "name": "Investing.com",
        "url": "https://www.investing.com/rss/news.rss",
    },
]


def fetch_news_for_sector(sector: dict) -> list[dict]:
    """
    Fetch recent news articles relevant to a sector.

    Strategy:
    1. Scan all general RSS feeds for keyword/ticker matches
    2. Enrich under-covered, HKEX, or widened tickers via Yahoo Finance
       multi-publisher ticker news and per-ticker Google News RSS
    3. Filter stale articles, deduplicate, and record fetch stats

    Returns:
        List of article dicts sorted by date (newest first)
    """
    keywords = [kw.lower() for kw in sector.get("keywords", [])]
    tickers = [t.upper() for t in sector.get("tickers", [])]
    max_age_days = int(sector.get("news_max_age_days") or NEWS_MAX_AGE_DAYS)
    widen = bool(sector.get("widen_search"))
    cutoff = datetime.now(timezone.utc) - timedelta(days=max_age_days)

    all_articles = []

    # ── Pass 1: General RSS feeds (fetched concurrently for fast turnaround) ──
    from concurrent.futures import ThreadPoolExecutor

    def _fetch_one(feed_info: dict) -> list[dict]:
        found: list[dict] = []
        try:
            feed = _fetch_feed_with_timeout(feed_info["url"], feed_info["name"])
            if not feed:
                return found
            for entry in feed.entries[:MAX_ARTICLES_PER_FEED]:
                article = _parse_entry(entry, feed_info["name"])
                if article and _is_relevant(article, keywords, tickers):
                    found.append(article)
        except Exception as e:
            logger.warning("Failed to fetch %s: %s", feed_info["name"], e)
        return found

    with ThreadPoolExecutor(max_workers=min(5, max(1, len(RSS_FEEDS)))) as pool:
        for batch_articles in pool.map(_fetch_one, RSS_FEEDS):
            all_articles.extend(batch_articles)

    # ── Pass 2: Per-ticker Yahoo Finance News + Google News ──
    # Ensures every stock has dedicated multi-publisher coverage, especially
    # HKEX names and niche tickers that general US RSS feeds rarely mention.
    logger.info("Fetching per-ticker Google News & Yahoo Finance news for %d tickers...", len(tickers))
    ticker_coverage = _count_per_ticker(all_articles, tickers)
    tickers_to_enrich: list[tuple[str, int]] = []
    for ticker in tickers:
        existing_count = ticker_coverage.get(ticker, 0)
        # US wires rarely cover a Hong Kong name, so always enrich HKEX tickers.
        if existing_count >= MIN_PER_TICKER and not ticker.endswith(".HK") and not widen:
            logger.debug("%s already has %d articles — skipping per-ticker enrichment", ticker, existing_count)
            continue
        tickers_to_enrich.append((ticker, existing_count))

    def _enrich_one(item: tuple[str, int]) -> list[dict]:
        ticker, existing_count = item
        needed = MIN_PER_TICKER - existing_count
        limit = max(needed, 8)
        is_hk = ticker.endswith(".HK")
        enriched: list[dict] = []

        # Yahoo Finance carries richer editorial summaries and canonical publisher URLs,
        # so append it ahead of Google News redirects before deduplication.
        yf_articles = _fetch_yfinance_news_for_ticker(ticker, max_items=limit)
        if is_hk:
            yf_articles = [a for a in yf_articles if not _is_offtopic_entertainment(a)]
        if yf_articles:
            chosen_yf = yf_articles[:limit]
            enriched.extend(chosen_yf)
            logger.info(
                "%s: +%d articles from Yahoo Finance News (had %d from general feeds)",
                ticker,
                len(chosen_yf),
                existing_count,
            )

        google_articles = _fetch_google_news_for_ticker(ticker)
        if is_hk:
            google_articles = [a for a in google_articles if not _is_offtopic_entertainment(a)]
        if google_articles:
            chosen_google = google_articles[:limit]
            enriched.extend(chosen_google)
            logger.info(
                "%s: +%d articles from Google News (had %d from general feeds)",
                ticker,
                len(chosen_google),
                existing_count,
            )
        return enriched

    if tickers_to_enrich:
        with ThreadPoolExecutor(max_workers=min(4, len(tickers_to_enrich))) as pool:
            for batch_articles in pool.map(_enrich_one, tickers_to_enrich):
                all_articles.extend(batch_articles)

    # Log final per-ticker coverage
    final_coverage = _count_per_ticker(all_articles, tickers)
    uncovered = [t for t in tickers if final_coverage.get(t, 0) == 0]
    if uncovered:
        logger.warning("Tickers with ZERO articles: %s", uncovered)
    logger.info("Per-ticker coverage: %s", {t: final_coverage.get(t, 0) for t in tickers})

    # Filter out off-topic entertainment gossip and stale articles older than NEWS_MAX_AGE_DAYS
    filtered = []
    dropped_stale = 0
    for a in all_articles:
        if _is_offtopic_entertainment(a):
            continue
        pub = a.get("published", "unknown")
        if pub != "unknown":
            try:
                pub_dt = datetime.fromisoformat(pub)
                # Ensure timezone-aware (some feeds omit tz info)
                if pub_dt.tzinfo is None:
                    pub_dt = pub_dt.replace(tzinfo=timezone.utc)
                if pub_dt < cutoff:
                    dropped_stale += 1
                    continue  # too old
            except (ValueError, TypeError):
                pass  # keep articles with unparseable dates
        filtered.append(a)

    # Sort by date (newest first), deduplicate by title
    filtered = _deduplicate(filtered)
    filtered.sort(key=lambda a: a["published"], reverse=True)
    _expand_short_articles(filtered)
    google = 0
    yf_count = 0
    ticker_tagged = 0
    for article in filtered:
        source = f"{article.get('source') or ''} {article.get('aggregator') or ''}".lower()
        aggregator = str(article.get("aggregator") or "").lower()
        relevance = str(article.get("relevance") or "")
        if "google" in source:
            google += 1
        elif "yahoo finance news" in aggregator or relevance.startswith("ticker-yf:"):
            yf_count += 1
        if "ticker" in relevance:
            ticker_tagged += 1
    fetch_news_for_sector.last_stats = {
        "articles": len(filtered),
        "google": google,
        "yfinance": yf_count,
        "rss": max(0, len(filtered) - google - yf_count),
        "dropped_stale": dropped_stale,
        "ticker_tagged": ticker_tagged,
        "keyword_tagged": max(0, len(filtered) - ticker_tagged),
        "widened": widen,
        "max_age_days": max_age_days,
    }
    return filtered


def _expand_short_articles(articles: list[dict], limit: int = 5) -> None:
    """Fill in a short RSS blurb with the page text for the first few items.

    Skipped under pytest so unit tests stay offline. Failures are ignored.
    """
    import os

    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    filled = 0
    for article in articles:
        if filled >= limit:
            return
        summary = article.get("summary") or ""
        link = article.get("link") or ""
        if len(summary) >= 280 or not link.startswith("http"):
            continue
        try:
            from bs4 import BeautifulSoup

            response = requests.get(
                link,
                timeout=3,
                headers={"User-Agent": "MarketPulse/1.0 (research; dev@local)"},
            )
            if response.status_code != 200 or not response.text:
                continue
            text = " ".join(BeautifulSoup(response.text, "html.parser").stripped_strings)
            if len(text) > len(summary) + 40:
                article["summary"] = text[:1200]
                filled += 1
        except Exception:
            continue


def fetch_all_news() -> list[dict]:
    """Fetch ALL recent news from all feeds (unfiltered). Useful for broad scanning."""
    all_articles = []
    for feed_info in RSS_FEEDS:
        try:
            feed = _fetch_feed_with_timeout(feed_info["url"], feed_info["name"])
            if not feed:
                continue
            for entry in feed.entries[:MAX_ARTICLES_PER_FEED]:
                article = _parse_entry(entry, feed_info["name"])
                if article:
                    all_articles.append(article)
        except Exception as e:
            logger.warning("Failed to fetch %s: %s", feed_info['name'], e)

    all_articles = _deduplicate(all_articles)
    all_articles.sort(key=lambda a: a["published"], reverse=True)
    return all_articles


def _fetch_feed_with_timeout(url: str, name: str):
    """
    Fetch an RSS feed with a hard timeout and automatic retry.

    Uses resilient_get() for exponential-backoff retry on transient
    failures, then parses the XML with feedparser.
    """
    from utils.http_retry import resilient_get

    try:
        response = resilient_get(
            url,
            timeout=FEED_TIMEOUT,
            max_retries=1,
            backoff_base=0.5,
            headers={"User-Agent": "SupplyChainAlpha/1.0 (Financial Analysis Tool)"},
            label=name,
        )
        response.raise_for_status()
        feed = feedparser.parse(response.content)
        return feed
    except Exception as e:
        logger.warning("%s: %s — skipping", name, e)
        return None


def _parse_entry(entry, source_name: str) -> dict | None:
    """Convert a feedparser entry into a clean article dict."""
    title = getattr(entry, "title", "").strip()
    if not title:
        return None

    publisher = ""
    publisher_url = ""
    aggregator = ""
    if source_name.startswith("Google News"):
        publisher = _entry_source_title(entry)
        publisher_url = _entry_source_url(entry)
        clean_title, title_publisher = _split_google_news_title(title)
        if title_publisher:
            title = clean_title
            publisher = publisher or title_publisher
        aggregator = source_name

    # Get summary/description
    summary = ""
    if hasattr(entry, "summary"):
        summary = entry.summary
    elif hasattr(entry, "description"):
        summary = entry.description

    # Strip HTML tags from summary (simple approach)
    from bs4 import BeautifulSoup
    summary = BeautifulSoup(summary, "html.parser").get_text()[:500].strip()

    # Parse date
    published = "unknown"
    if hasattr(entry, "published_parsed") and entry.published_parsed:
        try:
            dt = datetime(*entry.published_parsed[:6], tzinfo=timezone.utc)
            published = dt.isoformat()
        except Exception:
            pass

    link = getattr(entry, "link", "")

    return {
        "title": title,
        "summary": summary,
        "source": publisher or source_name,
        "aggregator": aggregator,
        "source_url": publisher_url,
        "published": published,
        "link": link,
        "relevance": "",  # filled in by _is_relevant
    }


def _entry_source_title(entry) -> str:
    source = getattr(entry, "source", None)
    title = source.get("title", "") if isinstance(source, dict) else getattr(source, "title", "")
    return title.strip() if isinstance(title, str) else ""


def _entry_source_url(entry) -> str:
    source = getattr(entry, "source", None)
    url = source.get("href", "") if isinstance(source, dict) else getattr(source, "href", "")
    return url.strip() if isinstance(url, str) else ""


def _split_google_news_title(title: str) -> tuple[str, str]:
    """Google News RSS often formats titles as '<headline> - <publisher>'."""
    headline, sep, publisher = title.rpartition(" - ")
    publisher = publisher.strip()
    if not sep or not headline.strip() or not publisher or len(publisher) > 60:
        return title, ""
    return headline.strip(), publisher


def _is_relevant(article: dict, keywords: list[str], tickers: list[str]) -> bool:
    """
    Check if an article is relevant to the sector based on keywords/tickers.

    Uses a scoring system instead of single-keyword match to reduce false positives.
    An article needs either:
    - A direct ticker mention, OR
    - At least 2 keyword matches (prevents 'launch' alone from matching rockets)
    """
    text = (article["title"] + " " + article["summary"]).lower()

    # Check tickers (case-insensitive, word boundary check)
    for ticker in tickers:
        tk = ticker.lower()
        # Use regex word boundary to match all delimiter contexts:
        # " NVDA ", "$NVDA", "(NVDA)", "NVDA-related", "NVDA," etc.
        if re.search(rf'(?<![a-z]){re.escape(tk)}(?![a-z])', text):
            article["relevance"] = f"ticker:{ticker}"
            return True

    # Check keywords — require at least 2 matches to reduce false positives
    matched_keywords = []
    for kw in keywords:
        if kw in text:
            matched_keywords.append(kw)

    if len(matched_keywords) >= 2:
        article["relevance"] = f"keywords:{'+'.join(matched_keywords[:3])}"
        return True

    # Single keyword match only if it's a strong/specific keyword (3+ words)
    for kw in matched_keywords:
        if len(kw.split()) >= 2:  # Multi-word keywords are specific enough alone
            article["relevance"] = f"keyword:{kw}"
            return True

    return False


_ENTERTAINMENT_GOSSIP_CUES = (
    "劇集",
    "電視劇",
    "綜藝",
    "娛樂",
    "明星",
    "男主角",
    "女主角",
    "頒獎典禮",
    "年度劇集",
    "紅毯",
    "演唱會",
    "電影票房",
    "追劇",
    "八卦",
    "戀情",
    "偶像劇",
    "古裝劇",
    "tv drama",
    "celebrity gossip",
    "red carpet",
    "drama awards",
)

_FINANCIAL_BUSINESS_CUES = (
    "股價",
    "港股",
    "港交所",
    "業績",
    "財報",
    "盈利",
    "營收",
    "市值",
    "大行",
    "目標價",
    "回購",
    "股息",
    "券商",
    "股份",
    "ai辦公室",
    "雲計算",
    "晶片",
    "0700",
    "9988",
    "hkex",
    "earnings",
    "revenue",
    "stock",
    "shares",
    "guidance",
    "dividend",
    "buyback",
    "ipo",
)


def _is_offtopic_entertainment(article: dict) -> bool:
    """Return True for celebrity/TV drama gossip with no financial or business cue."""
    if not isinstance(article, dict):
        return False
    title = str(article.get("title") or "")
    summary = str(article.get("summary") or "")
    text = f"{title} {summary}".lower()
    if not any(cue in text for cue in _ENTERTAINMENT_GOSSIP_CUES):
        return False
    return not any(cue in text for cue in _FINANCIAL_BUSINESS_CUES)


def _count_per_ticker(articles: list[dict], tickers: list[str]) -> dict[str, int]:
    """Count how many articles mention each ticker (in title, summary, or relevance tag)."""
    counts: dict[str, int] = {t: 0 for t in tickers}
    for article in articles:
        text = (article.get("title", "") + " " + article.get("summary", "")
                + " " + article.get("relevance", "")).upper()
        for ticker in tickers:
            if re.search(rf'(?<![A-Z]){re.escape(ticker)}(?![A-Z])', text):
                counts[ticker] += 1
    return counts


def _title_tokens(title: str) -> set[str]:
    text = (title or "").lower()
    tokens = set(re.findall(r"[a-z0-9]+", text))
    # Also emit CJK character bigrams so Chinese headlines deduplicate accurately
    cjk_runs = re.findall(r"[\u4e00-\u9fff]{2,}", text)
    for run in cjk_runs:
        for idx in range(len(run) - 1):
            tokens.add(run[idx : idx + 2])
    return tokens


def _deduplicate(articles: list[dict]) -> list[dict]:
    """Drop exact title repeats and near-copies of the same headline.

    Near-copy detection only runs on titles with at least four words, so short
    distinct headlines are kept.
    """
    seen_exact: set[str] = set()
    seen_tokens: list[set[str]] = []
    unique = []
    for article in articles:
        title = article.get("title") or ""
        key = title.lower().strip()
        if key in seen_exact:
            continue
        tokens = _title_tokens(title)
        if len(tokens) >= 4 and any(
            prev and len(tokens & prev) / min(len(tokens), len(prev)) >= 0.8
            for prev in seen_tokens
        ):
            continue
        seen_exact.add(key)
        seen_tokens.append(tokens)
        unique.append(article)
    return unique


def _google_news_queries(ticker: str) -> list[tuple[str, str]]:
    """(url, label) pairs. Hong Kong names use HK editions, not the US feed."""
    from urllib.parse import quote

    symbol = ticker.upper()
    if symbol.endswith(".HK"):
        from utils.numerical_validator import company_names_for

        code = symbol.split(".")[0]
        bare = code.lstrip("0") or code
        names = company_names_for(symbol)
        zh_names = [n for n in names if re.search(r"[\u4e00-\u9fff]", n)]
        en_names = [n for n in names if not re.search(r"[\u4e00-\u9fff]", n)]
        zh_query = (
            f'"{zh_names[0]}" (股價 OR 業績 OR 港股 OR 財報 OR 股份) OR {symbol}'
            if zh_names
            else f"{symbol} OR {bare} 股份"
        )
        en_query = (
            f'"{en_names[0]}" (stock OR earnings OR HKEX OR shares)'
            if en_names
            else f'"{symbol}" stock OR HKEX'
        )
        searches = [
            (zh_query, "zh-HK", "HK", "HK:zh-Hant"),
            (en_query, "en-HK", "HK", "HK:en"),
        ]
    else:
        searches = [(f"{symbol} stock", "en-US", "US", "US:en")]
        from utils.numerical_validator import company_name_for

        company = company_name_for(symbol)
        if company and company.upper() != symbol:
            searches.append((f"{company} stock", "en-US", "US", "US:en"))
    urls = []
    for query, hl, gl, ceid in searches:
        url = (
            "https://news.google.com/rss/search?q="
            f"{quote(query)}&hl={hl}&gl={gl}&ceid={ceid}"
        )
        urls.append((url, f"Google News ({symbol})"))
    return urls


def _fetch_google_news_for_ticker(ticker: str) -> list[dict]:
    """
    Fallback: fetch news for a specific ticker via Google News RSS.

    Google News provides RSS feeds for any search query. This ensures
    even niche tickers (LITE, COHR, CIENA) get news coverage when
    general financial feeds don't mention them. HK tickers are queried
    in the Hong Kong edition.
    """
    is_hk = ticker.upper().endswith(".HK")
    articles = []
    try:
        for url, label in _google_news_queries(ticker):
            feed = _fetch_feed_with_timeout(url, label)
            if not feed:
                continue
            added_for_query = 0
            for entry in feed.entries[:MAX_ARTICLES_PER_FEED]:
                article = _parse_entry(entry, label)
                if not article:
                    continue
                if is_hk and _is_offtopic_entertainment(article):
                    continue
                article["relevance"] = f"ticker-search:{ticker}"
                articles.append(article)
                added_for_query += 1
                if added_for_query >= 5:
                    break
            if len(articles) >= 10:
                break
        return articles[:10]
    except Exception as e:
        logger.warning("Google News (%s): %s", ticker, e)
        return articles[:10]


def _clean_html_summary(text: object, max_len: int = 500) -> str:
    """Strip HTML tags or unescape entities and clamp summary length."""
    if not text:
        return ""
    raw = str(text)
    if "<" in raw and ">" in raw:
        from bs4 import BeautifulSoup

        raw = BeautifulSoup(raw, "html.parser").get_text()
    else:
        import html

        raw = html.unescape(raw)
    return " ".join(raw.split())[:max_len].strip()


def _parse_yfinance_timestamp(value: object) -> str:
    """Normalize a Yahoo Finance ISO date string or epoch seconds to UTC ISO-8601."""
    if value is None or value == "" or isinstance(value, bool):
        return "unknown"
    if isinstance(value, (int, float)):
        try:
            return datetime.fromtimestamp(value, tz=timezone.utc).isoformat()
        except (ValueError, OSError, OverflowError):
            return "unknown"
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return "unknown"
        try:
            dt = datetime.fromisoformat(text.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            else:
                dt = dt.astimezone(timezone.utc)
            return dt.isoformat()
        except (ValueError, TypeError):
            return "unknown"
    return "unknown"


def _parse_yfinance_news_item(raw_item: dict, ticker: str) -> dict | None:
    """Parse a yfinance Ticker.news item (nested >=0.2.50 or legacy flat schema)."""
    if not isinstance(raw_item, dict):
        return None

    symbol = str(ticker or "").upper()
    content = raw_item.get("content")
    if isinstance(content, dict):
        raw_title = content.get("title")
        title = raw_title.strip() if isinstance(raw_title, str) else ""
        if not title:
            return None

        summary = (
            _clean_html_summary(content.get("summary"))
            or _clean_html_summary(content.get("description"))
        )
        provider = content.get("provider")
        provider = provider if isinstance(provider, dict) else {}
        raw_source = provider.get("displayName")
        source = (raw_source.strip() if isinstance(raw_source, str) else "") or "Yahoo Finance"
        raw_source_url = provider.get("url")
        source_url = raw_source_url.strip() if isinstance(raw_source_url, str) else ""

        canonical = content.get("canonicalUrl")
        canonical = canonical if isinstance(canonical, dict) else {}
        click_through = content.get("clickThroughUrl")
        click_through = click_through if isinstance(click_through, dict) else {}
        canonical_url = canonical.get("url").strip() if isinstance(canonical.get("url"), str) else ""
        click_url = click_through.get("url").strip() if isinstance(click_through.get("url"), str) else ""
        link = canonical_url or click_url

        published = _parse_yfinance_timestamp(content.get("pubDate"))
        if published == "unknown":
            published = _parse_yfinance_timestamp(content.get("displayTime"))

        return {
            "title": title,
            "summary": summary,
            "source": source,
            "aggregator": "Yahoo Finance News",
            "source_url": source_url,
            "published": published,
            "link": link,
            "relevance": f"ticker-yf:{symbol}",
        }

    # Legacy flat schema (yfinance < 0.2.50)
    raw_title = raw_item.get("title")
    title = raw_title.strip() if isinstance(raw_title, str) else ""
    if not title:
        return None

    summary = _clean_html_summary(raw_item.get("summary"))
    raw_publisher = raw_item.get("publisher")
    source = (raw_publisher.strip() if isinstance(raw_publisher, str) else "") or "Yahoo Finance"
    raw_link = raw_item.get("link")
    link = raw_link.strip() if isinstance(raw_link, str) else ""
    published = _parse_yfinance_timestamp(raw_item.get("providerPublishTime"))

    return {
        "title": title,
        "summary": summary,
        "source": source,
        "aggregator": "Yahoo Finance News",
        "source_url": "",
        "published": published,
        "link": link,
        "relevance": f"ticker-yf:{symbol}",
    }


def _load_yfinance_raw_news(ticker: str) -> list[dict]:
    """Fetch raw ticker news payloads via yfinance (skipped under pytest)."""
    import os

    if os.environ.get("PYTEST_CURRENT_TEST"):
        return []
    try:
        import yfinance as yf

        raw = yf.Ticker(ticker).news
        return list(raw) if isinstance(raw, (list, tuple)) else []
    except Exception as e:
        logger.warning("Yahoo Finance news (%s): %s", ticker, e)
        return []


def _fetch_yfinance_news_for_ticker(ticker: str, max_items: int = 8) -> list[dict]:
    """Fetch multi-publisher news for a ticker via Yahoo Finance (yfinance).

    Supports both yfinance >= 0.2.50 nested ``content`` dicts and legacy flat dicts.
    Returns ``[]`` cleanly on failure or in offline pytest runs unless
    ``_load_yfinance_raw_news`` is patched.
    """
    if max_items <= 0:
        return []
    is_hk = ticker.upper().endswith(".HK")
    articles: list[dict] = []
    try:
        raw_items = _load_yfinance_raw_news(ticker)
        if not raw_items:
            return []
        for raw_item in raw_items:
            article = _parse_yfinance_news_item(raw_item, ticker)
            if article and (not is_hk or not _is_offtopic_entertainment(article)):
                articles.append(article)
                if len(articles) >= max_items:
                    break
        return articles
    except Exception as e:
        logger.warning("Yahoo Finance news (%s): %s", ticker, e)
        return articles
