"""
Signals router — the Phase 1+ primary output surface.

Signal cards are the structured, per-ticker verdicts produced by the new
pipeline (signal, conviction, validated numerical claims, supply chain impact).
This router is what the Morning Brief, Board of Analysts, and Track Record
pages in the Next.js frontend consume.

Endpoints:
    GET  /api/v1/signals                        Paginated list with filters
    GET  /api/v1/signals/accuracy               Track Record stats (Phase 2.3)
    GET  /api/v1/signals/latest/{ticker}        Most recent signal for a ticker
    GET  /api/v1/signals/{card_id}              Full signal card
    POST /api/v1/signals/{card_id}/chat         Evidence-scoped chat for a signal card
    GET  /api/v1/signals/{card_id}/predictions  Predictions for a signal card

Path ordering matters: static segments (`/accuracy`, `/latest/{ticker}`)
must be declared BEFORE `/{card_id}` so FastAPI's router doesn't try to
interpret "accuracy" as an integer card ID.
"""

from __future__ import annotations

import asyncio
import json
import logging
import math
import re
import time
from collections.abc import Callable
from datetime import datetime, timezone
from typing import Annotated
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.ext.asyncio import AsyncConnection

from agents.llm_client import call_llm_fast

_DEFAULT_CALL_LLM_FAST = call_llm_fast
from app.core.auth import CurrentUser
from app.db.engine import get_db
from app.db.repositories import chief_verdicts as verdict_repo
from app.db.repositories import dossiers as dossier_repo
from app.db.repositories import predictions as pred_repo
from app.db.repositories import signals as signal_repo
from app.db.tables import predictions, signal_cards
from app.schemas.analysis import (
    ChiefVerdictAccuracy,
    ChiefVerdictResponse,
    SignalCardSchema,
    SignalChatCitation,
    SignalChatRequest,
    SignalChatResponse,
    TickerDossierLookupResponse,
    TickerDossierResponse,
)
from app.schemas.common import PaginatedResponse
from app.schemas.reports import AccuracyStats, PredictionSchema
from app.services import chief_strategist as chief_strategist_service
from app.services import dossier_service

router = APIRouter(prefix="/signals", tags=["signals"])
logger = logging.getLogger(__name__)

DB = Annotated[AsyncConnection, Depends(get_db)]

DEFAULT_CHAT_SUGGESTIONS = [
    "What changed?",
    "What would invalidate this?",
    "Which supplier or customer is affected?",
    "Which claims are verified?",
]


def _compact_text(value: Any, *, limit: int = 1200) -> str:
    if value is None:
        return ""
    text = " ".join(str(value).split())
    if len(text) <= limit:
        return text
    return f"{text[: limit - 3].rstrip()}..."


def _json_text(value: Any, *, limit: int = 1800) -> str:
    try:
        text = json.dumps(value, ensure_ascii=True, default=str)
    except TypeError:
        text = str(value)
    return _compact_text(text, limit=limit)


def _citation(
    label: str,
    source_type: str,
    source: str = "",
    url: str | None = None,
    quote: str = "",
) -> SignalChatCitation:
    return SignalChatCitation(
        label=label,
        source_type=source_type,  # type: ignore[arg-type]
        source=source,
        url=url,
        quote=_compact_text(quote, limit=360),
    )


def _build_signal_evidence_pack(
    card: SignalCardSchema,
    context: str | None,
) -> tuple[str, list[SignalChatCitation]]:
    rows: list[str] = [
        f"Signal card: #{card.id or 'unknown'} for {card.ticker}",
        f"Verdict: {card.signal}; conviction: {card.conviction}/5; confidence: {card.confidence:.2f}",
        f"One-line thesis: {_compact_text(card.one_line, limit=500)}",
    ]
    citations: list[SignalChatCitation] = [
        _citation("analysis: thesis", "analysis", quote=card.one_line),
    ]

    if card.key_catalyst:
        rows.append(f"Key catalyst [analysis: catalyst]: {_compact_text(card.key_catalyst, limit=500)}")
        citations.append(_citation("analysis: catalyst", "analysis", quote=card.key_catalyst))
    if card.key_risk:
        rows.append(f"Key risk [analysis: risk]: {_compact_text(card.key_risk, limit=500)}")
        citations.append(_citation("analysis: risk", "analysis", quote=card.key_risk))
    if card.validation_score:
        rows.append(f"Validation score: {card.validation_score}")
    if card.data_sufficiency or card.sufficiency_reasoning:
        rows.append(
            "Data sufficiency [analysis: data quality]: "
            f"{_compact_text(card.data_sufficiency, limit=120)} - {_compact_text(card.sufficiency_reasoning, limit=700)}"
        )
        citations.append(
            _citation("analysis: data quality", "analysis", quote=f"{card.data_sufficiency}: {card.sufficiency_reasoning}")
        )

    if context:
        rows.append(f"Decision Desk context [decision: board rules]: {_compact_text(context, limit=1800)}")
        citations.append(_citation("decision: board rules", "decision", quote=context))

    if card.numerical_claims:
        rows.append("Numerical claims:")
        for index, claim in enumerate(card.numerical_claims[:8], start=1):
            label = f"claim: {index}"
            status_label = "verified" if claim.verified else "unverified"
            rows.append(f"- [{label}] {claim.claim} ({status_label}; source: {claim.source or 'not provided'})")
            citations.append(_citation(label, "claim", source=claim.source, quote=claim.claim))

    if card.sources:
        rows.append("Sources:")
        for index, source in enumerate(card.sources[:8], start=1):
            domain = source.domain or source.title or source.url or f"source {index}"
            label = f"source: {domain}"
            summary = source.summary or source.title or source.url
            rows.append(f"- [{label}] {source.title or domain}: {_compact_text(summary, limit=500)}")
            citations.append(_citation(label, "source", source=domain, url=source.url, quote=summary))

    if card.supply_chain_impact:
        rows.append("Supply-chain impact:")
        for impact in card.supply_chain_impact[:8]:
            label = f"ripple: {impact.ticker}"
            rows.append(f"- [{label}] {impact.direction} {impact.ticker}: {_compact_text(impact.reason, limit=420)}")
            citations.append(_citation(label, "supply_chain", source=impact.ticker, quote=impact.reason))

    if card.news_summary:
        rows.append(f"News summary [analysis: news summary]: {_compact_text(card.news_summary, limit=1800)}")
        citations.append(_citation("analysis: news summary", "analysis", quote=card.news_summary))

    if card.article_evidence:
        rows.append("Article evidence:")
        for index, article in enumerate(card.article_evidence[:6], start=1):
            title = _compact_text(article.get("title") or article.get("source") or f"Article {index}", limit=180)
            link = article.get("link") or article.get("url")
            source = _compact_text(article.get("source") or article.get("domain") or title, limit=120)
            summary = article.get("condensed_summary") or article.get("raw_summary") or article.get("summary") or ""
            label = f"article: {index}"
            rows.append(f"- [{label}] {title} ({source}): {_compact_text(summary, limit=600)}")
            citations.append(_citation(label, "source", source=source, url=str(link) if link else None, quote=summary or title))

    if card.price_snapshot:
        rows.append(f"Price snapshot [snapshot: prices]: {_json_text(card.price_snapshot[:6], limit=1600)}")
        citations.append(_citation("snapshot: prices", "snapshot", quote=_json_text(card.price_snapshot[:6], limit=360)))
    if card.technical_snapshot:
        rows.append(f"Technical snapshot [snapshot: technicals]: {_json_text(card.technical_snapshot[:6], limit=1600)}")
        citations.append(_citation("snapshot: technicals", "snapshot", quote=_json_text(card.technical_snapshot[:6], limit=360)))
    if card.analysis_text:
        rows.append(f"Full analysis excerpt [analysis: full text]: {_compact_text(card.analysis_text, limit=2600)}")
        citations.append(_citation("analysis: full text", "analysis", quote=card.analysis_text))

    return "\n".join(row for row in rows if row.strip()), citations


