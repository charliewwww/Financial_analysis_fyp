"""
Output Quality Gate — deterministic structural & integrity checks on LLM output.

Runs alongside numerical_validator.py in Layer 1 (zero LLM calls) to catch:
  1. REPETITION_LOOP (hard failure): degenerate token or phrase repetition loops
     (e.g., Gemma-4 repeating "a a a a..." endlessly).
  2. HORIZON_COPY_PASTE (warning): identical copy-pasted rationales across
     short/medium/long horizon blocks.
  3. INVALIDATION_CONTRADICTION (warning): invalidation_price placed on the wrong
     side of the current spot price (e.g., BULLISH with invalidation >= entry).
  4. MISSING_CITATIONS (warning): substantive research report containing zero
     [SOURCE: ...] inline citations.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

from utils.structured_call import extract_structured_call

# Single word/token repeated >= 8 consecutive times (e.g., "a a a a a a a a")
_WORD_LOOP_RE = re.compile(r"\b(\w+)\b(?:\s+\1){7,}", re.IGNORECASE)

# Short multi-word phrase (2-6 words, 10-80 chars) repeated >= 5 consecutive times
_PHRASE_LOOP_RE = re.compile(
    r"(\b\w+(?:\s+\w+){1,5}\b)(?:[\s,;:\-]+\1){4,}",
    re.IGNORECASE,
)

# Punctuation/symbol flood (25+ identical non-markdown-divider symbols)
_CHAR_FLOOD_RE = re.compile(r"([^\s\w\-=_*#`~])\1{24,}")

_SOURCE_TAG_RE = re.compile(r"\[SOURCE\s*:", re.IGNORECASE)
_NUMERIC_CITE_RE = re.compile(r"(?<!\]|\[)\[\d{1,2}\](?!\()")


@dataclass
class QualityIssue:
    code: str          # REPETITION_LOOP | HORIZON_COPY_PASTE | INVALIDATION_CONTRADICTION | MISSING_CITATIONS
    severity: str      # "HARD" | "WARNING"
    message: str

    @property
    def is_hard(self) -> bool:
        return self.severity == "HARD"


@dataclass
class OutputQualityReport:
    issues: list[QualityIssue] = field(default_factory=list)

    @property
    def has_hard_failure(self) -> bool:
        return any(issue.is_hard for issue in self.issues)

    @property
    def has_warnings(self) -> bool:
        return any(not issue.is_hard for issue in self.issues)

    @property
    def status(self) -> str:
        if self.has_hard_failure:
            return "FAILED"
        if self.has_warnings:
            return "PASSED WITH WARNINGS"
        return "PASSED"

    def issue_messages(self) -> list[str]:
        out = []
        for issue in self.issues:
            prefix = "❌" if issue.is_hard else "⚠️"
            out.append(f"{prefix} QUALITY [{issue.code}]: {issue.message}")
        return out

    def to_markdown(self) -> str:
        if not self.issues:
            return ""
        lines = ["## OUTPUT QUALITY GATE\n"]
        for msg in self.issue_messages():
            lines.append(f"- {msg}")
        lines.append(f"\n**Quality Gate Status: {self.status}**")
        return "\n".join(lines)


def _normalize_text(text: str) -> str:
    return " ".join(re.findall(r"[a-z0-9]+", (text or "").lower()))


def check_output_quality(
    analysis_text: str,
    structured_decision: dict[str, Any] | None = None,
    entry_price: float | None = None,
) -> OutputQualityReport:
    """Run deterministic structural quality checks on a generated analysis report."""
    text = analysis_text or ""
    issues: list[QualityIssue] = []

    # 1. Degenerate repetition loops -> HARD failure (triggers retry / rejection)
    word_match = _WORD_LOOP_RE.search(text)
    if word_match:
        snippet = word_match.group(0)[:60]
        issues.append(QualityIssue(
            code="REPETITION_LOOP",
            severity="HARD",
            message=f"Degenerate token repetition detected ({snippet!r}...).",
        ))
    else:
        phrase_match = _PHRASE_LOOP_RE.search(text)
        if phrase_match:
            snippet = phrase_match.group(1)[:60]
            issues.append(QualityIssue(
                code="REPETITION_LOOP",
                severity="HARD",
                message=f"Repeated phrase loop detected ({snippet!r} repeated 5+ times).",
            ))
        else:
            flood_match = _CHAR_FLOOD_RE.search(text)
            if flood_match:
                issues.append(QualityIssue(
                    code="REPETITION_LOOP",
                    severity="HARD",
                    message=f"Degenerate symbol flood detected ({flood_match.group(1)!r} x25+).",
                ))

    # Parse structured decision JSON if not supplied by caller
    decision = structured_decision if structured_decision is not None else extract_structured_call(text)

    # 2. Copy-pasted horizon rationales -> WARNING
    horizons = decision.get("horizons") if isinstance(decision, dict) else None
    if isinstance(horizons, dict):
        seen_whys: dict[str, str] = {}
        dup_pairs: list[tuple[str, str]] = []
        for h_key in ("short", "medium", "long"):
            item = horizons.get(h_key)
            if not isinstance(item, dict):
                continue
            stance = str(item.get("stance") or "").upper()
            if stance == "NO_EDGE":
                continue
            why_norm = _normalize_text(str(item.get("why") or ""))
            if len(why_norm) < 12:
                continue
            if why_norm in seen_whys:
                dup_pairs.append((seen_whys[why_norm], h_key))
            else:
                seen_whys[why_norm] = h_key
        if dup_pairs:
            pair_str = ", ".join(f"{a}/{b}" for a, b in dup_pairs)
            issues.append(QualityIssue(
                code="HORIZON_COPY_PASTE",
                severity="WARNING",
                message=f"Identical horizon rationale copy-pasted across {pair_str}.",
            ))

    # 3. Contradictory invalidation_price vs spot entry_price -> WARNING
    if isinstance(decision, dict) and entry_price is not None and entry_price > 0:
        inv_raw = decision.get("invalidation_price")
        signal = str(decision.get("signal") or "").strip().upper()
        try:
            inv_price = float(inv_raw) if inv_raw is not None else None
        except (TypeError, ValueError):
            inv_price = None
        if inv_price is not None and inv_price > 0:
            if signal in ("BULLISH", "BUY") and inv_price >= entry_price:
                issues.append(QualityIssue(
                    code="INVALIDATION_CONTRADICTION",
                    severity="WARNING",
                    message=(
                        f"BULLISH call sets invalidation_price=${inv_price:.2f} "
                        f"at or above current price=${entry_price:.2f}."
                    ),
                ))
            elif signal in ("BEARISH", "AVOID", "SELL") and inv_price <= entry_price:
                issues.append(QualityIssue(
                    code="INVALIDATION_CONTRADICTION",
                    severity="WARNING",
                    message=(
                        f"BEARISH call sets invalidation_price=${inv_price:.2f} "
                        f"at or below current price=${entry_price:.2f}."
                    ),
                ))

    # 4. Missing inline citations ([SOURCE: ...] or [1]/[2] catalog markers) on substantive reports -> WARNING
    has_citations = bool(_SOURCE_TAG_RE.search(text) or _NUMERIC_CITE_RE.search(text))
    if len(text) >= 400 and "## " in text and not has_citations:
        issues.append(QualityIssue(
            code="MISSING_CITATIONS",
            severity="WARNING",
            message="Substantive analysis report contains zero inline citations ([SOURCE: ...] or [1]).",
        ))

    return OutputQualityReport(issues=issues)
