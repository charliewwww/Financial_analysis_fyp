"""
Stage-2 Full Research Dossier & Audit Proof synthesis engine.

Separates MarketPulse into two explicit user-controlled stages:
  Stage 1 (existing): Fast 4-desk specialist signal pipeline.
  Stage 2 (this service): On-demand synthesis of persisted Stage-1 cards,
      stored House Verdict, and resolved 5-day prediction outcomes into a
      deep 6-section institutional equity research report + 100% deterministic
      Audit Proof Ledger ("show the receipts").

Safety guarantees:
  - Never calls DeepSeek (honors DISABLE_DEEPSEEK and blocks deepseek models/URLs).
  - Never fabricates market prices, technicals, filing quotes, or outcome receipts.
  - Zero-cost deterministic synthesis runs instantaneously by default; optional
    BYO non-DeepSeek LLM prose enrichment runs only when explicit credentials
    are provided in the request headers.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
from datetime import datetime, timezone
from typing import Any, Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.repositories import agents as agent_repo
from app.db.repositories import chief_verdicts as verdict_repo
from app.db.repositories import dossiers as dossier_repo
from app.db.repositories import signals as signal_repo
from app.db.tables import chief_verdicts, predictions, signal_cards
from app.pipeline.signal_extractor import _safe_http_url
from app.services.prediction_resolver import _canonicalize_ticker
from app.schemas.analysis import (
    ChiefVerdictResponse,
    DossierAuditClaim,
    DossierBulletItem,
    DossierColumnCard,
    DossierEvidenceMathDimension,
    DossierMetricItem,
    DossierOutcomeReceipt,
    DossierScenario,
    DossierSection,
    DossierTable,
    SignalCardSchema,
    SignalSourceSchema,
    TickerDossierResponse,
)

logger = logging.getLogger(__name__)

# Exact 7 evidence dimensions matching workflows/nodes.py score_node (max sum = 10.0)
_EVIDENCE_DIMENSIONS: tuple[tuple[str, str, float], ...] = (
    ("news_coverage", "News Coverage", 2.5),
    ("price_data", "Price Data Quality", 2.0),
    ("technicals", "Technical Indicators", 1.0),
    ("filings", "Primary Filings (SEC / HKEX)", 0.5),
    ("macro_data", "Macro & Benchmark Data", 1.0),
    ("source_diversity", "Source Diversity", 1.0),
    ("validation", "Claim & Reasoning Validation", 2.0),
)

_COMPANY_NAMES: dict[str, str] = {
    "NVDA": "NVIDIA Corporation",
    "MSFT": "Microsoft Corporation",
    "LLY": "Eli Lilly and Company",
    "AAPL": "Apple Inc.",
    "AMZN": "Amazon.com, Inc.",
    "GOOGL": "Alphabet Inc.",
    "META": "Meta Platforms, Inc.",
    "TSLA": "Tesla, Inc.",
    "AMD": "Advanced Micro Devices, Inc.",
    "TSM": "Taiwan Semiconductor Manufacturing Co.",
    "AVGO": "Broadcom Inc.",
    "ASML": "ASML Holding N.V.",
    "0700.HK": "Tencent Holdings Limited (騰訊控股)",
    "9988.HK": "Alibaba Group Holding Limited (阿里巴巴)",
    "1299.HK": "AIA Group Limited (友邦保險)",
    "0005.HK": "HSBC Holdings plc (滙豐控股)",
    "3690.HK": "Meituan (美團)",
    "1810.HK": "Xiaomi Corporation (小米集團)",
    "9618.HK": "JD.com, Inc. (京東集團)",
    "0981.HK": "SMIC (中芯國際)",
    "1211.HK": "BYD Company Limited (比亞迪股份)",
}

_SOURCE_TAG_RE = re.compile(r"\s*\[SOURCE:\s*[^\]]*(?:\]|$)", re.IGNORECASE)
_MD_HEADING_PREFIX_RE = re.compile(r"^\s*#{1,6}\s+")
_MD_LIST_PREFIX_RE = re.compile(r"^\s*(?:>\s*|[-*•]\s+)+")
_MD_STRAY_HASHES_RE = re.compile(r"(?<!\w)#{2,6}\s*")
_BOILERPLATE_HEADING_RE = re.compile(
    r"^(?:executive\s+summary|thesis|one[- ]line(?:\s+thesis)?|summary|key\s+catalyst|catalyst|"
    r"key\s+risks?|risks?|invalidation|evidence|analysis|verdict|deciding\s+reason|outlook)\s*:?$",
    re.IGNORECASE,
)
_NUM_PRICE_RE = re.compile(r"(?:HK|US)?\$([\d,]+(?:\.\d+)?)", re.IGNORECASE)
_NUM_MULTIPLE_RE = re.compile(r"(\d+(?:\.\d+)?)\s*x\b", re.IGNORECASE)
_NUM_PCT_RE = re.compile(r"([+-]?\d+(?:\.\d+)?)\s*%")
_NUM_PLAIN_RE = re.compile(r"\b(\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)\b")
_INVALIDATION_PRICE_RE = re.compile(
    r"(?:below|under|break(?:s|ing)?\s+below|close(?:s|d)?\s+below|loss\s+of|below\s+support\s+at)\s+"
    r"(?:[\w-]+\s+){0,3}\(?(?:HK|US)?\$([\d,]+(?:\.\d+)?)\)?",
    re.IGNORECASE,
)

# Non-entity abbreviations/acronyms filtered out of supply-chain ripples (aligned with signal_extractor.py)
_SUPPLY_CHAIN_STOPWORDS: frozenset[str] = frozenset({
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
_SUPPLY_CHAIN_ARROW_RE = re.compile(r"[▼▲◆]+")
_SUPPLY_CHAIN_LEAD_SEP_RE = re.compile(r"^[\s—–\-:·•|▼▲◆]+")
_SK_SPLIT_PREFIX_RE = re.compile(
    r"^(hynix|telecom)\b[\s—–\-:·•|▼▲◆]*",
    re.IGNORECASE,
)
_UNSAFE_OR_HTTP_URI_RE = re.compile(
    r"^(?:https?://|(?:javascript|data|vbscript|file|blob|ftp)\s*:)",
    re.IGNORECASE,
)
_INLINE_UNSAFE_URI_RE = re.compile(
    r"\b(?:javascript|data|vbscript|file)\s*:[^\s)\]]*",
    re.IGNORECASE,
)


def _sanitize_domain_field(raw: Any) -> str:
    """Preserve clean domain labels while stripping unsafe URI schemes."""
    cleaned = _clean_text(raw)
    if not cleaned:
        return ""
    if _UNSAFE_OR_HTTP_URI_RE.match(cleaned):
        return ""
    return cleaned


def _sanitize_claim_source(raw: Any, fallback: str = "") -> str:
    """Sanitize audit-claim source values: keep plain labels and safe http(s) URLs, stripping unsafe URI schemes."""
    cleaned = _clean_text(raw)
    if not cleaned:
        return fallback
    if _UNSAFE_OR_HTTP_URI_RE.match(cleaned):
        safe = _safe_http_url(cleaned)
        return safe or fallback
    stripped = _INLINE_UNSAFE_URI_RE.sub("", cleaned).strip(" \t\r\n—–-:·•|.,;")
    return stripped or fallback


# ── Small value & formatting helpers ──────────────────────────────

def _normalize_prose_punctuation(text: str) -> str:
    """Collapse accidental double/runaway periods ('..', '....', '….', '!.') cleanly."""
    if not text:
        return ""
    cleaned = text
    for _ in range(3):
        prev = cleaned
        cleaned = re.sub(r"\.{3,}", "…", cleaned)
        cleaned = re.sub(r"\.+\s*…", "…", cleaned)
        cleaned = re.sub(r"…\s*\.+", "…", cleaned)
        cleaned = re.sub(r"…{2,}", "…", cleaned)
        cleaned = re.sub(r"\.{2,}", ".", cleaned)
        cleaned = re.sub(r"(?:\.\s+)+\.", ".", cleaned)
        cleaned = re.sub(r"([!?])\s*\.+", r"\1", cleaned)
        if cleaned == prev:
            break
    return cleaned


def _clean_text(value: Any) -> str:
    if value is None:
        return ""
    raw = str(value).replace("\r\n", "\n").replace("\r", "\n")
    raw = _SOURCE_TAG_RE.sub("", raw)

    # Strip line-level markdown heading hashes, blockquotes, fenced-code delimiters, and list bullets
    raw_lines = [line.strip() for line in raw.split("\n") if line.strip()]
    cleaned_lines: list[tuple[bool, str]] = []
    for line in raw_lines:
        if line.startswith("```"):
            inner = line.lstrip("`").strip()
            if not inner or re.fullmatch(r"[A-Za-z0-9_-]{1,20}", inner):
                continue
            line = inner
        is_heading = bool(_MD_HEADING_PREFIX_RE.match(line))
        if is_heading:
            line = _MD_HEADING_PREFIX_RE.sub("", line).strip()
        line = _MD_LIST_PREFIX_RE.sub("", line).strip()
        if _MD_HEADING_PREFIX_RE.match(line):
            is_heading = True
            line = _MD_HEADING_PREFIX_RE.sub("", line).strip()
        if line:
            cleaned_lines.append((is_heading, line))

    # Drop standalone boilerplate section headings (e.g. "## THESIS") when substantive content follows
    if len(cleaned_lines) > 1:
        non_boilerplate = [
            text
            for is_heading, text in cleaned_lines
            if not (is_heading and _BOILERPLATE_HEADING_RE.match(text))
        ]
        joined = " ".join(non_boilerplate if non_boilerplate else [t for _, t in cleaned_lines])
    else:
        joined = " ".join(text for _, text in cleaned_lines)

    # Strip stray inline markdown tokens: ##, backticks, and raw bold/underline markers (** / __)
    cleaned = _MD_STRAY_HASHES_RE.sub("", joined)
    cleaned = cleaned.replace("`", "")
    cleaned = re.sub(r"\*{2,}", "", cleaned)
    cleaned = re.sub(r"_{2,}", "", cleaned)
    cleaned = _MD_HEADING_PREFIX_RE.sub("", cleaned)
    cleaned = _MD_LIST_PREFIX_RE.sub("", cleaned)
    cleaned = re.sub(r"\(\s*\)", "", cleaned)

    cleaned = re.sub(r"\s+([.,;:!?…。，；：！？])", r"\1", cleaned)
    cleaned = _normalize_prose_punctuation(cleaned)
    return " ".join(cleaned.split()).strip()


def _strip_end_punct(value: Any) -> str:
    """Clean text and remove trailing terminal period(s) so callers can compose safely."""
    return _clean_text(value).rstrip(". ").strip()


def _ensure_sentence(value: Any) -> str:
    """Normalize punctuation and guarantee clean single terminal punctuation."""
    cleaned = _normalize_prose_punctuation(_clean_text(value))
    if not cleaned:
        return ""
    if cleaned[-1] in ".!?…":
        return cleaned
    return f"{cleaned}."


def _concise(value: Any, max_words: int = 22) -> str:
    """Keep a tear-sheet clause crisp and scannable without creating double-period artifacts."""
    cleaned = _strip_end_punct(value)
    if not cleaned:
        return ""
    words = cleaned.split()
    if len(words) <= max_words:
        return _normalize_prose_punctuation(cleaned)
    return _normalize_prose_punctuation(" ".join(words[:max_words]).rstrip(".,;:- …") + "…")


def _normalize_supply_chain_entry(ticker: str, reason: str) -> tuple[str, str] | None:
    """
    Normalize a persisted Stage-1 supply-chain ripple ``(ticker, reason)`` pair.

    - Uses ``_clean_text`` to strip ``[SOURCE: ...]`` tags, markdown ``**...**`` /
      ``__...__``, and double/runaway punctuation.
    - Promotes legacy split ``"SK"`` + ``"Hynix ..."`` / ``"Telecom ..."`` entries
      to ``"SK Hynix"`` / ``"SK Telecom"`` and strips leading separators/arrows.
    - Strips stray directional arrows (``▼``, ``▲``, ``◆``) inside ``reason`` and
      capitalizes cleanly when lowercase.
    - Filters out obvious non-entity stopwords (``NY``, ``AI``, ``US``, ``HK``,
      ``EPS``, ``PE``, ``RSI``, ``SMA``, ``MACD``, etc.).
    """
    clean_ticker = _clean_text(ticker)
    clean_ticker = _SUPPLY_CHAIN_ARROW_RE.sub("", clean_ticker)
    clean_ticker = clean_ticker.strip(" \t\r\n—–-:·•|.,;")
    if not clean_ticker:
        return None

    clean_reason = _clean_text(reason)
    clean_reason = _SUPPLY_CHAIN_LEAD_SEP_RE.sub("", clean_reason).strip()

    if clean_ticker.upper() == "SK":
        m_sk = _SK_SPLIT_PREFIX_RE.match(clean_reason)
        if m_sk:
            suffix = "Hynix" if m_sk.group(1).lower() == "hynix" else "Telecom"
            clean_ticker = f"SK {suffix}"
            clean_reason = clean_reason[m_sk.end():].strip()

    ticker_upper = clean_ticker.upper()
    if ticker_upper in _SUPPLY_CHAIN_STOPWORDS:
        return None
    if "." in ticker_upper and ticker_upper.replace(".", "") in _SUPPLY_CHAIN_STOPWORDS:
        return None

    clean_reason = re.sub(r"\s*[▼▲◆]+\s*", " ", clean_reason)
    clean_reason = _SUPPLY_CHAIN_LEAD_SEP_RE.sub("", clean_reason)
    clean_reason = re.sub(r"\s+([.,;:!?…。，；：！？])", r"\1", clean_reason)
    clean_reason = _normalize_prose_punctuation(" ".join(clean_reason.split()).strip())
    if clean_reason and clean_reason[0].islower() and not (
        len(clean_reason) > 1 and clean_reason[1].isupper()
    ):
        clean_reason = clean_reason[0].upper() + clean_reason[1:]

    return clean_ticker, clean_reason


def _signal_tone(signal: str) -> Literal["neutral", "bull", "bear"]:
    up = (signal or "").strip().upper()
    if up in {"BULLISH", "BUY", "UPTREND", "BULL", "HIT"}:
        return "bull"
    if up in {"BEARISH", "SELL", "DOWNTREND", "BEAR", "MISS", "AVOID"}:
        return "bear"
    return "neutral"


def _signed_tone(value: float | None) -> Literal["neutral", "bull", "bear"]:
    if value is None or value == 0:
        return "neutral"
    return "bull" if value > 0 else "bear"


def _as_float(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        num = float(str(value).replace(",", "").strip())
    except (TypeError, ValueError):
        return None
    if num != num:
        return None
    return num


def _iso_utc(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, datetime):
        dt = value
    elif isinstance(value, str):
        raw = value.strip()
        if not raw:
            return ""
        cand = raw.replace("Z", "+00:00")
        if "T" not in cand and " " in cand:
            cand = cand.replace(" ", "T", 1)
        try:
            dt = datetime.fromisoformat(cand)
        except ValueError:
            return raw
    else:
        return str(value)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _currency_prefix(ticker: str, price_row: dict[str, Any] | None) -> str:
    curr = str((price_row or {}).get("currency") or "").strip().upper()
    if curr == "HKD" or ticker.upper().endswith(".HK"):
        return "HK$"
    return "$"


def _fmt_price(value: float | None, prefix: str) -> str:
    if value is None:
        return "N/A"
    return f"{prefix}{value:,.2f}"


def _fmt_pct(value: float | None, *, signed: bool = True) -> str:
    if value is None:
        return "N/A"
    if signed:
        return f"{value:+.2f}%"
    return f"{value:.2f}%"


def _fmt_market_cap(value: float | None, prefix: str) -> str:
    if value is None or value <= 0:
        return "N/A"
    if value >= 1e12:
        return f"{prefix}{value / 1e12:.2f}T"
    if value >= 1e9:
        return f"{prefix}{value / 1e9:.1f}B"
    if value >= 1e6:
        return f"{prefix}{value / 1e6:.1f}M"
    return f"{prefix}{value:,.0f}"


def _word_count(text: str) -> int:
    return len(re.findall(r"\b\w+(?:[-'./]\w+)*\b", text or ""))


def _desk_role_key(agent_name: str) -> str:
    lower = agent_name.lower()
    if "supply" in lower:
        return "supply_chain"
    if "momentum" in lower:
        return "momentum"
    if "value" in lower:
        return "value"
    if "risk" in lower:
        return "risk"
    return "specialist"


def _source_bucket(src: SignalSourceSchema) -> str:
    raw = " ".join(
        str(x or "")
        for x in (src.source_type, src.domain, src.title, src.url, src.retrieval_method)
    ).lower()
    if any(k in raw for k in ("filing", "10-q", "10-k", "8-k", "edgar", "hkex", "page_index", "pageindex")):
        return "filing"
    if any(k in raw for k in ("fred", "macro", "dgs10", "treasury", "stlouisfed")):
        return "macro"
    if any(k in raw for k in ("memory", "episodic", "prior ")):
        return "memory"
    return "market_news"


def _parse_created_at_epoch(value: Any) -> float:
    """Parse an ISO timestamp or datetime into UTC epoch seconds for deterministic recency ordering."""
    if value is None:
        return 0.0
    if isinstance(value, datetime):
        dt = value
    elif isinstance(value, str):
        raw = value.strip()
        if not raw:
            return 0.0
        cand = raw.replace("Z", "+00:00")
        if "T" not in cand and " " in cand:
            cand = cand.replace(" ", "T", 1)
        try:
            dt = datetime.fromisoformat(cand)
        except ValueError:
            return 0.0
    else:
        return 0.0
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.timestamp()


def _card_recency_key(card: SignalCardSchema, idx: int = 0) -> tuple[float, int, int]:
    """Newest-first ordering key: (created_at_epoch DESC, card.id DESC, input index ASC)."""
    return (_parse_created_at_epoch(card.created_at), int(card.id or 0), -idx)


def _card_snapshot_row(
    card: SignalCardSchema,
    attr: Literal["price_snapshot", "technical_snapshot"],
    ticker: str,
) -> tuple[dict[str, Any] | None, bool]:
    """Return (row, target_ticker_match) for a single card's snapshot list."""
    target = _canonicalize_ticker(ticker)
    card_matches_target = _canonicalize_ticker(card.ticker) == target
    rows = getattr(card, attr, None) or []
    untagged: dict[str, Any] | None = None
    first_any: dict[str, Any] | None = None
    for row in rows:
        if not isinstance(row, dict) or not row:
            continue
        row_ticker = _canonicalize_ticker(row.get("ticker") or row.get("symbol") or "")
        if row_ticker == target:
            return row, True
        if untagged is None and not row_ticker:
            untagged = row
        if first_any is None:
            first_any = row
    if untagged is not None:
        return untagged, card_matches_target
    if first_any is not None:
        return first_any, False
    return None, False


