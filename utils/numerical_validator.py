"""
Numerical Validator — programmatic fact-checking of LLM claims.

This is Layer 3 of the anti-hallucination pipeline:
    Layer 1: Source grounding (prompts require citations)
    Layer 2: RAG validation (vector DB cross-reference)
  → Layer 3: Numerical cross-check (THIS FILE)
    Layer 4: Self-correction loop (orchestrator retries)
    Layer 5: Confidence scoring (score_node)

HOW IT WORKS:
1. Extract numerical claims from the analysis text with non-overlapping span matching
2. Classify each claim using its local context (spot price vs 52W/SMA/support/target,
   total market cap/TTM revenue vs single-day moves or quarterly SEC filings)
3. Match each number to a ticker using local sentence context, falling back to ±3 lines
4. Compare against real Yahoo Finance / technical analysis data
5. Flag any deviation > NUMERICAL_TOLERANCE_PCT as a discrepancy

This is DETERMINISTIC — no LLM involved. Numbers either match or they don't.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from config.settings import NUMERICAL_TOLERANCE_PCT


# Only a confident miss on the spot price or a recent percent change may fail the
# card and trigger a second analyst pass. Technical levels (SMA, 52W high/low,
# support/resistance), RSI, margins and dollar figures are warnings or unchecked.
HARD_FAILURE_CLAIM_TYPES = {
    "price",
    "change_1w_pct",
    "change_1m_pct",
}

_UNCHECKED_CLAIM_TYPES = {
    "price_level",
    "money_delta",
    "money_historical",
    "margin_historical",
    "rsi_historical",
    "percent_generic",
}


# ── Data structures ───────────────────────────────────────────────

@dataclass
class ClaimCheck:
    """Result of checking a single numerical claim."""
    claim_text: str          # The raw text snippet containing the number
    claimed_value: float     # The number we extracted
    claim_type: str          # "price" | "week_52_high" | "sma_50" | "market_cap" | "pe_ratio" | ...
    ticker: str | None       # Which ticker we think this refers to
    actual_value: float | None = None  # Real value from data (None = can't check)
    deviation_pct: float | None = None  # How far off (None = can't compute)
    status: str = "UNCHECKED"  # VERIFIED | DISCREPANCY | UNCHECKED
    note: str = ""

    @property
    def is_error(self) -> bool:
        return self.status == "DISCREPANCY"

    @property
    def is_hard_error(self) -> bool:
        return self.is_error and self.claim_type in HARD_FAILURE_CLAIM_TYPES


@dataclass
class ValidationResult:
    """Complete result of numerical validation."""
    checks: list[ClaimCheck] = field(default_factory=list)
    status: str = ""  # PASSED | PASSED WITH WARNINGS | FAILED
    summary: str = ""

    @property
    def verified_count(self) -> int:
        return sum(1 for c in self.checks if c.status == "VERIFIED")

    @property
    def discrepancy_count(self) -> int:
        return sum(1 for c in self.checks if c.status == "DISCREPANCY")

    @property
    def unchecked_count(self) -> int:
        return sum(1 for c in self.checks if c.status == "UNCHECKED")

    @property
    def hard_discrepancy_count(self) -> int:
        return sum(1 for c in self.checks if c.is_hard_error)

    def to_markdown(self) -> str:
        """Format as Markdown for display in the UI."""
        lines = ["## PROGRAMMATIC VALIDATION RESULTS\n"]

        if not self.checks:
            lines.append("No numerical claims found to validate.\n")
            return "\n".join(lines)

        for check in self.checks:
            if check.status == "VERIFIED":
                icon = "✅"
            elif check.status == "DISCREPANCY":
                icon = "⚠️"
            else:
                icon = "❓"

            line = f"- {icon} **{check.status}**: "
            if check.ticker:
                line += f"`{check.ticker}` "
            line += f"{check.claim_type} = {_format_num(check.claimed_value, check.claim_type, check.ticker)}"

            if check.actual_value is not None:
                line += (f" → actual: {_format_num(check.actual_value, check.claim_type, check.ticker)}"
                         f" (off by {check.deviation_pct:+.1f}%)")
            if check.note:
                line += f"  *{check.note}*"
            lines.append(line)

        lines.append(f"\n**Overall: {self.status}**")
        lines.append(f"- Verified: {self.verified_count}")
        lines.append(f"- Discrepancies: {self.discrepancy_count}")
        lines.append(f"- Unchecked: {self.unchecked_count}")
        if self.summary:
            lines.append(f"\n{self.summary}")

        return "\n".join(lines)


# ── Main entry point ──────────────────────────────────────────────

def validate_numbers(
    analysis_text: str,
    prices: list[dict],
    technicals: list[dict] | None = None,
    tolerance_pct: float = NUMERICAL_TOLERANCE_PCT,
) -> ValidationResult:
    """
    Extract numerical claims from analysis and verify against real data.

    Args:
        analysis_text: The LLM-generated analysis report (Markdown)
        prices: Real stock data from Yahoo Finance
        technicals: Real technical analysis data
        tolerance_pct: Max allowed % deviation (default 5%)

    Returns:
        ValidationResult with per-claim verdicts and overall status
    """
    # Build lookup tables from real data
    price_lookup = _build_price_lookup(prices)
    ta_lookup = _build_ta_lookup(technicals) if technicals else {}
    all_tickers = set(price_lookup.keys()) | set(ta_lookup.keys())

    # Extract claims from text
    claims = _extract_numerical_claims(analysis_text, all_tickers)

    # Check each claim against real data
    for claim in claims:
        if not claim.ticker or (claim.ticker not in price_lookup and claim.ticker not in ta_lookup):
            claim.status = "UNCHECKED"
            claim.note = "No matching ticker data"
            continue

        real_data = price_lookup.get(claim.ticker, {})
        ta_data = ta_lookup.get(claim.ticker, {})

        _check_claim(claim, real_data, ta_data, tolerance_pct)

    # Determine overall status
    result = ValidationResult(checks=claims)
    total_checkable = result.verified_count + result.discrepancy_count
    hard_checkable = [
        c for c in result.checks
        if c.claim_type in HARD_FAILURE_CLAIM_TYPES
        and c.status in ("VERIFIED", "DISCREPANCY")
    ]
    if result.discrepancy_count == 0 and result.verified_count > 0:
        result.status = "PASSED"
        result.summary = f"All {result.verified_count} checkable claims verified within {tolerance_pct}% tolerance."
    elif result.hard_discrepancy_count:
        # One confident miss on price or a recent percent change is enough
        # to ask the analyst to look again.
        result.status = "FAILED"
        result.summary = (
            f"{result.hard_discrepancy_count}/{len(hard_checkable)} price or recent-move claims "
            f"deviate beyond {tolerance_pct}% tolerance. "
            f"{result.discrepancy_count} total discrepancies found."
        )
    elif result.discrepancy_count > 0:
        result.status = "PASSED WITH WARNINGS"
        result.summary = (f"{result.discrepancy_count} of {total_checkable} claims deviate "
                          f"more than {tolerance_pct}% from real data. "
                          f"Publishing with warnings because direct market data did not fail hard.")
    elif result.unchecked_count > 0 and total_checkable == 0:
        # All claims are unchecked — can't verify, but that's not a warning
        result.status = "PASSED"
        result.summary = (f"{result.unchecked_count} claims could not be cross-checked "
                          f"(no matching ticker data in this sector).")
    else:
        result.status = "PASSED"
        result.summary = "No checkable numerical claims found."

    return result


# ── Number extraction engine ──────────────────────────────────────

# Ordered from most specific to most general. Span tracking prevents any
# higher-priority match (e.g. "$4.94T", "EPS $8.26", "RSI (47.1)") from being
# partially re-matched by a lower-priority rule like bare `price`.
_PATTERNS = [
    # $1.5T / HK$1.5T / $4.94 trillion — check BEFORE bare prices
    (r'(?:HK)?\$(\d{1,4}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:[Tt]\b|trillion\b)', "market_cap_trillion"),
    # $1.5B / $150B / $22.39 billion — check BEFORE bare prices
    (r'(?:HK)?\$(\d{1,4}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:[Bb]\b|billion\b)', "market_cap_or_revenue"),
    # $150M / $477 million — check BEFORE bare prices
    (r'(?:HK)?\$(\d{1,6}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:[Mm]\b|million\b)', "revenue_million"),
    # EPS patterns: "EPS $5.23", "EPS of 5.23", "earnings per share of $8.26"
    # Run BEFORE bare price so EPS dollars are never misread as spot stock prices.
    (r'(?:\bEPS\b|earnings\s+per\s+share)\s*(?:of|:|is|at|=|\$)?\s*(?:HK)?\$?(\d{1,4}(?:\.\d{1,2})?)(?!\d|\.\d)', "eps"),
    # Bare dollar / HK$ stock prices ($130, $130.50, $1,235.56, HK$380.20).
    # Negative lookahead forbids trailing digits, decimals, or B/T/M/K suffixes so
    # "$4.94T" can never backtrack into "$4.9".
    (r'(?:HK)?\$(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d{1,5}(?:\.\d{1,2})?)(?!\d|\.\d|\s*(?:[BTMKbtmk]\b|billion\b|trillion\b|million\b|thousand\b))', "price"),
    # 1W: +5.2% or weekly change patterns
    (r'\b(?:1W|1w|week(?:ly)?|past\s+week)\s*[:=]?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1w_pct"),
    (r'\b(?:weekly|1-week|one.week)\s+(?:change|return|move|gain|loss)\s*(?:of|:)?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1w_pct"),
    # 1M: +5.2% or monthly change patterns
    (r'\b(?:1M|1m|month(?:ly)?|past\s+month)\s*[:=]?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1m_pct"),
    (r'\b(?:monthly|1-month|one.month)\s+(?:change|return|move|gain|loss)\s*(?:of|:)?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1m_pct"),
    # P/E ratio patterns — anchored with word boundary and slash/label so
    # unrelated prose like "type 1 diabetes" never matches "pe 1".
    (r'(?:\bforward\s+P/E\b|\bforward\s+PE\b)\s*(?:ratio\s*)?(?::|of|=|at|is)?\s*(\d{1,4}(?:\.\d{1,2})?)(?!\d|\.\d)', "forward_pe"),
    (r'\b(\d{1,4}(?:\.\d{1,2})?)x\s*forward\s+(?:P/E|PE(?:\s+(?:ratio|multiple))?)\b', "forward_pe"),
    (r'(?:\bP/E\b|\bPE\s+(?:ratio|multiple|of)\b|\bPE\s*[:=])\s*(?:ratio\s*)?(?::|of|=|at|is)?\s*(\d{1,4}(?:\.\d{1,2})?)(?!\d|\.\d)', "pe_ratio"),
    (r'\b(\d{1,4}(?:\.\d{1,2})?)x\s*(?:trailing\s+)?(?:P/E|PE\s+(?:ratio|multiple))\b', "pe_ratio"),
    # RSI patterns — handle "RSI(14) is neutral at 54.6", "RSI(14) is **71.4**",
    # "RSI (47.1)", and "RSI 66.4" without ever capturing the "14" period label!
    (r'\bRSI\s*(?:\(\s*14\s*\)|-14)\s*(?:[:=]|(?:is|at|of|near|around|stands|weakened|rose|fell|reset|cleanly|dropped|climbed|to|neutral|overbought|oversold|reading|\*{1,2})[\s\*]*){1,5}(\d{1,3}(?:\.\d{1,2})?)(?!\d|\.\d)', "rsi"),
    (r'\bRSI(?!\s*\(\s*14\s*\))\s*(?::|of|=|is\s+at|is|at)?\s*\(?(\d{1,3}(?:\.\d{1,2})?)(?!\d|\.\d)\)?', "rsi"),
    # MACD patterns
    (r'\bMACD\s*(?:signal|line)?\s*(?::|of|=|is|at)?\s*([+-]?\d{1,3}(?:\.\d{1,2})?)(?!\d|\.\d)', "macd"),
    # margin: 25.3% or margin of 25%
    (r'\b[Mm]argin\s*(?::|of|=|is|at)?\s*(\d{1,3}(?:\.\d{1,2})?)%', "margin"),
    # Revenue with plain numbers: revenue of 35.8 billion
    (r'\b[Rr]evenue\s+(?:of|:)?\s*(?:HK)?\$?(\d{1,4}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:[Bb]\b|billion\b)', "market_cap_or_revenue"),
    # Generic percentage (catch-all, lower priority) — LAST so specific patterns match first
    (r'([+-]?\d{1,3}\.\d{1,2})%', "percent"),
]


def _overlaps(span: tuple[int, int], used_spans: list[tuple[int, int]]) -> bool:
    s, e = span
    return any(s < ue and e > us for us, ue in used_spans)


def _extract_numerical_claims(text: str, known_tickers: set[str]) -> list[ClaimCheck]:
    """
    Pull every numerical claim from the analysis text and try to
    associate it with a ticker symbol.

    Uses local sentence context first (for multi-ticker lines), falling back to
    the line and a sliding window of ±3 lines so headings propagate cleanly.
    """
    claims = []
    lines = text.split("\n")
    solo_ticker = next(iter(known_tickers)) if len(known_tickers) == 1 else None

    for line_idx, line in enumerate(lines):
        if not line.strip():
            continue

        # Build a context window of ±3 lines for ticker matching
        context_start = max(0, line_idx - 3)
        context_end = min(len(lines), line_idx + 4)
        context_window = " ".join(lines[context_start:context_end])

        # Default line-level ticker
        default_line_ticker = _find_ticker_in_context(line, known_tickers)
        if default_line_ticker is None and _mentions_untracked_company_or_ticker(line, known_tickers):
            continue
        if default_line_ticker is None:
            default_line_ticker = _find_ticker_in_context(context_window, known_tickers)
        if default_line_ticker is None and solo_ticker is not None:
            default_line_ticker = solo_ticker

        used_spans: list[tuple[int, int]] = []

        for pattern, base_claim_type in _PATTERNS:
            for match in re.finditer(pattern, line, re.IGNORECASE):
                span = match.span()
                if _overlaps(span, used_spans):
                    continue

                raw_value = match.group(1).replace(",", "")
                try:
                    value = float(raw_value)
                except ValueError:
                    continue

                # Reserve the matched span so lower-priority rules cannot re-parse it
                used_spans.append(span)

                # Local sentence/clause ticker lookup so multi-ticker lines
                # ("NVDA is at $130. TSM is trading at $175.") attach accurately,
                # while competitor/benchmark clauses are never attributed to solo_ticker.
                clause = _local_clause(line, match.start(), match.end())
                subclause = _clip_to_subclause(line, match.start(), match.end(), left_pad=65, right_pad=45)
                local_ticker = _find_local_ticker(line, match.start(), match.end(), known_tickers)
                if local_ticker is None:
                    if _mentions_untracked_company_or_ticker(clause, known_tickers):
                        continue
                    if _mentions_benchmark_or_macro(subclause, known_tickers):
                        continue
                    if (
                        base_claim_type in ("change_1w_pct", "change_1m_pct", "percent")
                        and _mentions_benchmark_or_macro(clause, known_tickers)
                    ):
                        continue
                    claim_ticker = default_line_ticker
                else:
                    if _find_ticker_in_context(subclause, known_tickers) is None:
                        if (
                            _mentions_untracked_company_or_ticker(subclause, known_tickers)
                            or _mentions_benchmark_or_macro(subclause, known_tickers)
                        ):
                            continue
                    elif (
                        base_claim_type in ("change_1w_pct", "change_1m_pct", "percent")
                        and _mentions_benchmark_or_macro(clause, known_tickers)
                    ):
                        continue
                    claim_ticker = local_ticker

                claim_type = base_claim_type

                # Adjust for B/T/M suffixes and classify using local context
                if claim_type == "market_cap_or_revenue":
                    value *= 1e9
                    claim_type = _money_kind(line, match.start(), match.end())
                elif claim_type == "market_cap_trillion":
                    value *= 1e12
                    claim_type = _money_kind(line, match.start(), match.end())
                elif claim_type == "revenue_million":
                    value *= 1e6
                    claim_type = _money_kind(line, match.start(), match.end())
                elif claim_type == "price":
                    if not (0.5 < value < 25000):
                        continue  # Skip implausible stock prices
                    claim_type = _classify_price_claim(line, match.start(), match.end())
                elif claim_type == "rsi":
                    before_rsi = line[max(0, match.start() - 35):match.start()].lower()
                    if re.search(
                        r'\b(?:off|from|prior|previous|last\s+week(?:\'?s)?|prior\s+week(?:\'?s)?|bounce\s+off|rebound\s+from|recovered\s+from)\s+$',
                        before_rsi,
                    ):
                        claim_type = "rsi_historical"
                elif claim_type == "margin":
                    tight_margin = _clip_to_subclause(line, match.start(), match.end(), left_pad=45, right_pad=30).lower()
                    if (
                        _is_historical_or_estimated(line, match.start(), match.end())
                        or _is_segment_metric(tight_margin)
                    ):
                        claim_type = "margin_historical"
                elif claim_type == "percent":
                    # Only classify a generic % as margin when "margin" (or "GM") is in the
                    # same tight subclause without competing non-margin return/move cues.
                    tight_pct = _clip_to_subclause(line, match.start(), match.end(), left_pad=48, right_pad=28)
                    local_pct = tight_pct.lower()
                    has_margin_word = ("margin" in local_pct) or (re.search(r'\bgm\b', local_pct) is not None)
                    signed_delta = match.group(1).startswith(("+", "-"))
                    if has_margin_word and not signed_delta and not _has_non_margin_pct_cue(local_pct):
                        if (
                            _is_historical_or_estimated(line, match.start(), match.end())
                            or _is_segment_metric(local_pct)
                        ):
                            claim_type = "margin_historical"
                        else:
                            claim_type = "margin"
                    else:
                        claim_type = "percent_generic"

                # Get surrounding context for the claim text (clause-clipped for margins
                # so an adjacent clause's "net margin" cannot override "gross margin" / "GM").
                if claim_type in ("margin", "margin_historical"):
                    context = _clip_to_subclause(line, match.start(), match.end(), left_pad=40, right_pad=30).strip()
                else:
                    start = max(0, match.start() - 35)
                    end = min(len(line), match.end() + 35)
                    context = line[start:end].strip()

                claims.append(ClaimCheck(
                    claim_text=context,
                    claimed_value=value,
                    claim_type=claim_type,
                    ticker=claim_ticker,
                ))

    # Deduplicate: same value + same ticker + same type = one claim
    seen = set()
    unique = []
    for c in claims:
        key = (c.ticker, c.claim_type, round(c.claimed_value, 2))
        if key not in seen:
            seen.add(key)
            unique.append(c)

    return unique


def _local_clause_bounds(line: str, start: int, end: int) -> tuple[int, int]:
    """Return (clause_start, clause_end) for the sentence/clause enclosing [start, end)."""
    left_break = max(line.rfind(". ", 0, start), line.rfind("; ", 0, start))
    clause_start = left_break + 2 if left_break != -1 else max(0, start - 70)
    right_candidates = [idx for idx in (line.find(". ", end), line.find("; ", end)) if idx != -1]
    clause_end = min(right_candidates) if right_candidates else min(len(line), end + 50)
    return clause_start, clause_end


def _local_clause(line: str, start: int, end: int) -> str:
    """Return the sentence/clause immediately enclosing [start, end)."""
    clause_start, clause_end = _local_clause_bounds(line, start, end)
    return line[clause_start:clause_end]


def _last_ticker_in(snippet: str, known_tickers: set[str]) -> str | None:
    best_pos = -1
    best_ticker = None
    for ticker in known_tickers:
        for pat in _ticker_patterns(ticker):
            for m in re.finditer(pat, snippet, re.IGNORECASE):
                if m.start() > best_pos:
                    best_pos = m.start()
                    best_ticker = ticker
    return best_ticker


def _find_local_ticker(line: str, start: int, end: int, known_tickers: set[str]) -> str | None:
    """Find the closest known ticker mentioned in the same clause before or around the match."""
    clause_start, clause_end = _local_clause_bounds(line, start, end)
    clause = line[clause_start:clause_end]
    # 1. Prefer the last known ticker mentioned *before* the number in the same clause
    before_in_clause = line[max(clause_start, start - 70):start]
    found = _last_ticker_in(before_in_clause, known_tickers)
    if found is not None:
        return found

    # 2. If this clause introduces an untracked company or benchmark before the number
    #    (e.g. "0700.HK at HK$341; AMD trades at $150"), do NOT reach back across '; '
    if (
        _mentions_untracked_company_or_ticker(before_in_clause, known_tickers)
        or _mentions_benchmark_or_macro(before_in_clause, known_tickers)
    ):
        return None

    # 3. Check immediately after the number within the same subclause (do not steal
    #    a ticker from a following coordinate clause like "... at 54.6 and LLY ...")
    after_sub = line[end:clause_end]
    for sep in (", ", " and ", " while ", " whereas ", " but ", " vs ", " vs. ", " versus "):
        pos = after_sub.lower().find(sep)
        if pos != -1:
            after_sub = after_sub[:pos]
    found_after = _find_ticker_in_context(after_sub, known_tickers)
    if found_after is not None:
        return found_after

    # 4. If the clause itself names an untracked company/benchmark, do not inherit prior ticker
    if (
        _mentions_untracked_company_or_ticker(clause, known_tickers)
        or _mentions_benchmark_or_macro(clause, known_tickers)
    ):
        return None

    # 5. Otherwise inherit the closest preceding known ticker within 70 chars
    #    (e.g. "NVDA trades at $204.87 ...; RSI(14) is neutral at 54.6")
    before_window = line[max(0, start - 70):start]
    return _last_ticker_in(before_window, known_tickers)


def _ticker_patterns(ticker: str) -> list[str]:
    esc = re.escape(ticker)
    return [
        rf'(?<![A-Za-z0-9]){esc}(?![A-Za-z0-9])',
        rf'\${esc}(?![A-Za-z0-9])',
        rf'\({esc}\)',
    ]


def _name_matches(name: str, text: str) -> bool:
    if not name:
        return False
    if any(ord(ch) > 127 for ch in name):
        return name in text
    return re.search(rf'(?<![A-Za-z0-9]){re.escape(name)}(?![A-Za-z0-9])', text, re.IGNORECASE) is not None


def _find_ticker_in_context(line: str, known_tickers: set[str]) -> str | None:
    """
    Find the most likely ticker symbol mentioned in a line of text.

    Checks both explicit ticker mentions (NVDA, $NVDA, 0700.HK) and common
    company name → ticker mappings (English & Chinese).
    """
    for ticker in known_tickers:
        for pat in _ticker_patterns(ticker):
            if re.search(pat, line, re.IGNORECASE):
                return ticker

    for ticker in known_tickers:
        names = _TICKER_COMPANY_NAMES.get(ticker, [])
        for name in names:
            if _name_matches(name, line):
                return ticker

    return None


_BENCHMARK_INDEX_SYMBOLS: tuple[str, ...] = (
    "HSI", "HSCEI", "HSTECH", "SPX", "SPY", "QQQ", "IWM",
    "SOX", "SOXX", "SMH", "XLK", "XLF", "XLE", "VIX", "DXY",
)

_BENCHMARK_MACRO_RE = re.compile(
    r"(?:"
    r"\bhang\s+seng\b|\bs&p\s*500\b|\bnasdaq(?:\s*100)?\b|\bdow\s+jones\b|"
    r"\brussell\s*2000\b|\bnikkei(?:\s*225)?\b|\bkospi\b|\bcsi\s*300\b|\bftse\s*100\b|"
    r"\bfed\b|\bfomc\b|\bfederal\s+reserve\b|\bfed\s+funds\b|"
    r"\bgdp\b|\bcpi\b|\bpce\b|\bppi\b|\bdgs10\b|\bdgs2\b|\bunrate\b|"
    r"\btreasury\s+yield\b|\b10-?(?:year|yr|y)\s+yield\b|\bnonfarm\s+payroll\b|"
    r"\brelative\s+strength\b|\bexcess\s+return\b|"
    r"\b(?:against|vs\.?|versus)\s+(?:the\s+)?benchmark\b|\bbenchmark\s*\("
    r")",
    re.IGNORECASE,
)


def _mentions_benchmark_or_macro(text: str, known_tickers: set[str]) -> bool:
    """True when text cites a broad index, benchmark relative return, or macro series."""
    upper_known = {t.upper() for t in known_tickers}
    for m in re.finditer(r'\^[A-Za-z0-9._-]+', text):
        if m.group(0).upper() not in upper_known:
            return True
    for sym in _BENCHMARK_INDEX_SYMBOLS:
        if sym in upper_known:
            continue
        if re.search(rf'(?<![A-Za-z0-9]){re.escape(sym)}(?![A-Za-z0-9])', text, re.IGNORECASE):
            return True
    return _BENCHMARK_MACRO_RE.search(text) is not None


def _mentions_untracked_company_or_ticker(line: str, known_tickers: set[str]) -> bool:
    """Avoid assigning another company's numbers to the focus ticker."""
    upper_known = {t.upper() for t in known_tickers}
    for ticker, names in _TICKER_COMPANY_NAMES.items():
        if ticker.upper() in upper_known:
            continue
        for pat in _ticker_patterns(ticker):
            if re.search(pat, line, re.IGNORECASE):
                return True
        for name in names:
            if _name_matches(name, line):
                return True
    for m in re.finditer(r'(?<![A-Za-z0-9])\d{4,5}\.HK(?![A-Za-z0-9])', line, re.IGNORECASE):
        if m.group(0).upper() not in upper_known:
            return True
    return False