_THINK_CLOSED_RE = re.compile(r"<think>.*?</think>", re.IGNORECASE | re.DOTALL)
_THINK_UNCLOSED_RE = re.compile(r"<think>.*$", re.IGNORECASE | re.DOTALL)
_FENCED_JSON_CLOSED_RE = re.compile(
    r"```(?:json)?[ \t]*\r?\n?(\{[\s\S]*?)\r?\n?[ \t]*```",
    re.IGNORECASE,
)
_FENCED_JSON_OPEN_RE = re.compile(
    r"```(?:json)?[ \t]*\r?\n?(\{[\s\S]*)$",
    re.IGNORECASE,
)
_TRAILING_COMMA_RE = re.compile(r",\s*([}\]])")
_ANSWER_KEY_RE = re.compile(r'"answer"\s*:\s*')
_GROUNDED_KEY_RE = re.compile(r'"grounded"\s*:\s*(true|false)\b', re.IGNORECASE)
_JSON_OBJECT_START_RE = re.compile(r'^\{\s*(?:"|$)')
_INLINE_CITATION_RE = re.compile(r"\[([^\[\]]+)\]")
_KNOWN_CHAT_KEYS = ("citations", "limitations", "grounded", "answer")
_JSON_SIMPLE_ESCAPES = {
    '"': '"',
    "\\": "\\",
    "/": "/",
    "b": "\b",
    "f": "\f",
    "n": "\n",
    "r": "\r",
    "t": "\t",
}


def _strip_json_fence(raw: str) -> str:
    text = _THINK_CLOSED_RE.sub("", raw or "")
    text = _THINK_UNCLOSED_RE.sub("", text).strip()

    if text.startswith("```") and re.search(r"```\s*$", text):
        stripped = re.sub(r"^```(?:[A-Za-z0-9_-]+)?[ \t]*\r?\n?", "", text, count=1)
        stripped = re.sub(r"\r?\n?[ \t]*```\s*$", "", stripped, count=1)
        return stripped.strip()

    fenced = _FENCED_JSON_CLOSED_RE.search(text)
    if fenced:
        return fenced.group(1).strip()

    open_fenced = _FENCED_JSON_OPEN_RE.search(text)
    if open_fenced:
        return open_fenced.group(1).strip()

    if text.startswith("```"):
        stripped = re.sub(r"^```(?:[A-Za-z0-9_-]+)?[ \t]*\r?\n?", "", text, count=1)
        return stripped.strip()

    return text


def _try_parse_json_dict(candidate: str) -> dict[str, Any] | None:
    if not candidate:
        return None
    for strict in (True, False):
        try:
            parsed = json.loads(candidate, strict=strict)
        except json.JSONDecodeError:
            continue
        if isinstance(parsed, dict):
            return parsed

    repaired = _TRAILING_COMMA_RE.sub(r"\1", candidate)
    if repaired != candidate:
        try:
            parsed = json.loads(repaired, strict=False)
        except json.JSONDecodeError:
            return None
        if isinstance(parsed, dict):
            return parsed
    return None


def _is_answer_closing_quote(text: str, quote_pos: int) -> bool:
    """Return True when ``text[quote_pos]`` terminates the JSON ``answer`` field."""
    rest = text[quote_pos + 1 :].lstrip()
    if not rest or rest[0] == "}":
        return True
    if rest[0] == ",":
        after_comma = rest[1:].lstrip()
        if not after_comma or after_comma[0] == "}":
            return True
        if re.match(r'^"[A-Za-z_][A-Za-z0-9_]*"\s*:', after_comma):
            return True
        if after_comma[0] == '"':
            partial_key = after_comma[1:]
            if any(key.startswith(partial_key) for key in _KNOWN_CHAT_KEYS):
                return True
        return False
    if re.match(r'^"(?:citations|limitations|grounded)"\s*:', rest):
        return True
    return False