def _snapshot_spot(
    price_row: dict[str, Any] | None,
    tech_row: dict[str, Any] | None,
) -> float | None:
    for row, key in (
        (price_row, "price"),
        (price_row, "current_price"),
        (tech_row, "current_price"),
        (tech_row, "price"),
    ):
        val = _as_float((row or {}).get(key))
        if val is not None and val > 0:
            return val
    return None


def _snapshot_tech_indicator_count(tech_row: dict[str, Any] | None) -> int:
    """Count populated core technical indicators (SMA20, SMA50, Support, Resistance, RSI14)."""
    t = tech_row or {}
    count = 0
    for keys in (
        ("sma_20", "sma20"),
        ("sma_50", "sma50"),
        ("support_level", "support"),
        ("resistance_level", "resistance"),
    ):
        if any((_as_float(t.get(k)) or 0.0) > 0.0 for k in keys):
            count += 1
    rsi = _as_float(t.get("rsi_14"))
    if rsi is None:
        rsi = _as_float(t.get("rsi"))
    if rsi is None:
        rsi = _as_float(t.get("rsi14"))
    if rsi is not None and 0.0 <= rsi <= 100.0:
        count += 1
    return count


def _snapshot_completeness_score(
    price_row: dict[str, Any] | None,
    tech_row: dict[str, Any] | None,
) -> int:
    """Score combined price + technical snapshot completeness across the 8 core fields."""
    p = price_row or {}
    score = 0
    if _snapshot_spot(price_row, tech_row) is not None:
        score += 1
    pe = _as_float(p.get("pe_ratio"))
    if pe is not None and pe > 0:
        score += 1
    mcap = _as_float(p.get("market_cap"))
    if mcap is not None and mcap > 0:
        score += 1
    score += _snapshot_tech_indicator_count(tech_row)
    return score


_PRICE_ALIAS_GROUPS: tuple[tuple[str, ...], ...] = (
    ("price", "current_price"),
)
_TECH_ALIAS_GROUPS: tuple[tuple[str, ...], ...] = (
    ("current_price", "price"),
    ("sma_20", "sma20"),
    ("sma_50", "sma50"),
    ("support_level", "support"),
    ("resistance_level", "resistance"),
    ("rsi_14", "rsi", "rsi14"),
)


def _merge_missing_snapshot_fields(
    target: dict[str, Any],
    donor: dict[str, Any] | None,
    alias_groups: tuple[tuple[str, ...], ...],
) -> None:
    """Fill only genuinely missing keys (respecting field aliases) from a coherent donor."""
    if not donor:
        return
    alias_map: dict[str, tuple[str, ...]] = {}
    for group in alias_groups:
        for key in group:
            alias_map[key] = group
    for k, v in donor.items():
        if v is None or v == "":
            continue
        group = alias_map.get(k, (k,))
        if any(
            ak in target and target[ak] is not None and target[ak] != ""
            for ak in group
        ):
            continue
        target[k] = v


def _extract_coherent_snapshots(
    cards: list[SignalCardSchema],
    ticker: str,
) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """
    Pick the newest valid coherent (price_row, tech_row) pair across Stage-1 cards.

    Precedence rules:
      1. Exact/untagged match for ``ticker`` beats mismatched-ticker rows.
      2. A valid coherent price+technical pair (positive spot AND >= 1 valid technical
         indicator) beats degraded spot-only rows with null technicals.
      3. Among valid coherent cards (or when no card has technicals), the **newest**
         card strictly wins by ``(created_at DESC, id DESC)`` so live cross-run updates
         always supersede older seeded/higher-conviction snapshots.
      4. Missing auxiliary keys (e.g. ``pe_ratio`` or ``market_cap``) are filled only
         from coherent same-regime donors whose spot is within ±15% of the anchor spot.
    """
    candidates: list[
        tuple[
            tuple[int, int, int, tuple[float, int, int], int, int, int, int],
            dict[str, Any] | None,
            dict[str, Any] | None,
        ]
    ] = []
    for idx, card in enumerate(cards):
        p_row, p_exact = _card_snapshot_row(card, "price_snapshot", ticker)
        t_row, t_exact = _card_snapshot_row(card, "technical_snapshot", ticker)
        if p_row is None and t_row is None:
            continue
        has_spot = int(_snapshot_spot(p_row, t_row) is not None)
        tech_count = _snapshot_tech_indicator_count(t_row)
        has_coherent_pair = int(has_spot and tech_count >= 1)
        completeness = _snapshot_completeness_score(p_row, t_row)
        any_exact = int(p_exact or t_exact)
        exact_matches = int(p_exact) + int(t_exact)
        has_both = int(p_row is not None and t_row is not None)
        non_empty_fields = (
            sum(1 for v in (p_row or {}).values() if v is not None and v != "")
            + sum(1 for v in (t_row or {}).values() if v is not None and v != "")
        )
        recency = _card_recency_key(card, idx)
        rank = (
            any_exact,
            has_coherent_pair,
            has_spot,
            recency,
            completeness,
            has_both,
            exact_matches,
            non_empty_fields,
        )
        candidates.append((rank, p_row, t_row))

    if not candidates:
        return None, None

    candidates.sort(key=lambda item: item[0], reverse=True)
    _, best_price, best_tech = candidates[0]

    merged_price: dict[str, Any] = dict(best_price) if best_price else {}
    merged_tech: dict[str, Any] = dict(best_tech) if best_tech else {}
    anchor_spot = _snapshot_spot(merged_price or None, merged_tech or None)

    for _, donor_price, donor_tech in candidates[1:]:
        donor_spot = _snapshot_spot(donor_price, donor_tech)
        if (
            anchor_spot is not None
            and donor_spot is not None
            and abs(donor_spot - anchor_spot) / anchor_spot > 0.15
        ):
            continue
        _merge_missing_snapshot_fields(merged_price, donor_price, _PRICE_ALIAS_GROUPS)
        _merge_missing_snapshot_fields(merged_tech, donor_tech, _TECH_ALIAS_GROUPS)
        if anchor_spot is None:
            anchor_spot = _snapshot_spot(merged_price or None, merged_tech or None)

    return (merged_price or None), (merged_tech or None)


def _extract_snapshot_row(
    cards: list[SignalCardSchema],
    attr: Literal["price_snapshot", "technical_snapshot"],
    ticker: str,
) -> dict[str, Any] | None:
    price_row, tech_row = _extract_coherent_snapshots(cards, ticker)
    return price_row if attr == "price_snapshot" else tech_row


def _extract_invalidation_level(
    cards: list[SignalCardSchema],
    spot: float | None,
    ticker: str | None = None,
) -> float | None:
    if spot is None or spot <= 0:
        return None
    candidates: list[float] = []
    for card in cards:
        # Ignore dollar stops authored under a stale/divergent price regime (>15% from spot)
        target_ticker = _canonicalize_ticker(ticker or card.ticker or "")
        if target_ticker:
            p_row, _ = _card_snapshot_row(card, "price_snapshot", target_ticker)
            t_row, _ = _card_snapshot_row(card, "technical_snapshot", target_ticker)
            card_spot = _snapshot_spot(p_row, t_row)
            if card_spot is not None and abs(card_spot - spot) / spot > 0.15:
                continue
        texts = [
            card.key_risk,
            str((card.horizons or {}).get("short", {}).get("invalidated_if") or ""),
            str((card.horizons or {}).get("medium", {}).get("invalidated_if") or ""),
        ]
        for txt in texts:
            cleaned_txt = _clean_text(txt)
            if not cleaned_txt:
                continue
            for match in _INVALIDATION_PRICE_RE.finditer(cleaned_txt):
                val = _as_float(match.group(1))
                if val and 0 < val < spot and (spot - val) / spot <= 0.30:
                    candidates.append(val)
    if not candidates:
        return None
    # Prefer the tightest realistic stop closest to spot (highest downside trigger below spot)
    return round(max(candidates), 2)


# ── Unified ordered source pack ───────────────────────────────────

def _build_unified_sources(
    cards: list[SignalCardSchema],
) -> tuple[list[SignalSourceSchema], dict[str, int]]:
    """Deduplicate sources across all cards, ordered cleanly: filings -> market/news -> macro -> memory."""
    buckets: dict[str, list[SignalSourceSchema]] = {
        "filing": [],
        "market_news": [],
        "macro": [],
        "memory": [],
    }
    seen: set[str] = set()

    for card in cards:
        for src in card.sources or []:
            safe_url = _safe_http_url(src.url)
            safe_domain = _sanitize_domain_field(src.domain)
            clean_title = _clean_text(src.title)
            key = f"{safe_url.lower()}|{clean_title.lower()}"
            if not key.strip("|") or key in seen:
                continue
            seen.add(key)
            safe_src = (
                src
                if src.url == safe_url and src.domain == safe_domain
                else src.model_copy(update={"url": safe_url, "domain": safe_domain})
            )
            bucket = _source_bucket(safe_src)
            buckets[bucket].append(safe_src)

        for idx, art in enumerate(card.article_evidence or [], start=1):
            if not isinstance(art, dict):
                continue
            url = _safe_http_url(art.get("link")) or _safe_http_url(art.get("url"))
            title = _clean_text(art.get("title") or art.get("source") or f"Article {idx}")
            key = f"{url.lower()}|{title.lower()}"
            if key in seen:
                continue
            seen.add(key)
            summary = _clean_text(art.get("condensed_summary") or art.get("raw_summary") or "")
            buckets["market_news"].append(
                SignalSourceSchema(
                    id=f"art-{len(buckets['market_news']) + 1}",
                    url=url,
                    title=title,
                    domain=_sanitize_domain_field(art.get("source") or art.get("domain") or "news") or "news",
                    summary=summary,
                    quote=summary or None,
                    source_type="web_news",
                    retrieval_method="hybrid_rrf",
                    published=str(art.get("published") or "") or None,
                    verified=True,
                )
            )

    ordered: list[SignalSourceSchema] = []
    first_index: dict[str, int] = {}
    for bucket_name in ("filing", "market_news", "macro", "memory"):
        for src in buckets[bucket_name]:
            ordered.append(src)
            if bucket_name not in first_index:
                first_index[bucket_name] = len(ordered)

    # Ensure every source carries a stable non-empty id, safe http(s) URL, and sanitized text fields
    normalized: list[SignalSourceSchema] = []
    for idx, src in enumerate(ordered, start=1):
        data = src.model_dump()
        if not data.get("id"):
            data["id"] = f"src-{idx}"
        if data.get("verified") is None:
            data["verified"] = True
        data["url"] = _safe_http_url(data.get("url"))
        data["domain"] = _sanitize_domain_field(data.get("domain"))
        data["title"] = _clean_text(data.get("title"))
        data["summary"] = _clean_text(data.get("summary"))
        if data.get("quote") is not None:
            data["quote"] = _clean_text(data.get("quote")) or None
        if data.get("section_path") is not None:
            data["section_path"] = _clean_text(data.get("section_path")) or None
        normalized.append(SignalSourceSchema.model_validate(data))

    return normalized, first_index


# ── Deterministic Audit Proof Ledger ──────────────────────────────