# Common company name → ticker mappings for better claim association & RSS queries
_TICKER_COMPANY_NAMES: dict[str, list[str]] = {
    # US semiconductors, cloud & AI
    "NVDA": ["NVIDIA", "Nvidia"],
    "TSM": ["TSMC", "Taiwan Semiconductor"],
    "AMD": ["Advanced Micro"],
    "INTC": ["Intel"],
    "AVGO": ["Broadcom"],
    "QCOM": ["Qualcomm"],
    "ASML": ["ASML"],
    "MU": ["Micron"],
    "MRVL": ["Marvell"],
    "ARM": ["Arm Holdings"],
    "SMCI": ["Super Micro", "Supermicro"],
    "CEG": ["Constellation Energy"],
    "MSFT": ["Microsoft"],
    "GOOGL": ["Google", "Alphabet"],
    "META": ["Meta Platforms", "Facebook"],
    "AMZN": ["Amazon"],
    "AAPL": ["Apple"],
    "TSLA": ["Tesla"],
    "ORCL": ["Oracle"],
    "CRM": ["Salesforce"],
    "PLTR": ["Palantir"],
    "PANW": ["Palo Alto Networks", "Palo Alto"],
    "CRWD": ["CrowdStrike"],
    # US biotech, healthcare, consumer & financials
    "LLY": ["Eli Lilly", "Lilly"],
    "RXRX": ["Recursion Pharmaceuticals", "Recursion"],
    "UNH": ["UnitedHealth"],
    "JPM": ["JPMorgan", "JP Morgan"],
    "XOM": ["ExxonMobil", "Exxon"],
    "COST": ["Costco"],
    "WMT": ["Walmart"],
    "NFLX": ["Netflix"],
    # Aerospace, defense & optical networking
    "RKLB": ["Rocket Lab"],
    "BA": ["Boeing"],
    "LMT": ["Lockheed Martin", "Lockheed"],
    "RTX": ["Raytheon", "RTX Corp"],
    "NOC": ["Northrop Grumman", "Northrop"],
    "SPCE": ["Virgin Galactic"],
    "RDW": ["Redwire"],
    "ASTS": ["AST SpaceMobile"],
    "GSAT": ["Globalstar"],
    "LITE": ["Lumentum"],
    "COHR": ["Coherent"],
    "CIENA": ["Ciena"],
    "CIEN": ["Ciena"],
    "ANET": ["Arista Networks", "Arista"],
    "KEYS": ["Keysight"],
    "VIAV": ["VIAV Solutions", "VIAV"],
    "INFN": ["Infinera"],
    "IIVI": ["II-VI"],
    "FNSR": ["Finisar"],
    # Hong Kong (HKEX) blue chips & China tech (English + Traditional/Simplified Chinese)
    "0700.HK": ["Tencent", "騰訊", "腾讯"],
    "9988.HK": ["Alibaba", "阿里巴巴"],
    "1299.HK": ["AIA", "友邦"],
    "0005.HK": ["HSBC", "滙豐", "汇丰"],
    "3690.HK": ["Meituan", "美團", "美团"],
    "1810.HK": ["Xiaomi", "小米"],
    "0388.HK": ["HKEX", "港交所"],
    "1211.HK": ["BYD", "比亞迪", "比亚迪"],
    "0941.HK": ["China Mobile", "中國移動", "中移動"],
    "0981.HK": ["SMIC", "中芯國際", "中芯国际"],
    "9618.HK": ["JD.com", "京東", "京东"],
    "9888.HK": ["Baidu", "百度"],
}


