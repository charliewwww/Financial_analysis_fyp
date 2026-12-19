"""
Verified Citation Grounder & Reference Registry for MarketPulse.

Pure Python 3.12 stdlib module (zero third-party dependencies, 100% offline).

Maps inline analyst citations — both `[SOURCE: ...]` tags (including compound
tags such as `[SOURCE: Yahoo Finance; Reuters]` or `[SOURCE: FRED / Technical
Analysis]`) and numbered references (`[1]`, `[2]`) — back to concrete evidence
objects gathered across MarketPulse's five channels:

  1. Web news articles (RSS / Hybrid RRF retrieval)
  2. SEC filings via PageIndex / EDGAR (with section path, page number, quote)
  3. Live/historical market snapshots (Yahoo Finance OHLCV & Technicals)
  4. Macroeconomic series (FRED: DGS10, CPIAUCSL, FEDFUNDS, UNRATE, etc.)
  5. Agent memory (Episodic Memory & Semantic Memory)

Provides:
  - `EvidenceSource`       — canonical evidence item with `to_card_source()`
  - `CitationMatch`        — audit verdict for a single inline citation marker
  - `CitationAuditReport`  — full grounding report with `to_markdown()`
  - `CitationRegistry`     — deduplicated source catalog, resolver, and auditor
  - `ground_and_verify_citations(...)` — one-shot convenience wrapper
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

__all__ = [
    "EvidenceSource",
    "CitationMatch",
    "CitationAuditReport",
    "CitationRegistry",
    "ground_and_verify_citations",
]


# ── Constants & normalization tables ─────────────────────────────────

_TRACKING_QUERY_PARAMS = frozenset({
    "fbclid",
    "gclid",
    "ref",
    "ref_src",
    "oc",
    "guccounter",
    "guce_referrer",
    "guce_referrer_sig",
    "ncid",
    "cmpid",
    "mod",
    "taid",
})

_AGGREGATOR_DOMAINS = frozenset({
    "news.google.com",
    "google.com",
})

_GENERIC_DOMAIN_STEMS = frozenset({
    "google",
    "yahoo",
    "news",
    "feeds",
    "rss",
    "www",
    "sec",
    "gov",
    "com",
    "org",
    "net",
})

_PUBLISHER_DOMAIN_ALIASES: dict[str, list[str]] = {
    "reuters.com": ["Reuters"],
    "cnbc.com": ["CNBC"],
    "bloomberg.com": ["Bloomberg", "Bloomberg News"],
    "wsj.com": ["WSJ", "Wall Street Journal", "The Wall Street Journal"],
    "ft.com": ["FT", "Financial Times"],
    "marketwatch.com": ["MarketWatch"],
    "seekingalpha.com": ["Seeking Alpha"],
    "barrons.com": ["Barron's", "Barrons"],
    "investing.com": ["Investing.com"],
    "nasdaq.com": ["Nasdaq"],
    "techcrunch.com": ["TechCrunch"],
    "theverge.com": ["The Verge"],
    "semianalysis.com": ["SemiAnalysis"],
    "digitimes.com": ["DigiTimes"],
    "scmp.com": ["SCMP", "South China Morning Post"],
    "nikkei.com": ["Nikkei", "Nikkei Asia"],
    "asia.nikkei.com": ["Nikkei", "Nikkei Asia"],
    "apnews.com": ["AP", "AP News", "Associated Press"],
    "forbes.com": ["Forbes"],
    "businessinsider.com": ["Business Insider"],
    "benzinga.com": ["Benzinga"],
    "fool.com": ["Motley Fool", "The Motley Fool"],
    "investors.com": ["IBD", "Investor's Business Daily"],
    "tipranks.com": ["TipRanks"],
    "zacks.com": ["Zacks"],
    "thestreet.com": ["TheStreet"],
    "economist.com": ["The Economist", "Economist"],
    "nytimes.com": ["NYT", "New York Times", "The New York Times"],
}

_FEED_SUFFIX_RE = re.compile(
    r"\s+(?:top\s+news|business|markets|earnings|tech|technology|world|us|rss|feed|wire)\s*$",
    re.IGNORECASE,
)

# Standard MarketPulse FRED macro series metadata (offline mirror of fred_macro.py)
_FRED_KEY_TO_SERIES: dict[str, tuple[str, str, list[str]]] = {
    "fed_funds_rate": (
        "FEDFUNDS",
        "Federal Funds Rate",
        ["Fed Funds", "Federal Funds Rate", "Fed Funds Rate", "FFR"],
    ),
    "cpi_yoy": (
        "CPIAUCSL",
        "CPI (Consumer Price Index)",
        ["CPI", "CPI YoY", "Consumer Price Index", "US CPI"],
    ),
    "gdp_growth": (
        "A191RL1Q225SBEA",
        "Real GDP Growth Rate",
        ["GDP", "Real GDP", "GDP Growth", "GDP Growth Rate"],
    ),
    "unemployment": (
        "UNRATE",
        "Unemployment Rate",
        ["Unemployment", "Unemployment Rate", "Jobless Rate"],
    ),
    "treasury_10y": (
        "DGS10",
        "10-Year Treasury Yield",
        ["10Y Yield", "10Y Treasury", "10-Year Treasury", "10-Year Treasury Yield", "US10Y", "Treasury 10Y"],
    ),
    "consumer_sentiment": (
        "UMCSENT",
        "U. of Michigan Consumer Sentiment",
        ["Consumer Sentiment", "Michigan Consumer Sentiment", "UMich Sentiment"],
    ),
    "treasury_2y": (
        "DGS2",
        "2-Year Treasury Yield",
        ["2Y Yield", "2Y Treasury", "2-Year Treasury Yield", "US2Y"],
    ),
    "yield_curve": (
        "T10Y2Y",
        "10Y-2Y Treasury Spread",
        ["Yield Curve", "10Y-2Y Spread"],
    ),
    "vix": (
        "VIXCLS",
        "CBOE Volatility Index (VIX)",
        ["VIX", "Volatility Index"],
    ),
    "pce": (
        "PCEPI",
        "Personal Consumption Expenditures Price Index",
        ["PCE", "PCE Inflation"],
    ),
    "core_pce": (
        "PCEPILFE",
        "Core PCE Price Index",
        ["Core PCE"],
    ),
}

_KNOWN_FRED_SERIES_IDS: dict[str, tuple[str, list[str]]] = {
    series_id: (name, aliases)
    for series_id, name, aliases in _FRED_KEY_TO_SERIES.values()
}

# Additional common FRED series IDs recognized for conflict detection
_RECOGNIZED_FRED_IDS = frozenset(_KNOWN_FRED_SERIES_IDS.keys()) | frozenset({
    "DGS30",
    "DGS5",
    "DGS3MO",
    "DFF",
    "SOFR",
    "CPILFESL",
    "PAYEMS",
    "INDPRO",
    "M2SL",
    "BAMLH0A0HYM2",
    "DTWEXBGS",
    "DCOILWTICO",
    "GDPC1",
    "ICSA",
    "RSAFS",
})

_MARKET_DATA_ALIASES: tuple[str, ...] = (
    "Yahoo Finance OHLCV/Technicals",
    "Yahoo Finance OHLCV",
    "Yahoo Finance Technicals",
    "Yahoo Finance",
    "yfinance",
    "Stock Data",
    "Technical Analysis",
    "Technical Indicators",
    "OHLCV/Technicals",
    "OHLCV",
    "Price Data",
    "Price Snapshot",
    "Market Data",
    "Market Snapshot",
    "Quantitative Regime Anchors",
    "Anomaly Detection",
)

_MARKET_DATA_EXACT_LOWER = frozenset(a.lower() for a in _MARKET_DATA_ALIASES)

_MARKET_DATA_PHRASE_RE = re.compile(
    r"(?<![a-z0-9])("
    r"yahoo\s+finance(?:\s+ohlcv(?:\s*/\s*technicals?)?|\s+technicals?)?"
    r"|yfinance"
    r"|stock\s+data"
    r"|technical\s+(?:analysis|indicators?|technicals|snapshot)"
    r"|ohlcv(?:\s*/\s*technicals?)?"
    r"|price\s+(?:data|snapshot|history)"
    r"|market\s+(?:data|snapshot)"
    r"|quantitative\s+regime\s+anchors?"
    r"|anomaly\s+detection"
    r")(?![a-z0-9])",
    re.IGNORECASE,
)

_STOPWORDS = frozenset({
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from",
    "in", "is", "it", "of", "on", "or", "that", "the", "this", "to",
    "with", "via", "per", "source", "sources", "src", "report", "reports",
    "data", "news", "article", "articles", "update", "updates",
})

_LEGAL_COMPANY_SUFFIX_RE = re.compile(
    r"\b(?:corp(?:oration)?|inc(?:orporated)?|ltd|limited|plc|co|company|"
    r"holdings?|group|nv|sa|ag|se|llc|lp)\.?$",
    re.IGNORECASE,
)

# Regexes for resolution & extraction
_NUMERIC_MARKER_RE = re.compile(
    r"^(?:(?:cite|ref|reference|source|src)\s*[:#-]?\s*|#)?(\d{1,4})$",
    re.IGNORECASE,
)

_UNVERIFIED_KEYWORD_RE = re.compile(
    r"(?:\bunverified\b|\bnot\s+verified\b|\bunconfirmed\b|\bno\s+source\b|"
    r"\bnone\s+verified\b|\bunsourced\b|\bno\s+verified\s+source\b)",
    re.IGNORECASE,
)

_ESTIMATE_WHOLE_SET = frozenset({
    "estimate",
    "estimates",
    "estimated",
    "est",
    "inferred",
    "assumption",
    "speculative",
    "analyst estimate",
    "internal estimate",
    "author estimate",
    "model estimate",
    "rough estimate",
    "own estimate",
    "unverified estimate",
    "back of envelope",
    "back of the envelope",
})

_ESTIMATE_PREFIX_RE = re.compile(
    r"^(?:analyst|internal|author|model|rough|own|inferred)?\s*estimates?\s+(?:based\s+on|only|from)\b",
    re.IGNORECASE,
)

_ESTIMATE_QUALIFIER_RE = re.compile(
    r"(?:[\-—–|·(/,\[]\s*(?:analyst|internal|author|model|rough|own|inferred)?\s*estimates?\s*(?:$|[\)\]—–\-|·,]))",
    re.IGNORECASE,
)

_SEC_CUE_RE = re.compile(
    r"(?:\bsec\b|\bedgar\b|\bform\s+(?:10-?[kq]|8-?k|20-?f|6-?k|s-?1|def\s*14a)\b|"
    r"\b(?:10-?[kq]|8-?k|20-?f|6-?k|def\s*14a)\b|\bitem\s+\d+[a-z]?(?:\.\d+)?\b|"
    r"\bmd&a\b|\bsec\s+filing\b)",
    re.IGNORECASE,
)

_SEC_FORM_RE = re.compile(
    r"\b(10-?[kq]|8-?k|20-?f|6-?k|def\s*14a|s-?1)\b",
    re.IGNORECASE,
)

_SEC_PAGE_RE = re.compile(
    r"(?:^|[\s·,/(|:\-])p(?:g|age)?\.?\s*(\d{1,5})\b",
    re.IGNORECASE,
)

_SEC_ITEM_RE = re.compile(
    r"\bitem\s+(\d+[a-z]?(?:\.\d+)?)\b",
    re.IGNORECASE,
)

_SEC_NON_TICKER_TOKENS = frozenset({
    "SEC", "EDGAR", "FORM", "FILING", "FILINGS", "ITEM", "PAGE", "PG",
    "MDA", "MD", "RISK", "RISKS", "FACTORS", "FACTOR", "BUSINESS",
    "OVERVIEW", "FINANCIAL", "STATEMENTS", "ANNUAL", "QUARTERLY", "CURRENT",
    "REPORT", "REPORTS", "FY", "Q1", "Q2", "Q3", "Q4", "YOY", "QOQ",
    "USD", "SOURCE", "NOTE", "NOTES", "PART", "EXHIBIT", "PROXY", "DEF",
})

_FRED_WORD_RE = re.compile(
    r"(?:\bfred\b|federal\s+reserve\s+economic\s+data|\bmacroeconomic\s+context\b)",
    re.IGNORECASE,
)

_FRED_SERIES_CANDIDATE_RE = re.compile(r"\b([A-Z][A-Z0-9]{2,15})\b")

# Marker extraction patterns
_FENCED_CODE_RE = re.compile(r"```.*?```", re.DOTALL)
_INLINE_CODE_RE = re.compile(r"`[^`\n]+`")
_SOURCE_TAG_EXTRACT_RE = re.compile(r"\[SOURCE\s*:\s*([^\[\]]{1,260}?)\]", re.IGNORECASE)
_NUMBERED_REF_RE = re.compile(r"\[(\d{1,3})\](?!\s*\()(?!\s*:\s*(?:https?://|www\.))")
_JSON_KEY_PREFIX_RE = re.compile(r'"[^"\n]{1,80}"\s*:\s*$')
_COMPOUND_SPLIT_RE = re.compile(r"\s*;\s*|\s*\|\s*|\s+/\s+|\s+\+\s+")


# ── Utility helpers ──────────────────────────────────────────────────

def _get(obj: Any, key: str, default: Any = None) -> Any:
    """Safely fetch a field from either a dict or an object/dataclass."""
    if obj is None:
        return default
    if isinstance(obj, dict):
        return obj.get(key, default)
    return getattr(obj, key, default)


def _get_nested(obj: Any, keys: tuple[str, ...], default: Any = None) -> Any:
    """Try multiple candidate keys at top-level first, then inside `metadata`."""
    for key in keys:
        val = _get(obj, key)
        if val is not None and val != "":
            return val
    meta = _get(obj, "metadata")
    if isinstance(meta, dict):
        for key in keys:
            val = meta.get(key)
            if val is not None and val != "":
                return val
    return default


def _compact_text(value: Any, max_len: int = 500) -> str:
    """Collapse internal whitespace and truncate cleanly."""
    if value is None:
        return ""
    text = " ".join(str(value).split()).strip()
    if max_len > 0 and len(text) > max_len:
        return text[: max_len - 3].rstrip() + "..."
    return text


def _clean_domain(hostname: str) -> str:
    host = (hostname or "").strip().lower()
    if host.startswith("www."):
        host = host[4:]
    return host


def _extract_domain(url: str) -> str:
    if not url:
        return ""
    try:
        parsed = urlsplit(url.strip())
        return _clean_domain(parsed.hostname or parsed.netloc)
    except Exception:
        return ""


def _canonicalize_url(url: str) -> str:
    """Normalize URL for reliable deduplication (strips www., tracking params, fragment)."""
    raw = (url or "").strip()
    if not raw:
        return ""
    try:
        parsed = urlsplit(raw)
    except Exception:
        return raw.lower()
    scheme = (parsed.scheme or "https").lower()
    host = _clean_domain(parsed.hostname or "")
    if not host:
        return raw.lower()
    port = parsed.port
    if (scheme == "http" and port == 80) or (scheme == "https" and port == 443):
        port = None
    netloc = f"{host}:{port}" if port else host
    path = parsed.path.rstrip("/")
    filtered_q = [
        (k, v)
        for k, v in parse_qsl(parsed.query, keep_blank_values=False)
        if not k.lower().startswith("utm_") and k.lower() not in _TRACKING_QUERY_PARAMS
    ]
    filtered_q.sort()
    query = urlencode(filtered_q)
    return urlunsplit((scheme, netloc, path, query, ""))


def _normalize_form(form: str) -> str:
    """Canonicalize SEC form names (e.g. '10q' -> '10-Q', 'def14a' -> 'DEF 14A')."""
    raw = re.sub(r"\s+", " ", (form or "").strip().upper())
    compact = raw.replace("-", "").replace(" ", "")
    mapping = {
        "10K": "10-K",
        "10Q": "10-Q",
        "8K": "8-K",
        "20F": "20-F",
        "6K": "6-K",
        "S1": "S-1",
        "DEF14A": "DEF 14A",
    }
    return mapping.get(compact, raw)


def _normalize_phrase(text: str) -> str:
    """Lowercase phrase preserving hyphenated form codes (10-k, 10-q) and & in md&a."""
    lowered = (text or "").lower().strip()
    lowered = lowered.replace("md&a", "mda")
    tokens = re.findall(r"(?:\d+-[a-z]|[a-z0-9]+(?:-[a-z0-9]+)*|[\u4e00-\u9fff]+)", lowered)
    return " ".join(tokens)


def _content_tokens(text: str) -> set[str]:
    """Tokenize text into informative lowercase tokens (preserving SEC forms & CJK bigrams)."""
    lowered = (text or "").lower().replace("md&a", "mda")
    raw_tokens = re.findall(r"(?:\d+-[a-z]|[a-z0-9]+)", lowered)
    tokens = {tok for tok in raw_tokens if tok not in _STOPWORDS}
    # Add CJK character bigrams so Chinese titles/labels match cleanly
    for run in re.findall(r"[\u4e00-\u9fff]{2,}", lowered):
        for idx in range(len(run) - 1):
            tokens.add(run[idx : idx + 2])
    if not tokens:
        tokens = set(raw_tokens)
    return tokens


def _coerce_page_number(value: Any) -> int | None:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value if value > 0 else None
    text = str(value).strip()
    if not text:
        return None
    m = re.search(r"(\d+)", text)
    if not m:
        return None
    num = int(m.group(1))
    return num if num > 0 else None


def _coerce_section_path(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, (list, tuple)):
        parts = [str(p).strip() for p in value if str(p).strip()]
        return " > ".join(parts)
    return _compact_text(value, max_len=200)


def _dedupe_strings(items: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for item in items:
        cleaned = _compact_text(item, max_len=200)
        if not cleaned:
            continue
        key = cleaned.lower()
        if key not in seen:
            seen.add(key)
            out.append(cleaned)
    return out


def _split_google_title_publisher(title: str) -> tuple[str, str]:
    """Extract publisher suffix from Google News headlines ('<headline> - <publisher>')."""
    headline, sep, publisher = (title or "").rpartition(" - ")
    publisher = publisher.strip()
    if not sep or not headline.strip() or not publisher or len(publisher) > 60:
        return title, ""
    return headline.strip(), publisher


def _normalize_source_type(raw_type: str, retrieval_method: str = "") -> str:
    rt = (raw_type or "").strip().lower()
    rm = (retrieval_method or "").strip().lower()
    if rt in {"web", "news", "article", "news_articles", "news_article", "rss"}:
        return "web"
    if rt in {"filing", "sec", "sec_filing", "sec_filings", "page_index", "10-k", "10-q", "8-k", "20-f"}:
        return "filing"
    if rt in {"market_data", "market", "price", "prices", "technical", "technicals", "ohlcv", "yahoo", "snapshot"}:
        return "market_data"
    if rt in {"macro", "fred", "macro_data", "economic"}:
        return "macro"
    if rt in {"memory", "episodic", "semantic", "episodic_memory", "semantic_memory", "analysis", "analysis_reports", "prior_analysis"}:
        return "memory"

    # Fallback inference from retrieval_method
    if rm == "page_index":
        return "filing"
    if rm in {"episodic_memory", "semantic_memory"}:
        return "memory"
    if rm == "live_snapshot":
        return "market_data"
    if rm == "fred_api":
        return "macro"
    return "web"


def _strip_company_suffix(name: str) -> str:
    cleaned = _compact_text(name, max_len=120).rstrip(",.")
    prev = ""
    while cleaned and cleaned != prev:
        prev = cleaned
        cleaned = _LEGAL_COMPANY_SUFFIX_RE.sub("", cleaned).strip().rstrip(",.")
    return cleaned


def _canonical_sec_section_tag(section_path: str) -> str:
    """Map common SEC filing section headings to a canonical section tag."""
    low = (section_path or "").lower()
    if not low:
        return ""
    if "md&a" in low or "management" in low or re.search(r"\bitem\s+7\b(?!\s*a)", low):
        return "mda"
    if "risk factor" in low or re.search(r"\bitem\s+1a\b", low):
        return "risk_factors"
    if "quantitative and qualitative" in low or re.search(r"\bitem\s+7a\b", low):
        return "market_risk"
    if "financial statement" in low or re.search(r"\bitem\s+8\b", low):
        return "financial_statements"
    if "controls and procedures" in low or re.search(r"\bitem\s+4\b", low):
        return "controls"
    if "business" in low or re.search(r"\bitem\s+1\b(?!\s*[ab])", low):
        return "business"
    return ""


def _section_aliases(section_path: str, ticker: str = "", form: str = "") -> list[str]:
    """Generate matching aliases from an SEC filing section path."""
    if not section_path:
        return []
    aliases: list[str] = [section_path]
    segments = [seg.strip() for seg in re.split(r"\s*[>|/]\s*", section_path) if seg.strip()]
    aliases.extend(segments)
    tag = _canonical_sec_section_tag(section_path)
    prefix = " ".join(p for p in (ticker, form) if p)

    if tag == "mda":
        aliases.extend(["Item 7", "MD&A", "Item 7 > MD&A", "Management Discussion & Analysis"])
        if prefix:
            aliases.extend([f"{prefix} MD&A", f"{prefix} Item 7", f"SEC {prefix} Item 7", f"SEC {prefix} MD&A"])
    elif tag == "risk_factors":
        aliases.extend(["Item 1A", "Risk Factors", "Item 1A > Risk Factors"])
        if prefix:
            aliases.extend([f"{prefix} Risk Factors", f"{prefix} Item 1A", f"SEC {prefix} Item 1A"])
    elif tag == "business":
        aliases.extend(["Item 1", "Business Overview"])
    elif tag == "financial_statements":
        aliases.extend(["Item 8", "Financial Statements"])
    return _dedupe_strings(aliases)


def _filing_aliases(
    ticker: str,
    form: str,
    company: str = "",
    section_path: str = "",
    page_number: int | None = None,
) -> list[str]:
    aliases: list[str] = []
    tk = (ticker or "").strip().upper()
    fm = _normalize_form(form)
    if tk and fm:
        aliases.extend([f"SEC {tk} {fm}", f"{tk} {fm}", f"SEC {tk} Form {fm}"])
        if page_number is not None:
            aliases.extend([f"SEC {tk} {fm} · p.{page_number}", f"SEC {tk} {fm} p.{page_number}", f"{tk} {fm} p.{page_number}"])
    elif tk:
        aliases.append(f"SEC {tk}")
    elif fm:
        aliases.append(f"SEC {fm}")
    if tk:
        aliases.append(f"SEC {tk}")
    if company:
        short_co = _strip_company_suffix(company)
        for cname in _dedupe_strings([company, short_co]):
            if fm:
                aliases.extend([f"SEC {cname} {fm}", f"{cname} {fm}"])
    aliases.extend(_section_aliases(section_path, ticker=tk, form=fm))
    return _dedupe_strings(aliases)


def _web_aliases(publisher: str, domain: str, title: str = "") -> list[str]:
    aliases: list[str] = []
    pub = _compact_text(publisher, max_len=120)
    dom = _clean_domain(domain)
    if pub:
        aliases.append(pub)
        base_pub = _FEED_SUFFIX_RE.sub("", pub).strip()
        if base_pub and base_pub.lower() != pub.lower():
            aliases.append(base_pub)
    if dom:
        aliases.append(dom)
        for known_alias in _PUBLISHER_DOMAIN_ALIASES.get(dom, []):
            aliases.append(known_alias)
        # Check parent domain (e.g., markets.businessinsider.com -> businessinsider.com)
        parts = dom.split(".")
        if len(parts) >= 2:
            root_dom = ".".join(parts[-2:])
            for known_alias in _PUBLISHER_DOMAIN_ALIASES.get(root_dom, []):
                aliases.append(known_alias)
            stem = parts[-2]
            if len(stem) >= 4 and stem not in _GENERIC_DOMAIN_STEMS:
                aliases.append(stem)
    if title:
        aliases.append(_compact_text(title, max_len=180))
    return _dedupe_strings(aliases)


def _extract_filing_identity(source: EvidenceSource) -> tuple[str, str]:
    """Infer `(ticker, form)` from a filing EvidenceSource's title and aliases."""
    blob = " ".join([source.title, *source.aliases])
    form_match = _SEC_FORM_RE.search(blob)
    form = _normalize_form(form_match.group(1)) if form_match else ""

    # Look for explicit "SEC <TICKER> <FORM>" or "<TICKER> <FORM>" pattern
    ticker = ""
    if form:
        form_esc = re.escape(form).replace(r"\-", r"-?")
        m = re.search(
            rf"(?:\bSEC\s+)?\b([A-Z]{{1,5}}(?:\.[A-Z]{{1,3}})?)\s+{form_esc}\b",
            blob,
        )
        if m and m.group(1).upper() not in _SEC_NON_TICKER_TOKENS:
            ticker = m.group(1).upper()
    if not ticker:
        m_sec = re.search(r"\bSEC\s+([A-Z]{1,5}(?:\.[A-Z]{1,3})?)\b", blob)
        if m_sec and m_sec.group(1).upper() not in _SEC_NON_TICKER_TOKENS:
            ticker = m_sec.group(1).upper()
    return ticker, form