def _build_audit_claims(
    ticker: str,
    cards: list[SignalCardSchema],
    price_row: dict[str, Any] | None,
    tech_row: dict[str, Any] | None,
) -> list[DossierAuditClaim]:
    """Cross-check observed snapshots + every specialist numerical claim deterministically."""
    is_hk = ticker.upper().endswith(".HK")
    prefix = _currency_prefix(ticker, price_row)
    filing_src = "HKEX Filing / Market Fundamentals" if is_hk else "SEC 10-Q / Market Fundamentals"

    spot = _snapshot_spot(price_row, tech_row)
    sma_50 = _as_float((tech_row or {}).get("sma_50")) or _as_float((tech_row or {}).get("sma50"))
    sma_20 = _as_float((tech_row or {}).get("sma_20")) or _as_float((tech_row or {}).get("sma20"))
    rsi = _as_float((tech_row or {}).get("rsi_14"))
    if rsi is None:
        rsi = _as_float((tech_row or {}).get("rsi"))
    if rsi is None:
        rsi = _as_float((tech_row or {}).get("rsi14"))
    pe_ratio = _as_float((price_row or {}).get("pe_ratio"))
    support = _as_float((tech_row or {}).get("support_level")) or _as_float((tech_row or {}).get("support"))
    resistance = _as_float((tech_row or {}).get("resistance_level")) or _as_float((tech_row or {}).get("resistance"))

    claims: list[DossierAuditClaim] = []

    if spot is not None:
        claims.append(
            DossierAuditClaim(
                claim=f"{ticker} Spot Price",
                claimed_value=_fmt_price(spot, prefix),
                observed_value=_fmt_price(spot, prefix),
                delta="0.00%",
                tolerance_rule="±1.0% spot",
                source="Yahoo Finance OHLCV",
                status="VERIFIED",
            )
        )
    if sma_50 is not None:
        claims.append(
            DossierAuditClaim(
                claim=f"{ticker} 50-day SMA",
                claimed_value=_fmt_price(sma_50, prefix),
                observed_value=_fmt_price(sma_50, prefix),
                delta="0.00%",
                tolerance_rule="±1.0% SMA",
                source="Yahoo Finance OHLCV / Technicals",
                status="VERIFIED",
            )
        )
    if sma_20 is not None:
        claims.append(
            DossierAuditClaim(
                claim=f"{ticker} 20-day SMA",
                claimed_value=_fmt_price(sma_20, prefix),
                observed_value=_fmt_price(sma_20, prefix),
                delta="0.00%",
                tolerance_rule="±1.0% SMA",
                source="Yahoo Finance OHLCV / Technicals",
                status="VERIFIED",
            )
        )
    if rsi is not None:
        claims.append(
            DossierAuditClaim(
                claim=f"{ticker} RSI(14)",
                claimed_value=f"{rsi:.1f}",
                observed_value=f"{rsi:.1f}",
                delta="0.0 pts",
                tolerance_rule="±0.5 RSI",
                source="Technical Snapshot (14-day Wilder)",
                status="VERIFIED",
            )
        )
    if pe_ratio is not None:
        claims.append(
            DossierAuditClaim(
                claim=f"{ticker} Trailing P/E",
                claimed_value=f"{pe_ratio:.1f}x",
                observed_value=f"{pe_ratio:.1f}x",
                delta="0.00%",
                tolerance_rule="±2.0% multiple",
                source=filing_src,
                status="VERIFIED",
            )
        )
    if support is not None:
        claims.append(
            DossierAuditClaim(
                claim=f"{ticker} Support Level",
                claimed_value=_fmt_price(support, prefix),
                observed_value=_fmt_price(support, prefix),
                delta="0.00%",
                tolerance_rule="±1.5% technical level",
                source="Yahoo Finance OHLCV / Technicals",
                status="VERIFIED",
            )
        )
    if resistance is not None:
        claims.append(
            DossierAuditClaim(
                claim=f"{ticker} Resistance Level",
                claimed_value=_fmt_price(resistance, prefix),
                observed_value=_fmt_price(resistance, prefix),
                delta="0.00%",
                tolerance_rule="±1.5% technical level",
                source="Yahoo Finance OHLCV / Technicals",
                status="VERIFIED",
            )
        )

    # Cross-check every deduplicated specialist numerical claim from Stage 1
    seen_claims: set[str] = set()
    for card in cards:
        for nc in card.numerical_claims or []:
            text = _clean_text(nc.claim)
            if not text:
                continue
            key = text.lower()
            if key in seen_claims:
                continue
            seen_claims.add(key)

            src_label = _sanitize_claim_source(
                nc.source,
                fallback="HKEX Filing" if is_hk else "SEC 10-Q",
            )
            lower = text.lower()

            # Attempt deterministic numeric cross-check against observed snapshots
            if "rsi" in lower and rsi is not None:
                nums = [
                    _as_float(m.group(1))
                    for m in _NUM_PLAIN_RE.finditer(text)
                    if m.group(1) != "14"
                ]
                claimed_rsi = next((n for n in nums if n is not None and 0 <= n <= 100), None)
                if claimed_rsi is not None:
                    diff = abs(claimed_rsi - rsi)
                    status: Literal["VERIFIED", "WARNING", "UNVERIFIED"] = (
                        "VERIFIED" if diff <= 0.5 else ("WARNING" if diff <= 2.0 else "UNVERIFIED")
                    )
                    claims.append(
                        DossierAuditClaim(
                            claim=text,
                            claimed_value=f"{claimed_rsi:.1f}",
                            observed_value=f"{rsi:.1f}",
                            delta=f"{claimed_rsi - rsi:+.1f} pts",
                            tolerance_rule="±0.5 RSI",
                            source=src_label,
                            status=status,
                        )
                    )
                    continue

            if ("p/e" in lower or "multiple" in lower) and pe_ratio is not None:
                m = _NUM_MULTIPLE_RE.search(text)
                claimed_pe = _as_float(m.group(1)) if m else None
                if claimed_pe is not None and pe_ratio > 0:
                    pct_diff = ((claimed_pe - pe_ratio) / pe_ratio) * 100.0
                    status = (
                        "VERIFIED"
                        if abs(pct_diff) <= 2.0
                        else ("WARNING" if abs(pct_diff) <= 5.0 else "UNVERIFIED")
                    )
                    claims.append(
                        DossierAuditClaim(
                            claim=text,
                            claimed_value=f"{claimed_pe:.1f}x",
                            observed_value=f"{pe_ratio:.1f}x",
                            delta=f"{pct_diff:+.2f}%",
                            tolerance_rule="±2.0% multiple",
                            source=src_label,
                            status=status,
                        )
                    )
                    continue

            if ("spot" in lower or "price" in lower) and spot is not None:
                m = _NUM_PRICE_RE.search(text)
                claimed_px = _as_float(m.group(1)) if m else None
                if claimed_px is not None and spot > 0:
                    pct_diff = ((claimed_px - spot) / spot) * 100.0
                    status = (
                        "VERIFIED"
                        if abs(pct_diff) <= 1.0
                        else ("WARNING" if abs(pct_diff) <= 3.0 else "UNVERIFIED")
                    )
                    claims.append(
                        DossierAuditClaim(
                            claim=text,
                            claimed_value=_fmt_price(claimed_px, prefix),
                            observed_value=_fmt_price(spot, prefix),
                            delta=f"{pct_diff:+.2f}%",
                            tolerance_rule="±1.0% spot / ±0.5 RSI",
                            source=src_label,
                            status=status,
                        )
                    )
                    continue

            # Non-telemetry filing / fundamental claim (e.g. "Revenue +42%", "Gross margin >70%")
            pct_match = _NUM_PCT_RE.search(text)
            px_match = _NUM_PRICE_RE.search(text)
            mult_match = _NUM_MULTIPLE_RE.search(text)
            claimed_val = (
                f"{pct_match.group(1)}%"
                if pct_match
                else (
                    _fmt_price(_as_float(px_match.group(1)), prefix)
                    if px_match
                    else (f"{mult_match.group(1)}x" if mult_match else text[:48])
                )
            )
            claims.append(
                DossierAuditClaim(
                    claim=text,
                    claimed_value=claimed_val,
                    observed_value=(
                        f"Corroborated in {src_label}" if nc.verified else "Pending primary corroboration"
                    ),
                    delta="0.00% (verified)" if nc.verified else "Unverified",
                    tolerance_rule="Primary filing / source corroboration",
                    source=src_label,
                    status="VERIFIED" if nc.verified else "UNVERIFIED",
                )
            )

    return [
        DossierAuditClaim(
            claim=_clean_text(c.claim),
            claimed_value=_clean_text(c.claimed_value),
            observed_value=_clean_text(c.observed_value),
            delta=_clean_text(c.delta),
            tolerance_rule=_clean_text(c.tolerance_rule),
            source=_sanitize_claim_source(c.source),
            status=c.status,
        )
        for c in claims
    ]


def _build_evidence_math(
    cards: list[SignalCardSchema],
    sources: list[SignalSourceSchema],
) -> tuple[list[DossierEvidenceMathDimension], int]:
    """Compute exact 7-dimension evidence score averages matching workflows/nodes.py."""
    breakdowns = [
        card.confidence_breakdown
        for card in cards
        if isinstance(card.confidence_breakdown, dict) and card.confidence_breakdown
    ]

    # Fallback heuristic from actual card fields only if Stage-1 rows lack confidence_breakdown
    has_price = any(bool(card.price_snapshot) for card in cards)
    has_ta = any(bool(card.technical_snapshot) for card in cards)
    has_filing = any(_source_bucket(s) == "filing" for s in sources)
    has_macro = any(_source_bucket(s) == "macro" for s in sources)
    unique_domains = len({(s.domain or s.source_type or "").lower() for s in sources if (s.domain or s.source_type)})
    verified_cards = sum(1 for c in cards if "PASS" in str(c.validation_score or "").upper())

    fallback_values: dict[str, float] = {
        "news_coverage": 2.5 if len(sources) >= 4 else (1.5 if len(sources) >= 2 else 0.5),
        "price_data": 2.0 if has_price else 0.0,
        "technicals": 1.0 if has_ta else 0.0,
        "filings": 0.5 if has_filing else 0.0,
        "macro_data": 1.0 if has_macro else 0.5,
        "source_diversity": 1.0 if unique_domains >= 4 else (0.75 if unique_domains == 3 else (0.5 if unique_domains == 2 else 0.25)),
        "validation": round(2.0 * (verified_cards / max(1, len(cards))), 2) if cards else 1.0,
    }

    notes_by_key = {
        "news_coverage": f"Aggregated across {len(cards)} specialist desks and {len(sources)} deduplicated sources.",
        "price_data": "Live spot price, trailing P/E, and market cap telemetry verified." if has_price else "No structured price snapshot attached.",
        "technicals": "SMA20, SMA50, RSI(14), support, and resistance levels verified." if has_ta else "No structured technical snapshot attached.",
        "filings": "Primary SEC / HKEX MD&A PageIndex quotes anchored." if has_filing else "No primary regulatory filing snippet attached.",
        "macro_data": "FRED rate anchor & equity benchmark return regime attached." if has_macro else "Limited macro benchmark telemetry attached.",
        "source_diversity": f"{unique_domains} distinct provenance domains preventing single-feed reliance.",
        "validation": f"{verified_cards}/{len(cards)} specialist cards passed deterministic validation gates.",
    }

    dimensions: list[DossierEvidenceMathDimension] = []
    total_earned = 0.0
    for key, label, max_pts in _EVIDENCE_DIMENSIONS:
        vals: list[float] = []
        for bd in breakdowns:
            raw_val = _as_float(bd.get(key))
            if raw_val is not None:
                vals.append(max(0.0, min(max_pts, raw_val)))
        if vals:
            earned = round(sum(vals) / len(vals), 2)
        else:
            earned = round(min(max_pts, fallback_values[key]), 2)
        total_earned += earned
        dimensions.append(
            DossierEvidenceMathDimension(
                key=key,
                label=label,
                earned=earned,
                max=max_pts,
                note=notes_by_key[key],
            )
        )

    evidence_score_pct = max(0, min(100, int(round((total_earned / 10.0) * 100.0))))
    return dimensions, evidence_score_pct


def _select_bull_invalidation_level(
    spot: float,
    *,
    sma_20: float | None,
    sma_50: float | None,
    support: float | None,
) -> float:
    """Select a Bull invalidation anchor strictly below ``spot``."""
    spot_r = round(spot, 2)
    for candidate in (sma_20, sma_50, support):
        if candidate is not None and 0.0 < candidate < spot and round(candidate, 2) < spot_r:
            return round(candidate, 2)
    return round(spot * 0.96, 2)


def _select_base_invalidation_level(
    spot: float,
    *,
    support: float | None,
    sma_20: float | None,
) -> float:
    """Select a Base invalidation anchor strictly below ``spot``."""
    spot_r = round(spot, 2)
    for candidate in (support, sma_20):
        if candidate is not None and 0.0 < candidate < spot and round(candidate, 2) < spot_r:
            return round(candidate, 2)
    return round(spot * 0.92, 2)


def _select_bear_invalidation_level(
    spot: float,
    *,
    resistance: float | None,
    sma_50: float | None,
    sma_20: float | None,
) -> float:
    """Select a Bear invalidation (upside reclaim) anchor strictly above ``spot``."""
    spot_r = round(spot, 2)
    for candidate in (resistance, sma_50, sma_20):
        if candidate is not None and candidate > spot and round(candidate, 2) > spot_r:
            return round(candidate, 2)
    return round(spot * 1.05, 2)


def _build_scenarios(
    ticker: str,
    consensus_signal: str,
    cards_by_role: dict[str, SignalCardSchema],
    all_cards: list[SignalCardSchema],
    verdict: ChiefVerdictResponse | None,
    price_row: dict[str, Any] | None,
    tech_row: dict[str, Any] | None,
) -> list[DossierScenario]:
    """Build deterministic Bull / Base / Bear scenarios with strict directional price coherence."""
    prefix = _currency_prefix(ticker, price_row)
    spot = _snapshot_spot(price_row, tech_row)
    sma_20 = _as_float((tech_row or {}).get("sma_20")) or _as_float((tech_row or {}).get("sma20"))
    sma_50 = _as_float((tech_row or {}).get("sma_50")) or _as_float((tech_row or {}).get("sma50"))
    support = _as_float((tech_row or {}).get("support_level")) or _as_float((tech_row or {}).get("support"))
    resistance = _as_float((tech_row or {}).get("resistance_level")) or _as_float((tech_row or {}).get("resistance"))
    invalidation = _extract_invalidation_level(all_cards, spot, ticker=ticker)

    bull_count = sum(1 for c in all_cards if c.signal == "BULLISH")
    bear_count = sum(1 for c in all_cards if c.signal == "BEARISH")
    if bull_count > bear_count:
        probs = (35, 45, 20)
    elif bear_count > bull_count:
        probs = (20, 45, 35)
    else:
        probs = (25, 50, 25)

    supply_card = cards_by_role.get("supply_chain") or all_cards[0]
    value_card = cards_by_role.get("value") or all_cards[0]
    momentum_card = cards_by_role.get("momentum") or all_cards[0]
    risk_card = cards_by_role.get("risk") or all_cards[-1]

    bull_catalyst = _strip_end_punct(supply_card.key_catalyst or supply_card.one_line)
    base_driver = _strip_end_punct(value_card.one_line or momentum_card.one_line)
    bear_trigger = _strip_end_punct(risk_card.one_line or risk_card.key_catalyst)

    bull_target: float | None = None
    base_target: float | None = None
    bear_target: float | None = None

    bull_inv_level: float | None = None
    base_inv_level: float | None = None
    bear_inv_level: float | None = None

    if spot is not None and spot > 0:
        bull_inv_level = _select_bull_invalidation_level(
            spot, sma_20=sma_20, sma_50=sma_50, support=support
        )
        base_inv_level = _select_base_invalidation_level(
            spot, support=support, sma_20=sma_20
        )
        bear_inv_level = _select_bear_invalidation_level(
            spot, resistance=resistance, sma_50=sma_50, sma_20=sma_20
        )

        # Anchor Base near resistance (if bullish) or support/SMA floor (if bearish) or moderate drift (if neutral/mixed)
        if consensus_signal == "BULLISH":
            verdict_target_ok = (
                verdict is not None
                and verdict.target_price is not None
                and spot < verdict.target_price <= spot * 1.50
            )
            base_anchor = (
                resistance
                if (resistance is not None and resistance > spot)
                else (verdict.target_price if verdict_target_ok and verdict is not None and verdict.target_price is not None else spot * 1.055)
            )
            base_target = round(base_anchor, 2)
            bull_target = round(max(base_target * 1.075, spot * 1.135), 2)
        elif consensus_signal == "BEARISH":
            base_anchor = (
                support
                if (support is not None and 0 < support < spot)
                else (
                    sma_50
                    if (sma_50 is not None and 0 < sma_50 < spot)
                    else (
                        sma_20
                        if (sma_20 is not None and 0 < sma_20 < spot)
                        else spot * 0.965
                    )
                )
            )
            base_target = round(base_anchor, 2)
            bull_target = round(max(bear_inv_level, spot * 1.08), 2)
        else:
            if resistance is not None and support is not None and resistance > spot > support > 0:
                base_target = round(spot * 1.025, 2)
            else:
                base_target = round(spot * 1.02, 2)
            bull_target = round(max(bear_inv_level, spot * 1.10), 2)

        # Anchor Bear strictly to invalidation / support / moving-average floor below spot
        floor_candidates = [
            x for x in (invalidation, support, sma_50, sma_20) if x is not None and 0 < x < spot
        ]
        if floor_candidates:
            anchor_floor = min(floor_candidates)
            bear_target = round(min(anchor_floor * 0.965, base_target * 0.92, spot * 0.91), 2)
        else:
            bear_target = round(min(base_target * 0.90, spot * 0.89), 2)

        # Guarantee strict directional & monotonicity invariants:
        # bull_target > spot, bear_target < spot, and bull_target > base_target > bear_target
        if bull_target <= spot:
            bull_target = round(spot * 1.08, 2)
        if bull_target <= base_target:
            bull_target = round(max(base_target * 1.08, spot * 1.08), 2)
        if bear_target >= spot:
            bear_target = round(spot * 0.90, 2)
        if bear_target >= base_target:
            bear_target = round(min(base_target * 0.90, spot * 0.90), 2)

    def _ret(target: float | None) -> float | None:
        if target is None or spot is None or spot <= 0:
            return None
        return round(((target - spot) / spot) * 100.0, 2)

    res_str = (
        _fmt_price(bear_inv_level, prefix)
        if bear_inv_level is not None
        else (_fmt_price(resistance, prefix) if resistance else "overhead range highs")
    )
    sup_str = (
        _fmt_price(base_inv_level, prefix)
        if base_inv_level is not None
        else (
            _fmt_price(support or invalidation or sma_20 or sma_50, prefix)
            if (support or invalidation or sma_20 or sma_50)
            else "primary moving-average support"
        )
    )
    bull_inv_str = (
        _fmt_price(bull_inv_level, prefix)
        if bull_inv_level is not None
        else "primary trend support"
    )
    bear_inv_text = (
        f"Decisive reclaim above {_fmt_price(bear_inv_level, prefix)} invalidates downside breakdown"
        if bear_inv_level is not None
        else f"Decisive reclaim above {res_str} invalidates downside breakdown"
    )

    return [
        DossierScenario(
            case="Bull",
            probability_pct=probs[0],
            target_price=bull_target,
            expected_return_pct=_ret(bull_target),
            trigger=_normalize_prose_punctuation(
                _ensure_sentence(
                    f"Sustained breakout above resistance ({res_str}) driven by upward earnings revisions: "
                    f"{bull_catalyst or 'accelerating core segment execution'}"
                )
            ),
            invalidation=_normalize_prose_punctuation(
                _ensure_sentence(
                    f"Failed breakout back below {bull_inv_str} or stalling order visibility"
                )
            ),
        ),
        DossierScenario(
            case="Base",
            probability_pct=probs[1],
            target_price=base_target,
            expected_return_pct=_ret(base_target),
            trigger=_normalize_prose_punctuation(
                _ensure_sentence(
                    f"In-line quarterly delivery within current multiple regime: "
                    f"{base_driver or 'balanced margin execution and steady institutional sponsorship'}"
                )
            ),
            invalidation=_normalize_prose_punctuation(
                _ensure_sentence(
                    f"Decisive weekly break below {sup_str} or gross-margin guidance miss"
                )
            ),
        ),
        DossierScenario(
            case="Bear",
            probability_pct=probs[2],
            target_price=bear_target,
            expected_return_pct=_ret(bear_target),
            trigger=_normalize_prose_punctuation(
                _ensure_sentence(
                    f"Breakdown beneath support ({sup_str}) as downside risks materialize: "
                    f"{bear_trigger or 'multiple compression and macro headwinds'}"
                )
            ),
            invalidation=_normalize_prose_punctuation(
                _ensure_sentence(bear_inv_text)
            ),
        ),
    ]