# ── Claim classification helpers ──────────────────────────────────

def company_name_for(ticker: str) -> str:
    """First public company name for a ticker, or empty when we do not know it."""
    names = _TICKER_COMPANY_NAMES.get(str(ticker or "").upper(), [])
    return names[0] if names else ""


def company_names_for(ticker: str) -> list[str]:
    """All known English and CJK company names for a ticker."""
    return list(_TICKER_COMPANY_NAMES.get(str(ticker or "").upper(), []))


_PRICE_LEVEL_CUES = (
    "target", "stop-loss", "stop loss", "stop at", "invalidation", "invalidate",
    "break below", "break above", "below ", "above ", "reclaim", "retest",
    "re-test", "pullback", "dip to", "rally to", "move toward", "move to ",
    "toward ", "towards ", "downside to", "upside to",
    "drop to", "fall to", "cut to", "raised to", "implying", "implied",
    "average price", "repurchase", "buyback",
    "versus ", "vs ", "vs. ", "earnings per share", "eps", "dividend", "asp",
    "floor", "ceiling", "pivot", "peak", "prior ", "trough", "estimate",
    "guidance", "consensus", "fair value", "intrinsic", "entry ", "exit ",
)

_NON_STOCK_UNIT_RE = re.compile(
    r"^\+?\s*/\s*(?:month|mo\b|year|yr\b|week|wk\b|day|unit|token|gpu|wafer|dose|patient)",
    re.IGNORECASE,
)