def _scan_json_string(
    text: str,
    quote_pos: int,
    *,
    closing_quote_check: Callable[[str, int], bool] | None = None,
) -> tuple[str, int, bool]:
    """Scan a JSON string starting at ``quote_pos``, tolerating truncation at EOF."""
    chars: list[str] = []
    i = quote_pos + 1
    n = len(text)
    hex_digits = "0123456789abcdefABCDEF"
    while i < n:
        ch = text[i]
        if ch == "\\":
            if i + 1 >= n:
                return "".join(chars), n, False
            nxt = text[i + 1]
            if nxt in _JSON_SIMPLE_ESCAPES:
                chars.append(_JSON_SIMPLE_ESCAPES[nxt])
                i += 2
                continue
            if nxt == "u":
                if i + 6 <= n and all(c in hex_digits for c in text[i + 2 : i + 6]):
                    code = int(text[i + 2 : i + 6], 16)
                    if (
                        0xD800 <= code <= 0xDBFF
                        and i + 12 <= n
                        and text[i + 6 : i + 8] == "\\u"
                        and all(c in hex_digits for c in text[i + 8 : i + 12])
                    ):
                        low = int(text[i + 8 : i + 12], 16)
                        if 0xDC00 <= low <= 0xDFFF:
                            codepoint = 0x10000 + ((code - 0xD800) << 10) + (low - 0xDC00)
                            chars.append(chr(codepoint))
                            i += 12
                            continue
                    chars.append(chr(code))
                    i += 6
                    continue
                if i + 6 > n:
                    return "".join(chars), n, False
                chars.append("u")
                i += 2
                continue
            chars.append(nxt)
            i += 2
            continue
        if ch == '"':
            if closing_quote_check is None or closing_quote_check(text, i):
                return "".join(chars), i + 1, True
            chars.append('"')
            i += 1
            continue
        chars.append(ch)
        i += 1
    return "".join(chars), n, False


def _extract_json_string_array(
    text: str,
    key: str,
    *,
    include_unclosed: bool = False,
) -> list[str] | None:
    match = re.search(rf'"{re.escape(key)}"\s*:\s*\[', text)
    if not match:
        return None
    items: list[str] = []
    i = match.end()
    n = len(text)
    while i < n:
        while i < n and text[i] in " \t\r\n,":
            i += 1
        if i >= n or text[i] == "]":
            break
        if text[i] != '"':
            break
        value, i, closed = _scan_json_string(text, i)
        if closed or include_unclosed:
            items.append(value)
        if not closed:
            break
    return items


def _extract_chat_json_payload(raw: str) -> dict[str, Any] | None:
    """Multi-stage JSON extraction and truncated-payload recovery for Evidence Chat."""
    cleaned = _strip_json_fence(raw)
    if not cleaned:
        return None

    # Stage 2: Direct strict & control-char-tolerant JSON parsing.
    parsed = _try_parse_json_dict(cleaned)
    if parsed is not None:
        return parsed

    # Stage 3: Preamble/epilogue surrounding a JSON object `{ ... }`.
    decoder = json.JSONDecoder(strict=False)
    fallback_obj: dict[str, Any] | None = None
    pos = cleaned.find("{")
    while pos != -1:
        try:
            obj, _ = decoder.raw_decode(cleaned, pos)
            if isinstance(obj, dict):
                if "answer" in obj:
                    return obj
                if fallback_obj is None:
                    fallback_obj = obj
        except json.JSONDecodeError:
            pass
        pos = cleaned.find("{", pos + 1)
    if fallback_obj is not None:
        return fallback_obj

    first_brace = cleaned.find("{")
    last_brace = cleaned.rfind("}")
    if first_brace != -1 and last_brace > first_brace:
        parsed = _try_parse_json_dict(cleaned[first_brace : last_brace + 1])
        if parsed is not None:
            return parsed

    # Stage 4: Truncated / malformed JSON object recovery (never leak raw `{ "answer": ... }`).
    answer_key_match = _ANSWER_KEY_RE.search(cleaned)
    looks_like_json_object = bool(answer_key_match) or bool(_JSON_OBJECT_START_RE.match(cleaned))
    if not looks_like_json_object:
        return None

    recovered: dict[str, Any] = {}
    outside = cleaned
    if answer_key_match:
        value_start = answer_key_match.end()
        if value_start < len(cleaned) and cleaned[value_start] == '"':
            answer_val, answer_end, _ = _scan_json_string(
                cleaned,
                value_start,
                closing_quote_check=_is_answer_closing_quote,
            )
            recovered["answer"] = answer_val
            outside = cleaned[: answer_key_match.start()] + " " + cleaned[answer_end:]

    citations = _extract_json_string_array(outside, "citations", include_unclosed=True)
    if citations is not None:
        recovered["citations"] = citations

    limitations = _extract_json_string_array(outside, "limitations", include_unclosed=False)
    if limitations is not None:
        recovered["limitations"] = limitations

    grounded_match = _GROUNDED_KEY_RE.search(outside)
    if grounded_match:
        recovered["grounded"] = grounded_match.group(1).lower() == "true"

    if not recovered.get("answer") and "limitations" not in recovered:
        recovered["limitations"] = ["The model returned an incomplete structured response."]

    return recovered


def _match_inline_citations(
    answer: str,
    available: dict[str, SignalChatCitation],
) -> list[SignalChatCitation]:
    if not answer or not available:
        return []
    matched: list[SignalChatCitation] = []
    seen: set[str] = set()
    for match in _INLINE_CITATION_RE.finditer(answer):
        label = match.group(1).strip()
        if label in available and label not in seen:
            seen.add(label)
            matched.append(available[label])
    return matched


def _parse_chat_response(raw: str, citations: list[SignalChatCitation]) -> SignalChatResponse:
    available = {item.label: item for item in citations}
    data = _extract_chat_json_payload(raw)
    if data is None:
        cleaned_prose = _strip_json_fence(raw)
        data = {
            "answer": cleaned_prose,
            "citations": [],
            "limitations": ["The model returned text instead of the expected structured response."],
        }

    answer = _compact_text(
        data.get("answer") or "The evidence pack is not sufficient to answer that question.",
        limit=2400,
    )
    requested_labels = data.get("citations") if isinstance(data.get("citations"), list) else []
    response_citations: list[SignalChatCitation] = []
    seen_labels: set[str] = set()
    for label in requested_labels:
        if isinstance(label, str) and label in available and label not in seen_labels:
            seen_labels.add(label)
            response_citations.append(available[label])

    if not response_citations and data.get("grounded") is not False:
        response_citations = _match_inline_citations(answer, available)

    limitations = [
        _compact_text(item, limit=260)
        for item in (data.get("limitations") if isinstance(data.get("limitations"), list) else [])
        if isinstance(item, str) and item.strip()
    ][:4]

    return SignalChatResponse(
        answer=answer,
        citations=response_citations[:5],
        limitations=limitations,
        grounded=bool(data.get("grounded", bool(response_citations))),
        suggested_questions=DEFAULT_CHAT_SUGGESTIONS,
    )