def _extract_fred_series_id(source: EvidenceSource) -> str:
    """Infer FRED series ID (e.g. 'DGS10') from a macro EvidenceSource."""
    if source.url:
        m_url = re.search(r"/series/([A-Za-z0-9_]+)", source.url)
        if m_url:
            return m_url.group(1).upper()
    for text in [source.title, *source.aliases]:
        m = re.search(r"\bFRED\s*[:\s]\s*([A-Z][A-Z0-9_]{2,15})\b", text)
        if m and m.group(1) not in {"MACRO", "DATA", "API", "SERIES"}:
            return m.group(1).upper()
        for cand in _FRED_SERIES_CANDIDATE_RE.findall(text):
            if cand in _RECOGNIZED_FRED_IDS:
                return cand
    return ""


def _strip_marker_wrappers(text: str) -> str:
    """Strip outer `[...]` brackets and optional `SOURCE:` prefix."""
    cleaned = (text or "").strip()
    if cleaned.startswith("[") and cleaned.endswith("]"):
        cleaned = cleaned[1:-1].strip()
    cleaned = re.sub(r"^(?:SOURCE|SRC)\s*:\s*", "", cleaned, flags=re.IGNORECASE).strip()
    return " ".join(cleaned.split())


def _is_explicitly_unverified(cleaned: str) -> bool:
    """Return True when a citation label explicitly marks an estimate or unverified claim."""
    if not cleaned:
        return False
    if _UNVERIFIED_KEYWORD_RE.search(cleaned):
        return True
    norm = _normalize_phrase(cleaned)
    if norm in _ESTIMATE_WHOLE_SET:
        return True
    if _ESTIMATE_PREFIX_RE.search(cleaned):
        return True
    if _ESTIMATE_QUALIFIER_RE.search(cleaned):
        return True
    words = norm.split()
    if 1 <= len(words) <= 4 and words[-1] in {"estimate", "estimates", "estimated", "inferred"}:
        return True
    return False


