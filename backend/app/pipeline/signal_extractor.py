"""Extract a backend-shaped signal card from a legacy PipelineState.

Pure functions only — no DB, no I/O, no async.  This is the typed contract
between the legacy LangGraph pipeline (workflows/weekly_analysis.py) and the
new FastAPI backend, so the pipeline can evolve without breaking the bridge.

Any future agent — quant, momentum, options-flow, etc. — can produce a
`SignalCardDraft` and call `runner._persist_card` to land in the same DB.
"""

from __future__ import annotations

import math
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlparse

from pydantic import BaseModel, Field

from app.services.prediction_resolver import _canonicalize_ticker

_REPO_ROOT = str(Path(__file__).resolve().parents[3])
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)

Signal = Literal["BULLISH", "BEARISH", "NEUTRAL"]


class SignalCardDraft(BaseModel):
    """Typed contract handed to `runner._persist_card`.

    Mirrors `signal_cards` table columns.  Persistable via
    `create_signal_card(**draft.model_dump(exclude={"created_at", "status"}))`.
    """

    ticker: str
    run_id: str
    agent_id: int | None = None
    user_email: str | None = None
    signal: Signal
    conviction: int = Field(ge=1, le=5)
    one_line: str
    key_catalyst: str = ""
    key_risk: str = ""
    confidence: float = 0.0
    signal_type: str = "FUNDAMENTAL_SHIFT"
    validation_score: str = ""
    supply_chain_impact: list[dict[str, Any]] = []
    sources: list[dict[str, Any]] = []
    numerical_claims: list[dict[str, Any]] = []
    sector_context: dict[str, Any] = {}
    raw_pipeline_state: dict[str, Any] = {}
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    status: str = "active"


# ── Extractors ─────────────────────────────────────────────────────

_SIGNAL_RE = re.compile(r"\b(BULLISH|BEARISH|NEUTRAL)\b", re.IGNORECASE)
_CONVICTION_RE = re.compile(
    r"conviction\s*[*_]{0,2}\s*[:=]?\s*[*_]{0,2}\s*(-?\d+)\s*/?\s*5?",
    re.IGNORECASE,
)
_METADATA_LINE_RE = re.compile(
    r"^(?:[*_]{1,2}\s*)?"
    r"(?:"
    r"(?:date|analyst|author|source|report|sector|role|objective)\b"
    r"|(?:ticker|symbol|company|stock|signal|conviction|horizon|price|verdict|rating|posture|confidence|market|exchange|currency)\s*[*_]{0,2}\s*(?:[:=–—]|\s+-\s+|$)"
    r")",
    re.IGNORECASE,
)
_BARE_STANCE_RE = re.compile(
    r"^(?:bullish|bearish|neutral|buy|sell|hold|outperform|underperform|strong\s+buy|strong\s+sell)\.?$",
    re.IGNORECASE,
)
_BARE_TICKER_RE = re.compile(
    r"^(?:\$?(?:\d{4,6}\.[A-Za-z]{1,3}|[A-Z]{1,5}(?:\.[A-Z]{1,3})?))\.?$"
)

_LABEL_VALUE_RE = re.compile(
    r"^\s*(?:[-*]\s*)?(?:\*\*)?\s*(?P<label>[A-Za-z][A-Za-z\s/&-]{2,40}?)(?:\*\*)?\s*(?::|–|\s+-\s+)\s*(?P<body>.+)$"
)

_DIRECTION_MARKERS: dict[str, str] = {
    "▲": "▲",
    "up": "▲",
    "positive": "▲",
    "benefit": "▲",
    "benefits": "▲",
    "bullish": "▲",
    "▼": "▼",
    "down": "▼",
    "negative": "▼",
    "pressure": "▼",
    "pressured": "▼",
    "bearish": "▼",
    "◆": "◆",
    "mixed": "◆",
    "neutral": "◆",
    "unclear": "◆",
}


def normalize_validation_status(value: Any) -> str:
    """Return the pipeline validation status as a clean display string."""
    return str(value or "").strip()


def is_failed_validation_status(value: Any) -> bool:
    """True when a pipeline result failed validation and should not publish."""
    return "FAILED" in normalize_validation_status(value).upper()


def _safe_http_url(raw: Any) -> str:
    """Allow only trimmed http:// or https:// URLs with a valid hostname."""
    if not isinstance(raw, str):
        return ""
    trimmed = raw.strip()
    if not trimmed:
        return ""
    if any(ch.isspace() or ord(ch) < 32 for ch in trimmed):
        return ""
    try:
        parsed = urlparse(trimmed)
        hostname = parsed.hostname
        _ = parsed.port
    except ValueError:
        return ""
    if (parsed.scheme or "").lower() not in {"http", "https"}:
        return ""
    if not hostname or not any(ch.isalnum() for ch in hostname):
        return ""
    return trimmed


def _safe_confidence(value: Any, *, scale: float = 1.0) -> float:
    """Return a finite confidence float strictly clamped to [0.0, 1.0].

    Rejects booleans, NaN, +/-Inf, None, and non-numeric values (returning 0.0).
    Pass `scale=10.0` when converting the 0-10 `PipelineState.confidence_score`.
    """
    if value is None or isinstance(value, bool):
        return 0.0
    if (
        isinstance(scale, bool)
        or not isinstance(scale, (int, float))
        or not math.isfinite(scale)
        or scale <= 0
    ):
        return 0.0
    try:
        numeric = float(value)
    except (TypeError, ValueError):
        return 0.0
    if not math.isfinite(numeric):
        return 0.0
    scaled = numeric / float(scale)
    if not math.isfinite(scaled):
        return 0.0
    return max(0.0, min(1.0, scaled))