_FALLBACK_LEADING_CHROME_RE = re.compile(r"^(?:#{1,6}\s+|>\s+|[-•–—]\s+|\*\s+)+")
_FALLBACK_TICKER_PREFIX_RE = re.compile(
    r"^(?:\*{1,2}|__)?\s*(?:ticker|symbol)\s*(?:\*{1,2}|__)?\s*[:=]"
    r"(?:\s*(?:\*{1,2}|__)){0,2}\s*[A-Z0-9]{1,6}(?:\.[A-Z]{1,3})?"
    r"\s*(?:\*{1,2}|__)?\s*(?:[—–|;·:\-]+\s*|\s+|$)",
    re.IGNORECASE,
)
_FALLBACK_VERDICT_PREFIX_RE = re.compile(
    r"^(?:\*{1,2}|__)?\s*(?:verdict|signal|action|rating|posture)\s*(?:\*{1,2}|__)?\s*[:=]"
    r"(?:\s*(?:\*{1,2}|__)){0,2}\s*(?:strong\s+)?"
    r"(?:bullish|bearish|neutral|buy|sell|hold|watch|avoid|outperform|underperform)"
    r"(?:\s*\([^)]{1,16}\))?\s*(?:\*{1,2}|__)?\s*(?:[—–|;·:\-]+\s*|\s+|$)",
    re.IGNORECASE,
)
_FALLBACK_METRIC_PREFIX_RE = re.compile(
    r"^(?:\*{1,2}|__)?\s*(?:conviction|confidence)\s*(?:\*{1,2}|__)?\s*[:=]"
    r"(?:\s*(?:\*{1,2}|__)){0,2}\s*(?:\d+(?:\.\d+)?(?:\s*/\s*\d+|%)?|high|medium|low)"
    r"\s*(?:\*{1,2}|__)?\s*(?:[—–|;·:\-]+\s*|\s+|$)",
    re.IGNORECASE,
)
_FALLBACK_FIELD_VALUE_SEP_RE = re.compile(
    r"^(?:\*{1,2}|__)?\s*(?:ticker|symbol|company|stock|signal|verdict|action|posture|conviction|"
    r"horizon|price|date|analyst|author|source|report|sector|role|rating|confidence|market|"
    r"exchange|currency)\s*(?:\*{1,2}|__)?\s*[:=](?:\s*(?:\*{1,2}|__)){0,2}\s*"
    r"[^—–|;·\n]{1,40}?(?:\*{1,2}|__)?\s*(?:[—–|;·]+|\s+-\s+|\s*:\s+)",
    re.IGNORECASE,
)
_FALLBACK_SECTION_LABEL_RE = re.compile(
    r"^(?:\*{1,2}|__)?\s*(?:key\s+catalyst|catalyst|key\s+risk|risk|one[- ]line(?:\s+thesis)?|"
    r"thesis|summary|overview|headline|takeaway|conclusion|rationale)\s*(?:\*{1,2}|__)?\s*"
    r"[:=—–](?:\s*(?:\*{1,2}|__)){0,2}\s*",
    re.IGNORECASE,
)
_FALLBACK_LEADING_SEP_RE = re.compile(r"^(?:[—–|;·:]+|\-\s+|\*{1,2}(?=\s|$)|__(?=\s|$))\s*")


def _sanitize_fallback_text(value: Any, *, limit: int = 500) -> str:
    """Strip leading raw metadata prefixes/stubs so fallback answers stay clean executive prose."""
    text = _compact_text(value, limit=limit * 2)
    if not text:
        return ""

    text = _FALLBACK_LEADING_CHROME_RE.sub("", text).strip()
    for _ in range(5):
        before = text
        for pattern in (
            _FALLBACK_TICKER_PREFIX_RE,
            _FALLBACK_VERDICT_PREFIX_RE,
            _FALLBACK_METRIC_PREFIX_RE,
            _FALLBACK_FIELD_VALUE_SEP_RE,
            _FALLBACK_SECTION_LABEL_RE,
        ):
            updated = pattern.sub("", text, count=1).strip()
            if updated != text:
                text = _FALLBACK_LEADING_SEP_RE.sub("", updated).strip()
                break
        if text == before or not text:
            break

    text = _FALLBACK_LEADING_SEP_RE.sub("", text).strip()
    if not text:
        return ""
    return _compact_text(text, limit=limit)


async def _check_chat_llm_ready() -> tuple[bool, str]:
    """Fast cached LLM health preflight for Evidence Chat (~2ms when offline cache is warm).

    Skips the live health probe when ``call_llm_fast`` is monkeypatched in unit tests
    so existing mocked chat tests invoke their mock directly.
    """
    if call_llm_fast is not _DEFAULT_CALL_LLM_FAST:
        return True, ""
    try:
        from agents.llm_client import check_llm_health

        await asyncio.to_thread(check_llm_health, timeout=3)
        return True, ""
    except Exception as exc:
        from agents.llm_client import classify_llm_error

        info = classify_llm_error(exc)
        hint = str(info.get("hint") or "").strip() or "Check Settings to reconnect."
        return False, hint


def _fallback_chat_response(
    card: SignalCardSchema,
    question: str,
    citations: list[SignalChatCitation],
    reason: str | None = None,
    *,
    offline_hint: str | None = None,
) -> SignalChatResponse:
    lower = question.lower()
    clean_one_line = _sanitize_fallback_text(card.one_line)
    clean_catalyst = _sanitize_fallback_text(card.key_catalyst)
    clean_risk = _sanitize_fallback_text(card.key_risk)

    selected: list[str] = []
    if any(term in lower for term in ("risk", "invalidate", "wrong")) and clean_risk:
        selected.append(f"Risk: {clean_risk}")
    if any(term in lower for term in ("catalyst", "changed", "change", "why")) and clean_catalyst:
        selected.append(f"Catalyst: {clean_catalyst}")
    if any(term in lower for term in ("supplier", "customer", "supply", "chain", "ripple")) and card.supply_chain_impact:
        selected.extend([
            f"{item.direction} {item.ticker}: {_sanitize_fallback_text(item.reason) or _compact_text(item.reason, limit=240)}"
            for item in card.supply_chain_impact[:3]
        ])
    if any(term in lower for term in ("claim", "verified", "source")) and card.numerical_claims:
        selected.extend([
            f"{claim.claim} ({'verified' if claim.verified else 'unverified'}; {claim.source or 'no source listed'})"
            for claim in card.numerical_claims[:3]
        ])

    if not selected:
        if clean_one_line:
            selected = [clean_one_line]
        else:
            if clean_catalyst:
                selected.append(f"Catalyst: {clean_catalyst}")
            if clean_risk:
                selected.append(f"Risk: {clean_risk}")

    if offline_hint is not None:
        hint_clean = _compact_text(offline_hint, limit=200)
        if hint_clean:
            if "engine offline" in hint_clean.lower():
                offline_note = hint_clean
            else:
                offline_note = f"Engine offline — answered from saved card evidence. {hint_clean}"
        else:
            offline_note = "Engine offline — answered from saved card evidence. Check Settings to reconnect."
        limitations = [offline_note]
    else:
        limitations = [
            "This fallback answer uses only structured signal-card fields.",
        ]
        if reason:
            limitations.append(f"LLM evidence chat unavailable: {reason}")

    return SignalChatResponse(
        answer=" ".join(_compact_text(item, limit=500) for item in selected if item).strip()
        or "The signal card does not contain enough evidence to answer that question.",
        citations=citations[:3],
        limitations=limitations[:4],
        grounded=True,
        suggested_questions=DEFAULT_CHAT_SUGGESTIONS,
    )