def _mask_non_prose_spans(text: str) -> str:
    """Replace fenced code blocks and inline code spans with spaces of equal length."""
    chars = list(text)
    for pattern in (_FENCED_CODE_RE, _INLINE_CODE_RE):
        for match in pattern.finditer(text):
            for idx in range(match.start(), match.end()):
                chars[idx] = " "
    return "".join(chars)


# ── Core dataclasses ─────────────────────────────────────────────────

@dataclass
class EvidenceSource:
    """A single grounded evidence item registered in a CitationRegistry."""

    id: str
    source_type: str  # "web" | "filing" | "market_data" | "macro" | "memory"
    title: str
    url: str = ""
    domain: str = ""
    publisher: str = ""
    section_path: str = ""
    page_number: int | None = None
    quote: str = ""
    published: str = ""
    retrieval_method: str = ""  # "hybrid_rrf" | "page_index" | "episodic_memory" | "semantic_memory" | "live_snapshot" | "fred_api" | "rss"
    aliases: list[str] = field(default_factory=list)
    verified: bool = True

    def to_card_source(self) -> dict[str, Any]:
        """Serialize into the enriched `SignalSourceSchema` dictionary shape."""
        summary = self.quote or self.section_path or self.title
        return {
            "id": self.id,
            "url": self.url,
            "title": self.title,
            "domain": self.domain,
            "summary": summary,
            "source_type": self.source_type,
            "section_path": self.section_path,
            "page_number": self.page_number,
            "quote": self.quote,
            "retrieval_method": self.retrieval_method,
            "published": self.published,
            "verified": self.verified,
        }


@dataclass
class CitationMatch:
    """Audit outcome for one extracted inline citation marker (or compound clause)."""

    raw_marker: str
    label: str
    verified: bool
    source_id: str | None
    matched_source: EvidenceSource | None
    match_reason: str


@dataclass
class CitationAuditReport:
    """Complete deterministic citation audit for an analyst report."""

    total_markers: int
    verified_count: int
    unverified_count: int
    grounding_rate: float | None
    matches: list[CitationMatch] = field(default_factory=list)
    unverified_labels: list[str] = field(default_factory=list)
    referenced_sources: list[dict[str, Any]] = field(default_factory=list)

    def to_markdown(self) -> str:
        """Render a concise Markdown summary suitable for UI / validation logs."""
        lines = ["## CITATION GROUNDING AUDIT\n"]

        if self.total_markers == 0:
            lines.append("No inline citation markers found to audit.")
            if self.referenced_sources:
                lines.append(f"\n- Registered verified evidence sources: {len(self.referenced_sources)}")
            return "\n".join(lines)

        rate_str = f"{self.grounding_rate * 100:.1f}%" if self.grounding_rate is not None else "N/A"
        lines.append(
            f"**Grounding Rate: {rate_str}** "
            f"({self.verified_count}/{self.total_markers} verified, {self.unverified_count} unverified)\n"
        )

        for m in self.matches:
            if m.verified and m.matched_source is not None:
                src = m.matched_source
                loc = ""
                if src.section_path:
                    loc += f" · {src.section_path}"
                if src.page_number is not None:
                    loc += f" · p.{src.page_number}"
                lines.append(
                    f"- ✅ `{m.label}` → **[{src.id}]** {src.title}{loc} *({m.match_reason})*"
                )
            else:
                lines.append(
                    f"- ⚠️ `{m.label}` → **UNVERIFIED** *({m.match_reason})*"
                )

        if self.unverified_labels:
            lines.append("\n### Unverified Citation Labels")
            for lbl in self.unverified_labels:
                lines.append(f"- {lbl}")

        cited = [s for s in self.referenced_sources if s.get("cited", True)]
        if cited:
            lines.append("\n### Grounded Sources Cited")
            for src in cited:
                meta_bits = []
                if src.get("source_type"):
                    meta_bits.append(str(src["source_type"]).upper())
                if src.get("section_path"):
                    meta_bits.append(str(src["section_path"]))
                if src.get("page_number") is not None:
                    meta_bits.append(f"p.{src['page_number']}")
                meta_str = f" ({' · '.join(meta_bits)})" if meta_bits else ""
                url = src.get("url") or ""
                title = src.get("title") or src.get("domain") or f"Source {src.get('id', '')}"
                if url:
                    lines.append(f"- [{src.get('id', '')}] [{title}]({url}){meta_str}")
                else:
                    lines.append(f"- [{src.get('id', '')}] {title}{meta_str}")

        return "\n".join(lines)