def _safe_conviction(value: Any, *, default: int = 3) -> int:
    """Return an integer conviction score strictly clamped to [1, 5]."""
    if value is None or isinstance(value, bool):
        return default
    try:
        numeric = float(value)
    except (TypeError, ValueError):
        return default
    if not math.isfinite(numeric):
        return default
    return max(1, min(5, int(round(numeric))))


def extract_signal(text: str) -> Signal:
    """Find BULLISH / BEARISH / NEUTRAL near a Signal/Thesis/Verdict heading.

    Falls back to the first occurrence anywhere in the text, then NEUTRAL.
    """
    if not isinstance(text, str) or not text.strip():
        return "NEUTRAL"
    labeled = _extract_labeled_value(text, ("signal", "verdict", "posture"))
    if labeled:
        m = _SIGNAL_RE.search(labeled)
        if m:
            return m.group(1).upper()  # type: ignore[return-value]

    for heading in ("## Signal Card", "## SIGNAL CARD", "## Signal", "## Thesis", "## Verdict"):
        idx = text.find(heading)
        if idx >= 0:
            m = _SIGNAL_RE.search(text[idx:idx + 500])
            if m:
                return m.group(1).upper()  # type: ignore[return-value]
    m = _SIGNAL_RE.search(text)
    return m.group(1).upper() if m else "NEUTRAL"  # type: ignore[return-value]


def extract_conviction(text: str) -> int:
    """Pull a 1–5 conviction score; default 3 if missing."""
    if not isinstance(text, str) or not text:
        return 3
    m = _CONVICTION_RE.search(text)
    if m:
        return max(1, min(5, int(m.group(1))))
    return 3


def conviction_was_stated(text: str) -> bool:
    """True when the write-up gives an explicit 1–5 conviction."""
    return _CONVICTION_RE.search(text or "") is not None


_MEDIA_RE = re.compile(
    r"\b(social[-\s]?media|rumou?r|hype|sentiment|upgrade|narrative|buzz)\b",
    re.IGNORECASE,
)


def classify_signal_type(
    *,
    analysis_text: str,
    key_catalyst: str,
    one_line: str,
    filings: list[Any],
    articles: list[Any],
    technicals: list[Any],
    anomaly_alerts: list[Any],
) -> str:
    """FUNDAMENTAL_SHIFT when a filing is in hand, else media vs technical."""
    if filings:
        return "FUNDAMENTAL_SHIFT"
    blob = " ".join([analysis_text or "", key_catalyst or "", one_line or ""])
    if articles and _MEDIA_RE.search(blob):
        return "MEDIA_NARRATIVE"
    return "TECHNICAL_ONLY"


_INLINE_SOURCE_TAG_RE = re.compile(r"\s*\[SOURCE:\s*[^\]]*(?:\]|$)", re.IGNORECASE)
_BULLET_STAR_PREFIX_RE = re.compile(r"(?m)^\s*\*\s+")
_BOLD_STAR_RE = re.compile(r"\*\*([^*]+?)\*\*")
_BOLD_UNDERSCORE_RE = re.compile(r"(?<!\w)__([^_]+?)__(?!\w)")
_ITALIC_STAR_RE = re.compile(r"(?<!\*)\*(?!\s)([^*]+?)(?<!\s)\*(?!\*)")
_ITALIC_UNDERSCORE_RE = re.compile(r"(?<!\w)_(?!\s)([^_]+?)(?<!\s)_(?!\w)")
_ORPHAN_PUNCT_RE = re.compile(r"\s+([.,;:!?。，；：！？])")


def _strip_markdown_emphasis(text: str) -> str:
    """Strip Markdown bold/italic emphasis wrappers (paired or stray/unbalanced)."""
    if not text:
        return ""
    cleaned = _BOLD_STAR_RE.sub(r"\1", text)
    cleaned = _BOLD_UNDERSCORE_RE.sub(r"\1", cleaned)
    cleaned = _ITALIC_STAR_RE.sub(r"\1", cleaned)
    cleaned = _ITALIC_UNDERSCORE_RE.sub(r"\1", cleaned)
    cleaned = cleaned.replace("**", "").replace("__", "")
    cleaned = re.sub(r"([:=])\s*\*+(?=\s|$)", r"\1", cleaned)
    cleaned = re.sub(r"(?:^\s*\*+\s*|\s*\*+$)", "", cleaned)
    return cleaned


def _clean_line(line: str) -> str:
    cleaned = _strip_markdown_emphasis(line)
    return re.sub(r"\s+", " ", cleaned.strip("# -*_`>\t ")).strip()