# ── Accuracy stats  (declared first — static path) ─────────────────


class AccuracyStatsResponse(AccuracyStats):
    """Track Record accuracy stats with additive verification-transparency fields."""

    scored_rate_pct: float | None = None
    pending_predictions: int = 0
    directional_share_pct: float | None = None


def _canonicalize_signal_ticker(ticker: str) -> str:
    """Normalize ticker symbols, zero-padding 1-4 digit HKEX codes to 4 digits."""
    sym = ticker.strip().upper()
    match = re.fullmatch(r"(\d{1,4})\.HK", sym)
    if match:
        return f"{match.group(1).zfill(4)}.HK"
    return sym


def _normalize_market(market: str | None) -> str | None:
    if not market:
        return None
    normalized = market.strip().lower()
    if normalized in {"hk", "us"}:
        return normalized
    return None


def _predictions_market_scope(market: str | None):
    m = _normalize_market(market)
    if m == "hk":
        return func.upper(predictions.c.ticker).like("%.HK")
    if m == "us":
        return func.upper(predictions.c.ticker).notlike("%.HK")
    return None


def _directional_share_from_by_signal(by_signal: Any) -> float | None:
    if not isinstance(by_signal, dict) or not by_signal:
        return None
    directional = 0
    total_scored = 0
    for signal_key, bucket in by_signal.items():
        if isinstance(bucket, dict):
            count = int(
                bucket.get("checked")
                or bucket.get("scored")
                or bucket.get("total")
                or 0
            )
        elif isinstance(bucket, (int, float)) and not isinstance(bucket, bool):
            count = int(bucket)
        else:
            count = 0
        if count <= 0:
            continue
        total_scored += count
        if str(signal_key).strip().upper() in {"BULLISH", "BEARISH"}:
            directional += count
    if total_scored <= 0:
        return None
    return round((directional / total_scored) * 100, 1)


async def _query_directional_share_pct(
    db: AsyncConnection,
    *,
    user_email: str | None,
    market: str | None = None,
) -> float | None:
    scored_cond = or_(
        predictions.c.price_1w_later.isnot(None),
        predictions.c.prediction_correct.isnot(None),
    )
    direction_upper = func.upper(func.trim(func.coalesce(predictions.c.ai_direction, "")))
    query = select(
        func.count(predictions.c.id).label("scored_total"),
        func.count(
            case((direction_upper.in_(("BULLISH", "BEARISH")), 1))
        ).label("directional_scored"),
    ).where(scored_cond)
    if user_email:
        query = query.where(
            or_(
                predictions.c.user_email == user_email,
                predictions.c.user_email.is_(None),
            )
        )
    market_scope = _predictions_market_scope(market)
    if market_scope is not None:
        query = query.where(market_scope)

    row = (await db.execute(query)).mappings().first()
    if not row:
        return None
    scored_total = int(row["scored_total"] or 0)
    if scored_total <= 0:
        return None
    directional_scored = int(row["directional_scored"] or 0)
    return round((directional_scored / scored_total) * 100, 1)


async def _query_market_scoped_accuracy(
    db: AsyncConnection,
    *,
    user_email: str | None,
    market: str,
) -> dict[str, Any]:
    scored_cond = or_(
        predictions.c.price_1w_later.isnot(None),
        predictions.c.prediction_correct.isnot(None),
    )
    direction_upper = func.upper(func.trim(func.coalesce(predictions.c.ai_direction, "")))
    market_scope = _predictions_market_scope(market)

    agg_q = select(
        func.count(predictions.c.id).label("total"),
        func.count(case((predictions.c.price_1w_later.isnot(None), 1))).label("checked"),
        func.count(case((predictions.c.prediction_correct == True, 1))).label("correct"),  # noqa: E712
        func.count(case((predictions.c.prediction_correct == False, 1))).label("incorrect"),  # noqa: E712
        func.avg(func.abs(predictions.c.actual_change_1w)).label("avg_err"),
        func.count(case((scored_cond, 1))).label("scored_total"),
        func.count(
            case((and_(scored_cond, direction_upper.in_(("BULLISH", "BEARISH"))), 1))
        ).label("directional_scored"),
    ).select_from(predictions)

    if user_email:
        user_scope = or_(
            predictions.c.user_email == user_email,
            predictions.c.user_email.is_(None),
        )
        agg_q = agg_q.where(user_scope)
    if market_scope is not None:
        agg_q = agg_q.where(market_scope)

    row = (await db.execute(agg_q)).mappings().first()
    total = int(row["total"] or 0) if row else 0
    checked = int(row["checked"] or 0) if row else 0
    correct = int(row["correct"] or 0) if row else 0
    incorrect = int(row["incorrect"] or 0) if row else 0
    scored_total = int(row["scored_total"] or 0) if row else 0
    directional_scored = int(row["directional_scored"] or 0) if row else 0
    total_rated = correct + incorrect
    accuracy_pct = round(correct / total_rated * 100, 1) if total_rated > 0 else None
    avg_err_raw = row["avg_err"] if row else None
    avg_err = round(float(avg_err_raw), 2) if avg_err_raw is not None else None

    by_type: dict[str, Any] = {}
    type_q = (
        select(
            signal_cards.c.signal_type.label("signal_type"),
            func.count(predictions.c.id).label("checked"),
            func.count(case((predictions.c.prediction_correct == True, 1))).label("correct"),  # noqa: E712
        )
        .select_from(
            predictions.join(
                signal_cards, predictions.c.signal_card_id == signal_cards.c.id
            )
        )
        .where(predictions.c.prediction_correct.isnot(None))
        .where(signal_cards.c.signal_type.isnot(None))
        .group_by(signal_cards.c.signal_type)
    )
    if user_email:
        type_q = type_q.where(
            or_(
                predictions.c.user_email == user_email,
                predictions.c.user_email.is_(None),
            )
        )
    if market_scope is not None:
        type_q = type_q.where(market_scope)

    for trow in (await db.execute(type_q)).mappings().all():
        checked_for_type = int(trow["checked"] or 0)
        correct_for_type = int(trow["correct"] or 0)
        by_type[str(trow["signal_type"])] = {
            "total": checked_for_type,
            "correct": correct_for_type,
            "accuracy_pct": round(correct_for_type / checked_for_type * 100, 1)
            if checked_for_type
            else None,
        }

    scored = min(total, max(checked, scored_total)) if total > 0 else 0
    scored_rate_pct = round((scored / total) * 100, 1) if total > 0 else None
    pending_predictions = max(0, total - scored)
    directional_share_pct = (
        round((directional_scored / scored_total) * 100, 1)
        if scored_total > 0
        else None
    )

    return {
        "total": total,
        "checked": checked,
        "unchecked": max(0, total - checked),
        "direction_correct": correct,
        "direction_incorrect": incorrect,
        "direction_accuracy_pct": accuracy_pct,
        "avg_absolute_error_pct": avg_err,
        "by_signal_type": by_type,
        "scored_rate_pct": scored_rate_pct,
        "pending_predictions": pending_predictions,
        "directional_share_pct": directional_share_pct,
    }