# ── Citation Registry ────────────────────────────────────────────────

class CitationRegistry:
    """Registry of verified pipeline evidence sources with resolution & auditing."""

    def __init__(self, sources: list[EvidenceSource] | None = None) -> None:
        self.sources: list[EvidenceSource] = []
        self._by_id: dict[str, EvidenceSource] = {}
        self._by_canonical_url: dict[str, EvidenceSource] = {}
        self._by_filing_url_loc: dict[tuple[str, str, int | None], EvidenceSource] = {}
        self._filing_by_url: dict[str, list[EvidenceSource]] = {}
        self._by_tuple_key: dict[tuple[str, str, str, int | None], EvidenceSource] = {}
        self._next_id: int = 1

        if sources:
            for src in sources:
                self.add_source(src)

    def __len__(self) -> int:
        return len(self.sources)

    def get(self, source_id: str) -> EvidenceSource | None:
        return self._by_id.get(str(source_id).strip())

    def add_source(self, source: EvidenceSource) -> EvidenceSource:
        """Register an EvidenceSource, deduplicating & merging metadata if already present."""
        canon_url = _canonicalize_url(source.url)
        norm_title = _normalize_phrase(source.title)
        norm_section = _normalize_phrase(source.section_path)
        tuple_key = (source.source_type, norm_title, norm_section, source.page_number)

        existing: EvidenceSource | None = None
        if source.source_type == "filing":
            if canon_url:
                filing_loc_key = (canon_url, norm_section, source.page_number)
                existing = self._by_filing_url_loc.get(filing_loc_key)
                if existing is None and canon_url in self._filing_by_url:
                    existing = self._find_overlapping_filing_source(
                        self._filing_by_url[canon_url],
                        norm_section=norm_section,
                        page_number=source.page_number,
                    )
            if existing is None:
                existing = self._by_tuple_key.get(tuple_key)
        else:
            if canon_url:
                existing = self._by_canonical_url.get(canon_url)
            if existing is None:
                existing = self._by_tuple_key.get(tuple_key)

        if existing is not None:
            self._merge_into(existing, source)
            return existing

        # Assign sequential string ID if missing or colliding
        assigned_id = str(source.id).strip() if source.id else ""
        if not assigned_id or assigned_id in self._by_id:
            while str(self._next_id) in self._by_id:
                self._next_id += 1
            assigned_id = str(self._next_id)
            self._next_id += 1
        elif assigned_id.isdigit():
            self._next_id = max(self._next_id, int(assigned_id) + 1)

        source.id = assigned_id
        source.aliases = _dedupe_strings(source.aliases)
        if not source.domain and source.url:
            source.domain = _extract_domain(source.url)

        self.sources.append(source)
        self._by_id[source.id] = source
        self._by_tuple_key[tuple_key] = source
        if source.source_type == "filing":
            if canon_url:
                self._by_filing_url_loc[(canon_url, norm_section, source.page_number)] = source
                self._filing_by_url.setdefault(canon_url, []).append(source)
        elif canon_url:
            self._by_canonical_url[canon_url] = source
        return source

    @staticmethod
    def _find_overlapping_filing_source(
        candidates: list[EvidenceSource],
        *,
        norm_section: str,
        page_number: int | None,
    ) -> EvidenceSource | None:
        """Avoid duplicating a filing already indexed at finer PageIndex granularity."""
        if not candidates:
            return None
        # Filing-level fallback without section/page merges into first existing node for that URL
        if not norm_section and page_number is None:
            return candidates[0]
        # Raw filing section without page_number merges if a PageIndex node already covers that section
        if page_number is None and norm_section:
            new_tag = _canonical_sec_section_tag(norm_section)
            new_tokens = _content_tokens(norm_section)
            for cand in candidates:
                cand_norm = _normalize_phrase(cand.section_path)
                if not cand_norm:
                    continue
                if new_tag and new_tag == _canonical_sec_section_tag(cand.section_path):
                    return cand
                if norm_section in cand_norm or cand_norm in norm_section:
                    return cand
                cand_tokens = _content_tokens(cand_norm)
                if new_tokens and cand_tokens:
                    overlap = len(new_tokens & cand_tokens) / min(len(new_tokens), len(cand_tokens))
                    if overlap >= 0.7:
                        return cand
        return None

    @staticmethod
    def _merge_into(target: EvidenceSource, incoming: EvidenceSource) -> None:
        """Enrich an existing source with missing fields & additional aliases."""
        if not target.url and incoming.url:
            target.url = incoming.url
        if not target.domain and incoming.domain:
            target.domain = incoming.domain
        if not target.publisher and incoming.publisher:
            target.publisher = incoming.publisher
        if not target.section_path and incoming.section_path:
            target.section_path = incoming.section_path
        if target.page_number is None and incoming.page_number is not None:
            target.page_number = incoming.page_number
        if not target.quote and incoming.quote:
            target.quote = incoming.quote
        if not target.published and incoming.published:
            target.published = incoming.published
        if not target.retrieval_method and incoming.retrieval_method:
            target.retrieval_method = incoming.retrieval_method
        target.aliases = _dedupe_strings(target.aliases + incoming.aliases)

    # ── Pipeline ingestion ───────────────────────────────────────────

    @classmethod
    def build_from_pipeline(
        cls,
        articles: list[Any] | None = None,
        filings: list[Any] | None = None,
        prices: list[Any] | None = None,
        technicals: list[Any] | None = None,
        macro_data: dict[str, Any] | list[Any] | None = None,
        evidence_items: list[Any] | None = None,
    ) -> CitationRegistry:
        """Build a deduplicated CitationRegistry from all pipeline evidence channels."""
        registry = cls()

        # 1. Agentic RAG evidence items FIRST (preserves PageIndex, Hybrid RRF, Memory metadata)
        for item in evidence_items or []:
            src = cls._source_from_evidence_item(item)
            if src is not None:
                registry.add_source(src)

        # 2. Remaining web news articles
        for article in articles or []:
            src = cls._source_from_article(article)
            if src is not None:
                registry.add_source(src)

        # 3. Remaining SEC filings
        for filing in filings or []:
            for src in cls._sources_from_filing(filing):
                registry.add_source(src)

        # 4. Live/historical market prices & technical indicators
        market_src = cls._source_from_market_data(prices=prices, technicals=technicals)
        if market_src is not None:
            registry.add_source(market_src)

        # 5. FRED macroeconomic series
        for macro_src in cls._sources_from_macro_data(macro_data):
            registry.add_source(macro_src)

        return registry

    @classmethod
    def _source_from_evidence_item(cls, item: Any) -> EvidenceSource | None:
        if item is None:
            return None
        if isinstance(item, EvidenceSource):
            return EvidenceSource(
                id="",
                source_type=item.source_type,
                title=item.title,
                url=item.url,
                domain=item.domain,
                publisher=item.publisher,
                section_path=item.section_path,
                page_number=item.page_number,
                quote=item.quote,
                published=item.published,
                retrieval_method=item.retrieval_method,
                aliases=list(item.aliases),
                verified=item.verified,
            )

        retrieval_method = str(
            _get_nested(item, ("retrieval_method", "method", "channel", "retrieval_channel"), "")
        ).strip()
        raw_type = str(
            _get_nested(item, ("source_type", "type", "kind", "category", "collection"), "")
        ).strip()
        source_type = _normalize_source_type(raw_type, retrieval_method)

        url = str(_get_nested(item, ("url", "link", "doc_url", "source_url"), "")).strip()
        publisher_url = str(_get_nested(item, ("publisher_url", "source_url"), "")).strip()
        publisher = str(_get_nested(item, ("publisher", "source", "source_name", "outlet", "provider"), "")).strip()
        title = str(
            _get_nested(item, ("title", "headline", "name", "doc_title", "source_title", "section_title"), "")
        ).strip()
        section_path = _coerce_section_path(
            _get_nested(item, ("section_path", "section", "heading_path", "node_path", "path"), "")
        )
        page_number = _coerce_page_number(
            _get_nested(item, ("page_number", "page", "page_num", "page_no", "start_page"))
        )
        quote = _compact_text(
            _get_nested(item, ("quote", "verbatim_quote", "snippet", "excerpt", "text", "content", "summary", "document"), ""),
            max_len=600,
        )
        published = str(_get_nested(item, ("published", "date", "filing_date", "timestamp", "created_at"), "")).strip()
        if published.lower() == "unknown":
            published = ""

        domain = _clean_domain(str(_get_nested(item, ("domain",), ""))) or _extract_domain(url)
        if domain in _AGGREGATOR_DOMAINS:
            pub_dom = _extract_domain(publisher_url)
            if pub_dom and pub_dom not in _AGGREGATOR_DOMAINS:
                domain = pub_dom

        raw_aliases = _get_nested(item, ("aliases",), [])
        aliases: list[str] = [str(a) for a in raw_aliases] if isinstance(raw_aliases, (list, tuple, set)) else []

        ticker = str(_get_nested(item, ("ticker", "symbol"), "")).strip().upper()
        form = _normalize_form(str(_get_nested(item, ("form", "filing_type", "form_type"), "")))
        company = str(_get_nested(item, ("company", "company_name"), "")).strip()

        if source_type == "filing":
            if not form:
                fm = _SEC_FORM_RE.search(f"{title} {publisher}")
                if fm:
                    form = _normalize_form(fm.group(1))
            if not title:
                base = " ".join(p for p in ("SEC", ticker, form) if p) or "SEC Filing"
                title = f"{base} — {section_path}" if section_path else base
            if not domain:
                domain = "sec.gov"
            if not publisher:
                publisher = "SEC EDGAR"
            if not retrieval_method:
                retrieval_method = "page_index"
            aliases.extend(_filing_aliases(ticker, form, company=company, section_path=section_path, page_number=page_number))

        elif source_type == "memory":
            rm_low = retrieval_method.lower()
            is_episodic = "episodic" in rm_low or "episodic" in f"{title} {publisher}".lower()
            is_semantic = "semantic" in rm_low or "semantic" in f"{title} {publisher}".lower()
            agent_name = str(_get_nested(item, ("agent_name",), "")).strip()
            mem_category = str(_get_nested(item, ("category",), "")).strip()
            if not retrieval_method:
                retrieval_method = "episodic_memory" if is_episodic else ("semantic_memory" if is_semantic else "episodic_memory")
            if not publisher:
                publisher = "Episodic Memory" if is_episodic else ("Semantic Memory" if is_semantic else "Agent Memory")
            if not title:
                title = f"{publisher} ({ticker})" if ticker else publisher
            if not domain:
                domain = "agent-memory"
            if is_episodic:
                aliases.extend(["Episodic Memory", "Agent Memory", "Prior Analysis", "Historical Memory"])
                if agent_name:
                    aliases.extend([f"Episodic Memory · {agent_name}", f"Episodic Memory {agent_name}"])
            elif is_semantic:
                aliases.extend(["Semantic Memory", "Agent Memory", "Knowledge Memory"])
                if mem_category:
                    aliases.extend([f"Semantic Memory · {mem_category}", f"Semantic Memory {mem_category}"])
            else:
                aliases.extend(["Agent Memory", "Episodic Memory", "Semantic Memory"])
            if ticker:
                aliases.extend([f"{publisher} {ticker}", f"{ticker} {publisher}"])
            aliases.append(title)

        elif source_type == "macro":
            series_id = str(_get_nested(item, ("series_id", "fred_series", "series"), "")).strip().upper()
            if not series_id:
                m_sid = re.search(r"/series/([A-Za-z0-9_]+)", url)
                if m_sid:
                    series_id = m_sid.group(1).upper()
            if not title:
                title = f"FRED {series_id}" if series_id else "FRED Macro Data"
            if not domain:
                domain = "fred.stlouisfed.org"
            if not publisher:
                publisher = "FRED"
            if not retrieval_method:
                retrieval_method = "fred_api"
            if series_id:
                aliases.extend([f"FRED {series_id}", f"FRED: {series_id}", series_id])
                if series_id in _KNOWN_FRED_SERIES_IDS:
                    sname, extra = _KNOWN_FRED_SERIES_IDS[series_id]
                    aliases.extend([sname, f"FRED {sname}", *extra])
            aliases.append(title)

        elif source_type == "market_data":
            if not title:
                title = f"Yahoo Finance OHLCV/Technicals ({ticker})" if ticker else "Yahoo Finance OHLCV/Technicals"
            if not domain:
                domain = "finance.yahoo.com"
            if not publisher:
                publisher = "Yahoo Finance"
            if not retrieval_method:
                retrieval_method = "live_snapshot"
            aliases.extend(_MARKET_DATA_ALIASES)
            if ticker:
                aliases.extend([f"Yahoo Finance {ticker}", f"{ticker} Stock Data", f"{ticker} Technicals"])

        else:  # "web"
            if not title and not url and not quote:
                return None
            if not title:
                title = publisher or domain or url
            if not retrieval_method:
                retrieval_method = "hybrid_rrf"
            aliases.extend(_web_aliases(publisher, domain, title))

        verified_val = _get_nested(item, ("verified",), True)
        return EvidenceSource(
            id="",
            source_type=source_type,
            title=_compact_text(title, max_len=240),
            url=url,
            domain=domain,
            publisher=publisher,
            section_path=section_path,
            page_number=page_number,
            quote=quote,
            published=published,
            retrieval_method=retrieval_method,
            aliases=_dedupe_strings(aliases),
            verified=bool(verified_val),
        )

    @classmethod
    def _source_from_article(cls, article: Any) -> EvidenceSource | None:
        if article is None:
            return None
        title = str(_get(article, "title", "") or "").strip()
        url = str(_get(article, "link", "") or _get(article, "url", "") or "").strip()
        if not title and not url:
            return None

        source_label = str(_get(article, "source", "") or _get(article, "publisher", "") or "").strip()
        publisher_url = str(_get(article, "publisher_url", "") or _get(article, "source_url", "") or "").strip()
        published = str(_get(article, "published", "") or _get(article, "date", "") or "").strip()
        if published.lower() == "unknown":
            published = ""

        # Extract publisher embedded in Google News headlines when present
        if source_label.lower().startswith("google news") or not source_label:
            clean_title, extracted_pub = _split_google_title_publisher(title)
            if extracted_pub:
                title = clean_title
                source_label = extracted_pub

        domain = _clean_domain(str(_get(article, "domain", "") or "")) or _extract_domain(url)
        if domain in _AGGREGATOR_DOMAINS:
            pub_dom = _extract_domain(publisher_url)
            if pub_dom and pub_dom not in _AGGREGATOR_DOMAINS:
                domain = pub_dom
            elif source_label and not source_label.lower().startswith("google news"):
                # Keep domain readable when aggregator hides target URL
                domain = _clean_domain(source_label) if "." in source_label else domain

        quote = _compact_text(
            _get(article, "condensed_summary", "")
            or _get(article, "summary", "")
            or _get(article, "raw_summary", "")
            or _get(article, "quote", ""),
            max_len=500,
        )
        retrieval_method = str(_get(article, "retrieval_method", "") or "rss").strip()
        aliases = _web_aliases(source_label, domain, title)

        return EvidenceSource(
            id="",
            source_type="web",
            title=_compact_text(title or source_label or domain, max_len=240),
            url=url,
            domain=domain,
            publisher=source_label,
            quote=quote,
            published=published,
            retrieval_method=retrieval_method,
            aliases=aliases,
            verified=True,
        )

    @classmethod
    def _sources_from_filing(cls, filing: Any) -> list[EvidenceSource]:
        if filing is None:
            return []
        if _get(filing, "error") and not _get(filing, "url") and not _get(filing, "type"):
            return []

        ticker = str(_get(filing, "ticker", "") or "").strip().upper()
        company = str(_get(filing, "company", "") or "").strip()
        ftype = _normalize_form(str(_get(filing, "type", "") or _get(filing, "form", "") or _get(filing, "filing_type", "")))
        date = str(_get(filing, "date", "") or _get(filing, "filing_date", "") or _get(filing, "published", "") or "").strip()
        if date.lower() == "unknown":
            date = ""
        url = str(_get(filing, "url", "") or _get(filing, "link", "") or "").strip()
        description = _compact_text(_get(filing, "description", "") or _get(filing, "quote", ""), max_len=500)
        retrieval_method = str(_get(filing, "retrieval_method", "") or "page_index").strip()
        domain = _extract_domain(url) or "sec.gov"

        if not (ticker or company or ftype or url):
            return []

        base_label = " ".join(p for p in ("SEC", ticker or _strip_company_suffix(company), ftype) if p).strip() or "SEC Filing"
        date_suffix = f" ({date[:10]})" if date else ""

        # Check for extracted text sections
        sections = _get(filing, "text_sections") or _get(filing, "sections") or []
        out: list[EvidenceSource] = []
        if isinstance(sections, list) and sections:
            for sec in sections:
                sec_name = _coerce_section_path(_get(sec, "section_path") or _get(sec, "name") or _get(sec, "tag") or "")
                sec_page = _coerce_page_number(_get(sec, "page_number") or _get(sec, "page"))
                sec_quote = _compact_text(
                    _get(sec, "quote") or _get(sec, "text") or _get(sec, "summary") or description,
                    max_len=500,
                )
                title = f"{base_label} — {sec_name}{date_suffix}" if sec_name else f"{base_label}{date_suffix}"
                aliases = _filing_aliases(
                    ticker=ticker,
                    form=ftype,
                    company=company,
                    section_path=sec_name,
                    page_number=sec_page,
                )
                out.append(EvidenceSource(
                    id="",
                    source_type="filing",
                    title=_compact_text(title, max_len=240),
                    url=url,
                    domain=domain,
                    publisher="SEC EDGAR",
                    section_path=sec_name,
                    page_number=sec_page,
                    quote=sec_quote,
                    published=date,
                    retrieval_method=retrieval_method,
                    aliases=aliases,
                    verified=True,
                ))
            return out

        section_path = _coerce_section_path(_get(filing, "section_path") or _get(filing, "section") or "")
        page_number = _coerce_page_number(_get(filing, "page_number") or _get(filing, "page"))
        title = f"{base_label} — {section_path}{date_suffix}" if section_path else f"{base_label}{date_suffix}"
        aliases = _filing_aliases(
            ticker=ticker,
            form=ftype,
            company=company,
            section_path=section_path,
            page_number=page_number,
        )
        return [EvidenceSource(
            id="",
            source_type="filing",
            title=_compact_text(title, max_len=240),
            url=url,
            domain=domain,
            publisher="SEC EDGAR",
            section_path=section_path,
            page_number=page_number,
            quote=description,
            published=date,
            retrieval_method=retrieval_method,
            aliases=aliases,
            verified=True,
        )]

    @classmethod
    def _source_from_market_data(
        cls,
        *,
        prices: list[Any] | None,
        technicals: list[Any] | None,
    ) -> EvidenceSource | None:
        price_by_ticker: dict[str, dict[str, Any]] = {}
        ta_by_ticker: dict[str, dict[str, Any]] = {}
        ticker_order: list[str] = []

        for p in prices or []:
            if not isinstance(p, dict):
                p = getattr(p, "__dict__", {}) or {}
            if p.get("error") and p.get("price") is None:
                continue
            tk = str(p.get("ticker") or "").strip().upper()
            if not tk:
                continue
            if tk not in price_by_ticker:
                ticker_order.append(tk)
            price_by_ticker[tk] = p

        for ta in technicals or []:
            if not isinstance(ta, dict):
                ta = getattr(ta, "__dict__", {}) or {}
            if ta.get("error") and ta.get("current_price") is None and ta.get("rsi_14") is None:
                continue
            tk = str(ta.get("ticker") or "").strip().upper()
            if not tk:
                continue
            if tk not in price_by_ticker and tk not in ta_by_ticker:
                ticker_order.append(tk)
            ta_by_ticker[tk] = ta

        if not ticker_order:
            return None

        snippets: list[str] = []
        aliases: list[str] = list(_MARKET_DATA_ALIASES)

        for tk in ticker_order[:8]:
            p = price_by_ticker.get(tk, {})
            ta = ta_by_ticker.get(tk, {})
            px = p.get("price") if p.get("price") is not None else ta.get("current_price")
            chg_1w = p.get("change_1w_pct") if p.get("change_1w_pct") is not None else ta.get("change_5d_pct")
            rsi = ta.get("rsi_14")
            macd_bull = ta.get("macd_bullish")

            parts: list[str] = []
            if isinstance(px, (int, float)):
                parts.append(f"${px:,.2f}")
            if isinstance(chg_1w, (int, float)):
                parts.append(f"1W {chg_1w:+.1f}%")
            if isinstance(rsi, (int, float)):
                parts.append(f"RSI(14) {rsi:.1f}")
            if isinstance(macd_bull, bool):
                parts.append("MACD bullish" if macd_bull else "MACD bearish")
            if parts:
                snippets.append(f"{tk}: {', '.join(parts)}")
            else:
                snippets.append(tk)

            aliases.extend([
                f"Yahoo Finance {tk}",
                f"Yahoo Finance {tk} OHLCV/Technicals",
                f"{tk} Stock Data",
                f"{tk} Technicals",
                f"{tk} Technical Analysis",
                f"{tk} OHLCV",
            ])

        tickers_label = ", ".join(ticker_order[:6])
        if len(ticker_order) > 6:
            tickers_label += f" +{len(ticker_order) - 6}"

        url = (
            f"https://finance.yahoo.com/quote/{ticker_order[0]}"
            if len(ticker_order) == 1
            else "https://finance.yahoo.com"
        )
        return EvidenceSource(
            id="",
            source_type="market_data",
            title=f"Yahoo Finance OHLCV/Technicals ({tickers_label})",
            url=url,
            domain="finance.yahoo.com",
            publisher="Yahoo Finance",
            quote=_compact_text("; ".join(snippets), max_len=500),
            retrieval_method="live_snapshot",
            aliases=_dedupe_strings(aliases),
            verified=True,
        )

    @classmethod
    def _sources_from_macro_data(
        cls,
        macro_data: dict[str, Any] | list[Any] | None,
    ) -> list[EvidenceSource]:
        if not macro_data:
            return []

        items: list[tuple[str, dict[str, Any]]] = []
        if isinstance(macro_data, dict):
            meta = macro_data.get("_meta")
            if isinstance(meta, dict) and meta.get("api_status") == "unavailable":
                # Still check if caller supplied manual indicator dicts alongside _meta
                pass
            for key, val in macro_data.items():
                if str(key).startswith("_"):
                    continue
                if isinstance(val, dict):
                    items.append((str(key), val))
        elif isinstance(macro_data, list):
            for entry in macro_data:
                if isinstance(entry, dict):
                    key = str(entry.get("series_id") or entry.get("key") or entry.get("name") or "")
                    items.append((key, entry))

        out: list[EvidenceSource] = []
        for key, entry in items:
            if entry.get("error") and entry.get("value") is None:
                continue
            if entry.get("value") is None and not entry.get("name") and not entry.get("series_id"):
                continue

            key_lower = key.lower().strip()
            default_series_id = ""
            default_name = ""
            extra_aliases: list[str] = []

            if key_lower in _FRED_KEY_TO_SERIES:
                default_series_id, default_name, extra_aliases = _FRED_KEY_TO_SERIES[key_lower]
            elif key.upper() in _KNOWN_FRED_SERIES_IDS:
                default_series_id = key.upper()
                default_name, extra_aliases = _KNOWN_FRED_SERIES_IDS[default_series_id]

            series_id = str(entry.get("series_id") or default_series_id or key.upper()).strip().upper()
            if not series_id:
                continue
            if series_id in _KNOWN_FRED_SERIES_IDS and not extra_aliases:
                fallback_name, extra_aliases = _KNOWN_FRED_SERIES_IDS[series_id]
                if not default_name:
                    default_name = fallback_name

            name = str(entry.get("name") or default_name or series_id).strip()
            value = entry.get("value")
            unit = str(entry.get("unit") or "").strip()
            trend = str(entry.get("trend") or "").strip()
            obs_date = str(entry.get("date") or "").strip()

            quote_parts = [f"{name} ({series_id})"]
            if value is not None:
                sep = " " if unit and not unit.startswith("%") else ""
                quote_parts.append(f"{value}{sep}{unit}".strip())
            if trend and trend.lower() != "unknown":
                quote_parts.append(f"trend: {trend}")
            if obs_date and obs_date.lower() != "n/a":
                quote_parts.append(f"as of {obs_date}")
            quote = ": ".join(quote_parts[:2])
            if len(quote_parts) > 2:
                quote += f" ({', '.join(quote_parts[2:])})"

            url = str(entry.get("url") or f"https://fred.stlouisfed.org/series/{series_id}").strip()
            aliases = _dedupe_strings([
                f"FRED {series_id}",
                f"FRED: {series_id}",
                series_id,
                f"FRED {name}",
                name,
                *extra_aliases,
                *(f"FRED {a}" for a in extra_aliases),
            ])
            out.append(EvidenceSource(
                id="",
                source_type="macro",
                title=f"FRED {series_id} — {name}",
                url=url,
                domain="fred.stlouisfed.org",
                publisher="FRED",
                quote=_compact_text(quote, max_len=400),
                published=obs_date,
                retrieval_method="fred_api",
                aliases=aliases,
                verified=True,
            ))

        return out

    # ── Prompt Catalog ───────────────────────────────────────────────

    def prompt_source_catalog(self, max_items: int = 16) -> str:
        """Format a concise numbered reference catalog (`[1] ...`, `[2] ...`) for prompt injection."""
        if not self.sources or max_items <= 0:
            return ""

        badge_map = {
            "web": "WEB",
            "filing": "FILING",
            "market_data": "MARKET",
            "macro": "MACRO",
            "memory": "MEMORY",
        }
        lines = [
            "## VERIFIED SOURCE CATALOG",
            "Cite ONLY verified evidence below using `[1]`, `[2]`, ... or `[SOURCE: <exact name>]`:",
        ]
        for src in self.sources[:max_items]:
            badge = badge_map.get(src.source_type, src.source_type.upper())
            parts = [f"[{src.id}] [{badge}]"]

            # Avoid repeating publisher if title already starts with it
            title = src.title or src.publisher or src.domain
            if src.publisher and not title.lower().startswith(src.publisher.lower()) and src.source_type == "web":
                parts.append(f"{src.publisher} — {title}")
            else:
                parts.append(title)

            if src.section_path and src.section_path.lower() not in title.lower():
                parts.append(f"· {src.section_path}")
            if src.page_number is not None:
                parts.append(f"· p.{src.page_number}")
            if src.published and src.published[:10] not in title:
                parts.append(f"({src.published[:10]})")
            if src.domain and src.source_type == "web":
                parts.append(f"[{src.domain}]")
            if src.quote:
                snippet = _compact_text(src.quote, max_len=140)
                parts.append(f'— "{snippet}"')

            lines.append(" ".join(parts))

        return "\n".join(lines)

    # ── Resolution engine (7-tier priority) ──────────────────────────

    def resolve(self, marker_text: str) -> tuple[EvidenceSource | None, str]:
        """Resolve a citation label against registered sources in strict priority order."""
        cleaned = _strip_marker_wrappers(marker_text)
        if not cleaned:
            return None, "empty_marker"

        # Priority 1: Exact numeric citation ID ("1", "#1", "CITE: 1", "REF 1")
        num_match = _NUMERIC_MARKER_RE.match(cleaned)
        if num_match:
            sid = str(int(num_match.group(1)))
            hit = self._by_id.get(sid)
            if hit is not None:
                return hit, "numeric_id"
            return None, "invalid_numeric_id"

        # Priority 2: Explicit "unverified" / "estimate" caveat handling
        if _is_explicitly_unverified(cleaned):
            return None, "explicitly_unverified"

        # Priority 3: Exact FRED series ID match or "FRED" when macro_data is registered
        macro_hit, macro_reason, macro_conflict = self._resolve_macro(cleaned)
        if macro_hit is not None:
            return macro_hit, macro_reason

        # Priority 4: Exact SEC filing match (prefers matching section/page node!)
        filing_hit, filing_reason, filing_conflict = self._resolve_filing(cleaned)
        if filing_hit is not None:
            return filing_hit, filing_reason

        # Priority 5: Exact market/technical data alias match
        market_hit, market_reason = self._resolve_market_data(cleaned)
        if market_hit is not None:
            return market_hit, market_reason

        # Priority 6: Exact publisher / domain match (includes web outlets & memory channels)
        pub_hit, pub_reason = self._resolve_publisher_or_domain(cleaned)
        if pub_hit is not None:
            return pub_hit, pub_reason

        # Priority 7: Token Jaccard / substring match against title & aliases (>= 0.45 or substring)
        if not macro_conflict and not filing_conflict:
            fuzzy_hit, fuzzy_reason = self._resolve_fuzzy(cleaned)
            if fuzzy_hit is not None:
                return fuzzy_hit, fuzzy_reason

        return None, "no_match"

    def _resolve_macro(self, cleaned: str) -> tuple[EvidenceSource | None, str, bool]:
        """Priority 3: FRED series ID or generic FRED match."""
        macro_sources = [s for s in self.sources if s.source_type == "macro"]
        upper = cleaned.upper()
        mentions_fred = _FRED_WORD_RE.search(cleaned) is not None

        # Detect any recognized FRED series IDs mentioned in the marker
        mentioned_series: list[str] = []
        registered_by_sid: dict[str, EvidenceSource] = {}
        for src in macro_sources:
            sid = _extract_fred_series_id(src)
            if sid:
                registered_by_sid[sid] = src

        all_known_sids = _RECOGNIZED_FRED_IDS | set(registered_by_sid.keys())
        for tok in _FRED_SERIES_CANDIDATE_RE.findall(upper):
            if tok in all_known_sids:
                mentioned_series.append(tok)

        if not macro_sources:
            # Flag conflict if caller explicitly named FRED/series when no macro data exists
            return None, "", bool(mentions_fred or mentioned_series)

        # 3a. Exact FRED series ID match
        for sid in mentioned_series:
            if sid in registered_by_sid:
                return registered_by_sid[sid], "fred_series_id", False

        # If a specific known FRED series ID was requested that is NOT registered, do not mis-match
        if mentioned_series:
            return None, "", True

        # 3b. Friendly macro indicator alias match (e.g. "FRED 10-Year Treasury", "FRED CPI")
        norm_cleaned = _normalize_phrase(cleaned)
        cleaned_tokens = _content_tokens(cleaned)
        best_src: EvidenceSource | None = None
        best_score = 0.0
        for src in macro_sources:
            for alias in src.aliases:
                norm_alias = _normalize_phrase(alias)
                if not norm_alias or norm_alias in {"fred", "fred macro"}:
                    continue
                if norm_cleaned == norm_alias:
                    return src, "fred_series_alias", False
                if mentions_fred and len(norm_alias) >= 3 and re.search(rf"(?<![a-z0-9]){re.escape(norm_alias)}(?![a-z0-9])", norm_cleaned):
                    score = len(norm_alias)
                    if score > best_score:
                        best_score = score
                        best_src = src
                elif mentions_fred:
                    atoks = _content_tokens(alias) - {"fred"}
                    if atoks and cleaned_tokens:
                        overlap = len(atoks & cleaned_tokens) / len(atoks)
                        if overlap >= 0.6 and overlap > best_score:
                            best_score = overlap
                            best_src = src

        if best_src is not None:
            return best_src, "fred_series_alias", False

        # 3c. Generic "FRED" citation when macro_data is registered (and no conflicting indicator)
        if mentions_fred:
            # Check if marker mentions another known macro concept not in registered macro_sources
            extra_tokens = cleaned_tokens - {"fred", "macro", "macroeconomic", "context", "federal", "reserve", "economic", "series", "api"}
            if not extra_tokens:
                return macro_sources[0], "fred_generic", False
            # If extra words look like a specific unregistered series code (e.g., "FRED XYZ99")
            if any(re.fullmatch(r"[a-z]+[0-9]+[a-z0-9]*", t) for t in extra_tokens):
                return None, "", True
            return macro_sources[0], "fred_generic", False

        return None, "", False

    def _resolve_filing(self, cleaned: str) -> tuple[EvidenceSource | None, str, bool]:
        """Priority 4: SEC filing match with section & page preference."""
        filing_sources = [s for s in self.sources if s.source_type == "filing"]
        has_sec_cue = _SEC_CUE_RE.search(cleaned) is not None

        if not has_sec_cue:
            return None, "", False

        # Parse requested filing attributes from marker
        form_m = _SEC_FORM_RE.search(cleaned)
        req_form = _normalize_form(form_m.group(1)) if form_m else ""

        page_m = _SEC_PAGE_RE.search(cleaned)
        req_page = int(page_m.group(1)) if page_m else None

        item_m = _SEC_ITEM_RE.search(cleaned)
        req_item = f"item {item_m.group(1).lower()}" if item_m else ""

        # Extract explicit ticker mentioned in the marker (e.g. "SEC NVDA 10-Q" or "NVDA 10-Q")
        req_ticker = ""
        if req_form:
            form_esc = re.escape(req_form).replace(r"\-", r"-?")
            m_tk = re.search(
                rf"(?:\bSEC\s+)?\b([A-Z]{{1,5}}(?:\.[A-Z]{{1,3}})?)\s+(?:Form\s+)?{form_esc}\b",
                cleaned,
            )
            if m_tk and m_tk.group(1).upper() not in _SEC_NON_TICKER_TOKENS:
                req_ticker = m_tk.group(1).upper()
        if not req_ticker:
            m_sec_tk = re.search(r"\bSEC\s+([A-Z]{1,5}(?:\.[A-Z]{1,3})?)\b", cleaned)
            if m_sec_tk and m_sec_tk.group(1).upper() not in _SEC_NON_TICKER_TOKENS:
                req_ticker = m_sec_tk.group(1).upper()

        if not filing_sources:
            return None, "", bool(req_form or req_ticker or re.search(r"\bsec\b|\bedgar\b", cleaned, re.IGNORECASE))

        norm_cleaned = _normalize_phrase(cleaned)
        cleaned_tokens = _content_tokens(cleaned)

        best_src: EvidenceSource | None = None
        best_score = -1.0
        best_reason = "sec_filing_match"

        for src in filing_sources:
            src_ticker, src_form = _extract_filing_identity(src)

            # Hard contradiction checks: never match a wrong form or wrong ticker
            if req_form and src_form and req_form != src_form:
                continue
            req_ticker_in_aliases = bool(
                req_ticker
                and any(re.search(rf"(?<![A-Za-z0-9]){re.escape(req_ticker)}(?![A-Za-z0-9])", a, re.IGNORECASE) for a in src.aliases)
            )
            if req_ticker and src_ticker and req_ticker != src_ticker and not req_ticker_in_aliases:
                continue

            score = 0.0
            matched_page = False
            matched_section = False
            anchored = False

            # Exact alias equality
            if any(_normalize_phrase(a) == norm_cleaned for a in src.aliases):
                score += 45.0
                anchored = True

            # Ticker / company alias match
            if src_ticker and re.search(rf"(?<![A-Za-z0-9]){re.escape(src_ticker)}(?![A-Za-z0-9])", cleaned, re.IGNORECASE):
                score += 40.0
                anchored = True
            elif req_ticker_in_aliases:
                score += 35.0
                anchored = True
            elif req_ticker:
                # Marker requested a specific ticker that doesn't match this source
                continue

            # Form match
            if req_form and src_form and req_form == src_form:
                score += 30.0
                anchored = True

            # Page number match (strong preference for exact PageIndex page node)
            if req_page is not None:
                if src.page_number is not None and src.page_number == req_page:
                    score += 50.0
                    matched_page = True
                    anchored = True
                elif src.page_number is not None and src.page_number != req_page:
                    score -= 20.0

            # Section / Item match
            src_section_norm = _normalize_phrase(src.section_path)
            if req_item:
                if req_item in src_section_norm or any(req_item in _normalize_phrase(a) for a in src.aliases):
                    score += 35.0
                    matched_section = True
                    anchored = True
                elif src_section_norm:
                    score -= 10.0

            if src_section_norm:
                segments = [_normalize_phrase(seg) for seg in re.split(r"\s*[>|/]\s*", src.section_path) if seg.strip()]
                for seg in segments:
                    if len(seg) >= 3 and re.search(rf"(?<![a-z0-9]){re.escape(seg)}(?![a-z0-9])", norm_cleaned):
                        score += 30.0
                        matched_section = True
                        anchored = True
                        break
                else:
                    sec_tokens = _content_tokens(src.section_path)
                    if sec_tokens and cleaned_tokens:
                        ov = len(sec_tokens & cleaned_tokens) / len(sec_tokens)
                        if ov >= 0.5:
                            score += 25.0 * ov
                            matched_section = True
                            anchored = True

            # Generic "SEC EDGAR" / "SEC Filing" allowed when no conflicting ticker/form
            if not anchored and not req_ticker and not req_form:
                if re.fullmatch(r"sec(?:\s+(?:edgar|filing|filings))?|edgar", norm_cleaned):
                    score += 10.0
                    anchored = True

            if not anchored:
                continue

            # Tie-breakers favoring richer PageIndex nodes
            if src.retrieval_method == "page_index":
                score += 2.0
            if src.section_path:
                score += 1.0
            if src.page_number is not None:
                score += 1.0

            if score > best_score:
                best_score = score
                best_src = src
                if matched_page:
                    best_reason = "sec_filing_page"
                elif matched_section:
                    best_reason = "sec_filing_section"
                else:
                    best_reason = "sec_filing_match"

        if best_src is not None:
            return best_src, best_reason, False

        # Conflict if explicit SEC form/ticker was requested but matched none of the registered filings
        return None, "", bool(req_ticker or req_form)

    def _resolve_market_data(self, cleaned: str) -> tuple[EvidenceSource | None, str]:
        """Priority 5: Yahoo Finance / OHLCV / Stock Data / Technical Analysis match."""
        market_sources = [s for s in self.sources if s.source_type == "market_data"]
        if not market_sources:
            return None, ""

        lower = cleaned.lower().strip()
        norm_cleaned = _normalize_phrase(cleaned)

        # Exact alias hit
        best_exact: EvidenceSource | None = None
        for src in market_sources:
            for alias in src.aliases:
                if alias.lower() == lower or _normalize_phrase(alias) == norm_cleaned:
                    best_exact = src
                    break
            if best_exact is not None:
                break
        if best_exact is not None:
            return best_exact, "market_data_alias"

        # Phrase match (e.g. "Yahoo Finance OHLCV/Technicals", "Stock Data (NVDA)", "Technical Analysis — RSI")
        phrase_match = _MARKET_DATA_PHRASE_RE.search(cleaned)
        if not phrase_match:
            return None, ""

        # Guard: if marker looks like a full news headline from Yahoo Finance (e.g.
        # "Yahoo Finance: Nvidia unveils new GPU"), let publisher/fuzzy resolution match the article
        if phrase_match.group(1).lower().strip() == "yahoo finance":
            remainder = (cleaned[: phrase_match.start()] + " " + cleaned[phrase_match.end() :]).strip(" :—–-,|()[]")
            rem_tokens = _content_tokens(remainder)
            market_extra_words = {
                "ohlcv", "technicals", "technical", "price", "prices", "stock",
                "snapshot", "rsi", "macd", "sma", "volume", "chart", "quote",
                "metrics", "fundamentals", "valuation", "revenue", "margin",
            }
            # Allow ticker-only or market-keyword remainders; defer long non-market headlines
            has_only_tickers_or_market = all(
                (t in market_extra_words or re.fullmatch(r"[a-z]{1,5}(?:\.[a-z]{1,3})?", t))
                for t in rem_tokens
            )
            if len(rem_tokens) >= 4 and not has_only_tickers_or_market:
                return None, ""

        # Pick best-matching market_data source if multiple exist
        cleaned_tokens = _content_tokens(cleaned)
        best_src = market_sources[0]
        best_score = -1
        for src in market_sources:
            src_tokens = _content_tokens(src.title + " " + " ".join(src.aliases))
            overlap = len(cleaned_tokens & src_tokens)
            if overlap > best_score:
                best_score = overlap
                best_src = src
        return best_src, "market_data_alias"

    def _resolve_publisher_or_domain(self, cleaned: str) -> tuple[EvidenceSource | None, str]:
        """Priority 6: Exact publisher, domain, or memory channel match."""
        lower = cleaned.lower().strip()
        norm_cleaned = _normalize_phrase(cleaned)
        cleaned_tokens = _content_tokens(cleaned)

        # Strip optional trailing parenthetical dates like "Reuters (2025-12-01)"
        stripped_date = re.sub(r"\s*\(\s*\d{4}[-/]\d{1,2}(?:[-/]\d{1,2})?\s*\)\s*$", "", cleaned).strip()
        norm_stripped = _normalize_phrase(stripped_date)

        # Collect all candidate matches with strength so multi-article publishers tie-break cleanly
        candidates: list[tuple[float, int, EvidenceSource, str]] = []

        for idx, src in enumerate(self.sources):
            if src.source_type in {"filing", "macro"}:
                # Filings and macro have dedicated conflict-aware tiers (3 & 4)
                continue

            match_strength = 0.0
            reason = ""

            # 6a. Exact domain match (e.g. "reuters.com" or "www.reuters.com")
            if src.domain and src.domain not in _AGGREGATOR_DOMAINS:
                dom = _clean_domain(src.domain)
                cleaned_dom = _clean_domain(lower)
                if cleaned_dom == dom or re.search(rf"(?<![a-z0-9.-]){re.escape(dom)}(?![a-z0-9.-])", lower):
                    match_strength = max(match_strength, 100.0)
                    reason = "domain_match"

            # 6b. Exact publisher match (e.g. "Reuters", "CNBC", "Episodic Memory", "Semantic Memory")
            pub_candidates: list[str] = []
            if src.publisher:
                pub_candidates.append(src.publisher)
                base_pub = _FEED_SUFFIX_RE.sub("", src.publisher).strip()
                if base_pub and base_pub.lower() != src.publisher.lower():
                    pub_candidates.append(base_pub)
            if src.domain:
                pub_candidates.extend(_PUBLISHER_DOMAIN_ALIASES.get(_clean_domain(src.domain), []))
            if src.source_type == "memory":
                pub_candidates.extend(src.aliases)

            for pub in _dedupe_strings(pub_candidates):
                norm_pub = _normalize_phrase(pub)
                if not norm_pub or norm_pub in {"google news", "yahoo"}:
                    continue
                if norm_cleaned == norm_pub or norm_stripped == norm_pub:
                    match_strength = max(match_strength, 95.0)
                    reason = reason or "publisher_match"
                elif len(norm_pub) >= 4 or norm_pub in {"wsj", "ft", "ap", "ibd", "nyt"}:
                    if re.search(rf"(?<![a-z0-9]){re.escape(norm_pub)}(?![a-z0-9])", norm_cleaned):
                        match_strength = max(match_strength, 80.0 + min(len(norm_pub), 20) * 0.2)
                        reason = reason or "publisher_match"

            if match_strength > 0:
                # Tie-break among multiple articles from the same publisher using title/quote/date overlap
                title_tokens = _content_tokens(src.title + " " + src.quote)
                overlap_bonus = 0.0
                if cleaned_tokens and title_tokens:
                    overlap_bonus = 15.0 * (len(cleaned_tokens & title_tokens) / max(len(cleaned_tokens), 1))
                date_bonus = 5.0 if src.published and src.published[:10] in cleaned else 0.0
                rag_bonus = 1.0 if src.retrieval_method == "hybrid_rrf" else 0.0
                total_score = match_strength + overlap_bonus + date_bonus + rag_bonus
                candidates.append((total_score, -idx, src, reason))

        if not candidates:
            return None, ""

        candidates.sort(key=lambda item: (item[0], item[1]), reverse=True)
        _, _, best_src, best_reason = candidates[0]
        return best_src, best_reason

    def _resolve_fuzzy(self, cleaned: str) -> tuple[EvidenceSource | None, str]:
        """Priority 7: Token Jaccard (>= 0.45) or word-boundary substring match on title/aliases."""
        norm_cleaned = _normalize_phrase(cleaned)
        marker_tokens = _content_tokens(cleaned)
        if not norm_cleaned or not marker_tokens:
            return None, ""

        best_src: EvidenceSource | None = None
        best_score = 0.0
        best_reason = ""

        for src in self.sources:
            candidates = [src.title, *src.aliases]
            if src.section_path:
                candidates.append(src.section_path)

            for cand in candidates:
                norm_cand = _normalize_phrase(cand)
                if not norm_cand:
                    continue

                # Substring check (word-boundary guarded, minimum length 5)
                if len(norm_cleaned) >= 5 and re.search(
                    rf"(?<![a-z0-9]){re.escape(norm_cleaned)}(?![a-z0-9])",
                    norm_cand,
                ):
                    score = 0.90 + (len(norm_cleaned) / max(len(norm_cand), 1)) * 0.10
                    if score > best_score:
                        best_score = score
                        best_src = src
                        best_reason = "substring_match"
                    continue

                if len(norm_cand) >= 5 and re.search(
                    rf"(?<![a-z0-9]){re.escape(norm_cand)}(?![a-z0-9])",
                    norm_cleaned,
                ):
                    score = 0.85 + (len(norm_cand) / max(len(norm_cleaned), 1)) * 0.10
                    if score > best_score:
                        best_score = score
                        best_src = src
                        best_reason = "substring_match"
                    continue

                # Token Jaccard similarity (>= 0.45)
                cand_tokens = _content_tokens(cand)
                if not cand_tokens:
                    continue
                union = marker_tokens | cand_tokens
                if not union:
                    continue
                jaccard = len(marker_tokens & cand_tokens) / len(union)
                if jaccard >= 0.45 and jaccard > best_score:
                    best_score = jaccard
                    best_src = src
                    best_reason = "token_jaccard_match"

        if best_src is not None:
            return best_src, best_reason
        return None, ""

    # ── Document auditing ────────────────────────────────────────────

    def audit_text(self, analysis_text: str) -> CitationAuditReport:
        """Extract and verify all inline `[SOURCE: ...]` and `[n]` citations in text."""
        text = analysis_text or ""
        masked = _mask_non_prose_spans(text)

        # Collect raw marker spans: (start, end, raw_marker, clauses)
        extracted: list[tuple[int, int, str, list[str]]] = []
        used_spans: list[tuple[int, int]] = []

        # 1. Extract all [SOURCE: ...] markers
        for m in _SOURCE_TAG_EXTRACT_RE.finditer(masked):
            raw_marker = text[m.start() : m.end()]
            inner = " ".join(m.group(1).split()).strip()
            clauses = [c.strip() for c in _COMPOUND_SPLIT_RE.split(inner) if c.strip()]
            if not clauses and inner:
                clauses = [inner]
            extracted.append((m.start(), m.end(), raw_marker, clauses))
            used_spans.append((m.start(), m.end()))

        # 2. Extract numbered reference markers [1], [2] (only within valid source range)
        max_source_num = len(self.sources)
        if max_source_num > 0:
            for m in _NUMBERED_REF_RE.finditer(masked):
                span = (m.start(), m.end())
                if any(span[0] < ue and span[1] > us for us, ue in used_spans):
                    continue
                num = int(m.group(1))
                if not (1 <= num <= max_source_num):
                    continue
                # Skip JSON single-element arrays like `"key": [1]`
                line_start = masked.rfind("\n", 0, m.start()) + 1
                prefix_on_line = masked[line_start : m.start()]
                if _JSON_KEY_PREFIX_RE.search(prefix_on_line):
                    continue
                raw_marker = text[m.start() : m.end()]
                extracted.append((m.start(), m.end(), raw_marker, [str(num)]))
                used_spans.append(span)

        # Sort in natural document reading order
        extracted.sort(key=lambda item: item[0])

        matches: list[CitationMatch] = []
        unverified_labels: list[str] = []
        seen_unverified: set[str] = set()
        cited_source_ids: list[str] = []
        seen_cited_ids: set[str] = set()

        for _start, _end, raw_marker, clauses in extracted:
            for clause in clauses:
                label = _strip_marker_wrappers(clause)
                if not label:
                    continue
                matched_src, reason = self.resolve(label)

                # Ignore explicitly labeled unverified / estimate caveats
                if reason == "explicitly_unverified":
                    continue

                verified = matched_src is not None and matched_src.verified
                source_id = matched_src.id if matched_src is not None else None
                matches.append(CitationMatch(
                    raw_marker=raw_marker,
                    label=label,
                    verified=verified,
                    source_id=source_id,
                    matched_source=matched_src,
                    match_reason=reason,
                ))

                if verified and source_id is not None:
                    if source_id not in seen_cited_ids:
                        seen_cited_ids.add(source_id)
                        cited_source_ids.append(source_id)
                else:
                    lbl_key = label.lower()
                    if lbl_key not in seen_unverified:
                        seen_unverified.add(lbl_key)
                        unverified_labels.append(label)

        total_markers = len(matches)
        verified_count = sum(1 for m in matches if m.verified)
        unverified_count = total_markers - verified_count
        grounding_rate = round(verified_count / total_markers, 4) if total_markers > 0 else None

        # Build deduplicated referenced_sources: cited sources first, then remaining evidence
        referenced_sources: list[dict[str, Any]] = []
        emitted_ids: set[str] = set()

        for sid in cited_source_ids:
            src = self._by_id.get(sid)
            if src is None or not src.verified or sid in emitted_ids:
                continue
            card = src.to_card_source()
            card["verified"] = True
            card["cited"] = True
            referenced_sources.append(card)
            emitted_ids.add(sid)

        for src in self.sources:
            if not src.verified or src.id in emitted_ids:
                continue
            card = src.to_card_source()
            card["verified"] = True
            card["cited"] = False
            referenced_sources.append(card)
            emitted_ids.add(src.id)

        return CitationAuditReport(
            total_markers=total_markers,
            verified_count=verified_count,
            unverified_count=unverified_count,
            grounding_rate=grounding_rate,
            matches=matches,
            unverified_labels=unverified_labels,
            referenced_sources=referenced_sources,
        )


# ── Convenience entry point ──────────────────────────────────────────

def ground_and_verify_citations(
    analysis_text: str,
    *,
    articles: list[Any] | None = None,
    filings: list[Any] | None = None,
    prices: list[Any] | None = None,
    technicals: list[Any] | None = None,
    macro_data: dict[str, Any] | list[Any] | None = None,
    evidence_items: list[Any] | None = None,
) -> CitationAuditReport:
    """Build a CitationRegistry from pipeline evidence and audit `analysis_text`."""
    registry = CitationRegistry.build_from_pipeline(
        articles=articles,
        filings=filings,
        prices=prices,
        technicals=technicals,
        macro_data=macro_data,
        evidence_items=evidence_items,
    )
    return registry.audit_text(analysis_text)