_MONEY_DELTA_CUES = (
    "decline", "decrease", "decreased", "increase", "increased",
    "drop", "dropped", "rout", "loss", "lost", "fall", "wipeout",
    "wiped", "erased", "shaved", "shed", "shedding", "shrank",
    "created", "added", "gained", "gain ",
    "swing", "change", "buyback", "repurchase", "capex", "spending",
    "investment", "deal", "contract", "order", "backlog", "guidance",
    "run-rate", "run rate", "annualized", "fine", "tariff", "debt", "cash",
    "net income", "profit", "earnings", "ebitda", "free cash flow", "fcf",
    "in market value", "market value created", "estimate", "target",
    "by $", "represents ~$", "represents $", "peak valuation",
)

_HISTORICAL_PERIOD_RE = re.compile(
    r"(?:\bQ[1-4]\b|\bquarter(?:ly)?\b|\b10-Q\b|\b10-K\b|\bFY\s*20\d{2}\b|"
    r"\bItem\s+[12]A?\b|\bp\.\s*\d+\b|"
    r"\bin\s+20(?:1\d|2\d)\b|\b20(?:1\d|2\d)\s+revenue\b|\byear\s+ago\b|"
    r"\bprior\s+year\b|\bexpansion\s+from\b|\bexpanding\s+to\b|\[estimate)",
    re.IGNORECASE,
)

_SEGMENT_METRIC_CUES = (
    "data center", "datacenter", "automotive", "megapack", "energy storage",
    "cloud ", "gaming ", "advertising", "services ", "segment",
    "core local", "local commerce", "new initiatives", "keeta",
    "life & health", "vonb", "incretin", "mounjaro", "zepbound",
)