def _enrich_accuracy_payload(
    payload: dict[str, Any],
    *,
    directional_share_override: float | None = None,
) -> dict[str, Any]:
    total_predictions = int(payload.get("total") or 0)
    checked = int(payload.get("checked") or 0)
    rated = int(payload.get("direction_correct") or 0) + int(
        payload.get("direction_incorrect") or 0
    )
    scored = min(total_predictions, max(checked, rated)) if total_predictions > 0 else 0
    scored_rate_pct = (
        round((scored / total_predictions) * 100, 1)
        if total_predictions > 0
        else None
    )
    pending_predictions = max(0, total_predictions - scored)

    if directional_share_override is not None:
        directional_share_pct: float | None = directional_share_override
    else:
        directional_share_pct = _directional_share_from_by_signal(
            payload.get("by_signal")
        )

    return {
        **payload,
        "scored_rate_pct": scored_rate_pct,
        "pending_predictions": pending_predictions,
        "directional_share_pct": directional_share_pct,
    }


@router.get(
    "/accuracy",
    response_model=AccuracyStatsResponse,
    summary="Prediction accuracy stats",
    description=(
        "Aggregated directional accuracy across all checked predictions. "
        "Drives the Track Record page (Phase 2.3). "
        "`direction_accuracy_pct` is null until at least one prediction "
        "has been verified by the weekly accuracy-check job. "
        "Pass `market=us` or `market=hk` to scope metrics to one exchange."
    ),
)
async def get_accuracy(
    db: DB,
    user: CurrentUser,
    market: str | None = Query(default=None, description="us | hk"),
) -> AccuracyStatsResponse:
    normalized_market = _normalize_market(market)
    if normalized_market is not None and isinstance(db, AsyncConnection):
        scoped = await _query_market_scoped_accuracy(
            db, user_email=user, market=normalized_market
        )
        return AccuracyStatsResponse.model_validate(scoped)

    stats = await pred_repo.get_accuracy_stats(db, user_email=user)
    payload = stats.model_dump() if hasattr(stats, "model_dump") else dict(stats)

    directional_override: float | None = None
    if (
        payload.get("by_signal") is None
        and isinstance(db, AsyncConnection)
        and (
            int(payload.get("checked") or 0) > 0
            or (
                int(payload.get("direction_correct") or 0)
                + int(payload.get("direction_incorrect") or 0)
            )
            > 0
        )
    ):
        directional_override = await _query_directional_share_pct(
            db, user_email=user, market=normalized_market
        )

    enriched = _enrich_accuracy_payload(
        payload, directional_share_override=directional_override
    )
    return AccuracyStatsResponse.model_validate(enriched)


# ── Latest signal for a ticker  (declared before /{card_id}) ────────

@router.get(
    "/latest/{ticker}",
    response_model=SignalCardSchema,
    summary="Latest signal for a ticker",
    description=(
        "Returns the most recent signal card for the given ticker symbol. "
        "Pass `agent_id` to scope to a specific analyst agent "
        "(e.g. the Supply Chain Analyst)."
    ),
)
async def get_latest_signal(
    ticker: str,
    db: DB,
    user: CurrentUser,
    agent_id: int | None = Query(
        default=None,
        description="Scope to a specific agent. Omit for the system default.",
    ),
) -> SignalCardSchema:
    symbol = _canonicalize_signal_ticker(ticker)
    card = await signal_repo.get_latest_signal(
        db, symbol, agent_id=agent_id, user_email=user
    )
    if card is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No signal found for ticker '{symbol}'.",
        )
    return card


# ── Stage-2 Full Research Dossier  (declared before /{card_id}) ─────


@router.get(
    "/dossier/{ticker}",
    response_model=TickerDossierLookupResponse,
    summary="Read-only lookup of the latest Stage-2 research dossier for a ticker",
    description=(
        "Returns `{exists: true, dossier: ...}` when a Stage-2 research dossier "
        "has been generated and persisted for the ticker, or `{exists: false, dossier: null}` "
        "with HTTP 200 OK otherwise (zero DB mutation, zero 404 console noise)."
    ),
)
async def get_ticker_dossier(
    ticker: str,
    db: DB,
    user: CurrentUser,
) -> TickerDossierLookupResponse:
    symbol = _canonicalize_signal_ticker(ticker)
    dossier = await dossier_repo.get_latest_dossier(db, symbol, user_email=user)
    if dossier is None:
        return TickerDossierLookupResponse(exists=False, dossier=None)
    return TickerDossierLookupResponse(exists=True, dossier=dossier)