def _strip_inline_markup_and_source_tags(text: str) -> str:
    """Strip inline `[SOURCE: ...]` tags and Markdown emphasis wrappers for plain text."""
    if not text:
        return ""
    cleaned = _INLINE_SOURCE_TAG_RE.sub("", text)
    cleaned = _BULLET_STAR_PREFIX_RE.sub("", cleaned)
    cleaned = _strip_markdown_emphasis(cleaned)
    cleaned = re.sub(r"(?:^\s*\*+\s+|\s+\*+$)", " ", cleaned)
    cleaned = re.sub(r"\(\s*\)", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    cleaned = _ORPHAN_PUNCT_RE.sub(r"\1", cleaned)
    return cleaned.strip()


def _clean_domain(hostname: str) -> str:
    hostname = hostname.lower().strip()
    return hostname[4:] if hostname.startswith("www.") else hostname


def _is_investor_line(line: str) -> bool:
    if line.lstrip().startswith("#"):
        return False
    cleaned = _clean_line(line)
    lowered = cleaned.lower()
    if not cleaned:
        return False
    if _METADATA_LINE_RE.match(cleaned):
        return False
    if lowered.startswith(("here is", "below is", "focus:", "corrected weekly analysis")):
        return False
    return bool(re.search(r"[A-Za-z]{3,}|[\u4e00-\u9fff]{3,}", cleaned))


def _is_thesis_line(line: str) -> bool:
    if not _is_investor_line(line):
        return False
    cleaned = _clean_line(line)
    if _BARE_STANCE_RE.match(cleaned) or _BARE_TICKER_RE.match(cleaned):
        return False
    return True


def _first_meaningful_line(block: str) -> str:
    for line in block.splitlines():
        if _is_investor_line(line):
            return _clean_line(line)
    return ""


def extract_one_line(text: str) -> str:
    """Single-line thesis (≤280 chars) — first non-blank line under
    ## Thesis / ## Signal / ## Summary, else first non-heading line."""
    labeled = _extract_labeled_value(text, (
        "one-line thesis",
        "one line thesis",
        "one-line",
        "summary",
        "thesis",
    ))
    if labeled and _is_thesis_line(labeled):
        return labeled[:280]

    for marker in ("## Thesis", "## Signal", "## Summary"):
        idx = text.find(marker)
        if idx >= 0:
            nl = text.find("\n", idx)
            if nl < 0:
                continue
            after = text[nl + 1:].strip()
            for line in after.splitlines():
                if _is_thesis_line(line):
                    return _clean_line(line)[:280]
    return next(
        (_clean_line(ln) for ln in text.splitlines() if _is_thesis_line(ln)),
        "",
    )[:280]


def _extract_section(text: str, markers: tuple[str, ...]) -> str:
    """First section body matching any marker, capped at 280 chars."""
    for marker in markers:
        idx = text.find(marker)
        if idx >= 0:
            block = text[idx + len(marker):].split("\n##")[0].strip()
            return (_first_meaningful_line(block) or block)[:280]
    return ""


def _extract_labeled_value(text: str, labels: tuple[str, ...]) -> str:
    normalized_labels = {label.lower() for label in labels}
    for line in text.splitlines():
        match = _LABEL_VALUE_RE.match(line.strip())
        if not match:
            continue
        label = re.sub(r"\s+", " ", match.group("label").strip().lower())
        if label not in normalized_labels:
            continue
        body = _clean_line(match.group("body"))
        if _is_investor_line(body):
            return body[:280]
    return ""


_PLACEHOLDER_CATALYSTS: frozenset[str] = frozenset({
    "none",
    "none verified",
    "no catalyst",
    "no verified catalyst",
    "n/a",
    "na",
    "null",
    "unknown",
    "unverified",
    "insufficient evidence",
})

_LEADING_CATALYST_HEDGE_RE = re.compile(
    r"^(?:none\s+verified|no\s+verified\s+catalyst|unverified|n/a)\s*(?:[;:\-–—]|,\s+|\.\s+)\s*",
    re.IGNORECASE,
)


def _is_placeholder_catalyst(text: str) -> bool:
    normalized = re.sub(r"\s+", " ", (text or "").strip().rstrip(".;:-–—")).lower()
    return not normalized or normalized in _PLACEHOLDER_CATALYSTS


def _clean_catalyst_text(text: str) -> str:
    """Strip a boilerplate 'None verified; ' hedge when real analysis follows."""
    cleaned = _clean_line(text) if text else ""
    if not cleaned:
        return ""
    match = _LEADING_CATALYST_HEDGE_RE.match(cleaned)
    if match:
        remainder = cleaned[match.end():].strip()
        if (
            len(remainder) >= 15
            and re.search(r"[A-Za-z]{3,}", remainder)
            and not _is_placeholder_catalyst(remainder)
        ):
            if remainder[0].islower():
                remainder = remainder[0].upper() + remainder[1:]
            return remainder[:280]
        if not remainder or _is_placeholder_catalyst(remainder):
            return "none verified"
    return cleaned[:280]


def extract_catalyst(text: str) -> str:
    raw = _extract_labeled_value(text, (
        "key catalyst",
        "primary catalyst",
        "catalyst",
        "bull case",
        "upside driver",
    )) or _extract_section(text, (
        "## Key Catalyst",
        "## Primary Catalyst",
        "## Catalyst",
        "### Key Catalyst",
        "### Primary Catalyst",
        "### Catalyst",
        "## Evidence",
        "## Key Developments",
        "**Key Catalyst**",
        "**Primary Catalyst**",
        "**Catalyst**",
    ))
    return _clean_catalyst_text(raw)


def extract_risk(text: str) -> str:
    return _extract_labeled_value(text, (
        "key risk",
        "primary risk",
        "invalidation risk",
        "downside risk",
        "risk",
        "bear case",
    )) or _extract_section(text, (
        "## Key Risk",
        "## Primary Risk",
        "## Invalidation Risk",
        "## Downside Risk",
        "## Risk Assessment",
        "## Risk Factors",
        "## Risk",
        "### Key Risk",
        "### Primary Risk",
        "### Invalidation Risk",
        "### Downside Risk",
        "### Risk Assessment",
        "### Risk Factors",
        "### Risk",
        "**Key Risk**",
        "**Primary Risk**",
        "**Invalidation Risk**",
        "**Downside Risk**",
        "**Risk**",
    ))


_NON_TICKER_WORDS: frozenset[str] = frozenset({
    # Geographic & market/regulator abbreviations
    "NY", "NYC", "CA", "TX", "DC", "US", "USA", "UK", "EU", "HK", "CN", "JP", "KR", "TW",
    "FED", "FOMC", "SEC", "SFC", "HKEX", "NYSE", "NASDAQ",
    # Tech, semiconductor, and corporate acronyms
    "AI", "IT", "EV", "CEO", "CFO", "CTO", "COO",
    "GPU", "CPU", "TPU", "NPU", "HBM", "LLM", "RAG", "API", "SDK",
    "DRAM", "NAND", "ASIC", "SAAS", "IAAS", "PAAS",
    "PC", "VR", "AR", "XR", "IR", "PR", "HR", "QA", "RD", "ESG",
    # Financial metrics, ratios, technicals, and currencies
    "PE", "PB", "PS", "EPS", "EBIT", "EBITDA", "GDP", "CPI", "PPI", "PCE", "PMI",
    "IPO", "ETF", "YOY", "QOQ", "MOM", "SMA", "EMA", "RSI", "MACD",
    "ROI", "ROE", "ROIC", "FCF", "DCF", "WACC",
    "FX", "USD", "HKD", "CNY", "RMB", "JPY", "EUR", "GBP",
    "MNA", "ADR", "REIT", "ARR", "NRR", "GMV", "DAU", "MAU", "ARPU", "ASP",
    "BOM", "CAPEX", "OPEX", "COGS", "CAGR", "BPS",
    # Calendar, session, and timezone codes
    "YTD", "MTD", "WTD", "EOD", "AH", "PM", "AM", "ET", "EST", "EDT", "HKT", "UTC", "GMT",
    "Q1", "Q2", "Q3", "Q4", "FY", "CY", "H1", "H2",
})

_SUPPLY_CHAIN_TICKER_RE = re.compile(
    r"(?<![A-Za-z0-9-])(?:\d{4,6}\.[A-Z]{1,3}|[A-Z]{1,5}(?:\.[A-Z]{1,3})?)(?![A-Za-z0-9])"
)

_MULTI_WORD_SUPPLY_CHAIN_ENTITIES: tuple[tuple[str, str], ...] = (
    ("sk hynix", "SK Hynix"),
    ("sk telecom", "SK Telecom"),
    ("china mobile", "China Mobile"),
    ("china telecom", "China Telecom"),
    ("china unicom", "China Unicom"),
    ("hong kong exchanges", "Hong Kong Exchanges"),
    ("hong kong", "Hong Kong"),
    ("taiwan semiconductor", "Taiwan Semiconductor"),
    ("samsung electronics", "Samsung Electronics"),
    ("tokyo electron", "Tokyo Electron"),
    ("lg display", "LG Display"),
    ("lg electronics", "LG Electronics"),
    ("lg energy solution", "LG Energy Solution"),
    ("hon hai", "Hon Hai"),
    ("ase technology", "ASE Technology"),
    ("applied materials", "Applied Materials"),
    ("lam research", "Lam Research"),
    ("texas instruments", "Texas Instruments"),
    ("analog devices", "Analog Devices"),
    ("western digital", "Western Digital"),
    ("super micro", "Super Micro"),
    ("jd logistics", "JD Logistics"),
)
_MULTI_WORD_ENTITY_CANONICAL: dict[str, str] = dict(_MULTI_WORD_SUPPLY_CHAIN_ENTITIES)
_MULTI_WORD_SUPPLY_CHAIN_RE = re.compile(
    r"(?<![A-Za-z0-9])(?:"
    + "|".join(
        re.escape(name)
        for name, _ in sorted(
            _MULTI_WORD_SUPPLY_CHAIN_ENTITIES, key=lambda pair: -len(pair[0])
        )
    )
    + r")(?![A-Za-z0-9])",
    re.IGNORECASE,
)


def _is_non_ticker_entity(symbol: str) -> bool:
    cleaned = symbol.strip().upper()
    if not cleaned:
        return True
    if cleaned in _NON_TICKER_WORDS:
        return True
    if "." in cleaned and cleaned.replace(".", "") in _NON_TICKER_WORDS:
        return True
    return False


def _find_supply_chain_entity(
    chunk: str,
    *,
    primary_ticker: str,
    allow_primary: bool,
) -> tuple[str, int, int] | None:
    """Return `(entity, start, end)` for the leading ticker or multi-word supply-chain name."""
    candidates: list[tuple[int, int, str, int]] = []

    for multi_match in _MULTI_WORD_SUPPLY_CHAIN_RE.finditer(chunk):
        canonical = _MULTI_WORD_ENTITY_CANONICAL[multi_match.group(0).lower()]
        if primary_ticker and not allow_primary and canonical.upper() == primary_ticker:
            continue
        candidates.append(
            (multi_match.start(), -len(multi_match.group(0)), canonical, multi_match.end())
        )

    for ticker_match in _SUPPLY_CHAIN_TICKER_RE.finditer(chunk):
        candidate = ticker_match.group(0).upper()
        if _is_non_ticker_entity(candidate):
            continue
        if primary_ticker and not allow_primary and candidate == primary_ticker:
            continue
        candidates.append(
            (ticker_match.start(), -len(ticker_match.group(0)), candidate, ticker_match.end())
        )

    if not candidates:
        return None
    candidates.sort(key=lambda item: (item[0], item[1]))
    start, _, label, end = candidates[0]
    return label, start, end


def extract_supply_chain_impact(text: str, ticker: str | None = None) -> list[dict[str, Any]]:
    raw = _extract_labeled_value(text, (
        "supply-chain ripple",
        "supply chain ripple",
        "supply-chain impact",
        "supply chain impact",
        "ripple",
    ))
    cleaned_raw = _strip_inline_markup_and_source_tags(raw)
    if not cleaned_raw or cleaned_raw.strip().lower() in {
        "none",
        "none verified",
        "n/a",
        "insufficient evidence",
    }:
        return []

    primary_ticker = ticker.strip().upper() if ticker else ""
    impacts: list[dict[str, Any]] = []
    seen_tickers: set[str] = set()
    chunks = [item.strip() for item in re.split(r"\s*[;|]\s*", cleaned_raw) if item.strip()]
    for chunk in chunks:
        cleaned_chunk = _strip_inline_markup_and_source_tags(chunk)
        if not cleaned_chunk:
            continue
        found = _find_supply_chain_entity(
            cleaned_chunk,
            primary_ticker=primary_ticker,
            allow_primary=len(chunks) == 1,
        )
        if not found:
            continue
        impacted_ticker, match_start, match_end = found
        ticker_key = impacted_ticker.upper()
        if ticker_key in seen_tickers:
            continue
        seen_tickers.add(ticker_key)

        direction = "◆"
        if "▲" in cleaned_chunk:
            direction = "▲"
        elif "▼" in cleaned_chunk:
            direction = "▼"
        elif "◆" in cleaned_chunk:
            direction = "◆"
        else:
            words = set(re.findall(r"[a-z]+", cleaned_chunk.lower()))
            for marker, symbol in _DIRECTION_MARKERS.items():
                if len(marker) > 1 and marker in words:
                    direction = symbol
                    break

        remainder = f"{cleaned_chunk[:match_start]} {cleaned_chunk[match_end:]}"
        remainder = re.sub(r"\s*[▲▼◆]+\s*", " ", remainder)
        reason = _strip_inline_markup_and_source_tags(_clean_line(remainder))
        reason = re.sub(r"^[\s▲▼◆+\-:–—·•|]+", "", reason).strip()
        if not reason:
            reason = "Ripple identified in analyst signal card."
        impacts.append({"ticker": impacted_ticker, "direction": direction, "reason": reason[:240]})
        if len(impacts) >= 5:
            break

    return impacts


def build_sources(articles: list[Any]) -> list[dict[str, Any]]:
    """Reshape Article dataclasses into the JSONB-friendly source list."""
    out: list[dict[str, Any]] = []
    for a in articles[:10]:
        url = _safe_http_url(getattr(a, "link", "")) or _safe_http_url(
            getattr(a, "url", "")
        )
        publisher_url = _safe_http_url(
            getattr(a, "publisher_url", "")
        ) or _safe_http_url(getattr(a, "source_url", ""))
        source_label = getattr(a, "source", "") or ""
        try:
            domain = urlparse(url).netloc if url else ""
        except Exception:
            domain = ""
        if _clean_domain(domain) in {"news.google.com", "google.com"}:
            try:
                publisher_domain = urlparse(publisher_url).netloc if publisher_url else ""
            except Exception:
                publisher_domain = ""
            domain = publisher_domain or source_label or domain
        raw_summary = (
            getattr(a, "condensed_summary", "")
            or getattr(a, "raw_summary", "")
            or ""
        )
        out.append({
            "url": url,
            "title": getattr(a, "title", "") or "",
            "domain": _clean_domain(domain),
            "summary": _strip_inline_markup_and_source_tags(str(raw_summary)),
        })
    return out


_BARE_DOLLAR_NUM_RE = re.compile(r"(?<![A-Za-z])\$(?=\d)")
_SNIPPET_TICKER_RE = re.compile(r"^\s*([A-Z0-9]{1,6}(?:\.[A-Z]{1,3})?)\s*:")
_TITLE_PARENS_TICKER_RE = re.compile(r"\(([A-Z0-9.,\s+-]+)\)\s*$")


def _currency_prefix_for_ticker(ticker: str | None, price_rows: list[Any] | None = None) -> str:
    """Return 'HK$' for HKEX (.HK) or HKD-denominated tickers, else '$'."""
    sym = str(ticker or "").strip().upper()
    if sym.endswith(".HK"):
        return "HK$"
    for row in price_rows or []:
        if not isinstance(row, dict):
            row = getattr(row, "__dict__", {}) or {}
        row_tk = str(row.get("ticker") or "").strip().upper()
        currency = str(row.get("currency") or "").strip().upper()
        if sym and row_tk == sym and currency == "HKD":
            return "HK$"
    return "$"


def _hkd_tickers_from_prices(price_rows: list[Any] | None) -> set[str]:
    hkd: set[str] = set()
    for row in price_rows or []:
        if not isinstance(row, dict):
            row = getattr(row, "__dict__", {}) or {}
        tk = str(row.get("ticker") or "").strip().upper()
        if not tk:
            continue
        currency = str(row.get("currency") or "").strip().upper()
        if tk.endswith(".HK") or currency == "HKD":
            hkd.add(tk)
    return hkd


def _format_market_source_currency(
    text: str,
    *,
    hkd_tickers: set[str],
    title: str = "",
    url: str = "",
    fallback_ticker: str = "",
) -> str:
    """Ensure Yahoo Finance OHLCV/Technicals snippets use HK$ for .HK / HKD tickers."""
    if not text or "$" not in text:
        return text

    inferred_single = ""
    m_title = _TITLE_PARENS_TICKER_RE.search(title or "")
    if m_title:
        tokens = [tok.strip().upper() for tok in m_title.group(1).split(",") if tok.strip()]
        if len(tokens) == 1:
            inferred_single = tokens[0]
    if not inferred_single and url:
        m_url = re.search(r"/quote/([^/?#]+)", url, re.IGNORECASE)
        if m_url:
            inferred_single = m_url.group(1).strip().upper()
    if not inferred_single and fallback_ticker:
        inferred_single = fallback_ticker.strip().upper()

    segments = text.split("; ")
    updated: list[str] = []
    for seg in segments:
        m_tk = _SNIPPET_TICKER_RE.match(seg)
        seg_tk = m_tk.group(1).upper() if m_tk else inferred_single
        if seg_tk and (seg_tk.endswith(".HK") or seg_tk in hkd_tickers):
            seg = _BARE_DOLLAR_NUM_RE.sub("HK$", seg)
        updated.append(seg)
    return "; ".join(updated)


def build_enriched_sources(state: Any, ticker: str | None = None) -> list[dict[str, Any]]:
    """Prefer verified citation-grounded sources (with PageIndex & retrieval metadata),
    merging any remaining article sources for backward compatibility."""
    audit = getattr(state, "citation_audit", None)
    referenced = audit.get("referenced_sources") if isinstance(audit, dict) else None
    prices = getattr(state, "prices", None) or []
    hkd_tickers = _hkd_tickers_from_prices(prices)
    fallback_ticker = str(ticker or "").strip().upper()
    if fallback_ticker.endswith(".HK"):
        hkd_tickers.add(fallback_ticker)

    out: list[dict[str, Any]] = []
    seen_keys: set[str] = set()

    if isinstance(referenced, list) and referenced:
        for item in referenced[:12]:
            if not isinstance(item, dict):
                continue
            url = _safe_http_url(item.get("url"))
            title = str(item.get("title") or "")
            sec = str(item.get("section_path") or "")
            key = f"{url}|{title}|{sec}".lower()
            if key in seen_keys:
                continue
            seen_keys.add(key)
            source_type = item.get("source_type")
            summary = str(item.get("summary") or item.get("quote") or "")
            quote = item.get("quote")
            is_market_source = (
                str(source_type or "").lower() == "market_data"
                or "yahoo finance ohlcv" in title.lower()
            )
            if is_market_source:
                summary = _format_market_source_currency(
                    summary,
                    hkd_tickers=hkd_tickers,
                    title=title,
                    url=url,
                    fallback_ticker=fallback_ticker,
                )
                if isinstance(quote, str):
                    quote = _format_market_source_currency(
                        quote,
                        hkd_tickers=hkd_tickers,
                        title=title,
                        url=url,
                        fallback_ticker=fallback_ticker,
                    )
            summary = _strip_inline_markup_and_source_tags(summary)
            if isinstance(quote, str):
                quote = _strip_inline_markup_and_source_tags(quote)
            raw_domain = str(item.get("domain") or "").strip()
            if raw_domain.lower().startswith(("javascript:", "data:", "vbscript:", "file:")):
                raw_domain = ""
            out.append({
                "id": item.get("id"),
                "url": url,
                "title": title,
                "domain": _clean_domain(raw_domain),
                "summary": summary,
                "source_type": source_type,
                "section_path": item.get("section_path"),
                "page_number": item.get("page_number"),
                "quote": quote,
                "retrieval_method": item.get("retrieval_method"),
                "published": item.get("published"),
                "verified": item.get("verified", True),
            })

    for fallback in build_sources(getattr(state, "articles", []) or []):
        key = f"{fallback.get('url', '')}|{fallback.get('title', '')}|".lower()
        if key in seen_keys:
            continue
        seen_keys.add(key)
        out.append(fallback)
        if len(out) >= 12:
            break

    return out


_TECHNICAL_CLAIM_TYPES: frozenset[str] = frozenset({
    "sma_20", "sma_50", "sma_200", "rsi", "macd",
    "support_level", "resistance_level", "atr_14",
    "week_52_high", "week_52_low",
})
_FUNDAMENTAL_CLAIM_TYPES: frozenset[str] = frozenset({
    "market_cap", "revenue", "pe_ratio", "forward_pe", "margin", "eps",
})
_PRICE_CLAIM_TYPES: frozenset[str] = frozenset({
    "price", "sma_20", "sma_50", "sma_200",
    "support_level", "resistance_level", "atr_14",
    "week_52_high", "week_52_low", "eps",
})
_CLAIM_TYPE_LABELS: dict[str, str] = {
    "price": "spot price",
    "sma_20": "20-day SMA",
    "sma_50": "50-day SMA",
    "sma_200": "200-day SMA",
    "support_level": "support level",
    "resistance_level": "resistance level",
    "week_52_high": "52-week high",
    "week_52_low": "52-week low",
    "atr_14": "ATR(14)",
    "rsi": "RSI(14)",
    "macd": "MACD",
    "change_1w_pct": "1W change",
    "change_1m_pct": "1M change",
    "pe_ratio": "P/E",
    "forward_pe": "forward P/E",
    "eps": "EPS",
    "margin": "margin",
    "market_cap": "market cap",
    "revenue": "revenue",
}


def _format_claim_value(value: float, claim_type: str, prefix: str) -> str:
    if claim_type in _PRICE_CLAIM_TYPES:
        return f"{prefix}{value:,.2f}"
    if claim_type in ("market_cap", "revenue"):
        if value >= 1e12:
            return f"{prefix}{value / 1e12:.2f}T"
        if value >= 1e9:
            return f"{prefix}{value / 1e9:.1f}B"
        if value >= 1e6:
            return f"{prefix}{value / 1e6:.0f}M"
        return f"{prefix}{value:,.0f}"
    if claim_type in ("change_1w_pct", "change_1m_pct"):
        return f"{value:+.1f}%"
    if claim_type == "margin":
        return f"{value:.1f}%"
    if claim_type in ("pe_ratio", "forward_pe"):
        return f"{value:.1f}x"
    if claim_type == "rsi":
        return f"{value:.1f}"
    if claim_type == "macd":
        return f"{value:.2f}"
    return f"{value:.2f}"


def _format_validator_check(check: Any, price_rows: list[Any]) -> dict[str, Any]:
    ticker = str(getattr(check, "ticker", "") or "").strip().upper()
    claim_type = str(getattr(check, "claim_type", "") or "").strip()
    claimed_value = float(getattr(check, "claimed_value", 0.0))
    actual_value = getattr(check, "actual_value", None)
    status = str(getattr(check, "status", "") or "").upper()

    prefix = _currency_prefix_for_ticker(ticker, price_rows)
    label = _CLAIM_TYPE_LABELS.get(claim_type, claim_type.replace("_", " "))
    val_str = _format_claim_value(claimed_value, claim_type, prefix)
    claim_str = f"{ticker} {label} {val_str}".strip()
    if status == "DISCREPANCY" and isinstance(actual_value, (int, float)):
        actual_str = _format_claim_value(float(actual_value), claim_type, prefix)
        claim_str = f"{claim_str} (actual {actual_str})"

    if claim_type in _TECHNICAL_CLAIM_TYPES:
        source = "Yahoo Finance OHLCV/Technicals"
    elif claim_type in _FUNDAMENTAL_CLAIM_TYPES:
        source = "Yahoo Finance Fundamentals"
    else:
        source = "Yahoo Finance OHLCV"

    return {
        "claim": claim_str,
        "verified": status == "VERIFIED",
        "source": source,
    }


def _coerce_dict_rows(rows: Any) -> list[dict[str, Any]]:
    coerced: list[dict[str, Any]] = []
    for row in rows or []:
        if isinstance(row, dict):
            coerced.append(row)
        else:
            d = getattr(row, "__dict__", None)
            if isinstance(d, dict):
                coerced.append(d)
    return coerced


def build_numerical_claims(state: Any) -> list[dict[str, Any]]:
    """Reshape validate-node claims into the canonical claim shape.

    Preserves structured dict entries from `validation_issues` when present,
    and otherwise runs deterministic `validate_numbers` against the state's
    `analysis_text`, `prices`, and `technicals` so verified checks land on
    the signal card instead of staying empty.
    """
    issues = getattr(state, "validation_issues", None) or []
    out: list[dict[str, Any]] = []
    for issue in issues[:20]:
        if isinstance(issue, dict):
            out.append({
                "claim": issue.get("claim", ""),
                "verified": issue.get("verified", False),
                "source": issue.get("source", ""),
            })
    if out:
        return out

    analysis_text = str(getattr(state, "analysis_text", "") or "")
    prices = _coerce_dict_rows(getattr(state, "prices", None))
    technicals = _coerce_dict_rows(getattr(state, "technicals", None))
    if not analysis_text or (not prices and not technicals):
        return []

    try:
        from utils.numerical_validator import validate_numbers
    except Exception:
        return []

    result = validate_numbers(
        analysis_text=analysis_text,
        prices=prices,
        technicals=technicals,
    )
    for check in result.checks:
        if check.status not in ("VERIFIED", "DISCREPANCY"):
            continue
        out.append(_format_validator_check(check, prices))
        if len(out) >= 20:
            break
    return out


def _sanitize_json_payload(value: Any) -> Any:
    """Recursively replace NaN/Inf floats with None so JSONB/JSON responses stay RFC 8259 valid."""
    if value is None or isinstance(value, (bool, int, str)):
        return value
    if isinstance(value, float):
        if not math.isfinite(value):
            return None
        return 0.0 if value == 0.0 else value
    if isinstance(value, dict):
        return {str(k): _sanitize_json_payload(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_sanitize_json_payload(item) for item in value]
    if hasattr(value, "to_dict"):
        return _sanitize_json_payload(value.to_dict())
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return value


def _slim_nodes(node_execs: list[Any]) -> list[dict[str, Any]]:
    slim = []
    for node in node_execs or []:
        if hasattr(node, "to_dict"):
            data = node.to_dict()
        elif isinstance(node, dict):
            data = node
        else:
            continue
        slim.append({
            "node_name": data.get("node_name"),
            "started_at": data.get("started_at"),
            "finished_at": data.get("finished_at"),
            "duration_seconds": data.get("duration_seconds"),
            "status": data.get("status"),
            "error": data.get("error"),
            "slot_wait_ms": data.get("slot_wait_ms") or 0,
            "prompt_tokens": data.get("llm_prompt_tokens") or data.get("prompt_tokens") or 0,
            "completion_tokens": data.get("llm_completion_tokens") or data.get("completion_tokens") or 0,
            "retries": data.get("retries") or 0,
            "model": data.get("llm_model") or data.get("model") or "",
            "thinking_effort": data.get("thinking_effort") or "",
            "finish_reason": data.get("finish_reason") or "",
            "outcome": data.get("outcome") or "",
            "error_class": data.get("error_class") or "",
            "decision": data.get("decision"),
        })
    return slim


def _horizons_from_state(data: dict[str, Any]) -> dict[str, Any]:
    existing = data.get("horizons")
    if isinstance(existing, dict) and existing:
        return existing
    try:
        from utils.structured_call import extract_horizons
    except Exception:
        return {}
    return extract_horizons(str(data.get("analysis_text") or ""))


def build_raw_pipeline_state(state: Any) -> dict[str, Any]:
    """Keep the investor-facing evidence needed by the signal detail page."""
    if hasattr(state, "to_dict"):
        data = state.to_dict()
    else:
        data = dict(getattr(state, "__dict__", {}) or {})

    node_execs = data.get("node_executions") or []
    # The model that did the bulk of the work is the one on the analyze node;
    # fall back to any node's model, then to an explicit per-run override.
    llm_model = ""
    for node in node_execs:
        if not isinstance(node, dict) or not node.get("llm_model"):
            continue
        if "analy" in str(node.get("node_name", "")).lower():
            llm_model = str(node["llm_model"])
            break
        if not llm_model:
            llm_model = str(node["llm_model"])
    if not llm_model:
        llm_model = str(data.get("model_override") or "")

    raw_conf_score = data.get("confidence_score")
    if (
        raw_conf_score is None
        or isinstance(raw_conf_score, bool)
        or not isinstance(raw_conf_score, (int, float))
        or not math.isfinite(raw_conf_score)
    ):
        safe_conf_score: int | float = 0
    else:
        safe_conf_score = raw_conf_score

    return _sanitize_json_payload({
        "analysis_text": data.get("analysis_text") or "",
        "news_summary": data.get("news_summary") or "",
        "summary_bullet_points": data.get("summary_bullet_points") or [],
        "data_sufficiency": data.get("data_sufficiency") or "",
        "sufficiency_reasoning": data.get("sufficiency_reasoning") or "",
        "data_gaps": data.get("data_gaps") or [],
        "anomaly_alerts": data.get("anomaly_alerts") or [],
        "ai_predictions": data.get("ai_predictions") or [],
        "prices": data.get("prices") or [],
        "technicals": data.get("technicals") or [],
        "filings": data.get("filings") or [],
        "articles": data.get("articles") or [],
        "validation_text": data.get("validation_text") or "",
        "validation_status": data.get("validation_status") or "",
        "validation_issues": data.get("validation_issues") or [],
        "reasoning_scores": data.get("reasoning_scores") or {},
        "confidence_breakdown": data.get("confidence_breakdown") or {},
        "confidence_score": safe_conf_score,
        "rag_metadata": data.get("rag_metadata") or {},
        "evidence_items": data.get("evidence_items") or [],
        "citation_audit": data.get("citation_audit") or {},
        "horizons": _horizons_from_state(data),
        "node_executions": _slim_nodes(node_execs),
        # Token accounting so the UI can show input/output usage and cost.
        "total_llm_prompt_tokens": int(data.get("total_llm_prompt_tokens") or 0),
        "total_llm_completion_tokens": int(data.get("total_llm_completion_tokens") or 0),
        "llm_model": llm_model,
        "sector_id": data.get("sector_id") or "",
        "sector_name": data.get("sector_name") or "",
        "agent_id": data.get("agent_id"),
        "agent_name": data.get("agent_name") or "",
    })


def cap_confidence_for_missing_evidence(
    confidence: float,
    *,
    one_line: str,
    key_catalyst: str,
    key_risk: str,
    sources: list[dict[str, Any]],
) -> float:
    """Prevent weakly structured cards from carrying strong confidence."""
    safe_conf = _safe_confidence(confidence)
    has_sources = any(source.get("url") or source.get("title") for source in sources)
    if not one_line or not has_sources:
        return min(safe_conf, 0.4)
    if not key_catalyst.strip() or not key_risk.strip():
        return min(safe_conf, 0.65)
    return safe_conf


def _mention_ratio(articles: list[Any], ticker: str) -> float | None:
    if not articles:
        return None
    needle = ticker.upper().split(".")[0]
    if not needle:
        return None
    hits = 0
    for article in articles:
        if isinstance(article, dict):
            blob = f"{article.get('title', '')} {article.get('summary', '')} {article.get('relevance', '')}"
        else:
            blob = (
                f"{getattr(article, 'title', '')} {getattr(article, 'raw_summary', '')} "
                f"{getattr(article, 'relevance_tag', '')}"
            )
        if needle in blob.upper():
            hits += 1
    return hits / len(articles)


def from_pipeline_state(
    *,
    state: Any,
    run_id: str,
    ticker: str,
    user_email: str | None,
    agent_id: int | None = None,
) -> SignalCardDraft:
    """Build a `SignalCardDraft` from a finished `PipelineState`.

    Pure — safe to call from a worker thread.
    """
    canonical_ticker = _canonicalize_ticker(ticker)
    text = getattr(state, "analysis_text", "") or ""
    from utils.structured_call import extract_structured_call

    structured = extract_structured_call(text)
    one_line = extract_one_line(text)
    structured_catalyst = _clean_catalyst_text(structured.get("catalyst") or "")
    prose_catalyst = extract_catalyst(text)
    if structured_catalyst and not _is_placeholder_catalyst(structured_catalyst):
        key_catalyst = structured_catalyst
    elif prose_catalyst and not _is_placeholder_catalyst(prose_catalyst):
        key_catalyst = prose_catalyst
    else:
        key_catalyst = structured_catalyst or prose_catalyst
    key_risk = structured.get("risk") or extract_risk(text)
    sources = build_enriched_sources(state, ticker=canonical_ticker)
    raw_confidence = _safe_confidence(
        getattr(state, "confidence_score", 0),
        scale=10.0,
    )
    signal = structured.get("signal") or extract_signal(text)
    stated = "conviction" in structured or conviction_was_stated(text)
    raw_structured_conviction = structured.get("conviction")
    if (
        raw_structured_conviction is not None
        and not isinstance(raw_structured_conviction, bool)
    ):
        conviction = _safe_conviction(
            raw_structured_conviction,
            default=extract_conviction(text),
        )
    else:
        conviction = extract_conviction(text)
    articles = getattr(state, "articles", []) or []
    filings = getattr(state, "filings", []) or []
    technicals = getattr(state, "technicals", []) or []
    anomaly_alerts = getattr(state, "anomaly_alerts", []) or []
    ratio = _mention_ratio(articles, canonical_ticker)
    if ratio is not None and len(articles) >= 5 and ratio < 0.2:
        conviction = min(conviction, 2)
    conviction = _safe_conviction(conviction)
    raw_state = build_raw_pipeline_state(state)
    raw_state["conviction_stated"] = stated
    signal_type = classify_signal_type(
        analysis_text=text,
        key_catalyst=key_catalyst,
        one_line=one_line,
        filings=filings,
        articles=articles,
        technicals=technicals,
        anomaly_alerts=anomaly_alerts,
    )
    return SignalCardDraft(
        ticker=canonical_ticker,
        run_id=run_id,
        agent_id=agent_id,
        user_email=user_email,
        signal=signal,
        conviction=conviction,
        one_line=one_line,
        key_catalyst=key_catalyst,
        key_risk=key_risk,
        confidence=cap_confidence_for_missing_evidence(
            raw_confidence,
            one_line=one_line,
            key_catalyst=key_catalyst,
            key_risk=key_risk,
            sources=sources,
        ),
        signal_type=signal_type,
        validation_score=normalize_validation_status(
            getattr(state, "validation_status", "")
        ),
        supply_chain_impact=extract_supply_chain_impact(text, ticker=canonical_ticker),
        sources=sources,
        numerical_claims=build_numerical_claims(state),
        sector_context={
            "sector_id": getattr(state, "sector_id", ""),
            "sector_name": getattr(state, "sector_name", ""),
        },
        raw_pipeline_state=raw_state,
    )