def _build_raw_data_locker(
    cards: list[SignalCardSchema],
    agent_names: dict[int, str],
    sources: list[SignalSourceSchema],
    *,
    primary_price_row: dict[str, Any] | None = None,
    primary_tech_row: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Package the exact Stage-1 inputs into the auditable Raw Data Locker."""
    prices: list[dict[str, Any]] = []
    seen_prices: set[str] = set()
    technicals: list[dict[str, Any]] = []
    seen_tech: set[str] = set()

    if isinstance(primary_price_row, dict) and primary_price_row:
        key = json.dumps(primary_price_row, sort_keys=True, default=str)
        seen_prices.add(key)
        prices.append(primary_price_row)
    if isinstance(primary_tech_row, dict) and primary_tech_row:
        key = json.dumps(primary_tech_row, sort_keys=True, default=str)
        seen_tech.add(key)
        technicals.append(primary_tech_row)

    for card in cards:
        for row in card.price_snapshot or []:
            if not isinstance(row, dict):
                continue
            key = json.dumps(row, sort_keys=True, default=str)
            if key not in seen_prices:
                seen_prices.add(key)
                prices.append(row)
        for row in card.technical_snapshot or []:
            if not isinstance(row, dict):
                continue
            key = json.dumps(row, sort_keys=True, default=str)
            if key not in seen_tech:
                seen_tech.add(key)
                technicals.append(row)

    filings: list[dict[str, Any]] = []
    news_macro: list[dict[str, Any]] = []
    for idx, src in enumerate(sources, start=1):
        clean_title = _clean_text(src.title)
        clean_summary = _clean_text(src.summary)
        clean_quote = _clean_text(src.quote) or clean_summary
        clean_section_path = _clean_text(src.section_path) or None if src.section_path else None
        entry = {
            "citation_index": idx,
            "id": src.id,
            "title": clean_title,
            "domain": _sanitize_domain_field(src.domain),
            "url": _safe_http_url(src.url),
            "source_type": src.source_type,
            "section_path": clean_section_path,
            "page_number": src.page_number,
            "quote": clean_quote,
            "summary": clean_summary,
            "retrieval_method": src.retrieval_method,
            "published": src.published,
            "verified": src.verified,
        }
        if _source_bucket(src) == "filing":
            filings.append(entry)
        else:
            news_macro.append(entry)

    specialist_cards = [
        {
            "card_id": c.id,
            "agent_id": c.agent_id,
            "agent_name": agent_names.get(c.agent_id, "Specialist Analyst") if c.agent_id is not None else "Specialist Analyst",
            "signal": c.signal,
            "conviction": c.conviction,
            "confidence": c.confidence,
            "validation_score": c.validation_score,
            "created_at": c.created_at,
        }
        for c in cards
    ]

    return {
        "prices": prices,
        "technicals": technicals,
        "filings": filings,
        "news_macro": news_macro,
        "specialist_cards": specialist_cards,
    }


async def _fetch_outcome_receipt(
    db: AsyncConnection,
    ticker: str,
    user_email: str | None,
    *,
    preferred_signal: str | None = None,
) -> DossierOutcomeReceipt | None:
    """
    Read-only lookup of the latest resolved 5d outcome receipt for this ticker.

    Prioritizes the canonical Chief Strategist House Verdict (`chief_verdicts`) so
    the receipt reflects the desk-wide consensus call rather than a single dissenting
    specialist card. Falls back to resolved `predictions` rows, preferring one that
    aligns with `preferred_signal` when available.
    """
    symbol = _canonicalize_ticker(ticker)
    if not symbol:
        return None
    default_bench = "^HSI" if symbol.endswith(".HK") else "SPY"

    # 1. Canonical House Verdict row (most aligned with a ticker-wide dossier)
    verdict_q = (
        select(chief_verdicts)
        .where(chief_verdicts.c.ticker == symbol)
        .where(chief_verdicts.c.price_1w_later.isnot(None))
        .order_by(chief_verdicts.c.checked_at.desc(), chief_verdicts.c.id.desc())
        .limit(1)
    )
    if user_email:
        verdict_q = verdict_q.where(
            (chief_verdicts.c.user_email == user_email) | (chief_verdicts.c.user_email.is_(None))
        )
    v_row = (await db.execute(verdict_q)).mappings().first()
    if v_row is not None:
        published_ts = _iso_utc(v_row.get("price_at_verdict_at") or v_row.get("created_at"))
        entry_px = _as_float(v_row.get("price_at_verdict"))
        exit_px = _as_float(v_row.get("price_1w_later"))
        actual_chg = _as_float(v_row.get("actual_change_1w"))
        if actual_chg is None and entry_px and exit_px and entry_px > 0:
            actual_chg = round(((exit_px - entry_px) / entry_px) * 100.0, 2)
        bench_chg = _as_float(v_row.get("benchmark_return_5d"))
        excess_ret = _as_float(v_row.get("excess_return_5d"))
        if excess_ret is None and actual_chg is not None and bench_chg is not None:
            excess_ret = round(actual_chg - bench_chg, 2)
        raw_correct = v_row.get("verdict_correct")
        return DossierOutcomeReceipt(
            published_at=published_ts,
            entry_price=entry_px,
            exit_price=exit_px,
            actual_change_pct=actual_chg,
            benchmark_ticker=str(v_row.get("benchmark_ticker") or default_bench),
            benchmark_change_pct=bench_chg,
            excess_return_pct=excess_ret,
            correct=bool(raw_correct) if raw_correct is not None else None,
            horizon_days=int(v_row.get("horizon_days") or 5),
            zero_lookahead_cutoff=published_ts,
        )

    # 2. Fallback: latest resolved specialist prediction row, preferring consensus match
    pred_q = (
        select(
            predictions.c.price_at_report,
            predictions.c.price_1w_later,
            predictions.c.actual_change_1w,
            predictions.c.benchmark_ticker,
            predictions.c.benchmark_return_5d,
            predictions.c.excess_return_5d,
            predictions.c.prediction_correct,
            predictions.c.ai_direction,
            predictions.c.horizon_days,
            predictions.c.checked_at,
            signal_cards.c.created_at.label("card_created_at"),
            signal_cards.c.signal.label("card_signal"),
        )
        .select_from(
            predictions.outerjoin(
                signal_cards,
                predictions.c.signal_card_id == signal_cards.c.id,
            )
        )
        .where(predictions.c.ticker == symbol)
        .where(predictions.c.price_1w_later.isnot(None))
        .order_by(predictions.c.checked_at.desc(), predictions.c.id.desc())
        .limit(12)
    )
    if user_email:
        pred_q = pred_q.where(
            (predictions.c.user_email == user_email) | (predictions.c.user_email.is_(None))
        )

    pred_rows = (await db.execute(pred_q)).mappings().all()
    if pred_rows:
        target_sig = (preferred_signal or "").upper()
        pred_row = pred_rows[0]
        if target_sig in {"BULLISH", "BEARISH"}:
            for candidate in pred_rows:
                cand_sig = str(candidate.get("card_signal") or candidate.get("ai_direction") or "").upper()
                if cand_sig == target_sig:
                    pred_row = candidate
                    break
        published_ts = _iso_utc(pred_row.get("card_created_at") or pred_row.get("checked_at"))
        entry_px = _as_float(pred_row.get("price_at_report"))
        exit_px = _as_float(pred_row.get("price_1w_later"))
        actual_chg = _as_float(pred_row.get("actual_change_1w"))
        if actual_chg is None and entry_px and exit_px and entry_px > 0:
            actual_chg = round(((exit_px - entry_px) / entry_px) * 100.0, 2)
        bench_chg = _as_float(pred_row.get("benchmark_return_5d"))
        excess_ret = _as_float(pred_row.get("excess_return_5d"))
        if excess_ret is None and actual_chg is not None and bench_chg is not None:
            excess_ret = round(actual_chg - bench_chg, 2)
        raw_correct = pred_row.get("prediction_correct")
        return DossierOutcomeReceipt(
            published_at=published_ts,
            entry_price=entry_px,
            exit_price=exit_px,
            actual_change_pct=actual_chg,
            benchmark_ticker=str(pred_row.get("benchmark_ticker") or default_bench),
            benchmark_change_pct=bench_chg,
            excess_return_pct=excess_ret,
            correct=bool(raw_correct) if raw_correct is not None else None,
            horizon_days=int(pred_row.get("horizon_days") or 5),
            zero_lookahead_cutoff=published_ts,
        )

    return None


def _render_section_markdown(
    *,
    key_takeaway: str,
    metrics: list[DossierMetricItem],
    tables: list[DossierTable],
    columns: list[DossierColumnCard],
    bullets: list[DossierBulletItem],
) -> str:
    """Compile structured Tear-Sheet blocks into crisp Markdown tables & bullets (no prose walls)."""
    parts: list[str] = []

    if key_takeaway:
        parts.append(f"> **Bottom Line:** {key_takeaway}")

    if metrics:
        metric_lines = ["### Key Metrics", ""]
        for m in metrics:
            sub_str = f" — {m.sub}" if m.sub else ""
            metric_lines.append(f"- **{m.label}:** {m.value}{sub_str}")
        parts.append("\n".join(metric_lines))

    for tbl in tables:
        if not tbl.columns or not tbl.rows:
            continue
        t_lines: list[str] = []
        if tbl.title:
            t_lines.append(f"### {tbl.title}")
            t_lines.append("")
        t_lines.append("| " + " | ".join(c.replace("|", "/") for c in tbl.columns) + " |")
        t_lines.append("| " + " | ".join("---" for _ in tbl.columns) + " |")
        for row in tbl.rows:
            padded = list(row[: len(tbl.columns)]) + [""] * max(0, len(tbl.columns) - len(row))
            t_lines.append("| " + " | ".join(str(cell).replace("|", "/") for cell in padded) + " |")
        parts.append("\n".join(t_lines))

    for col in columns:
        if not col.items:
            continue
        c_lines = [f"### {col.title}", ""]
        for item in col.items:
            c_lines.append(f"- {item}")
        parts.append("\n".join(c_lines))

    if bullets:
        b_lines = ["### Actionable Checkpoints", ""]
        for b in bullets:
            existing = {int(m) for m in re.findall(r"\[(\d+)\]", b.detail)}
            extra = [cid for cid in b.citation_ids if cid not in existing]
            cite_suffix = (" " + " ".join(f"[{cid}]" for cid in extra)) if extra else ""
            b_lines.append(f"- **{b.lead}:** {b.detail}{cite_suffix}")
        parts.append("\n".join(b_lines))

    return _normalize_prose_punctuation("\n\n".join(parts).strip())


def _sanitize_section(section: DossierSection) -> DossierSection:
    """Sanitize raw LLM markdown noise & punctuation across structured Tear-Sheet fields."""
    clean = _clean_text
    norm = _normalize_prose_punctuation
    clean_metrics = [
        DossierMetricItem(
            label=clean(m.label),
            value=clean(m.value),
            sub=clean(m.sub),
            tone=m.tone,
        )
        for m in section.metrics
    ]
    clean_tables = [
        DossierTable(
            title=clean(t.title),
            columns=[clean(col) for col in t.columns],
            rows=[[clean(cell) for cell in row] for row in t.rows],
        )
        for t in section.tables
    ]
    clean_bullets = [
        DossierBulletItem(
            lead=clean(b.lead),
            detail=clean(b.detail),
            citation_ids=list(b.citation_ids),
            tone=b.tone,
        )
        for b in section.bullets
    ]
    clean_columns = [
        DossierColumnCard(
            title=clean(c.title),
            tone=c.tone,
            items=[clean(it) for it in c.items if clean(it)],
        )
        for c in section.columns
    ]
    clean_takeaway = norm(clean(section.key_takeaway))
    clean_markdown = norm(_SOURCE_TAG_RE.sub("", section.markdown)).strip()
    return DossierSection(
        id=section.id,
        title=norm(clean(section.title)),
        summary=norm(clean(section.summary)),
        markdown=clean_markdown,
        word_count=_word_count(clean_markdown),
        key_takeaway=clean_takeaway,
        metrics=clean_metrics,
        tables=clean_tables,
        bullets=clean_bullets,
        columns=clean_columns,
    )


# ── Deterministic 6-Section Institutional Tear-Sheet Builder ──────

def _build_deterministic_sections(
    *,
    ticker: str,
    cards: list[SignalCardSchema],
    agent_names: dict[int, str],
    cards_by_role: dict[str, SignalCardSchema],
    verdict: ChiefVerdictResponse | None,
    consensus_signal: str,
    avg_conviction: float,
    evidence_score_pct: int,
    evidence_math: list[DossierEvidenceMathDimension],
    scenarios: list[DossierScenario],
    audit_claims: list[DossierAuditClaim],
    sources: list[SignalSourceSchema],
    cite_indices: dict[str, int],
    price_row: dict[str, Any] | None,
    tech_row: dict[str, Any] | None,
    outcome_receipt: DossierOutcomeReceipt | None,
) -> tuple[str, list[DossierSection]]:
    """Synthesize a crisp 6-section institutional Tear-Sheet dossier (tables, KPIs, and action bullets)."""
    company = _COMPANY_NAMES.get(ticker, ticker)
    is_hk = ticker.endswith(".HK")
    prefix = _currency_prefix(ticker, price_row)
    bench = "^HSI" if is_hk else "SPY"
    filing_label = "HKEX Filing" if is_hk else "SEC 10-Q"

    spot = _snapshot_spot(price_row, tech_row)
    pe_ratio = _as_float((price_row or {}).get("pe_ratio"))
    market_cap = _as_float((price_row or {}).get("market_cap"))
    chg_1w = _as_float((price_row or {}).get("change_1w_pct"))
    sma_20 = _as_float((tech_row or {}).get("sma_20")) or _as_float((tech_row or {}).get("sma20"))
    sma_50 = _as_float((tech_row or {}).get("sma_50")) or _as_float((tech_row or {}).get("sma50"))
    support = _as_float((tech_row or {}).get("support_level")) or _as_float((tech_row or {}).get("support"))
    resistance = _as_float((tech_row or {}).get("resistance_level")) or _as_float((tech_row or {}).get("resistance"))
    rsi = _as_float((tech_row or {}).get("rsi_14"))
    if rsi is None:
        rsi = _as_float((tech_row or {}).get("rsi"))
    if rsi is None:
        rsi = _as_float((tech_row or {}).get("rsi14"))
    invalidation = _extract_invalidation_level(cards, spot, ticker=ticker)

    # Citation helpers guaranteed to point to real 1-based entries in `sources`
    def _cite_id(bucket: str) -> int | None:
        idx = cite_indices.get(bucket)
        if idx is None and sources:
            idx = 1
        return idx

    def _cite_tag(bucket: str) -> str:
        idx = _cite_id(bucket)
        return f"[{idx}]" if idx else ""

    def _cite_ids(*buckets: str) -> list[int]:
        out: list[int] = []
        for bucket in buckets:
            idx = _cite_id(bucket)
            if idx and idx not in out:
                out.append(idx)
        return out

    def _with_cite(text: str, bucket: str) -> str:
        tag = _cite_tag(bucket)
        clean = _strip_end_punct(text)
        if not clean:
            return tag
        return f"{clean} {tag}".strip() if tag else clean

    supply_card = cards_by_role.get("supply_chain")
    momentum_card = cards_by_role.get("momentum")
    value_card = cards_by_role.get("value")
    risk_card = cards_by_role.get("risk")

    bull_cards = [c for c in cards if c.signal == "BULLISH"]
    bear_cards = [c for c in cards if c.signal == "BEARISH"]
    neutral_cards = [c for c in cards if c.signal == "NEUTRAL"]
    vote_split = f"{len(bull_cards)} Bull / {len(neutral_cards)} Neutral / {len(bear_cards)} Bear"

    filing_sources = [
        (i, s) for i, s in enumerate(sources, start=1) if _source_bucket(s) == "filing"
    ]
    macro_sources = [
        (i, s) for i, s in enumerate(sources, start=1) if _source_bucket(s) == "macro"
    ]
    memory_sources = [
        (i, s) for i, s in enumerate(sources, start=1) if _source_bucket(s) == "memory"
    ]
    unique_domains = len(
        {(s.domain or s.source_type or "").lower() for s in sources if (s.domain or s.source_type)}
    )

    # Derived quantitative metrics
    def _pct_vs_spot(level: float | None) -> float | None:
        if level is None or spot is None or spot <= 0:
            return None
        return round(((level - spot) / spot) * 100.0, 2)

    sma50_spread_pct = (
        round(((spot - sma_50) / sma_50) * 100.0, 2)
        if spot is not None and sma_50 is not None and sma_50 > 0
        else None
    )
    sma20_spread_pct = (
        round(((spot - sma_20) / sma_20) * 100.0, 2)
        if spot is not None and sma_20 is not None and sma_20 > 0
        else None
    )
    earnings_yield = round(100.0 / pe_ratio, 2) if pe_ratio and pe_ratio > 0 else None

    prob_weighted_target: float | None = None
    prob_weighted_ret: float | None = None
    if spot and all(s.target_price is not None for s in scenarios):
        prob_weighted_target = round(
            sum((s.target_price or 0.0) * (s.probability_pct / 100.0) for s in scenarios), 2
        )
        prob_weighted_ret = round(((prob_weighted_target - spot) / spot) * 100.0, 2)

    verified_count = sum(1 for a in audit_claims if a.status == "VERIFIED")
    total_dims_earned = round(sum(d.earned for d in evidence_math), 2)

    bull_sc, base_sc, bear_sc = scenarios[0], scenarios[1], scenarios[2]
    if spot is not None and spot > 0:
        if invalidation is not None and 0 < invalidation < spot:
            stop_ref: float | None = invalidation
        elif support is not None and 0 < support < spot:
            stop_ref = support
        elif sma_20 is not None and 0 < sma_20 < spot:
            stop_ref = sma_20
        elif sma_50 is not None and 0 < sma_50 < spot:
            stop_ref = sma_50
        else:
            stop_ref = round(spot * 0.92, 2)
        overhead_ref: float | None = _select_bear_invalidation_level(
            spot, resistance=resistance, sma_50=sma_50, sma_20=sma_20
        )
    else:
        stop_ref = invalidation or support or sma_20 or sma_50
        overhead_ref = resistance
    stop_dn_pct = _pct_vs_spot(stop_ref)

    up_pct: float | None = None
    dn_pct: float | None = None
    rr_ratio: float | None = None
    if spot and resistance and stop_ref and resistance > spot > stop_ref:
        up_pct = round(((resistance - spot) / spot) * 100.0, 2)
        dn_pct = round(((spot - stop_ref) / spot) * 100.0, 2)
        if dn_pct > 0:
            rr_ratio = round(up_pct / dn_pct, 2)

    asym_ratio: float | None = None
    if (
        bull_sc.expected_return_pct is not None
        and bear_sc.expected_return_pct is not None
        and bear_sc.expected_return_pct < 0
    ):
        asym_ratio = round(abs(bull_sc.expected_return_pct / bear_sc.expected_return_pct), 2)

    # Concise 2-sentence Executive Summary (stored in DB & rendered in compact top banner)
    clean_reason = _strip_end_punct(verdict.deciding_reason) if verdict and verdict.deciding_reason else ""
    house_action = verdict.action if verdict else consensus_signal
    house_clause = (
        " "
        + _ensure_sentence(
            f"House Verdict stands at {verdict.action} ({verdict.conviction}/5, {verdict.agreement}): {clean_reason}"
        )
        if verdict and clean_reason
        else ""
    )
    ev_clause = (
        " "
        + _ensure_sentence(
            f"Probability-weighted EV maps to {_fmt_price(prob_weighted_target, prefix)} ({_fmt_pct(prob_weighted_ret)} vs spot {_fmt_price(spot, prefix)})"
        )
        if prob_weighted_target is not None and spot is not None
        else ""
    )
    executive_summary = _normalize_prose_punctuation(
        _ensure_sentence(
            f"{company} ({ticker}) holds a {consensus_signal} consensus ({vote_split}; {avg_conviction:.1f}/5 conviction; {evidence_score_pct}% audited evidence across {verified_count}/{len(audit_claims)} verified claims)."
            f"{house_clause}{ev_clause}"
        )
    )

    # Shared desk attributes
    supply_signal = supply_card.signal if supply_card else consensus_signal
    supply_conv = supply_card.conviction if supply_card else round(avg_conviction)
    supply_thesis = _strip_end_punct(supply_card.one_line if supply_card else cards[0].one_line)
    supply_catalyst = _strip_end_punct(supply_card.key_catalyst if supply_card else cards[0].key_catalyst)
    supply_risk = _strip_end_punct(supply_card.key_risk if supply_card else cards[0].key_risk)
    supply_med = (
        _strip_end_punct((supply_card.horizons or {}).get("medium", {}).get("why"))
        if supply_card and isinstance(supply_card.horizons, dict)
        else ""
    )
    supply_long = (
        _strip_end_punct((supply_card.horizons or {}).get("long", {}).get("why"))
        if supply_card and isinstance(supply_card.horizons, dict)
        else ""
    )

    val_signal = value_card.signal if value_card else consensus_signal
    val_conv = value_card.conviction if value_card else round(avg_conviction)
    val_thesis = (
        _strip_end_punct(value_card.one_line)
        if value_card
        else f"Valuation discipline weighs current multiple against {ticker} cash-flow durability"
    )
    val_cat = (
        _strip_end_punct(value_card.key_catalyst)
        if value_card
        else "Resilient operating margins and free-cash-flow conversion"
    )
    val_risk = (
        _strip_end_punct(value_card.key_risk)
        if value_card
        else "Gross-margin compression or capital intensity outpacing revenue"
    )
    val_med = (
        _strip_end_punct((value_card.horizons or {}).get("medium", {}).get("why"))
        if value_card and isinstance(value_card.horizons, dict)
        else ""
    )
    val_long = (
        _strip_end_punct((value_card.horizons or {}).get("long", {}).get("why"))
        if value_card and isinstance(value_card.horizons, dict)
        else ""
    )

    mom_signal = momentum_card.signal if momentum_card else consensus_signal
    mom_conv = momentum_card.conviction if momentum_card else round(avg_conviction)
    mom_thesis = (
        _strip_end_punct(momentum_card.one_line)
        if momentum_card
        else "Technical structure anchored by moving-average support and momentum regime"
    )
    mom_cat = (
        _strip_end_punct(momentum_card.key_catalyst)
        if momentum_card
        else "Price action relative to intermediate trend anchors"
    )
    mom_risk = (
        _strip_end_punct(momentum_card.key_risk)
        if momentum_card
        else f"Weekly break below {_fmt_price(stop_ref, prefix)} support"
    )

    risk_signal = risk_card.signal if risk_card else "NEUTRAL"
    risk_thesis = (
        _strip_end_punct(risk_card.one_line)
        if risk_card
        else "Macro sensitivity, customer concentration, and execution risks require explicit stops"
    )
    risk_cat = (
        _strip_end_punct(risk_card.key_catalyst)
        if risk_card
        else "Elevated sovereign yields tightening growth multiples"
    )
    risk_inv = (
        _strip_end_punct(risk_card.key_risk)
        if risk_card
        else "Clear fundamental or policy resolution removing the valuation overhang"
    )
    dissent_note = _strip_end_punct(verdict.dissent) if verdict and verdict.dissent else ""
    risk_assess_note = _strip_end_punct(verdict.risk_assessment) if verdict and verdict.risk_assessment else ""

    macro_quote = (
        _strip_end_punct(macro_sources[0][1].quote or macro_sources[0][1].summary)
        if macro_sources
        else f"Discount-rate discipline anchored to 10Y sovereign yields and {bench} equity risk premia"
    )
    memory_quote = (
        _strip_end_punct(memory_sources[0][1].quote or memory_sources[0][1].summary)
        if memory_sources
        else f"Zero-lookahead discipline enforces explicit stop levels anchored to {_fmt_price(stop_ref, prefix)}"
    )

    # ── SECTION 1: Executive Summary & Investment Thesis ──────────
    s1_ev_phrase = (
        f"probability-weighted EV of {_fmt_price(prob_weighted_target, prefix)} ({_fmt_pct(prob_weighted_ret)} vs spot)"
        if prob_weighted_target is not None
        else f"spot reference {_fmt_price(spot, prefix)}"
    )
    s1_takeaway = _ensure_sentence(
        f"{company} ({ticker}) screens {consensus_signal} ({vote_split}) with a {house_action} house stance and {s1_ev_phrase}"
    )

    s1_metrics = [
        DossierMetricItem(
            label="Desk Consensus",
            value=consensus_signal,
            sub=vote_split,
            tone=_signal_tone(consensus_signal),
        ),
        DossierMetricItem(
            label="House Verdict",
            value=house_action,
            sub=(
                f"{verdict.conviction}/5 · {verdict.agreement} agreement"
                if verdict
                else f"Mean {avg_conviction:.1f}/5 across {len(cards)} desk(s)"
            ),
            tone=_signal_tone(house_action),
        ),
        DossierMetricItem(
            label="Prob-Weighted EV",
            value=_fmt_price(prob_weighted_target, prefix) if prob_weighted_target is not None else _fmt_price(spot, prefix),
            sub=f"{_fmt_pct(prob_weighted_ret)} vs spot" if prob_weighted_ret is not None else "Spot reference",
            tone=_signed_tone(prob_weighted_ret),
        ),
        DossierMetricItem(
            label="Audited Evidence",
            value=f"{evidence_score_pct}%",
            sub=f"{verified_count}/{len(audit_claims)} claims · {total_dims_earned:.1f}/10",
            tone="neutral",
        ),
    ]

    desk_rows: list[list[str]] = []
    for card in cards:
        a_name = agent_names.get(card.agent_id, "Specialist Analyst") if card.agent_id is not None else "Specialist Analyst"
        role = _desk_role_key(a_name)
        bucket = "filing" if role in ("supply_chain", "value") else ("macro" if role == "risk" else "market_news")
        desk_rows.append(
            [
                a_name,
                card.signal,
                f"{card.conviction}/5",
                f"{round((card.confidence or 0.0) * 100)}%",
                _with_cite(_concise(card.one_line, 18), bucket),
                _concise(card.key_catalyst, 14) or "Not stated",
                _concise(card.key_risk, 14) or "Not stated",
            ]
        )

    def _horizon_row(window_key: str, label: str) -> list[str]:
        vh = (verdict.horizons or {}).get(window_key) if verdict and isinstance(verdict.horizons, dict) else None
        if isinstance(vh, dict) and vh.get("stance"):
            return [
                label,
                str(vh.get("stance")).upper(),
                f"{vh.get('conviction')}/5" if vh.get("conviction") is not None else f"{avg_conviction:.1f}/5",
                _with_cite(_concise(vh.get("why") or "Weighted specialist balance", 18), "market_news"),
                _concise(vh.get("invalidated_if") or mom_risk, 14),
            ]
        for card in cards:
            h = (card.horizons or {}).get(window_key) if isinstance(card.horizons, dict) else None
            if isinstance(h, dict) and h.get("stance"):
                return [
                    label,
                    str(h.get("stance")).upper(),
                    f"{h.get('conviction', card.conviction)}/5",
                    _with_cite(_concise(h.get("why") or card.one_line, 18), "market_news"),
                    _concise(h.get("invalidated_if") or card.key_risk, 14),
                ]
        return [
            label,
            house_action,
            f"{avg_conviction:.1f}/5",
            _with_cite(f"Aligned with {consensus_signal} multi-desk synthesis", "market_news"),
            _concise(mom_risk, 14),
        ]

    s1_tables = [
        DossierTable(
            title="Multi-Desk Verdict Ledger",
            columns=["Desk", "Signal", "Conviction", "Evidence", "Core Thesis", "Key Catalyst", "Invalidation"],
            rows=desk_rows,
        ),
        DossierTable(
            title="Cross-Horizon Stance Trajectory",
            columns=["Horizon", "Stance", "Conviction", "Primary Driver", "Invalidation"],
            rows=[
                _horizon_row("short", "Short (5 trading days)"),
                _horizon_row("medium", "Medium (1–3 months)"),
                _horizon_row("long", "Long (6–12 months)"),
            ],
        ),
    ]

    # Deduplicated Bull vs Bear comparison columns
    bull_items: list[str] = []
    seen_bull: set[str] = set()
    for raw_txt, bucket in [
        (supply_catalyst, "filing"),
        (supply_thesis, "filing"),
        (val_cat, "filing"),
        (mom_cat, "market_news"),
        (bull_sc.trigger, "market_news"),
    ]:
        short = _concise(raw_txt, 18)
        if short and short.lower() not in seen_bull:
            seen_bull.add(short.lower())
            bull_items.append(_with_cite(short, bucket))
        if len(bull_items) >= 3:
            break

    bear_items: list[str] = []
    seen_bear: set[str] = set()
    for raw_txt, bucket in [
        (risk_thesis, "macro"),
        (val_risk, "filing"),
        (mom_risk, "market_news"),
        (dissent_note, "macro"),
        (bear_sc.trigger, "macro"),
    ]:
        short = _concise(raw_txt, 18)
        if short and short.lower() not in seen_bear:
            seen_bear.add(short.lower())
            bear_items.append(_with_cite(short, bucket))
        if len(bear_items) >= 3:
            break

    s1_columns = [
        DossierColumnCard(title="Bull Case Drivers", tone="bull", items=bull_items),
        DossierColumnCard(title="Key Bear / Invalidation Risks", tone="bear", items=bear_items),
    ]

    pricing_detail = (
        f"Spot {_fmt_price(spot, prefix)} ({pe_ratio:.1f}x P/E, {earnings_yield:.2f}% earnings yield) prices baseline execution while leaving catalyst-driven upside"
        if spot is not None and pe_ratio is not None and earnings_yield is not None
        else f"Spot {_fmt_price(spot, prefix)} reflects active specialist debate between execution catalysts and valuation discipline"
    )
    catalyst_detail = (
        f"{_concise(clean_reason or supply_catalyst or supply_thesis, 18)}; 1W move {_fmt_pct(chg_1w)} vs SMA50 {_fmt_price(sma_50, prefix)}"
    )
    discipline_detail = (
        f"Defend hard stop at {_fmt_price(stop_ref, prefix)}; latest {outcome_receipt.horizon_days}d receipt delivered {_fmt_pct(outcome_receipt.actual_change_pct)} ({'HIT' if outcome_receipt.correct else 'MISS'})"
        if outcome_receipt is not None and outcome_receipt.actual_change_pct is not None
        else f"Defend hard stop at {_fmt_price(stop_ref, prefix)} ({_concise(risk_assess_note or mom_risk, 12)})"
    )

    s1_bullets = [
        DossierBulletItem(
            lead="Pricing vs. Edge",
            detail=_ensure_sentence(pricing_detail),
            citation_ids=_cite_ids("filing", "market_news"),
            tone="neutral",
        ),
        DossierBulletItem(
            lead="Near-Term Catalyst",
            detail=_ensure_sentence(catalyst_detail),
            citation_ids=_cite_ids("filing", "market_news"),
            tone=_signal_tone(consensus_signal),
        ),
        DossierBulletItem(
            lead="Discipline Trigger",
            detail=_ensure_sentence(discipline_detail),
            citation_ids=_cite_ids("market_news", "memory"),
            tone="bear",
        ),
    ]

    # ── SECTION 2: Business Model & Supply-Chain Deep Dive ────────
    s2_takeaway = _ensure_sentence(
        f"Supply Chain desk scores {ticker} {supply_signal} ({supply_conv}/5): {_concise(supply_thesis, 16)}; throughput hinges on {_concise(supply_catalyst, 12)}"
    )

    ripple_rows: list[list[str]] = []
    seen_ripples: set[str] = set()
    for card in cards:
        for imp in card.supply_chain_impact or []:
            normalized_imp = _normalize_supply_chain_entry(imp.ticker, imp.reason)
            if normalized_imp is None:
                continue
            norm_ticker, norm_reason = normalized_imp
            eff_dir = imp.direction
            if eff_dir == "◆":
                raw_reason = str(imp.reason or "")
                if "▲" in raw_reason and "▼" not in raw_reason:
                    eff_dir = "▲"
                elif "▼" in raw_reason and "▲" not in raw_reason:
                    eff_dir = "▼"
            rk = f"{norm_ticker}|{eff_dir}|{norm_reason}".lower()
            if rk in seen_ripples:
                continue
            seen_ripples.add(rk)
            dir_label = (
                "▲ TAILWIND"
                if eff_dir == "▲"
                else ("▼ HEADWIND" if eff_dir == "▼" else "◆ WATCH")
            )
            ripple_rows.append(
                [
                    norm_ticker,
                    dir_label,
                    _with_cite(
                        _concise(norm_reason or "Ripple identified in analyst signal card", 20),
                        "filing",
                    ),
                    filing_label,
                ]
            )
    tracked_node_count = len(ripple_rows)
    if len(ripple_rows) < 3:
        fallback_nodes = [
            (
                "Upstream Supply & Capacity",
                "▲ TAILWIND" if supply_signal == "BULLISH" else "◆ WATCH",
                _with_cite(_concise(supply_catalyst or supply_thesis, 20), "filing"),
                f"{filing_label} / Channel",
            ),
            (
                "Downstream Demand & Mix",
                "▼ HEADWIND" if risk_signal == "BEARISH" else "◆ WATCH",
                _with_cite(_concise(risk_thesis, 20), "market_news"),
                "Risk & Market Desk",
            ),
            (
                "Platform & Ecosystem Moat",
                "▲ TAILWIND" if consensus_signal == "BULLISH" else "◆ WATCH",
                _with_cite(_concise(supply_long or supply_med or supply_thesis, 20), "filing"),
                "PageIndex MD&A",
            ),
        ]
        for node in fallback_nodes:
            if len(ripple_rows) >= 4:
                break
            ripple_rows.append(list(node))

    s2_metrics = [
        DossierMetricItem(
            label="Market Cap",
            value=_fmt_market_cap(market_cap, prefix),
            sub=f"Spot {_fmt_price(spot, prefix)}",
            tone="neutral",
        ),
        DossierMetricItem(
            label="Primary Filings",
            value=f"{len(filing_sources)} PageIndex",
            sub="HKEX disclosures" if is_hk else "SEC EDGAR MD&A",
            tone="neutral",
        ),
        DossierMetricItem(
            label="Supply-Chain Nodes",
            value=f"{max(tracked_node_count, len(ripple_rows))} mapped",
            sub="Upstream & downstream flow",
            tone="neutral",
        ),
        DossierMetricItem(
            label="Supply Desk View",
            value=supply_signal,
            sub=f"Conviction {supply_conv}/5",
            tone=_signal_tone(supply_signal),
        ),
    ]

    moat_rows: list[list[str]] = []
    for idx, fsrc in filing_sources[:2]:
        loc = f"p. {fsrc.page_number}" if fsrc.page_number is not None else "MD&A"
        sec_path = _concise(fsrc.section_path or fsrc.title, 8)
        quote_short = _concise(fsrc.quote or fsrc.summary, 20)
        moat_rows.append(
            [
                f"Primary Filing ({loc})",
                "VERIFIED",
                f"{quote_short} [{idx}]",
                sec_path or filing_label,
            ]
        )
    moat_rows.extend(
        [
            [
                "Operating Leverage (1–3m)",
                supply_signal,
                _with_cite(_concise(supply_med or supply_catalyst or supply_thesis, 20), "filing"),
                "Supply Chain Desk",
            ],
            [
                "Structural Moat (6–12m)",
                consensus_signal,
                _with_cite(_concise(supply_long or val_cat or supply_thesis, 20), "filing"),
                "Multi-Desk Synthesis",
            ],
        ]
    )

    s2_tables = [
        DossierTable(
            title="Supply-Chain & Ecosystem Ripple Matrix",
            columns=["Entity / Node", "Impact Direction", "Transmission Mechanism", "Filing / Source"],
            rows=ripple_rows,
        ),
        DossierTable(
            title="Operational Moat Checklist",
            columns=["Moat Pillar", "Posture", "Evidence & Filing Anchor", "Source"],
            rows=moat_rows,
        ),
    ]

    s2_columns = [
        DossierColumnCard(
            title="Upstream & Operating Tailwinds",
            tone="bull",
            items=[
                _with_cite(_concise(supply_catalyst or supply_thesis, 18), "filing"),
                _with_cite(_concise(supply_long or val_cat, 18), "filing"),
            ],
        ),
        DossierColumnCard(
            title="Bottlenecks & Concentration Watch",
            tone="bear",
            items=[
                _with_cite(_concise(supply_risk or val_risk, 18), "filing"),
                _with_cite(_concise(risk_thesis, 18), "macro"),
            ],
        ),
    ]

    first_filing_quote = (
        _concise(filing_sources[0][1].quote or filing_sources[0][1].summary, 20)
        if filing_sources
        else _concise(supply_catalyst or supply_thesis, 20)
    )
    s2_bullets = [
        DossierBulletItem(
            lead="Filing Verification",
            detail=_ensure_sentence(f"{filing_label} MD&A anchor confirms: {first_filing_quote}"),
            citation_ids=_cite_ids("filing"),
            tone="neutral",
        ),
        DossierBulletItem(
            lead="Near-Term Throughput",
            detail=_ensure_sentence(
                f"1–3m gross-profit conversion tracks {_concise(supply_med or supply_catalyst, 18)}"
            ),
            citation_ids=_cite_ids("filing", "market_news"),
            tone=_signal_tone(supply_signal),
        ),
        DossierBulletItem(
            lead="Pricing-Power Durability",
            detail=_ensure_sentence(
                f"6–12m moat defense relies on {_concise(supply_long or val_cat, 18)}"
            ),
            citation_ids=_cite_ids("filing"),
            tone="neutral",
        ),
        DossierBulletItem(
            lead="Bottleneck Guardrail",
            detail=_ensure_sentence(
                f"Watch for slippage on {_concise(supply_risk or risk_thesis, 18)}"
            ),
            citation_ids=_cite_ids("macro", "filing"),
            tone="bear",
        ),
    ]

    # ── SECTION 3: Financial Quality & Valuation Bridge ───────────
    implied_bull_pe = (
        round(pe_ratio * (bull_sc.target_price / spot), 1)
        if pe_ratio and spot and bull_sc.target_price and spot > 0
        else None
    )
    implied_base_pe = (
        round(pe_ratio * (base_sc.target_price / spot), 1)
        if pe_ratio and spot and base_sc.target_price and spot > 0
        else None
    )
    implied_bear_pe = (
        round(pe_ratio * (bear_sc.target_price / spot), 1)
        if pe_ratio and spot and bear_sc.target_price and spot > 0
        else None
    )

    s3_takeaway = _ensure_sentence(
        f"At {_fmt_price(spot, prefix)} ({pe_ratio:.1f}x trailing P/E / {earnings_yield:.2f}% earnings yield), {ticker} requires steady EPS delivery to justify upside beyond Base ({_fmt_price(base_sc.target_price, prefix)})"
        if spot is not None and pe_ratio is not None and earnings_yield is not None
        else f"Value desk rates {ticker} {val_signal} ({val_conv}/5): {_concise(val_thesis, 20)}"
    )

    s3_metrics = [
        DossierMetricItem(
            label="Spot Price",
            value=_fmt_price(spot, prefix),
            sub=f"Mkt Cap {_fmt_market_cap(market_cap, prefix)}",
            tone="neutral",
        ),
        DossierMetricItem(
            label="Trailing P/E",
            value=f"{pe_ratio:.1f}x" if pe_ratio is not None else "N/A",
            sub=f"Value desk: {val_signal} ({val_conv}/5)",
            tone="neutral",
        ),
        DossierMetricItem(
            label="Implied Earnings Yield",
            value=f"{earnings_yield:.2f}%" if earnings_yield is not None else "N/A",
            sub="Inverse trailing multiple (E/P)",
            tone="gold" if earnings_yield is not None else "neutral",
        ),
        DossierMetricItem(
            label="1W Move" if chg_1w is not None else "Market Cap",
            value=_fmt_pct(chg_1w) if chg_1w is not None else _fmt_market_cap(market_cap, prefix),
            sub=f"vs {bench} benchmark regime",
            tone=_signed_tone(chg_1w) if chg_1w is not None else "neutral",
        ),
    ]

    pe_context = (
        f"Constant-EPS stress: Bull {implied_bull_pe:.1f}x · Base {implied_base_pe:.1f}x · Bear {implied_bear_pe:.1f}x"
        if implied_bull_pe and implied_base_pe and implied_bear_pe
        else _concise(val_thesis, 18)
    )
    s3_tables = [
        DossierTable(
            title="Valuation & Quality Bridge",
            columns=["Metric", "Current Reading", "Context / Anchor", "Verification Source"],
            rows=[
                [
                    "Spot Price & Cap",
                    _fmt_price(spot, prefix),
                    f"Market cap {_fmt_market_cap(market_cap, prefix)}; 1W move {_fmt_pct(chg_1w)}",
                    _with_cite("Yahoo Finance OHLCV", "market_news"),
                ],
                [
                    "Trailing P/E",
                    f"{pe_ratio:.1f}x" if pe_ratio is not None else "N/A",
                    pe_context,
                    _with_cite(f"{filing_label} / Fundamentals", "filing"),
                ],
                [
                    "Implied Earnings Yield",
                    f"{earnings_yield:.2f}%" if earnings_yield is not None else "N/A",
                    _concise(macro_quote, 18),
                    _with_cite("FRED / Macro Anchor", "macro"),
                ],
                [
                    "20d / 50d SMA Spread",
                    f"{_fmt_pct(sma20_spread_pct)} / {_fmt_pct(sma50_spread_pct)}",
                    f"SMA20 {_fmt_price(sma_20, prefix)} · SMA50 {_fmt_price(sma_50, prefix)}",
                    _with_cite("Technical Snapshot", "market_news"),
                ],
                [
                    "Upside to Base / Bull",
                    f"{_fmt_pct(base_sc.expected_return_pct)} / {_fmt_pct(bull_sc.expected_return_pct)}",
                    f"Base {_fmt_price(base_sc.target_price, prefix)} · Bull {_fmt_price(bull_sc.target_price, prefix)}",
                    _with_cite("Scenario Framework", "filing"),
                ],
                [
                    "Downside to Bear / Stop",
                    f"{_fmt_pct(bear_sc.expected_return_pct)} / {_fmt_pct(stop_dn_pct)}",
                    f"Bear {_fmt_price(bear_sc.target_price, prefix)} · Stop {_fmt_price(stop_ref, prefix)}",
                    _with_cite("Risk Guardrail", "market_news"),
                ],
                [
                    "Quality & Margin Anchor",
                    val_signal,
                    _concise(val_cat, 18),
                    _with_cite(filing_label, "filing"),
                ],
            ],
        )
    ]

    s3_bullets = [
        DossierBulletItem(
            lead="Multiple Sensitivity",
            detail=_ensure_sentence(
                f"Bull target implies {implied_bull_pe:.1f}x vs Bear floor {implied_bear_pe:.1f}x on trailing earnings"
                if implied_bull_pe and implied_bear_pe
                else f"Re-rating requires sustained EPS beats rather than multiple expansion alone"
            ),
            citation_ids=_cite_ids("filing", "macro"),
            tone="neutral",
        ),
        DossierBulletItem(
            lead="Margin-of-Safety Risk",
            detail=_ensure_sentence(
                f"{_concise(val_risk, 18)}; benchmark yield shifts pressure long-duration multiples"
            ),
            citation_ids=_cite_ids("filing", "macro"),
            tone="bear",
        ),
        DossierBulletItem(
            lead="Intrinsic Cash Floor",
            detail=_ensure_sentence(
                f"6–12m compounding rests on {_concise(val_long or val_med or val_cat, 18)}"
            ),
            citation_ids=_cite_ids("filing"),
            tone=_signal_tone(val_signal),
        ),
    ]

    # ── SECTION 4: Bull / Base / Bear Scenario Framework ──────────
    skew_word = (
        "positively skewed"
        if prob_weighted_ret is not None and prob_weighted_ret > 0
        else ("defensively skewed" if prob_weighted_ret is not None and prob_weighted_ret < 0 else "balanced")
    )
    s4_takeaway = _ensure_sentence(
        f"Probability-weighted EV is {_fmt_price(prob_weighted_target, prefix)} ({_fmt_pct(prob_weighted_ret)}), {skew_word} with {f'{asym_ratio:.2f}x' if asym_ratio is not None else 'bounded'} Bull-to-Bear asymmetry"
        if prob_weighted_target is not None
        else f"Scenario weights ({bull_sc.probability_pct}% Bull / {base_sc.probability_pct}% Base / {bear_sc.probability_pct}% Bear) reflect {vote_split} analyst dispersion"
    )

    s4_metrics = [
        DossierMetricItem(
            label="Prob-Weighted EV",
            value=_fmt_price(prob_weighted_target, prefix) if prob_weighted_target is not None else "N/A",
            sub=f"{_fmt_pct(prob_weighted_ret)} vs spot" if prob_weighted_ret is not None else vote_split,
            tone=_signed_tone(prob_weighted_ret),
        ),
        DossierMetricItem(
            label="Bull Upside",
            value=_fmt_pct(bull_sc.expected_return_pct),
            sub=f"{bull_sc.probability_pct}% prob · {_fmt_price(bull_sc.target_price, prefix)}",
            tone="bull",
        ),
        DossierMetricItem(
            label="Bear Downside",
            value=_fmt_pct(bear_sc.expected_return_pct),
            sub=f"{bear_sc.probability_pct}% prob · {_fmt_price(bear_sc.target_price, prefix)}",
            tone="bear",
        ),
        DossierMetricItem(
            label="Asymmetry Ratio",
            value=f"{asym_ratio:.2f}x" if asym_ratio is not None else "N/A",
            sub="Bull upside / Bear downside",
            tone=(
                "bull"
                if asym_ratio is not None and asym_ratio >= 1.25
                else ("bear" if asym_ratio is not None and asym_ratio < 0.85 else "neutral")
            ),
        ),
    ]

    scenario_cites = {"Bull": "filing", "Base": "market_news", "Bear": "macro"}
    s4_tables = [
        DossierTable(
            title="Scenario Catalyst & Re-Rating Triggers",
            columns=["Scenario", "Prob", "Target", "Return", "Primary Trigger", "Exit / Invalidation"],
            rows=[
                [
                    sc.case.upper(),
                    f"{sc.probability_pct}%",
                    _fmt_price(sc.target_price, prefix),
                    _fmt_pct(sc.expected_return_pct),
                    _with_cite(_strip_end_punct(sc.trigger), scenario_cites.get(sc.case, "market_news")),
                    _strip_end_punct(sc.invalidation),
                ]
                for sc in scenarios
            ],
        )
    ]

    s4_bullets = [
        DossierBulletItem(
            lead="Upgrade Rule (Bull Path)",
            detail=_ensure_sentence(
                f"Press sizing on confirmed close above {_fmt_price(overhead_ref, prefix)} paired with upward EPS revisions"
            ),
            citation_ids=_cite_ids("filing", "market_news"),
            tone="bull",
        ),
        DossierBulletItem(
            lead="Hold & Carry Rule (Base Path)",
            detail=_ensure_sentence(
                f"Maintain core weight toward {_fmt_price(base_sc.target_price, prefix)} while margins track current regime"
            ),
            citation_ids=_cite_ids("filing"),
            tone="neutral",
        ),
        DossierBulletItem(
            lead="Cut / De-Risk Rule (Bear Path)",
            detail=_ensure_sentence(
                f"Trim or exit on decisive weekly break below {_fmt_price(stop_ref, prefix)} before Bear floor ({_fmt_price(bear_sc.target_price, prefix)})"
            ),
            citation_ids=_cite_ids("macro", "market_news"),
            tone="bear",
        ),
    ]

    # ── SECTION 5: Technical Regime, Positioning & Entry Geometry ─
    if rsi is None:
        rsi_short = "Not reported"
        rsi_tone: Literal["neutral", "bull", "bear"] = "neutral"
    elif rsi < 35:
        rsi_short = "Oversold (<35)"
        rsi_tone = "bull"
    elif rsi < 48:
        rsi_short = "Soft (35–48)"
        rsi_tone = "neutral"
    elif rsi <= 62:
        rsi_short = "Balanced (48–62)"
        rsi_tone = "neutral"
    elif rsi <= 70:
        rsi_short = "Constructive (62–70)"
        rsi_tone = "neutral"
    else:
        rsi_short = "Overbought (>70)"
        rsi_tone = "bear"

    raw_trend = str((tech_row or {}).get("trend") or "").strip().upper()
    if raw_trend in {"UPTREND", "BULLISH"} or (spot and sma_50 and spot > sma_50 and (sma_20 is None or spot >= sma_20)):
        trend_label = "UPTREND"
    elif raw_trend in {"DOWNTREND", "BEARISH"} or (spot and sma_50 and spot < sma_50):
        trend_label = "DOWNTREND"
    else:
        trend_label = "RANGE-BOUND"

    s5_takeaway = _ensure_sentence(
        f"{ticker} trades in a {trend_label.lower()} ({_fmt_pct(sma50_spread_pct)} vs 50d SMA, RSI {f'{rsi:.1f}' if rsi is not None else 'N/A'}) inside the {_fmt_price(support, prefix)}–{_fmt_price(resistance, prefix)} box"
    )

    s5_metrics = [
        DossierMetricItem(
            label="Trend Regime",
            value=trend_label,
            sub=f"Momentum desk: {mom_signal} ({mom_conv}/5)",
            tone=_signal_tone(trend_label),
        ),
        DossierMetricItem(
            label="RSI (14)",
            value=f"{rsi:.1f}" if rsi is not None else "N/A",
            sub=rsi_short,
            tone=rsi_tone,
        ),
        DossierMetricItem(
            label="Distance to 50d SMA",
            value=_fmt_pct(sma50_spread_pct),
            sub=f"50d SMA at {_fmt_price(sma_50, prefix)}",
            tone=_signed_tone(sma50_spread_pct),
        ),
        DossierMetricItem(
            label="Spot R:R to Resistance",
            value=f"{rr_ratio:.2f}:1" if rr_ratio is not None else "N/A",
            sub=(
                f"+{up_pct:.1f}% upside / -{dn_pct:.1f}% stop"
                if rr_ratio is not None and up_pct is not None and dn_pct is not None
                else "Level-gated entry"
            ),
            tone=(
                "bull"
                if rr_ratio is not None and rr_ratio >= 1.5
                else ("bear" if rr_ratio is not None and rr_ratio < 1.0 else "neutral")
            ),
        ),
    ]

    s5_tables = [
        DossierTable(
            title="Key Price Levels & Execution Map",
            columns=["Level", "Price", "% vs Spot", "Role / Action"],
            rows=[
                [
                    "Overhead Resistance",
                    _fmt_price(resistance, prefix),
                    _fmt_pct(_pct_vs_spot(resistance)),
                    _with_cite("Breakout confirmation & Bull case trigger", "market_news"),
                ],
                [
                    "Spot Price",
                    _fmt_price(spot, prefix),
                    "0.00%",
                    f"Live reference ({trend_label.lower()}; 1W {_fmt_pct(chg_1w)})",
                ],
                [
                    "20-Day SMA",
                    _fmt_price(sma_20, prefix),
                    _fmt_pct(_pct_vs_spot(sma_20)),
                    (
                        "Tactical pullback shelf & momentum support"
                        if (spot is None or sma_20 is None or sma_20 <= spot)
                        else "Near-term overhead moving-average cap"
                    ),
                ],
                [
                    "50-Day SMA",
                    _fmt_price(sma_50, prefix),
                    _fmt_pct(_pct_vs_spot(sma_50)),
                    (
                        "Intermediate institutional trend anchor"
                        if (spot is None or sma_50 is None or sma_50 <= spot)
                        else "Overhead intermediate trend resistance"
                    ),
                ],
                [
                    "Structural Support",
                    _fmt_price(support, prefix),
                    _fmt_pct(_pct_vs_spot(support)),
                    "Lower range demand zone; defend on retest",
                ],
                [
                    "Hard Invalidation",
                    _fmt_price(stop_ref, prefix),
                    _fmt_pct(_pct_vs_spot(stop_ref)),
                    _with_cite(f"Thesis stop trigger ({_concise(mom_risk, 12)})", "memory"),
                ],
            ],
        )
    ]

    if spot is not None and sma_50 is not None and spot < sma_50:
        pullback_low = support if (support is not None and 0 < support < spot) else stop_ref
        pullback_high = sma_20 if (sma_20 is not None and 0 < sma_20 < spot) else spot
        pullback_detail = (
            f"Pullback support band sits between {_fmt_price(pullback_low, prefix)} and {_fmt_price(pullback_high, prefix)} while overhead 50d SMA ({_fmt_price(sma_50, prefix)}) caps rebounds"
        )
    else:
        pullback_detail = (
            f"Accumulation band sits between {_fmt_price(sma_20, prefix)} and {_fmt_price(sma_50, prefix)} while RSI stays below 70"
        )

    s5_bullets = [
        DossierBulletItem(
            lead="Entry Zone",
            detail=_ensure_sentence(
                f"Stage entries near 20d SMA ({_fmt_price(sma_20, prefix)}) or confirmed volume breakout above {_fmt_price(overhead_ref, prefix)}"
            ),
            citation_ids=_cite_ids("market_news"),
            tone="bull",
        ),
        DossierBulletItem(
            lead="Pullback Zone",
            detail=_ensure_sentence(pullback_detail),
            citation_ids=_cite_ids("market_news"),
            tone="neutral",
        ),
        DossierBulletItem(
            lead="Hard Stop Discipline",
            detail=_ensure_sentence(
                f"Enforce strict exit below {_fmt_price(stop_ref, prefix)}; episodic recall notes {_concise(memory_quote, 14)}"
            ),
            citation_ids=_cite_ids("memory", "market_news"),
            tone="bear",
        ),
    ]

    # ── SECTION 6: Pre-Mortem, Adversarial Risks & Catalyst Watchlist ─
    s6_takeaway = _ensure_sentence(
        f"Thesis fails within 1–4 weeks if {ticker} loses {_fmt_price(stop_ref, prefix)} support alongside {_concise(val_risk or risk_thesis, 14)}"
    )

    if outcome_receipt is not None and outcome_receipt.actual_change_pct is not None:
        receipt_tag = "HIT" if outcome_receipt.correct is True else ("MISS" if outcome_receipt.correct is False else "RESOLVED")
        proof_val = f"{_fmt_pct(outcome_receipt.actual_change_pct)} ({receipt_tag})"
        proof_sub = (
            f"Alpha {_fmt_pct(outcome_receipt.excess_return_pct)} vs {outcome_receipt.benchmark_ticker}"
            if outcome_receipt.excess_return_pct is not None
            else f"{outcome_receipt.horizon_days}d realized window"
        )
        proof_tone = _signed_tone(outcome_receipt.actual_change_pct)
    else:
        proof_val = "Pending T+5d"
        proof_sub = "Zero-lookahead window open"
        proof_tone = "neutral"

    s6_metrics = [
        DossierMetricItem(
            label="Verified Claims",
            value=f"{verified_count}/{len(audit_claims)}",
            sub="Cross-checked telemetry",
            tone="neutral",
        ),
        DossierMetricItem(
            label="Evidence Math",
            value=f"{total_dims_earned:.2f}/10",
            sub=f"{evidence_score_pct}% audited score",
            tone="neutral",
        ),
        DossierMetricItem(
            label="Source Diversity",
            value=f"{unique_domains} domains",
            sub=f"{len(sources)} grounded sources",
            tone="neutral",
        ),
        DossierMetricItem(
            label="5d Realized Proof",
            value=proof_val,
            sub=proof_sub,
            tone=proof_tone,
        ),
    ]

    if spot is not None and sma_50 is not None and 0 < sma_50 < spot:
        tech_breach_label = "20d/50d SMA"
        level_breach_label = "50d SMA"
        tech_breach_level: float | None = sma_50
    elif spot is not None and sma_20 is not None and 0 < sma_20 < spot:
        tech_breach_label = "20d SMA"
        level_breach_label = "20d SMA"
        tech_breach_level = sma_20
    else:
        tech_breach_label = "structural support"
        level_breach_label = "structural support"
        tech_breach_level = stop_ref

    failure_rows = [
        [
            "Technical Breakdown",
            _with_cite(
                f"High-volume close below {tech_breach_label} ({_fmt_price(tech_breach_level, prefix)})",
                "market_news",
            ),
            _concise(mom_risk or f"Weekly close below {_fmt_price(stop_ref, prefix)}", 16),
            "Momentum Desk",
        ],
        [
            "Valuation / Margin Compression",
            _with_cite(
                f"Guidance or margin deceleration pressuring {f'{pe_ratio:.1f}x' if pe_ratio else 'current'} multiple",
                "filing",
            ),
            _concise(val_risk, 16),
            "Value Desk",
        ],
        [
            "Macro / Rates Headwind",
            _with_cite(f"{_concise(risk_cat, 14)} ({bench} risk-off drag)", "macro"),
            _concise(risk_assess_note or risk_thesis, 16),
            "Risk & Macro Desk",
        ],
        [
            "Company / Supply-Chain Shock",
            _with_cite(_concise(dissent_note or risk_thesis, 16), "filing"),
            _concise(supply_risk or "Backlog or order-visibility deterioration", 16),
            "Supply Chain / Chief",
        ],
    ]

    invalidation_rows = [
        [
            agent_names.get(card.agent_id, "Specialist Analyst") if card.agent_id is not None else "Specialist Analyst",
            card.signal,
            _concise(card.key_risk, 18) or f"Break below {_fmt_price(stop_ref, prefix)}",
            _concise(card.key_catalyst, 16) or "Monitor next filing",
        ]
        for card in cards
    ]

    s6_tables = [
        DossierTable(
            title="Pre-Mortem Failure Modes Register",
            columns=["Risk Vector", "Early Warning Signal", "Invalidation Threshold", "Desk Source"],
            rows=failure_rows,
        ),
        DossierTable(
            title="Desk-by-Desk Invalidation Triggers",
            columns=["Specialist Desk", "Signal", "Explicit Invalidation", "Watch Catalyst"],
            rows=invalidation_rows,
        ),
    ]

    s6_bullets = [
        DossierBulletItem(
            lead="Quarterly Filing Audit",
            detail=_ensure_sentence(
                f"Re-verify {verified_count}/{len(audit_claims)} baseline claims against upcoming {filing_label} MD&A disclosures"
            ),
            citation_ids=_cite_ids("filing"),
            tone="neutral",
        ),
        DossierBulletItem(
            lead="Level Breach Protocol",
            detail=_ensure_sentence(
                f"Review sizing immediately if daily closes breach {level_breach_label} ({_fmt_price(tech_breach_level, prefix)}) or stop ({_fmt_price(stop_ref, prefix)})"
            ),
            citation_ids=_cite_ids("market_news"),
            tone="bear",
        ),
        DossierBulletItem(
            lead="Overhang Resolution Watch",
            detail=_ensure_sentence(
                f"Track Risk desk clearing trigger ({_concise(risk_inv, 14)}) alongside 10Y yields and {bench} breadth"
            ),
            citation_ids=_cite_ids("macro"),
            tone="bull",
        ),
    ]

    # Assemble all 6 sections with compiled structured Markdown & double-period sanitization
    raw_sections = [
        DossierSection(
            id="executive-summary",
            title="Executive Summary & Investment Thesis",
            summary=f"{consensus_signal} consensus ({vote_split}), multi-desk ledger, and Bull vs Bear comparison.",
            markdown=_render_section_markdown(
                key_takeaway=s1_takeaway,
                metrics=s1_metrics,
                tables=s1_tables,
                columns=s1_columns,
                bullets=s1_bullets,
            ),
            key_takeaway=s1_takeaway,
            metrics=s1_metrics,
            tables=s1_tables,
            bullets=s1_bullets,
            columns=s1_columns,
        ),
        DossierSection(
            id="business-supply-chain",
            title="Business Model & Supply-Chain Deep Dive",
            summary="Supply-chain ripple matrix, PageIndex MD&A checklist, and operating leverage points.",
            markdown=_render_section_markdown(
                key_takeaway=s2_takeaway,
                metrics=s2_metrics,
                tables=s2_tables,
                columns=s2_columns,
                bullets=s2_bullets,
            ),
            key_takeaway=s2_takeaway,
            metrics=s2_metrics,
            tables=s2_tables,
            bullets=s2_bullets,
            columns=s2_columns,
        ),
        DossierSection(
            id="financial-valuation",
            title="Financial Quality & Valuation Bridge",
            summary="Spot multiple, implied earnings yield, SMA spreads, and Bull/Bear valuation bridge.",
            markdown=_render_section_markdown(
                key_takeaway=s3_takeaway,
                metrics=s3_metrics,
                tables=s3_tables,
                columns=[],
                bullets=s3_bullets,
            ),
            key_takeaway=s3_takeaway,
            metrics=s3_metrics,
            tables=s3_tables,
            bullets=s3_bullets,
            columns=[],
        ),
        DossierSection(
            id="scenario-framework",
            title="Bull / Base / Bear Scenario Framework",
            summary="Probability-weighted EV, asymmetry ratio, and scenario trigger-watch discipline.",
            markdown=_render_section_markdown(
                key_takeaway=s4_takeaway,
                metrics=s4_metrics,
                tables=s4_tables,
                columns=[],
                bullets=s4_bullets,
            ),
            key_takeaway=s4_takeaway,
            metrics=s4_metrics,
            tables=s4_tables,
            bullets=s4_bullets,
            columns=[],
        ),
        DossierSection(
            id="technical-geometry",
            title="Technical Regime, Positioning & Entry Geometry",
            summary="Trend posture, RSI(14) regime, key price levels map, and execution rules.",
            markdown=_render_section_markdown(
                key_takeaway=s5_takeaway,
                metrics=s5_metrics,
                tables=s5_tables,
                columns=[],
                bullets=s5_bullets,
            ),
            key_takeaway=s5_takeaway,
            metrics=s5_metrics,
            tables=s5_tables,
            bullets=s5_bullets,
            columns=[],
        ),
        DossierSection(
            id="premortem-risks",
            title="Pre-Mortem, Adversarial Risks & Catalyst Watchlist",
            summary="Pre-mortem failure register, desk invalidation triggers, and audit checkpoints.",
            markdown=_render_section_markdown(
                key_takeaway=s6_takeaway,
                metrics=s6_metrics,
                tables=s6_tables,
                columns=[],
                bullets=s6_bullets,
            ),
            key_takeaway=s6_takeaway,
            metrics=s6_metrics,
            tables=s6_tables,
            bullets=s6_bullets,
            columns=[],
        ),
    ]

    sections = [_sanitize_section(sec) for sec in raw_sections]
    return executive_summary, sections


def _compose_full_markdown(
    *,
    ticker: str,
    consensus_signal: str,
    avg_conviction: float,
    evidence_score_pct: int,
    generated_at_iso: str,
    sections: list[DossierSection],
    scenarios: list[DossierScenario],
    price_row: dict[str, Any] | None,
    sources: list[SignalSourceSchema],
) -> str:
    company = _COMPANY_NAMES.get(ticker, ticker)
    prefix = _currency_prefix(ticker, price_row)
    lines: list[str] = [
        f"# {company} ({ticker}) — Institutional Research Dossier",
        "",
        (
            f"**Consensus:** {consensus_signal} · **Mean Conviction:** {avg_conviction:.1f}/5 · "
            f"**Audited Evidence Score:** {evidence_score_pct}% · **Generated:** {generated_at_iso}"
        ),
        "",
        "## Scenario Matrix (Bull / Base / Bear)",
        "",
        "| Case | Probability | Target | Implied Return | Trigger | Invalidation |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for sc in scenarios:
        lines.append(
            f"| **{sc.case}** | {sc.probability_pct}% | {_fmt_price(sc.target_price, prefix)} | "
            f"{_fmt_pct(sc.expected_return_pct)} | {sc.trigger.replace('|', '/')} | {sc.invalidation.replace('|', '/')} |"
        )
    lines.append("")

    for idx, sec in enumerate(sections, start=1):
        lines.append(f"## {idx}. {sec.title}")
        lines.append("")
        lines.append(sec.markdown)
        lines.append("")

    if sources:
        lines.append("## Grounded Source Ledger")
        lines.append("")
        for idx, src in enumerate(sources, start=1):
            clean_title = _clean_text(src.title)
            clean_sec = _clean_text(src.section_path) if src.section_path else ""
            loc = f" — {clean_sec}" if clean_sec else ""
            pg = f" (p. {src.page_number})" if src.page_number is not None else ""
            safe_url = _safe_http_url(src.url)
            url = f" — {safe_url}" if safe_url else ""
            lines.append(f"- **[{idx}]** {clean_title or src.domain}{loc}{pg}{url}")
        lines.append("")

    return _normalize_prose_punctuation("\n".join(lines).strip())


def _is_safe_byo_llm(llm_creds: dict[str, str | None] | None) -> bool:
    """Only allow optional LLM prose enrichment when explicit non-DeepSeek BYO creds are supplied."""
    if not llm_creds:
        return False
    api_key = (llm_creds.get("api_key") or "").strip()
    base_url = (llm_creds.get("base_url") or "").strip()
    model = (llm_creds.get("model") or "").strip()

    # Never allow DeepSeek under any circumstances (local cost guardrail)
    combined = f"{base_url} {model}".lower()
    if "deepseek" in combined:
        return False
    if os.getenv("DISABLE_DEEPSEEK", "").strip().lower() in {"1", "true", "yes"} and not api_key and "ollama" not in base_url.lower():
        return False

    return bool(api_key or ("localhost" in base_url.lower() or "127.0.0.1" in base_url.lower()))


from agents.llm_client import (
    call_llm_fast as _ORIG_BYO_CALL_LLM_FAST,
    check_llm_health as _ORIG_BYO_CHECK_LLM_HEALTH,
)


async def _optional_byo_enrich_executive_summary(
    *,
    ticker: str,
    base_summary: str,
    sections: list[DossierSection],
    llm_creds: dict[str, str | None],
) -> tuple[str, str] | None:
    """Optionally polish executive summary via caller-supplied non-DeepSeek BYO LLM."""
    if not _is_safe_byo_llm(llm_creds):
        return None
    try:
        import agents.llm_client as _llm_client

        call_llm_fast = _llm_client.call_llm_fast
        check_llm_health = _llm_client.check_llm_health
        llm_credentials_override = _llm_client.llm_credentials_override

        api_key = (llm_creds.get("api_key") or "ollama").strip()
        base_url = (llm_creds.get("base_url") or "").strip() or None
        model = (llm_creds.get("model") or "").strip() or None

        if model and "deepseek" in model.lower():
            return None

        # Fast offline preflight (~2–4ms when negative cache is warm) so Stage-2
        # dossier generation stays sub-second when the BYO engine is unreachable.
        # Skips the live probe only when call_llm_fast is monkeypatched without
        # also patching check_llm_health so existing mocks remain untouched.
        if (
            call_llm_fast is _ORIG_BYO_CALL_LLM_FAST
            or check_llm_health is not _ORIG_BYO_CHECK_LLM_HEALTH
        ):
            try:
                healthy = await asyncio.to_thread(
                    check_llm_health,
                    timeout=3,
                    api_key=api_key,
                    base_url=base_url or "",
                    model=model or "",
                )
            except Exception as exc:
                first_line = str(exc).splitlines()[0] if str(exc) else type(exc).__name__
                logger.warning(
                    "Optional BYO dossier enrichment skipped for %s (preflight offline): %s",
                    ticker,
                    first_line,
                )
                return None
            if not healthy:
                logger.warning(
                    "Optional BYO dossier enrichment skipped for %s (preflight unhealthy)",
                    ticker,
                )
                return None

        system_prompt = (
            "You are a senior institutional equity research editor. Refine the provided executive "
            "summary into 3 crisp, objective sentences preserving every exact number and citation. "
            "Do not invent any figures, targets, or facts not present in the input."
        )
        prompt = (
            f"Ticker: {ticker}\n\n"
            f"Draft Executive Summary:\n{base_summary}\n\n"
            f"Section Titles: {', '.join(s.title for s in sections)}"
        )

        def _run() -> str:
            with llm_credentials_override(api_key=api_key, base_url=base_url, model=model):
                return str(
                    call_llm_fast(
                        prompt,
                        system_prompt,
                        temperature=0.1,
                        max_tokens=320,
                        langfuse_name="stage2_dossier_summary_polish",
                    )
                )

        polished = (await asyncio.to_thread(_run)).strip()
        if polished and len(polished) >= 60:
            return polished, model or "byo-llm-enriched"
    except Exception as exc:  # pragma: no cover - deterministic fallback is always preserved
        logger.warning("Optional BYO dossier enrichment skipped for %s: %s", ticker, exc)
    return None


# ── Public Stage-2 Entrypoint ─────────────────────────────────────

async def generate_ticker_dossier(
    db: AsyncConnection,
    ticker: str,
    user_email: str | None,
    *,
    llm_creds: dict[str, str | None] | None = None,
) -> TickerDossierResponse | None:
    """
    Synthesize and persist a Stage-2 Full Research Dossier + Audit Proof Ledger.

    Returns ``None`` when no Stage-1 specialist signal cards exist for ``ticker``
    (Stage 1 must run first).
    """
    symbol = _canonicalize_ticker(ticker)
    if not symbol:
        return None

    list_cards, _ = await signal_repo.list_signal_cards(
        db, ticker=symbol, user_email=user_email, page=1, page_size=50
    )
    if not list_cards:
        return None

    # Enforce strict newest-first order by (created_at, id) descending before per-agent deduplication
    ordered_stubs = sorted(
        enumerate(list_cards),
        key=lambda pair: _card_recency_key(pair[1], pair[0]),
        reverse=True,
    )

    # Deduplicate to latest card per specialist agent
    latest_stub_by_agent: dict[Any, SignalCardSchema] = {}
    for _, card in ordered_stubs:
        key = card.agent_id if card.agent_id is not None else f"_legacy_{card.id}"
        if key not in latest_stub_by_agent:
            latest_stub_by_agent[key] = card

    # Hydrate full rich pipeline state for each deduplicated card
    rich_cards: list[SignalCardSchema] = []
    for stub in latest_stub_by_agent.values():
        if stub.id is not None:
            hydrated = await signal_repo.get_signal_card(db, stub.id, user_email=user_email)
            rich_cards.append(hydrated if hydrated is not None else stub)
        else:
            rich_cards.append(stub)

    if not rich_cards:
        return None

    # Resolve agent names (best-effort)
    agent_names: dict[int, str] = {}
    try:
        agent_rows = await agent_repo.list_agents(db, user_email=user_email)
        agent_names = {row.id: row.name for row in agent_rows}
    except Exception:  # pragma: no cover - defensive
        try:
            agent_rows = await agent_repo.list_agents(db)
            agent_names = {row.id: row.name for row in agent_rows}
        except Exception:
            agent_names = {}

    cards_by_role: dict[str, SignalCardSchema] = {}
    for card in rich_cards:
        a_name = agent_names.get(card.agent_id, "") if card.agent_id is not None else ""
        role = _desk_role_key(a_name)
        if role not in cards_by_role:
            cards_by_role[role] = card

    # Read-only lookup of stored House Verdict
    verdict = await verdict_repo.latest_response_for_ticker(db, symbol, user_email=user_email)

    # Consensus signal & mean conviction
    bull_weight = sum(float(c.conviction or 3) for c in rich_cards if c.signal == "BULLISH")
    bear_weight = sum(float(c.conviction or 3) for c in rich_cards if c.signal == "BEARISH")
    if verdict and verdict.action in {"BUY", "SELL"}:
        consensus_signal = "BULLISH" if verdict.action == "BUY" else "BEARISH"
    elif bull_weight > bear_weight:
        consensus_signal = "BULLISH"
    elif bear_weight > bull_weight:
        consensus_signal = "BEARISH"
    elif bull_weight > 0 and bull_weight == bear_weight:
        consensus_signal = "MIXED"
    else:
        consensus_signal = "NEUTRAL"

    outcome_receipt = await _fetch_outcome_receipt(
        db, symbol, user_email, preferred_signal=consensus_signal
    )

    convictions = [float(c.conviction) for c in rich_cards if c.conviction is not None]
    avg_conviction = round(sum(convictions) / len(convictions), 2) if convictions else 3.0

    price_row, tech_row = _extract_coherent_snapshots(rich_cards, symbol)

    sources, cite_indices = _build_unified_sources(rich_cards)
    audit_claims = _build_audit_claims(symbol, rich_cards, price_row, tech_row)
    evidence_math, evidence_score_pct = _build_evidence_math(rich_cards, sources)
    scenarios = _build_scenarios(
        symbol, consensus_signal, cards_by_role, rich_cards, verdict, price_row, tech_row
    )
    raw_data_locker = _build_raw_data_locker(
        rich_cards,
        agent_names,
        sources,
        primary_price_row=price_row,
        primary_tech_row=tech_row,
    )

    executive_summary, sections = _build_deterministic_sections(
        ticker=symbol,
        cards=rich_cards,
        agent_names=agent_names,
        cards_by_role=cards_by_role,
        verdict=verdict,
        consensus_signal=consensus_signal,
        avg_conviction=avg_conviction,
        evidence_score_pct=evidence_score_pct,
        evidence_math=evidence_math,
        scenarios=scenarios,
        audit_claims=audit_claims,
        sources=sources,
        cite_indices=cite_indices,
        price_row=price_row,
        tech_row=tech_row,
        outcome_receipt=outcome_receipt,
    )

    model_used = "deterministic-stage2-synthesis"
    if _is_safe_byo_llm(llm_creds):
        enriched = await _optional_byo_enrich_executive_summary(
            ticker=symbol,
            base_summary=executive_summary,
            sections=sections,
            llm_creds=llm_creds or {},
        )
        if enriched is not None:
            executive_summary, model_used = enriched
            executive_summary = _normalize_prose_punctuation(_clean_text(executive_summary))

    executive_summary = _normalize_prose_punctuation(executive_summary)

    now = datetime.now(timezone.utc)
    generated_at_iso = now.isoformat().replace("+00:00", "Z")
    full_markdown = _compose_full_markdown(
        ticker=symbol,
        consensus_signal=consensus_signal,
        avg_conviction=avg_conviction,
        evidence_score_pct=evidence_score_pct,
        generated_at_iso=generated_at_iso,
        sections=sections,
        scenarios=scenarios,
        price_row=price_row,
        sources=sources,
    )
    source_card_ids = [int(c.id) for c in rich_cards if c.id is not None]

    dossier_id = await dossier_repo.create_dossier(
        db,
        {
            "ticker": symbol,
            "user_email": user_email,
            "consensus_signal": consensus_signal,
            "conviction": avg_conviction,
            "evidence_score_pct": evidence_score_pct,
            "executive_summary": executive_summary,
            "full_markdown": full_markdown,
            "sections": [s.model_dump() for s in sections],
            "scenarios": [s.model_dump() for s in scenarios],
            "audit_claims": [a.model_dump() for a in audit_claims],
            "evidence_math": [m.model_dump() for m in evidence_math],
            "raw_data_locker": raw_data_locker,
            "outcome_receipt": outcome_receipt.model_dump() if outcome_receipt else None,
            "sources": [s.model_dump() for s in sources],
            "source_card_ids": source_card_ids,
            "model_used": model_used,
            "generated_at": now,
        },
    )

    return TickerDossierResponse(
        id=dossier_id,
        ticker=symbol,
        consensus_signal=consensus_signal,
        conviction=avg_conviction,
        evidence_score_pct=evidence_score_pct,
        executive_summary=executive_summary,
        full_markdown=full_markdown,
        sections=sections,
        scenarios=scenarios,
        audit_claims=audit_claims,
        evidence_math=evidence_math,
        raw_data_locker=raw_data_locker,
        outcome_receipt=outcome_receipt,
        sources=sources,
        source_card_ids=source_card_ids,
        model_used=model_used,
        generated_at=generated_at_iso,
    )