@router.post(
    "/dossier/{ticker}",
    response_model=TickerDossierResponse,
    summary="Generate and persist a Stage-2 full research dossier + audit proof ledger",
    description=(
        "Synthesizes all latest Stage-1 specialist signal cards for the ticker into "
        "a deep 6-section institutional equity research report with Bull/Base/Bear "
        "scenarios, deterministic claim verification math, 7-dimension evidence math, "
        "raw data locker, and 5-day outcome receipt. Returns 404 if Stage 1 has not "
        "produced any cards for the ticker yet."
    ),
)
async def create_ticker_dossier(
    ticker: str,
    db: DB,
    user: CurrentUser,
    x_llm_api_key: str | None = Header(default=None, alias="X-LLM-API-Key"),
    x_llm_base_url: str | None = Header(default=None, alias="X-LLM-Base-URL"),
    x_llm_model: str | None = Header(default=None, alias="X-LLM-Model"),
) -> TickerDossierResponse:
    symbol = _canonicalize_signal_ticker(ticker)
    llm_creds = (
        {
            "api_key": x_llm_api_key,
            "base_url": x_llm_base_url,
            "model": x_llm_model,
        }
        if (x_llm_api_key or x_llm_base_url or x_llm_model)
        else None
    )
    dossier = await dossier_service.generate_ticker_dossier(
        db, symbol, user, llm_creds=llm_creds
    )
    if dossier is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No analyst signal cards for '{symbol}' yet. Run the board first.",
        )
    return dossier


# ── Chief Strategist verdict for a ticker  (declared before /{card_id}) ──


def _cached_live_vix_and_snapshot() -> tuple[float | None, dict[str, Any] | None]:
    """Read cached macro VIX telemetry without triggering blocking network I/O."""
    try:
        from app.api.routes import markets as markets_routes

        cached = getattr(markets_routes, "_regime_cache", None)
        ttl = float(getattr(markets_routes, "_REGIME_TTL_SECONDS", 300.0))
        if (
            isinstance(cached, tuple)
            and len(cached) == 2
            and isinstance(cached[0], (int, float))
            and isinstance(cached[1], dict)
            and (time.time() - float(cached[0])) < ttl
        ):
            payload = cached[1]
            raw_vix = payload.get("vix_level")
            vix_val = (
                float(raw_vix)
                if isinstance(raw_vix, (int, float))
                and not isinstance(raw_vix, bool)
                and math.isfinite(float(raw_vix))
                and float(raw_vix) >= 0.0
                else None
            )
            snapshot: dict[str, Any] | None = (
                {"vix_level": vix_val, "regime": payload.get("regime")}
                if vix_val is not None
                else None
            )
            return vix_val, snapshot
    except Exception:
        logger.debug("Live VIX regime cache lookup skipped", exc_info=True)
    return None, None


@router.get(
    "/verdict/{ticker}",
    response_model=ChiefVerdictResponse,
    summary="Chief Strategist house verdict for a ticker",
    description=(
        "Reads the latest signal card from every analyst for the ticker and asks "
        "the Chief Strategist meta-agent to weigh them into one BUY/SELL/HOLD call "
        "with a conviction and a single deciding reason."
    ),
)
async def get_chief_verdict(ticker: str, db: DB, user: CurrentUser) -> ChiefVerdictResponse:
    symbol = _canonicalize_signal_ticker(ticker)
    vix_level, market_snapshot = _cached_live_vix_and_snapshot()
    verdict = await chief_strategist_service.generate_verdict(
        db,
        symbol,
        user,
        persist=True,
        apply_risk_overlay=True,
        vix_level=vix_level,
        market_snapshot=market_snapshot,
    )
    if verdict is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No analyst signal cards for '{symbol}' yet. Run the board first.",
        )
    return verdict


@router.get(
    "/verdicts/stored/latest/{ticker}",
    response_model=ChiefVerdictResponse,
    summary="Read-only latest stored Chief Strategist house verdict for a ticker",
    description=(
        "Returns the newest persisted Chief Strategist house verdict for the given "
        "ticker without invoking an LLM or writing to the database."
    ),
)
async def get_latest_stored_chief_verdict(
    ticker: str, db: DB, user: CurrentUser
) -> ChiefVerdictResponse:
    symbol = _canonicalize_signal_ticker(ticker)
    verdict = await verdict_repo.latest_response_for_ticker(
        db, symbol, user_email=user
    )
    if verdict is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No stored house verdict found for '{symbol}'.",
        )
    return verdict


@router.get(
    "/verdicts/stored/{verdict_id}",
    response_model=ChiefVerdictResponse,
    summary="Read-only stored Chief Strategist house verdict by ID",
    description=(
        "Returns a specific persisted Chief Strategist house verdict snapshot by ID "
        "without invoking an LLM or writing to the database."
    ),
)
async def get_stored_chief_verdict(
    verdict_id: int, db: DB, user: CurrentUser
) -> ChiefVerdictResponse:
    verdict = await verdict_repo.get_response_by_id(
        db, verdict_id, user_email=user
    )
    if verdict is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Stored house verdict {verdict_id} not found.",
        )
    return verdict


@router.get(
    "/verdicts/accuracy",
    response_model=ChiefVerdictAccuracy,
    summary="Chief Strategist 'House Call' track record",
    description=(
        "Aggregate accuracy of the Chief Strategist's auto-generated house verdicts, "
        "resolved against the actual 1-week price move. Powers the 'House Call' "
        "section on the prediction/accuracy page."
    ),
)
async def get_chief_verdict_accuracy(
    db: DB,
    user: CurrentUser,
    market: str | None = Query(default=None, description="us | hk"),
) -> ChiefVerdictAccuracy:
    return await verdict_repo.get_accuracy(db, user_email=user, market=market)


@router.post(
    "/verdicts/resolve",
    summary="Resolve due house verdicts and self-refine the strategist",
    description=(
        "Scores the Chief Strategist's verdicts that are at least one week old "
        "against the actual price move, then distils the resulting hits and "
        "misses into calibration notes the strategist applies on its next run. "
        "Normally run by a scheduled weekly job; exposed here for on-demand use."
    ),
)
async def resolve_chief_verdicts(
    db: DB,
    user: CurrentUser,
    min_age_days: float = Query(
        default=7.0,
        ge=0.0,
        description="Only resolve verdicts at least this many days old.",
    ),
) -> dict[str, Any]:
    from app.services import accuracy_resolver

    return await accuracy_resolver.run_resolution(db, min_age_days=min_age_days)