_NON_MARGIN_PCT_CUES = (
    "yield", "treasury", "rate", "cpi", "inflation", "gdp", "unemployment",
    "drop", "rally", "gain", "return", "weekly", "monthly", "yoy", "qoq",
    "from high", "from 52", "move", "decline", "growth", "surged", "fell",
    "above sma", "below sma", "1w", "1m", "3m", "settled", "bps",
)


_TECH_PRICE_PATTERNS: list[tuple[str, str]] = [
    (r'52[\s-]?w(?:eek|k)?\s+high', "week_52_high"),
    (r'52[\s-]?w(?:eek|k)?\s+low', "week_52_low"),
    (r'(?:200[\s-]?day\s+(?:sma|ma|moving\s+average)|sma(?:\s*\(\s*200\s*\)|[\s_-]?200\b))', "sma_200"),
    (r'(?:50[\s-]?day\s+(?:sma|ma|moving\s+average)|sma(?:\s*\(\s*50\s*\)|[\s_-]?50\b))', "sma_50"),
    (r'(?:20[\s-]?day\s+(?:sma|ma|moving\s+average)|sma(?:\s*\(\s*20\s*\)|[\s_-]?20\b))', "sma_20"),
    (r'\batr\s*(?:\(\d+\))?', "atr_14"),
    (r'\bsupport\b', "support_level"),
    (r'\bresistance\b', "resistance_level"),
]

_SPECIFIC_TECH_LABELS: frozenset[str] = frozenset({
    "sma_20",
    "sma_50",
    "sma_200",
    "week_52_high",
    "week_52_low",
})

_GENERIC_LEVEL_LABELS: frozenset[str] = frozenset({
    "support_level",
    "resistance_level",
})

# Words between a specific indicator (e.g. "50-day SMA") and a generic role
# ("support"/"resistance") that signal movement toward a DIFFERENT level rather
# than the indicator itself acting as support/resistance (e.g. "broke below its
# 50-day SMA to test key support at $119.22").
_LEVEL_TRANSITION_WORDS: frozenset[str] = frozenset({
    # Directional / sequential / contrast connectors
    "to", "before", "until", "till", "ahead", "than", "but", "yet",
    "unless", "except", "despite", "amid", "amidst", "between", "through",
    "across", "past", "behind", "near", "around", "off", "without",
    # Action / approach verbs separating two levels
    "test", "tests", "testing", "retest", "retests", "retesting",
    "face", "faces", "facing", "eye", "eyes", "eyeing",
    "approach", "approaches", "approaching",
    "challenge", "challenges", "challenging",
    "confront", "confronts", "confronting",
    "hit", "hits", "hitting", "reach", "reaches", "reaching",
    "target", "targets", "targeting", "nears", "nearing",
    "head", "heads", "heading", "move", "moves", "moving",
    "push", "pushes", "pushing", "pull", "pulls", "pulling",
    "fall", "falls", "falling", "drop", "drops", "dropping",
    "rise", "rises", "rising", "rally", "rallies", "rallying",
    "slide", "slides", "sliding", "climb", "climbs", "climbing",
    "break", "breaks", "breaking", "reclaim", "reclaims", "reclaiming",
    "leave", "leaves", "leaving", "open", "opens", "opening",
    "expose", "exposes", "exposing", "unlock", "unlocks", "unlocking",
})


def _is_same_level_phrase(between: str) -> bool:
    """True when text between a specific indicator and support/resistance stays in the same role phrase."""
    cleaned = re.sub(r'[\*_`()/:–—]+', ' ', between).strip()
    if not cleaned:
        return True
    tokens = [tok.strip("-,.") for tok in cleaned.split() if tok.strip("-,.")]
    if len(tokens) > 6:
        return False
    return not any(tok in _LEVEL_TRANSITION_WORDS for tok in tokens)

_POST_PRICE_LEVEL_PATTERNS: list[tuple[str, str]] = [
    (r'\bprice\s+target\b', "price_level"),
    (r'\btarget\b', "price_level"),
    (r'\bstop[\s-]?loss\b', "price_level"),
    (r'\bstop\b', "price_level"),
    (r'\bfloor\b', "price_level"),
    (r'\bceiling\b', "price_level"),
    (r'\blevel\b', "price_level"),
]

# Prepositions, conjunctions, verbs, adverbs, and relative/comparison words that
# introduce a separate clause or following price rather than post-modifying the
# current price (e.g. "HK$341.0 against immediate resistance at HK$359.2").
_POST_NON_MODIFIER_WORDS: frozenset[str] = frozenset({
    # Prepositions & comparatives
    "against", "above", "below", "under", "over", "beneath", "near", "around",
    "toward", "towards", "vs", "vs.", "versus", "from", "off", "to", "into",
    "onto", "at", "of", "on", "in", "with", "without", "despite", "amid",
    "amidst", "for", "by", "through", "across", "between", "beyond", "within",
    "past", "behind", "via", "per", "like", "unlike", "than",
    # Conjunctions & relatives
    "and", "or", "nor", "but", "yet", "so", "while", "whereas", "as", "if",
    "when", "where", "which", "that", "who", "whose", "after", "before",
    "until", "till", "since", "though", "although", "then", "not", "no",
    # Auxiliaries & common market-action verbs / participles
    "is", "are", "was", "were", "be", "being", "been", "has", "have", "had",
    "can", "could", "may", "might", "will", "would", "shall", "should", "must",
    "do", "does", "did",
    "remains", "remain", "stays", "stay", "sits", "sit", "sitting",
    "trades", "trade", "trading", "holds", "hold", "holding",
    "faces", "face", "facing", "tests", "test", "testing",
    "approaches", "approach", "approaching", "challenges", "challenge", "challenging",
    "confronts", "confronting", "bounces", "bounce", "bouncing",
    "rebounds", "rebound", "rebounding", "breaks", "break", "breaking",
    "reclaims", "reclaim", "reclaiming", "retests", "retest", "retesting",
    "closes", "close", "closing", "moves", "move", "moving",
    "heads", "head", "heading", "pushes", "push", "pushing",
    "pulls", "pull", "pulling", "falls", "fall", "falling",
    "drops", "drop", "dropping", "rises", "rise", "rising",
    "rallies", "rally", "rallying", "slides", "slide", "sliding",
    "climbs", "climb", "climbing", "nears", "nearing",
    "eyes", "eyeing", "targets", "targeting", "caps", "capped", "capping",
    "blocks", "blocked", "blocking", "meets", "met", "meeting",
    "hits", "hit", "hitting", "sees", "seen", "leaves", "keeps",
    "puts", "sets", "marks", "signals", "triggers", "confirms", "invalidates",
    "implies", "suggests", "reflects", "indicates", "shows", "offers",
    "creates", "forms", "builds",
    # Adverbs / directional particles
    "still", "well", "far", "just", "now", "currently", "significantly",
    "slightly", "sharply", "modestly", "decisively", "cleanly", "firmly",
    "roughly", "nearly", "almost", "barely", "only", "even", "also",
    "already", "down", "up", "back", "out", "away", "higher", "lower",
})

# Determiners cannot start a bare post-positional qualifier ("$341.0 the support"),
# though they can appear inside a parenthetical label ("HK$345.06 (the 20-day SMA)").
_BARE_POST_FORBIDDEN_DETERMINERS: frozenset[str] = frozenset({
    "the", "a", "an", "its", "their", "our", "my", "his", "her",
    "this", "these", "those", "such", "some", "any", "each", "every",
    "all", "both",
})

# Detects when a label after the current price actually introduces a FOLLOWING price
# (e.g. "resistance at HK$359.2", "50-day SMA of HK$376.66", "resistance $210",
# "support level near HK$334.4", "resistance (HK$359.2)").
_INTRODUCES_NEXT_PRICE_RE = re.compile(
    r'^\s*'
    r'(?:[\*_`]+)?'
    r'(?:\s*(?:level|zone|area|band|line|mark|price|threshold|barrier|cap|floor|ceiling))?'
    r'(?:\s+(?:is|are|sits|stands|lies|remains|currently|now|located|pegged|set|seen|found|placed)){0,2}'
    r'(?:\s*(?::|=|\(|at\b|of\b|near\b|around\b|circa\b))?'
    r'\s*(?:the\s+)?(?:roughly\s+|about\s+|approximately\s+|~)?\s*'
    r'(?:[\*_`]+)?\s*(?:hk)?\$\d',
    re.IGNORECASE,
)

# Bridges connecting a generic post-positional role ("resistance"/"support") to a
# specific indicator describing the SAME price level (e.g. "$173.92 resistance at 50-day SMA",
# "$139.31 (support / 20-day SMA)", "$139.31 support (20-day SMA)").
_POST_GENERIC_TO_SPECIFIC_BRIDGE_RE = re.compile(
    r'^\s*'
    r'(?:[\*_`]+)?'
    r'(?:\s+(?:level|zone|line|band|area|mark|floor|ceiling)\b)?'
    r'\s*'
    r'(?:'
        r'\b(?:at|on|of|from|via)\s+(?:the\s+|its\s+)?'
        r'|[/\-–—:]\s*(?:the\s+|its\s+)?'
    r')'
    r'(?:[\*_`]+)?',
    re.IGNORECASE,
)

_POST_GENERIC_PAREN_OPEN_RE = re.compile(
    r'^\s*(?:[\*_`]+)?(?:\s+(?:level|zone|line|band|area|mark|floor|ceiling)\b)?\s*\(\s*(?:the\s+|its\s+)?(?:[\*_`]+)?',
    re.IGNORECASE,
)

_POST_PAREN_CLOSE_ONLY_RE = re.compile(
    r'^\s*(?:[\*_`]+)?(?:\s+(?:support|resistance|level|zone|line|band)\b)?\s*\)',
    re.IGNORECASE,
)


def _match_post_positional(
    raw_after: str,
    patterns: list[tuple[str, str]],
) -> str | None:
    """Match a post-positional qualifier that directly modifies the current price.

    Accepts ONLY:
      1. Parenthetical labels immediately after the price, e.g.
         ``HK$345.06 (20-day SMA)``, ``HK$359.2 (immediate resistance)``.
      2. Bare post-positional labels immediately after the price with 0-2
         adjective modifiers, e.g. ``$207.20 resistance``,
         ``$186.34 support level``, ``$1,102.40 SMA20 support``.

    Rejects any label preceded by a preposition/conjunction/verb introducing
    another phrase (``against``, ``below``, ``toward``, ``vs``, ``facing``, ...)
    or followed by a preposition/value introducing a FOLLOWING price
    (``at HK$359.2``, ``of HK$376.66``, ``$210``).
    """
    # Strip optional closing markdown emphasis immediately after the price
    tail = re.sub(r'^[\*_`]+', '', raw_after)
    if not tail:
        return None

    is_paren = False
    paren_match = re.match(r'^\s*\(', tail)
    if paren_match:
        is_paren = True
        inner_start = paren_match.end()
        inner = tail[inner_start:]
        # Ignore relative percentage-distance / return parentheticals like "(+6.7% above SMA50)"
        if re.match(r'^\s*[+-]?\d+(?:\.\d+)?\s*%', inner):
            return None
        cut_positions = [
            pos for pos in (
                inner.find(")"),
                inner.find(", "),
                inner.find("; "),
                inner.find(". "),
            )
            if pos != -1
        ]
        next_dollar = re.search(r'(?:hk)?\$\d', inner)
        if next_dollar:
            cut_positions.append(next_dollar.start())
        search_end = min(cut_positions) if cut_positions else min(len(inner), 45)
        search_slice = inner[:search_end]
        slice_offset = inner_start
    else:
        # Bare post-positional qualifiers must follow whitespace (not punctuation like ',', ';', '—')
        if not tail[0].isspace():
            return None
        cut_positions = [
            pos for pos in (
                tail.find(". "),
                tail.find("; "),
                tail.find(", "),
                tail.find(":"),
                tail.find("—"),
                tail.find("–"),
                tail.find(" - "),
                tail.find("("),
                tail.find(")"),
                tail.find("/"),
                tail.find("|"),
            )
            if pos != -1
        ]
        next_dollar = re.search(r'(?:hk)?\$\d', tail)
        if next_dollar:
            cut_positions.append(next_dollar.start())
        search_end = min(cut_positions) if cut_positions else min(len(tail), 45)
        search_slice = tail[:search_end]
        slice_offset = 0

    # Mask the English idiom "path of least resistance"
    masked_slice = re.sub(
        r'\bpath\s+of\s+least\s+resistance\b',
        lambda m: " " * len(m.group(0)),
        search_slice,
    )

    valid_matches: list[tuple[int, int, str]] = []
    max_prefix_words = 3 if is_paren else 2

    for pat, label in patterns:
        for m in re.finditer(pat, masked_slice):
            prefix = search_slice[:m.start()].strip()
            prefix = re.sub(r'[\*_`]+', '', prefix).strip()
            if prefix and re.search(r'[^a-z0-9\s-]', prefix):
                continue
            tokens = prefix.split() if prefix else []
            if len(tokens) > max_prefix_words:
                continue
            if any(tok in _POST_NON_MODIFIER_WORDS for tok in tokens):
                continue
            if not is_paren and any(tok in _BARE_POST_FORBIDDEN_DETERMINERS for tok in tokens):
                continue

            # Reject if this label actually introduces a FOLLOWING price
            abs_end = slice_offset + m.end()
            if _INTRODUCES_NEXT_PRICE_RE.match(tail[abs_end:]):
                continue

            valid_matches.append((m.start(), m.end(), label))

    if not valid_matches:
        return None

    _, best_end, best_label = min(valid_matches, key=lambda item: item[0])

    # When a generic role ("support"/"resistance") matches inside the same
    # post-positional qualifier as a specific indicator (SMA / 52W high/low),
    # prefer the specific indicator so dynamic moving-average support/resistance
    # is verified against that indicator instead of static 60-day support/resistance.
    if best_label in _GENERIC_LEVEL_LABELS:
        specific_valid = [item for item in valid_matches if item[2] in _SPECIFIC_TECH_LABELS]
        if specific_valid:
            return min(specific_valid, key=lambda item: item[0])[2]

        after_gen = tail[slice_offset + best_end:]
        bridge_match = _POST_GENERIC_TO_SPECIFIC_BRIDGE_RE.match(after_gen)
        if bridge_match is None and is_paren:
            bridge_match = re.match(r'^\s*,\s*(?:the\s+|its\s+)?(?:[\*_`]+)?', after_gen)
        if bridge_match is not None:
            rest = after_gen[bridge_match.end():]
            for pat, label in patterns:
                if label not in _SPECIFIC_TECH_LABELS:
                    continue
                spec_m = re.match(pat, rest)
                if spec_m is not None and not _INTRODUCES_NEXT_PRICE_RE.match(rest[spec_m.end():]):
                    return label

        paren_open = _POST_GENERIC_PAREN_OPEN_RE.match(after_gen) if not is_paren else None
        if paren_open is not None:
            rest = after_gen[paren_open.end():]
            for pat, label in patterns:
                if label not in _SPECIFIC_TECH_LABELS:
                    continue
                spec_m = re.match(pat, rest)
                if spec_m is not None:
                    after_spec = rest[spec_m.end():]
                    if (
                        _POST_PAREN_CLOSE_ONLY_RE.match(after_spec)
                        and not _INTRODUCES_NEXT_PRICE_RE.match(after_spec)
                    ):
                        return label

    return best_label