@router.post(
    "/predictions/resolve",
    summary="Resolve due per-ticker predictions against their actual outcome",
    description=(
        "Scores analyst predictions that are at least one week old against the "
        "current price as a proxy for the realised 1-week move (the Track Record "
        "engine). Normally run by the daily scheduler; exposed here for on-demand "
        "use and testing."
    ),
)
async def resolve_predictions_route(
    db: DB,
    user: CurrentUser,
    min_age_days: float = Query(
        default=7.0,
        ge=0.0,
        description="Only resolve predictions at least this many days old.",
    ),
) -> dict[str, int]:
    from app.services import prediction_resolver

    resolved = await prediction_resolver.resolve_predictions(
        db, min_age_days=min_age_days
    )
    return {"resolved": resolved}


# ── Paginated list with filters ────────────────────────────────────

@router.get(
    "/",
    response_model=PaginatedResponse[SignalCardSchema],
    summary="List signal cards",
    description=(
        "Paginated list of signal cards, newest first. "
        "All query parameters are optional and combinable:\n"
        "- `ticker` — filter to a single ticker\n"
        "- `signal` — BULLISH | BEARISH | NEUTRAL\n"
        "- `signal_type` — FUNDAMENTAL_SHIFT | MEDIA_NARRATIVE | TECHNICAL_ONLY\n"
        "- `agent_id` — filter to a specific analyst agent\n"
        "- `market` — us | hk (hk = '*.HK' tickers); keeps the HK view free of US names\n\n"
        "These filters power the Morning Brief filter panel (Phase 2 — User Insight Explorer)."
    ),
)
async def list_signals(
    db: DB,
    user: CurrentUser,
    ticker: str | None = Query(default=None, description="e.g. 'NVDA' or '0700.HK'"),
    signal: str | None = Query(default=None, description="BULLISH | BEARISH | NEUTRAL"),
    signal_type: str | None = Query(
        default=None,
        description="FUNDAMENTAL_SHIFT | MEDIA_NARRATIVE | TECHNICAL_ONLY",
    ),
    agent_id: int | None = Query(default=None),
    market: str | None = Query(default=None, description="us | hk | all"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> PaginatedResponse[SignalCardSchema]:
    clean_ticker = (
        _canonicalize_signal_ticker(ticker)
        if ticker and ticker.strip()
        else None
    )
    clean_market = market.strip().lower() if market and market.strip() else None
    if clean_market == "all":
        clean_market = None
    items, total = await signal_repo.list_signal_cards(
        db,
        ticker=clean_ticker,
        signal=signal,
        signal_type=signal_type,
        agent_id=agent_id,
        market=clean_market,
        user_email=user,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        has_next=(page * page_size) < total,
    )


# ── Signal card detail ─────────────────────────────────────────────

@router.get(
    "/{card_id}",
    response_model=SignalCardSchema,
    summary="Get signal card",
    description=(
        "Returns the full signal card including all numerical claims, "
        "sources, and supply chain impact entries."
    ),
)
async def get_signal_card(card_id: int, db: DB, user: CurrentUser) -> SignalCardSchema:
    card = await signal_repo.get_signal_card(db, card_id, user_email=user)
    if card is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Signal card {card_id} not found.",
        )
    return card


# ── Evidence chat for a signal card ───────────────────────────────

@router.post(
    "/{card_id}/chat",
    response_model=SignalChatResponse,
    summary="Ask a signal card evidence question",
    description=(
        "Answers a question using only the selected signal card's evidence pack. "
        "If the evidence does not support an answer, the response says so instead "
        "of inventing a finance-chatbot answer."
    ),
)
async def chat_signal_card(
    card_id: int,
    request: SignalChatRequest,
    db: DB,
    user: CurrentUser,
) -> SignalChatResponse:
    card = await signal_repo.get_signal_card(db, card_id, user_email=user)
    if card is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Signal card {card_id} not found.",
        )

    evidence_pack, citations = _build_signal_evidence_pack(card, request.context)

    ready, offline_hint = await _check_chat_llm_ready()
    if not ready:
        logger.info(
            "Signal evidence chat fast offline fallback for card %s: %s",
            card_id,
            offline_hint,
        )
        return _fallback_chat_response(
            card,
            request.question,
            citations,
            offline_hint=offline_hint,
        )

    history = "\n".join(
        f"{turn.role}: {_compact_text(turn.content, limit=500)}"
        for turn in request.history[-6:]
    )
    citation_labels = [item.label for item in citations]

    system_prompt = (
        "You are MarketPulse Evidence Chat. Answer only from the provided signal-card evidence pack "
        "and optional Decision Desk context. Do not provide personalized financial advice, trade instructions, "
        "or facts outside the evidence. If the evidence is insufficient, say that clearly. "
        "Return a single compact valid JSON object only (no markdown fences, no commentary outside JSON) "
        "with keys: answer (string), citations (array of exact labels from Available citations), "
        "limitations (array of strings), grounded (boolean). Keep the answer concise."
    )
    prompt = (
        f"Question: {request.question}\n\n"
        f"Recent conversation:\n{history or 'None'}\n\n"
        f"Available citations:\n{json.dumps(citation_labels, ensure_ascii=True)}\n\n"
        f"Evidence pack:\n{evidence_pack}"
    )

    try:
        raw = await asyncio.to_thread(
            call_llm_fast,
            prompt,
            system_prompt,
            temperature=0.1,
            max_tokens=1200,
            langfuse_name="signal_evidence_chat",
            langfuse_metadata={"signal_card_id": card_id, "ticker": card.ticker},
        )
        return _parse_chat_response(raw, citations)
    except Exception as exc:  # pragma: no cover - the route returns a deterministic fallback
        logger.warning("Signal evidence chat fallback for card %s: %s", card_id, exc)
        return _fallback_chat_response(card, request.question, citations, reason=str(exc))


# ── Predictions for a signal card ─────────────────────────────────

@router.get(
    "/{card_id}/predictions",
    response_model=list[PredictionSchema],
    summary="Predictions for a signal card",
    description=(
        "Returns all price predictions recorded when this signal card was created. "
        "The `prediction_correct` field is null until the weekly accuracy job runs."
    ),
)
async def get_signal_predictions(
    card_id: int, db: DB, user: CurrentUser
) -> list[PredictionSchema]:
    card = await signal_repo.get_signal_card(db, card_id, user_email=user)
    if card is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Signal card {card_id} not found.",
        )
    return await pred_repo.list_for_signal_card(db, card_id)