def _classify_price_claim(line: str, start: int, end: int) -> str:
    """Distinguish spot stock price from technical levels, 52W bounds, and price targets."""
    raw_before = line[max(0, start - 55):start].lower()
    raw_after = line[end:min(len(line), end + 75)].lower()

    # Check explicit range notation like "$1228 – $1252", "$190-$200", or "between HK$135.50 and HK$151.80"
    if (
        re.match(r'^\s*[–—-]\s*(?:hk)?\$?\d', raw_after)
        or re.search(r'(?:hk)?\$\d[\d,]*(?:\.\d{1,2})?\s*[–—-]\s*$', raw_before)
    ):
        local_range = f"{raw_before} {raw_after}"
        if "52-week" in local_range or "52w" in local_range:
            return "week_52_low" if re.match(r'^\s*[–—-]\s*(?:hk)?\$?\d', raw_after) else "week_52_high"
        return "price_level"

    if (
        re.search(r'\b(?:between|range\s+of)\s+(?:roughly\s+|about\s+|around\s+)?~?\s*$', raw_before)
        and re.match(r'^\s+(?:and|to)\s+~?(?:hk)?\$\d', raw_after)
    ) or re.search(
        r'\b(?:between|rang(?:e|ing)\s+(?:of|from)|band\s+(?:of|from))\s+(?:roughly\s+|about\s+|around\s+)?~?(?:hk)?\$\d[\d,]*(?:\.\d{1,2})?\s+(?:and|to)\s+~?\s*$',
        raw_before,
    ):
        return "price_level"

    # Product/service pricing like "$1,000+/month" is not a share price
    if _NON_STOCK_UNIT_RE.match(raw_after):
        return "price_level"

    # Prior price in a transition phrase: "fell from ~$420 to $394.06"
    if re.search(r'\bfrom\s*~?\s*$', raw_before) and re.match(r'^\s+to\s+~?(?:hk)?\$', raw_after):
        return "price_level"

    # Clip `before` at sentence/clause boundaries, coordinating conjunctions,
    # directional/comparative prepositions introducing a new phrase, and
    # neighboring dollar figures so a label from a previous price
    # (e.g. "$195.20 support and $212.45 resistance") never contaminates this price.
    before = raw_before
    for sep in (
        ". ", "; ", ", ", " and ", " or ",
        " vs ", " vs. ", " versus ",
        " against ", " toward ", " towards ",
        " after ", " while ", " from ",
    ):
        pos = before.rfind(sep)
        if pos != -1:
            before = before[pos + len(sep):]
    prev_dollar = list(re.finditer(r'(?:hk)?\$\d[\d,]*(?:\.\d{1,2})?', before))
    had_prev_dollar = bool(prev_dollar)
    if prev_dollar:
        before = before[prev_dollar[-1].end():]
        # Strip an immediate parenthetical belonging to the preceding price
        # (e.g. "HK$345.06 (20-day SMA) below HK$376.66") so its label cannot leak.
        before = re.sub(r'^\s*\([^)]*\)', '', before)

    # Pick the closest technical label appearing BEFORE this price.
    # For technical-label scoping, also stop at spatial/relational prepositions
    # ("above", "below", "under", "over", "beyond", "into", "with", and "to" after
    # a preceding price) so a post-positional modifier on an earlier price
    # (e.g. "$207.20 resistance above $186.34 support") cannot leak onto this price,
    # while keeping `before` intact for `_PRICE_LEVEL_CUES` ("above HK$376.66").
    tech_before = before
    tech_seps = (" above ", " below ", " under ", " over ", " beyond ", " into ", " with ")
    if had_prev_dollar:
        tech_seps = tech_seps + (" to ",)
    for sep in tech_seps:
        pos = tech_before.rfind(sep)
        if pos != -1:
            tech_before = tech_before[pos + len(sep):]

    before_masked = re.sub(r'\bpath\s+of\s+least\s+resistance\b', ' ', tech_before)
    best_before_pos = -1
    best_before_type: str | None = None
    best_before_match: re.Match[str] | None = None
    best_specific_pos = -1
    best_specific_type: str | None = None
    best_specific_match: re.Match[str] | None = None
    for pat, label in _TECH_PRICE_PATTERNS:
        for m in re.finditer(pat, before_masked):
            if m.end() > best_before_pos:
                best_before_pos = m.end()
                best_before_type = label
                best_before_match = m
            if label in _SPECIFIC_TECH_LABELS and m.end() > best_specific_pos:
                best_specific_pos = m.end()
                best_specific_type = label
                best_specific_match = m
    if best_before_type is not None:
        if (
            best_before_type in _GENERIC_LEVEL_LABELS
            and best_specific_type is not None
            and best_specific_match is not None
            and best_before_match is not None
            and _is_same_level_phrase(
                before_masked[best_specific_match.end():best_before_match.start()]
            )
        ):
            return best_specific_type
        if best_before_type in _GENERIC_LEVEL_LABELS:
            post_specific = _match_post_positional(raw_after, _TECH_PRICE_PATTERNS)
            if post_specific in _SPECIFIC_TECH_LABELS:
                return post_specific
        return best_before_type

    # Otherwise check ONLY direct post-positional technical qualifiers AFTER this price
    # (e.g., "$192.53 support", "$1,102.40 SMA20 support", "HK$345.06 (20-day SMA)",
    # "$162.85 52-week low"), never letting labels that introduce a FOLLOWING price
    # ("HK$341.0 against immediate resistance at HK$359.2",
    #  "HK$341.0 below its 50-day SMA of HK$376.66") leak backwards onto this price.
    post_tech = _match_post_positional(raw_after, _TECH_PRICE_PATTERNS)
    if post_tech is not None:
        return post_tech

    # Other non-spot levels (targets, stops, buyback avg prices, comparative EPS, thresholds)
    if any(cue in before for cue in _PRICE_LEVEL_CUES):
        return "price_level"
    if re.search(r'\b(?:toward|towards|vs\.?|versus|against|from)\s+~?\s*$', raw_before):
        return "price_level"
    if _match_post_positional(raw_after, _POST_PRICE_LEVEL_PATTERNS) is not None:
        return "price_level"

    return "price"


def _is_historical_or_estimated(line: str, start: int, end: int) -> bool:
    local = line[max(0, start - 75):min(len(line), end + 75)]
    return _HISTORICAL_PERIOD_RE.search(local) is not None


def _has_non_margin_pct_cue(local_lower: str) -> bool:
    return any(cue in local_lower for cue in _NON_MARGIN_PCT_CUES)


def _is_segment_metric(local_lower: str) -> bool:
    return any(cue in local_lower for cue in _SEGMENT_METRIC_CUES)


def _clip_to_subclause(line: str, start: int, end: int, left_pad: int = 45, right_pad: int = 40) -> str:
    """Slice a tight local window clipped at sentence/clause boundaries."""
    lo = max(0, start - left_pad)
    hi = min(len(line), end + right_pad)
    left_slice = line[lo:start]
    right_slice = line[end:hi]
    for sep in (". ", "; ", " — ", " - ", "), ", ") ", ", "):
        pos = left_slice.rfind(sep)
        if pos != -1:
            left_slice = left_slice[pos + len(sep):]
    for sep in (". ", "; ", " — ", "), ", ", "):
        pos = right_slice.find(sep)
        if pos != -1:
            right_slice = right_slice[:pos]
    return left_slice + line[start:end] + right_slice


def _money_kind(line: str, start: int = 0, end: int | None = None) -> str:
    """Classify a $B/$T/$M figure using its clause-bounded local window."""
    if end is None:
        raw_local = line
        sentence_local = line
        tight_local = line.lower()
    else:
        raw_local = _clip_to_subclause(line, start, end, left_pad=55, right_pad=45)
        sentence_local = _local_clause(line, start, end)
        tight_local = raw_local.lower()

    # Delta / flow / move figures ("$1T market cap decline", "~$217B in market value")
    # must never be compared against total market cap or TTM revenue.
    if any(cue in tight_local for cue in _MONEY_DELTA_CUES):
        return "money_delta"

    # Quarterly, segment, or prior fiscal-year SEC filing numbers are not TTM snapshot figures.
    if (
        _HISTORICAL_PERIOD_RE.search(raw_local)
        or _HISTORICAL_PERIOD_RE.search(sentence_local)
        or _is_segment_metric(tight_local)
    ):
        return "money_historical"

    revenue = any(word in tight_local for word in ("revenue", "sales", "top line", "top-line"))
    cap = any(word in tight_local for word in ("market cap", "market-cap", "market capitalization", "valuation"))
    if revenue and not cap:
        # YoY growth phrases like "revenue +56% YoY to $19.8B" on single-quarter filings
        if re.search(r'\byoy\b|\bqoq\b|\bbeat\b', sentence_local, re.IGNORECASE):
            return "money_historical"
        return "revenue"
    if cap and not revenue:
        return "market_cap"
    return "money_unspecified"


def _margin_kind(text: str) -> str:
    lower = text.lower()
    if "gross" in lower or re.search(r'\bgm\b', lower):
        return "gross"
    if "operating" in lower or re.search(r'\bopm\b', lower):
        return "operating"
    if "net" in lower or "profit" in lower:
        return "net"
    return "unspecified"


def _as_percent(value: float | None) -> float | None:
    if value is None:
        return None
    number = float(value)
    if abs(number) <= 1.5:
        return number * 100
    return number


def _leave_unchecked(claim: ClaimCheck, note: str) -> None:
    claim.status = "UNCHECKED"
    claim.actual_value = None
    claim.deviation_pct = None
    claim.note = note


def _check_unspecified_money(claim: ClaimCheck, real_data: dict, tolerance_pct: float) -> None:
    """Verify only when one field is the same figure. Otherwise leave it unchecked."""
    matches: list[tuple[float, float, str]] = []
    for key, label in (("revenue_ttm", "revenue"), ("market_cap", "market_cap")):
        actual = real_data.get(key)
        if not isinstance(actual, (int, float)) or actual == 0:
            continue
        ratio = abs(claim.claimed_value) / abs(float(actual))
        if ratio > 10 or ratio < 0.1:
            continue
        deviation = abs((claim.claimed_value - float(actual)) / abs(float(actual))) * 100
        if deviation <= tolerance_pct:
            matches.append((deviation, float(actual), label))
    if not matches:
        _leave_unchecked(claim, "Could not match this figure to revenue or market cap")
        return
    deviation, actual, label = min(matches, key=lambda item: item[0])
    claim.claim_type = label
    claim.actual_value = actual
    claim.deviation_pct = round(deviation, 4)
    claim.status = "VERIFIED"
    claim.note = "Matched the only field within tolerance"


def _check_claim(
    claim: ClaimCheck,
    real_data: dict,
    ta_data: dict,
    tolerance_pct: float,
):
    """Compare a single claim against real data of the same kind."""
    actual = None

    if claim.claim_type in _UNCHECKED_CLAIM_TYPES:
        _leave_unchecked(claim, f"Contextual {claim.claim_type} is not compared to spot/TTM snapshot")
        return

    if claim.claim_type == "money_unspecified":
        _check_unspecified_money(claim, real_data, tolerance_pct)
        return

    if claim.claim_type == "price":
        actual = real_data.get("price") or ta_data.get("current_price")
    elif claim.claim_type == "week_52_high":
        actual = ta_data.get("52w_high") or real_data.get("week_52_high") or real_data.get("52w_high")
    elif claim.claim_type == "week_52_low":
        actual = ta_data.get("52w_low") or real_data.get("week_52_low") or real_data.get("52w_low")
    elif claim.claim_type == "sma_20":
        actual = ta_data.get("sma_20")
    elif claim.claim_type == "sma_50":
        actual = ta_data.get("sma_50")
    elif claim.claim_type == "sma_200":
        actual = ta_data.get("sma_200")
    elif claim.claim_type == "support_level":
        actual = ta_data.get("support_level")
    elif claim.claim_type == "resistance_level":
        actual = ta_data.get("resistance_level")
    elif claim.claim_type == "atr_14":
        actual = ta_data.get("atr_14")
    elif claim.claim_type == "change_1w_pct":
        actual = real_data.get("change_1w_pct")
    elif claim.claim_type == "change_1m_pct":
        actual = real_data.get("change_1m_pct")
    elif claim.claim_type == "market_cap":
        actual = real_data.get("market_cap")
    elif claim.claim_type == "forward_pe":
        actual = real_data.get("forward_pe")
    elif claim.claim_type == "pe_ratio":
        actual = real_data.get("pe_ratio")
    elif claim.claim_type == "margin":
        kind = _margin_kind(claim.claim_text)
        if kind == "unspecified":
            _leave_unchecked(claim, "Margin type was not named, so it was not compared")
            return
        field = {"gross": "gross_margin", "operating": "operating_margin", "net": "profit_margin"}[kind]
        if real_data.get(field) is None:
            _leave_unchecked(claim, f"No {kind} margin on the snapshot")
            return
        actual = _as_percent(real_data.get(field))
    elif claim.claim_type == "revenue":
        actual = real_data.get("revenue_ttm")
    elif claim.claim_type == "rsi":
        actual = ta_data.get("rsi_14")
    elif claim.claim_type == "macd":
        actual = ta_data.get("macd_line")
    elif claim.claim_type == "eps":
        if _HISTORICAL_PERIOD_RE.search(claim.claim_text):
            _leave_unchecked(claim, "Quarterly/historical EPS is not compared to TTM snapshot")
            return
        actual = real_data.get("eps_ttm")

    if actual is None:
        claim.status = "UNCHECKED"
        claim.note = f"No {claim.claim_type} data available for {claim.ticker}"
        return

    if claim.claim_type in {"market_cap", "revenue"} and actual not in (0, 0.0):
        ratio = abs(float(claim.claimed_value)) / abs(float(actual))
        if ratio > 10 or ratio < 0.1:
            _leave_unchecked(claim, "The figure is a different scale, so it was left unchecked")
            return

    claim.actual_value = actual

    # Calculate deviation
    if actual == 0:
        claim.deviation_pct = 0.0 if claim.claimed_value == 0 else 100.0
    else:
        claim.deviation_pct = ((claim.claimed_value - actual) / abs(actual)) * 100

    # Verdict — allow 0.15 percentage-point rounding tolerance on small return figures
    # (e.g., actual +0.34% reported as +0.3% is 0.04pp rounding, not an 11.8% error).
    pct_rounding_ok = (
        claim.claim_type in ("change_1w_pct", "change_1m_pct")
        and abs(claim.claimed_value - actual) <= 0.15
    )
    if abs(claim.deviation_pct) <= tolerance_pct or pct_rounding_ok:
        claim.status = "VERIFIED"
        claim.note = "Within tolerance"
    else:
        claim.status = "DISCREPANCY"
        claim.note = f"Exceeds {tolerance_pct}% tolerance"


# ── Lookup builders ───────────────────────────────────────────────

def _build_price_lookup(prices: list[dict]) -> dict[str, dict]:
    """Build a ticker → price data lookup from Yahoo Finance snapshots."""
    lookup = {}
    for p in prices:
        if p.get("error"):
            continue
        ticker = p.get("ticker", "").upper()
        if ticker:
            lookup[ticker] = p
    return lookup


def _build_ta_lookup(technicals: list[dict]) -> dict[str, dict]:
    """Build a ticker → technical data lookup."""
    lookup = {}
    for t in technicals:
        if t.get("error"):
            continue
        ticker = t.get("ticker", "").upper()
        if ticker:
            lookup[ticker] = t
    return lookup


# ── Display helpers ───────────────────────────────────────────────

def _format_num(value: float, claim_type: str, ticker: str | None = None) -> str:
    """Format a number for display based on its type."""
    prefix = "HK$" if (ticker or "").upper().endswith(".HK") else "$"
    if claim_type in ("market_cap", "revenue", "money_delta", "money_historical", "money_unspecified"):
        if value >= 1e12:
            return f"{prefix}{value/1e12:.2f}T"
        elif value >= 1e9:
            return f"{prefix}{value/1e9:.1f}B"
        elif value >= 1e6:
            return f"{prefix}{value/1e6:.0f}M"
        else:
            return f"{prefix}{value:,.0f}"
    elif claim_type in (
        "price", "price_level", "week_52_high", "week_52_low",
        "sma_20", "sma_50", "sma_200", "support_level", "resistance_level", "atr_14",
    ):
        return f"{prefix}{value:.2f}"
    elif "pct" in claim_type or claim_type in ("margin", "margin_historical", "percent_generic"):
        return f"{value:+.1f}%"
    elif claim_type == "pe_ratio":
        return f"{value:.1f}x"
    elif claim_type in ("rsi", "macd"):
        return f"{value:.1f}"
    elif claim_type == "eps":
        return f"{prefix}{value:.2f}"
    else:
        return f"{value:.2f}"
