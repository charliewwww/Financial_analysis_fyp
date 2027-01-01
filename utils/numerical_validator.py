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


# Only a confident miss on the spot price, TTM EPS, or a recent percent change
# may fail the card and trigger a second analyst pass. Technical levels (SMA,
# 52W high/low, support/resistance), RSI, margins and dollar figures are warnings
# or unchecked.
HARD_FAILURE_CLAIM_TYPES = {
    "price",
    "eps_ttm",
    "change_1w_pct",
    "change_1m_pct",
}

_UNCHECKED_CLAIM_TYPES = {
    "price_level",
    "price_delta",
    "money_delta",
    "money_historical",
    "money_reported_ccy",
    "eps_historical",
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
# higher-priority match (e.g. "$4.94T", "$4.90 TTM EPS", "EPS ($8.26)",
# "CNY 660.00B", "RSI (47.1)") from being partially re-matched by a lower-priority
# rule like bare `price`.
_PATTERNS = [
    # Reported-currency / ISO-coded billion/trillion/million figures
    # ("CNY 660.00B", "RMB 174.56B", "660.00B (reported ccy)") — check BEFORE bare prices
    (r'(?<![A-Za-z0-9])-?(\d{1,4}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:[Tt]\b|trillion\b)\s*(?:\(\s*reported\s+(?:ccy|currency)\s*\)|(?:in\s+)?reported\s+(?:ccy|currency)\b)', "money_reported_ccy_trillion"),
    (r'(?<![A-Za-z0-9])-?(\d{1,4}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:[Bb]\b|billion\b)\s*(?:\(\s*reported\s+(?:ccy|currency)\s*\)|(?:in\s+)?reported\s+(?:ccy|currency)\b)', "money_reported_ccy_billion"),
    (r'(?<![A-Za-z0-9])-?(\d{1,6}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:[Mm]\b|million\b)\s*(?:\(\s*reported\s+(?:ccy|currency)\s*\)|(?:in\s+)?reported\s+(?:ccy|currency)\b)', "money_reported_ccy_million"),
    (r'\b(?:CNY|RMB|HKD|USD|EUR|GBP|JPY)\s*-?(\d{1,4}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:[Tt]\b|trillion\b)', "money_iso_trillion"),
    (r'\b(?:CNY|RMB|HKD|USD|EUR|GBP|JPY)\s*-?(\d{1,4}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:[Bb]\b|billion\b)', "money_iso_billion"),
    (r'\b(?:CNY|RMB|HKD|USD|EUR|GBP|JPY)\s*-?(\d{1,6}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:[Mm]\b|million\b)', "money_iso_million"),
    # $1.5T / HK$1.5T / US$1.5T / $4.94 trillion — check BEFORE bare prices
    (r'-?(?:HK|US)?\$-?(\d{1,4}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:[Tt]\b|trillion\b)', "market_cap_trillion"),
    # $1.5B / $150B / $22.39 billion / -$27.09B — check BEFORE bare prices
    (r'-?(?:HK|US)?\$-?(\d{1,4}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:[Bb]\b|billion\b)', "market_cap_or_revenue"),
    # $150M / $477 million — check BEFORE bare prices
    (r'-?(?:HK|US)?\$-?(\d{1,6}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:[Mm]\b|million\b)', "revenue_million"),
    # EPS patterns — BOTH post-positional ("$4.90 EPS", "$15.98 TTM EPS",
    # "$22.95 diluted EPS", "$4.90 (TTM EPS)", "HK$22.80 EPS", "-3.92 TTM EPS")
    # AND pre-positional ("EPS of $2.53", "TTM EPS: $4.90", "EPS ($4.90)",
    # "EPS $5.23", "TTM EPS climbed to $16.79", "earnings per share of $8.26").
    # Run BEFORE bare price so EPS dollars are never misread as spot stock prices.
    (
        r'(?<![A-Za-z0-9])'
        r'([-+]?(?:(?:HK|US)?\$|(?:CNY|RMB|HKD|USD|EUR|GBP|JPY)\s+)[-+]?\d{1,4}(?:\.\d{1,3})?)'
        r'(?!\d|\.\d|%|\s*(?:[BTMKbtmk]\b|billion\b|trillion\b|million\b|thousand\b))'
        r'(?:[\*_`]+)?\s*'
        r'(?:'
            r'(?:(?:TTM|trailing|diluted|basic|GAAP|non-GAAP|adjusted|reported|annual|fiscal|normalized)\s+){0,2}'
            r'(?:[\*_`]+)?(?:\bEPS\b|earnings\s+per\s+share\b)'
            r'|\(\s*(?:(?:TTM|trailing|diluted|basic|GAAP|non-GAAP|adjusted|reported)\s+){0,2}'
            r'(?:\bEPS\b|earnings\s+per\s+share\b)\s*\)'
        r')',
        "eps_ttm",
    ),
    (
        r'(?<![A-Za-z0-9.$])'
        r'([-+]?\d{1,4}\.\d{1,3})'
        r'(?!\d|\.\d|%|\s*(?:[BTMKbtmk]\b|billion\b|trillion\b|million\b|thousand\b))'
        r'(?:[\*_`]+)?\s+'
        r'(?:(?:TTM|trailing|diluted|basic|GAAP|non-GAAP|adjusted|reported|annual|fiscal|normalized)\s+){0,2}'
        r'(?:[\*_`]+)?(?:\bEPS\b|earnings\s+per\s+share\b)',
        "eps_ttm",
    ),
    (
        r'(?:\b(?:(?:TTM|trailing|diluted|basic|GAAP|non-GAAP|adjusted|reported|annual|fiscal)\s+){0,2}'
        r'(?:\bEPS\b|earnings\s+per\s+share\b))'
        r'(?:[\*_`]+)?'
        r'(?:'
            r'\s*(?:of|:|is|was|were|at|=|to)\s*(?:[\*_`]+)?'
            r'|\s+(?:reached|reaching|hit|hitting|printed|printing)\s*(?:[\*_`]+)?'
            r'|\s+(?:climbed|climbing|jumped|jumping|leaped|leaping|rose|rising|fell|falling|'
            r'dropped|dropping|slipped|slipping|declined|declining|increased|increasing|'
            r'grew|growing|expanded|expanding|compressed|compressing|eased|easing|'
            r'contracted|contracting|stood|stands|sits|came\s+in)\s+(?:to|at)\s*(?:[\*_`]+)?'
            r'|\s*\(\s*(?:[\*_`]+)?'
            r'|\s+(?:[\*_`]+)?'
        r')'
        r'([-+]?(?:(?:HK|US)?\$|(?:CNY|RMB|HKD|USD|EUR|GBP|JPY)\s+)[-+]?\d{1,4}(?:\.\d{1,3})?|[-+]?\d{1,4}\.\d{1,3})'
        r'(?!\d|\.\d|%|x\b|\s*(?:[BTMKbtmk]\b|billion\b|trillion\b|million\b|thousand\b))',
        "eps_ttm",
    ),
    # Bare dollar / HK$ / US$ stock prices ($130, $130.50, $1,235.56, HK$380.20,
    # US$130.50, and 3-4 decimal blinded rescaled prices like $1426.5462).
    # Negative lookahead forbids trailing digits, decimals, or B/T/M/K suffixes so
    # "$4.94T" can never backtrack into "$4.9".
    (r'(?:HK|US)?\$(\d{1,3}(?:,\d{3})+(?:\.\d{1,4})?|\d{1,5}(?:\.\d{1,4})?)(?!\d|\.\d|\s*(?:[BTMKbtmk]\b|billion\b|trillion\b|million\b|thousand\b))', "price"),
    # Blinded Track 1A CCY price formats ("CCY 1426.54", "1426.5462 CCY")
    (r'\bCCY\s+(\d{1,3}(?:,\d{3})+(?:\.\d{1,4})?|\d{1,5}(?:\.\d{1,4})?)(?!\d|\.\d|\s*(?:[BTMKbtmk]\b|billion\b|trillion\b|million\b|thousand\b))', "price"),
    (r'(?<![\d.,$])(\d{1,3}(?:,\d{3})+(?:\.\d{1,4})?|\d{1,5}(?:\.\d{1,4})?)\s+CCY\b', "price"),
    # Historical/base-rate typical weekly move — check BEFORE past-1W return
    (r'\b(?:typical|average|avg|median|normal|historical|expected)\s+(?:weekly|1-week|one.week)\s+(?:move|swing|range|change|return)\s*(?:of|:|is|at|=)?\s*([+-]?\d{1,3}\.\d{1,2})%', "typical_weekly_move"),
    # 1W: +5.2% or weekly change patterns
    (r'\b(?:1W|1w|week(?:ly)?|past\s+week)\s*[:=]?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1w_pct"),
    (r'\b(?:weekly|1-week|one.week)\s+(?:change|return|move|gain|loss)\s*(?:of|:)?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1w_pct"),
    # 1M: +5.2% or monthly change patterns
    (r'\b(?:1M|1m|month(?:ly)?|past\s+month)\s*[:=]?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1m_pct"),
    (r'\b(?:monthly|1-month|one.month)\s+(?:change|return|move|gain|loss)\s*(?:of|:)?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1m_pct"),
    # P/E ratio patterns — match "328.4x P/E" BEFORE "P/E at X", and forbid trailing '%'
    # so "328.4x P/E at 5.10% yields" captures 328.4x instead of 5.10%.
    (r'\b(\d{1,4}(?:\.\d{1,2})?)x\s*forward\s+(?:P/E|PE(?:\s+(?:ratio|multiple))?)\b', "forward_pe"),
    (r'(?:\bforward\s+P/E\b|\bforward\s+PE\b)\s*(?:ratio\s*)?(?::|of|=|at|is)?\s*(\d{1,4}(?:\.\d{1,2})?)(?!\d|\.\d|\s*%)', "forward_pe"),
    (r'\b(\d{1,4}(?:\.\d{1,2})?)x\s*(?:(?:PIT|trailing|ttm)\s+){0,2}(?:P/E|PE\s+(?:ratio|multiple))\b', "pe_ratio"),
    (r'(?:\bP/E\b|\bPE\s+(?:ratio|multiple|of)\b|\bPE\s*[:=])\s*(?:ratio\s*)?(?::|of|=|at|is)?\s*(\d{1,4}(?:\.\d{1,2})?)(?!\d|\.\d|\s*%)', "pe_ratio"),
    # RSI patterns — handle "RSI(14) is neutral at 54.6", "RSI(14) is **71.4**",
    # "RSI (47.1)", and "RSI 66.4" without ever capturing the "14" period label!
    (r'\bRSI\s*(?:\(\s*14\s*\)|-14)\s*(?:[:=]|(?:is|at|of|near|around|stands|weakened|rose|fell|reset|cleanly|dropped|climbed|to|neutral|overbought|oversold|reading|\*{1,2})[\s\*]*){1,5}(\d{1,3}(?:\.\d{1,2})?)(?!\d|\.\d)', "rsi"),
    (r'\bRSI(?!\s*\(\s*14\s*\))\s*(?::|of|=|is\s+at|is|at)?\s*\(?(\d{1,3}(?:\.\d{1,2})?)(?!\d|\.\d)\)?', "rsi"),
    # MACD patterns
    (r'\bMACD\s*(?:signal|line)?\s*(?::|of|=|is|at)?\s*([+-]?\d{1,3}(?:\.\d{1,2})?)(?!\d|\.\d)', "macd"),
    # margin: 25.3% or margin of 25%
    (r'\b[Mm]argin\s*(?::|of|=|is|at)?\s*(\d{1,3}(?:\.\d{1,2})?)%', "margin"),
    # Revenue with plain numbers: revenue of 35.8 billion
    (r'\b[Rr]evenue\s+(?:of|:)?\s*(?:HK|US)?\$?(\d{1,4}(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:[Bb]\b|billion\b)', "market_cap_or_revenue"),
    # Generic percentage (catch-all, lower priority) — LAST so specific patterns match first
    (r'([+-]?\d{1,3}\.\d{1,2})%', "percent"),
]


def _overlaps(span: tuple[int, int], used_spans: list[tuple[int, int]]) -> bool:
    s, e = span
    return any(s < ue and e > us for us, ue in used_spans)


_SOURCE_TAG_RE = re.compile(r'\[SOURCE:[^\]]*\]', re.IGNORECASE)
_ISO_CURRENCY_PREFIX_RE = re.compile(r'\b(CNY|RMB|HKD|USD|EUR|GBP|JPY)\b', re.IGNORECASE)
_REPORTED_CCY_RE = re.compile(r'\breported\s+(?:ccy|currency)\b', re.IGNORECASE)
_EPS_NON_TTM_RE = re.compile(
    r'(?:'
    r'\b(?:Q[1-4]|quarterly|single-quarter|FY\s*20\d{2}E?|20\d{2}E|prior[- ]year|prior|previous|last[- ]year(?:\'?s)?|year[- ]ago)\s+'
    r'(?:(?:diluted|basic|gaap|non-gaap|adjusted|reported)\s+)?(?:eps|earnings\s+per\s+share)\b'
    r'|\b(?:eps|earnings\s+per\s+share)\s+(?:in|for)\s+(?:Q[1-4]|FY\s*20\d{2}E?|20\d{2}E?)\b'
    r'|\b(?:forward|fwd|next[- ]year|ntm|consensus|street|estimated|est\.?|projected|expected|guided|guidance)\s+'
    r'(?:(?:diluted|basic|gaap|non-gaap|adjusted|reported)\s+)?(?:eps|earnings\s+per\s+share)\b'
    r'|\[estimate\]'
    r')',
    re.IGNORECASE,
)


def _parse_eps_raw(raw_val: str) -> tuple[float | None, str | None]:
    """Parse an EPS value string (e.g. '$4.90', '-$1.20', '$-1.20', 'HK$22.80',
    'CNY 24.15', '-3.92') into (float_value, iso_currency_or_None)."""
    s = raw_val.strip().replace(",", "")
    ccy: str | None = None
    iso_m = _ISO_CURRENCY_PREFIX_RE.search(s)
    if iso_m:
        ccy = iso_m.group(1).upper()
        s = s[:iso_m.start()] + s[iso_m.end():]
    elif "HK$" in s.upper():
        ccy = "HKD"
        s = re.sub(r'HK\$', '', s, flags=re.IGNORECASE)
    elif "US$" in s.upper():
        ccy = "USD"
        s = re.sub(r'US\$', '', s, flags=re.IGNORECASE)
    elif "$" in s:
        s = s.replace("$", "")
    s = s.replace(" ", "")
    try:
        return float(s), ccy
    except ValueError:
        return None, ccy


def _clip_eps_segment(line: str, start: int, end: int) -> str:
    """Clip an EPS claim to its tight clause/phrase so adjacent sentences or
    comparative EPS mentions cannot cross-contaminate TTM vs quarterly status."""
    sub = _clip_to_subclause(line, start, end, left_pad=30, right_pad=25)
    # Keep only the local side around the matched span across comparative boundaries
    rel_start = sub.find(line[start:end])
    if rel_start == -1:
        return sub.strip()
    rel_end = rel_start + (end - start)
    left = sub[:rel_start]
    right = sub[rel_end:]
    for sep in (" and ", " or ", " vs ", " vs. ", " versus ", " beat ", " beats ", " vs "):
        pos = left.lower().rfind(sep)
        if pos != -1:
            left = left[pos + len(sep):]
        pos = right.lower().find(sep)
        if pos != -1:
            right = right[:pos]
    return (left + sub[rel_start:rel_end] + right).strip()


def _is_non_ttm_eps(line: str, start: int, end: int, raw_match: str, ccy: str | None, ticker: str | None) -> bool:
    """True when an EPS mention is quarterly/historical/forward/estimated or in a mismatched reporting currency."""
    if ccy in {"CNY", "RMB", "EUR", "GBP", "JPY"}:
        return True
    is_hk = bool(ticker and ticker.upper().endswith(".HK"))
    if is_hk and ccy == "USD":
        return True
    if not is_hk and ccy == "HKD":
        return True

    sub = _clip_eps_segment(line, start, end)
    if _REPORTED_CCY_RE.search(sub):
        return True
    sub_no_src = _SOURCE_TAG_RE.sub("", sub)
    if _EPS_NON_TTM_RE.search(sub_no_src):
        return True
    return False


def _clip_margin_segment(line: str, start: int, end: int) -> str:
    """Clip a margin claim to the tight segment describing THIS percentage only,
    splitting at conjunctions/comparisons when another percentage sits across them."""
    lo = max(0, start - 55)
    hi = min(len(line), end + 40)
    left = line[lo:start]
    right = line[end:hi]
    for sep in (". ", "; ", " — ", "), ", ", "):
        pos = left.rfind(sep)
        if pos != -1:
            left = left[pos + len(sep):]
    for sep in (". ", "; ", " — ", "), ", ", "):
        pos = right.find(sep)
        if pos != -1:
            right = right[:pos]
    # Split paired margins like "83.4% gross and 42.2% operating margins",
    # "29.9% net and 25.3% FCF margins", "16.4% FCF margin vs 35.0% net margin",
    # "17.9% gross margin / 7.2% operating margin", "Low 1.64% vol and 39.0% net margin".
    pair_seps = (
        " and ", " / ", " vs. ", " vs ", " versus ", " lags ", " trails ",
        " offsets ", " despite ", " relative to ", " compared to ", " but ", " yet ",
    )
    for sep in pair_seps:
        pos = left.lower().rfind(sep)
        if pos != -1 and "%" in left[:pos]:
            left = left[pos + len(sep):]
    for sep in pair_seps:
        pos = right.lower().find(sep)
        if pos != -1 and "%" in right[pos + len(sep):]:
            right = right[:pos]
    return (left + line[start:end] + right).strip()


def _is_hypothetical_or_transition_margin(line: str, start: int, end: int) -> bool:
    """True for margin invalidation thresholds ('compresses below 3.5%', 'above 5.0%')
    or the starting point of a margin range/transition ('14.8% to 5.8%')."""
    before = line[max(0, start - 45):start].lower()
    after = line[end:min(len(line), end + 20)].lower()
    if re.match(r'^\s+to\s+[+-]?\d{1,3}(?:\.\d{1,2})?%', after):
        return True
    if re.search(
        r'\b(?:below|under|beneath|above|over|exceed(?:s|ing)?|turnaround\s+(?:above|over))\s+(?:~|roughly\s+|about\s+)?$',
        before,
    ):
        return True
    return False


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

                eps_ccy: str | None = None
                if base_claim_type == "eps_ttm":
                    value, eps_ccy = _parse_eps_raw(match.group(1))
                    if value is None:
                        continue
                else:
                    raw_value = match.group(1).replace(",", "")
                    try:
                        value = float(raw_value)
                    except ValueError:
                        continue

                # Reserve the matched span so lower-priority rules cannot re-parse it
                used_spans.append(span)

                # Local sentence/clause ticker lookup so multi-ticker lines
                # ("NVDA is at $130. TSM is trading at $175.") attach accurately,
                # while competitor/benchmark/macro clauses are never attributed to solo_ticker.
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
                        and _mentions_benchmark_or_macro(subclause, known_tickers)
                    ):
                        continue
                    claim_ticker = local_ticker

                claim_type = base_claim_type

                # Adjust for B/T/M suffixes and classify using local context
                if claim_type in (
                    "money_reported_ccy_trillion",
                    "money_reported_ccy_billion",
                    "money_reported_ccy_million",
                ):
                    mult = 1e12 if claim_type.endswith("trillion") else (1e9 if claim_type.endswith("billion") else 1e6)
                    value *= mult
                    claim_type = "money_reported_ccy"
                elif claim_type in ("money_iso_trillion", "money_iso_billion", "money_iso_million"):
                    mult = 1e12 if claim_type.endswith("trillion") else (1e9 if claim_type.endswith("billion") else 1e6)
                    value *= mult
                    iso_m = _ISO_CURRENCY_PREFIX_RE.search(match.group(0))
                    iso_ccy = iso_m.group(1).upper() if iso_m else ""
                    is_hk = bool(claim_ticker and claim_ticker.upper().endswith(".HK"))
                    if iso_ccy not in ("USD", "HKD") or (is_hk and iso_ccy != "HKD") or (not is_hk and iso_ccy != "USD"):
                        claim_type = "money_reported_ccy"
                    else:
                        claim_type = _money_kind(line, match.start(), match.end())
                elif claim_type == "market_cap_or_revenue":
                    value *= 1e9
                    claim_type = _money_kind(line, match.start(), match.end())
                elif claim_type == "market_cap_trillion":
                    value *= 1e12
                    claim_type = _money_kind(line, match.start(), match.end())
                elif claim_type == "revenue_million":
                    value *= 1e6
                    claim_type = _money_kind(line, match.start(), match.end())
                elif claim_type == "eps_ttm":
                    if _is_non_ttm_eps(line, match.start(), match.end(), match.group(0), eps_ccy, claim_ticker):
                        claim_type = "eps_historical"
                elif claim_type == "price":
                    if not (0.5 < value < 25000):
                        continue  # Skip implausible stock prices
                    claim_type = _classify_price_claim(line, match.start(), match.end())
                elif claim_type == "rsi":
                    before_rsi = line[max(0, match.start() - 35):match.start()].lower()
                    if re.search(
                        r'\b(?:off|from|prior|previous|last\s+week(?:\'?s)?|prior\s+week(?:\'?s)?|last\s+month(?:\'?s)?|'
                        r'(?:january|february|march|april|may|june|july|august|september|october|november|december)(?:\'?s)?|'
                        r'bounce\s+off|rebound\s+from|recovered\s+from|recovering\s+off|reversal\s+from)\s+(?:oversold\s+|overbought\s+)?$',
                        before_rsi,
                    ):
                        claim_type = "rsi_historical"
                elif claim_type == "pe_ratio":
                    before_pe = line[max(0, match.start() - 30):match.start()].lower()
                    if re.search(r'\b(?:below|under|beneath|above|over|exceeds?|compress(?:es|ing)?\s+below)\s+$', before_pe):
                        claim_type = "price_level"
                elif claim_type == "margin":
                    tight_margin = _clip_margin_segment(line, match.start(), match.end()).lower()
                    if (
                        _is_historical_or_estimated(line, match.start(), match.end())
                        or _is_segment_metric(tight_margin)
                        or _is_hypothetical_or_transition_margin(line, match.start(), match.end())
                    ):
                        claim_type = "margin_historical"
                elif claim_type == "percent":
                    # Only classify a generic % as margin when "margin" (or "GM") is in the
                    # same tight margin segment without competing non-margin return/move cues.
                    tight_pct = _clip_margin_segment(line, match.start(), match.end())
                    local_pct = tight_pct.lower()
                    has_margin_word = (
                        ("margin" in local_pct)
                        or (re.search(r'\bgm\b', local_pct) is not None)
                        or (
                            re.search(r'\b(?:gross|operating|net|fcf)\b', local_pct) is not None
                            and "margin" in _clip_to_subclause(line, match.start(), match.end(), left_pad=48, right_pad=38).lower()
                        )
                    )
                    signed_delta = match.group(1).startswith(("+", "-"))
                    if has_margin_word and not signed_delta and not _has_non_margin_pct_cue(local_pct):
                        if (
                            _is_historical_or_estimated(line, match.start(), match.end())
                            or _is_segment_metric(local_pct)
                            or _is_hypothetical_or_transition_margin(line, match.start(), match.end())
                        ):
                            claim_type = "margin_historical"
                        else:
                            claim_type = "margin"
                    else:
                        claim_type = "percent_generic"

                # Get surrounding context for the claim text (segment-clipped for margins
                # and EPS so adjacent clauses/sentences cannot cross-contaminate).
                if claim_type in ("margin", "margin_historical"):
                    context = _clip_margin_segment(line, match.start(), match.end())
                elif claim_type in ("eps_ttm", "eps_historical"):
                    context = _clip_eps_segment(line, match.start(), match.end())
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
    "SOX", "SOXX", "SMH", "XLK", "XLF", "XLE", "XLV", "XLY",
    "IGV", "KWEB", "VIX", "VIXCLS", "DXY", "TNX",
    "BENCH_01", "SECTOR_ETF",
)

_BENCHMARK_SYMBOL_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = tuple(
    (sym, re.compile(rf'(?<![A-Za-z0-9]){re.escape(sym)}(?![A-Za-z0-9])', re.IGNORECASE))
    for sym in _BENCHMARK_INDEX_SYMBOLS
)
_CARET_INDEX_RE = re.compile(r'\^[A-Za-z0-9._-]+')
_HK_TICKER_RE = re.compile(r'(?<![A-Za-z0-9])\d{4,5}\.HK(?![A-Za-z0-9])', re.IGNORECASE)

_BENCHMARK_MACRO_RE = re.compile(
    r"(?:"
    r"\bbench_\d+\b|\bsector_etf\b|"
    r"\bhang\s+seng\b|\bs&p\s*500\b|\bnasdaq(?:\s*100)?\b|\bdow\s+jones\b|"
    r"\brussell\s*2000\b|\bnikkei(?:\s*225)?\b|\bkospi\b|\bcsi\s*300\b|\bftse\s*100\b|"
    r"\bfed\b|\bfomc\b|\bfederal\s+reserve\b|\bfed\s+funds\b|"
    r"\bgdp\b|\bcpi\b|\bpce\b|\bppi\b|\bdgs10\b|\bdgs2\b|\bunrate\b|\bdx-y\.nyb\b|"
    r"\btreasury\s+yield\b|\bsovereign\s+yield\b|\b10-?(?:year|yr|y)\s+(?:(?:us|treasury|sovereign)\s+)?(?:yield|note|bond|rate|20d)\b|"
    r"\b2-?(?:year|yr|y)\s+(?:(?:us|treasury|sovereign)\s+)?yield\b|\bnonfarm\s+payroll\b|"
    r"\bvolatility\s+index\b|\bdollar\s+index\b|\bfx\s+trade-weighted\b|"
    r"\bbroad\s+benchmark\b|\bsector\s+peer\s+basket\b|\bsector\s+etf\b|"
    r"\brelative\s+strength\b|\bexcess\s+return\b|"
    r"\b(?:against|vs\.?|versus)\s+(?:the\s+)?benchmark\b|\bbenchmark\s*\("
    r")",
    re.IGNORECASE,
)


def _mentions_benchmark_or_macro(text: str, known_tickers: set[str]) -> bool:
    """True when text cites a broad index, benchmark relative return, or macro series."""
    upper_known = {t.upper() for t in known_tickers}
    for m in _CARET_INDEX_RE.finditer(text):
        if m.group(0).upper() not in upper_known:
            return True
    for sym, pat in _BENCHMARK_SYMBOL_PATTERNS:
        if sym in upper_known:
            continue
        if pat.search(text) is not None:
            return True
    return _BENCHMARK_MACRO_RE.search(text) is not None


def _mentions_untracked_company_or_ticker(line: str, known_tickers: set[str]) -> bool:
    """Avoid assigning another company's numbers to the focus ticker."""
    upper_known = {t.upper() for t in known_tickers}
    for ticker_upper, ticker_res, cjk_names, ascii_res in _UNTRACKED_COMPANY_ENTRIES:
        if ticker_upper in upper_known:
            continue
        if any(pat.search(line) is not None for pat in ticker_res):
            return True
        if any(name in line for name in cjk_names):
            return True
        if any(pat.search(line) is not None for pat in ascii_res):
            return True
    for m in _HK_TICKER_RE.finditer(line):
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

# Precompile ticker & company-name patterns once for fast untracked-company filtering.
_UNTRACKED_COMPANY_ENTRIES: tuple[
    tuple[str, tuple[re.Pattern[str], ...], tuple[str, ...], tuple[re.Pattern[str], ...]],
    ...,
] = tuple(
    (
        ticker.upper(),
        tuple(re.compile(pat, re.IGNORECASE) for pat in _ticker_patterns(ticker)),
        tuple(name for name in names if name and any(ord(ch) > 127 for ch in name)),
        tuple(
            re.compile(rf'(?<![A-Za-z0-9]){re.escape(name)}(?![A-Za-z0-9])', re.IGNORECASE)
            for name in names
            if name and not any(ord(ch) > 127 for ch in name)
        ),
    )
    for ticker, names in _TICKER_COMPANY_NAMES.items()
)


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
    "break below", "break above", "break of ", "breach of ", "test of ", "retest of ",
    "below ", "beneath ", "above ", "under ", "reclaim", "retest",
    "re-test", "pullback", "dip to", "dips to", "rally to", "rallies to",
    "slide to", "slides to", "move toward", "move to ",
    "bounce to", "bounces to", "bounce back to", "bounce off", "rebound off", "rebounds off",
    "snapback to", "melt-up to", "dislocation off",
    "toward ", "towards ", "downside to", "upside to", "room to ", "gap to ", "cap to ",
    "drop to", "drops to", "fall to", "falls to", "cut to", "raised to", "implying", "implied",
    "as low as ", "as high as ",
    "average price", "repurchase", "buyback",
    "versus ", "vs ", "vs. ", "dividend", "asp",
    "floor", "ceiling", "pivot", "peak", "prior ", "trough", "estimate",
    "guidance", "consensus", "fair value", "intrinsic", "entry ", "exit ",
)

# Direct transitive level-action verbs that take a target/invalidation price level
# as their immediate object (e.g. "breaking $186.43", "clears HK$114.8", "watch HK$128.05",
# "test HK$64.25 lows", "presses HK$126.16", "exposing $382.18"), without catching
# "breaks out at $500.00".
_DIRECT_LEVEL_VERB_BEFORE_RE = re.compile(
    r'\b(?:breaks|breaking|broke|breaches|breaching|breached|'
    r'clears|clearing|clear|loses|losing|lost|'
    r'exposes|exposing|expose|'
    r'presses|pressing|press|watch|watching|monitor|monitoring|'
    r'defend|defends|defending|test|tests|testing|reclaim|reclaims|reclaiming)'
    r'\s+(?:the\s+|its\s+)?~?\s*$',
    re.IGNORECASE,
)

# Conditional invalidation/trigger thresholds ("unless $186.43 breaks",
# "until $398.59 is reclaimed", "if HK$69.2 snaps").
_CONDITIONAL_LEVEL_BEFORE_RE = re.compile(
    r'\b(?:unless|until|if)\s+(?:the\s+)?~?\s*$',
    re.IGNORECASE,
)
_CONDITIONAL_LEVEL_AFTER_RE = re.compile(
    r'^\s*(?:[\*_`]+)?\s*(?:breaks?|snaps?|holds?|fails?|clears?|gives\s+way|'
    r'is\s+(?:reclaimed|broken|breached|cleared|lost|held|defended|tested))\b',
    re.IGNORECASE,
)

# Lowercase price token helper used inside _classify_price_claim & _match_post_positional
# (covers $, HK$, US$, CCY prefix/suffix, and 1-4 decimal places).
_PRICE_TOKEN_PAT = r'(?:(?:hk|us)?\$\d[\d,]*(?:\.\d{1,4})?|ccy\s+\d[\d,]*(?:\.\d{1,4})?|\d[\d,]*(?:\.\d{1,4})?\s+ccy\b)'
_PRICE_TOKEN_RE = re.compile(_PRICE_TOKEN_PAT)
_PRICE_START_PAT = r'(?:(?:hk|us)?\$\d|ccy\s+\d|\d[\d,]*(?:\.\d{1,4})?\s+ccy\b)'

# Relative dollar distance / cushion / buffer / spread / upside-downside offset cues.
# Distinguishes "$0.63 above $176.49 support", "HK$16.80 cushion above HK$496.22",
# "cushion of $12.17", "$5.12 below SMA20", "Only $1.28 separates spot from support",
# "within $1.88 of $352.84 support", "$7.52 away" from claimed spot prices.
_SPOT_PREPOSITION_BEFORE_RE = re.compile(
    r'(?:\b(?:at|near|around|circa|spot(?:\s+price)?\s*(?:is|of|:|=)?|'
    r'price\s*(?:is|of|:|=)?|closed\s+at|trading\s+at|trades\s+at|'
    r'sits\s+at|sitting\s+at|holds\s+at|holding\s+at|priced\s+at|currently\s+at|'
    r'settled\s+at|quoted\s+at|last\s+at|hit|reached|printed)|@)'
    r'\s*(?:roughly\s+|about\s+|approximately\s+|~)?\s*(?:[\*_`]+)?\s*$',
    re.IGNORECASE,
)

_PRICE_DELTA_BEFORE_NOUN_RE = re.compile(
    r'\b(?:cushion|buffer|gap|spread|distance|headroom|upside|downside|'
    r'drop|decline|fall|slide|rally|bounce|rebound|move|swing|gain|loss|'
    r'pullback|drawdown|discount|premium|offset|delta|difference|width|runway|'
    r'room|air\s+pocket)\s*'
    r'(?:of|:|=|is|at|near|around|~|\()\s*'
    r'(?:roughly\s+|about\s+|approximately\s+|only\s+|just\s+|barely\s+|merely\s+|~)?'
    r'(?:[\*_`]+)?\s*$',
    re.IGNORECASE,
)

_PRICE_DELTA_AFTER_NOUN_RE = re.compile(
    r'^\s*(?:\([^)]*%\s*\)\s*)?'
    r'(?:of\s+)?'
    r'(?:(?:price|dollar|downside|upside|net|daily|weekly|intraday|tactical|'
    r'technical|near-term|immediate|remaining|total|extra|additional|thin|tight|'
    r'support|resistance|sma(?:\d+)?|52[\s-]?w(?:eek|k)?|band|bb|bollinger)\s+){0,2}'
    r'(?:cushion|buffer|gap|spread|distance|headroom|room|runway|'
    r'cap(?=\s+(?:to|above|below|under)\b)|'
    r'upside|downside|offset|delta|difference|discount|premium|drop|decline|slide|rally|'
    r'gain|loss|move|swing|pullback|drawdown)\b',
    re.IGNORECASE,
)

# Predicate cushion/buffer value separated by a parenthetical reference level, e.g.
# "buffer above SMA50 (HK$82.46) is only HK$0.56".
_PRICE_DELTA_SUBJECT_IS_BEFORE_RE = re.compile(
    r'\b(?:cushion|buffer|gap|spread|distance|headroom|room|upside|downside)\s+'
    r'(?:above|below|under|over|to|from|between)\b(?:[^.;,]|\.\d)*'
    r'\bis\s+(?:now\s+|still\s+|currently\s+)?'
    r'(?:only\s+|just\s+|barely\s+|merely\s+|roughly\s+|about\s+|approximately\s+|~)?\s*$',
    re.IGNORECASE,
)

_PRICE_DELTA_AFTER_DIR_RE = re.compile(
    r'^\s*(?:\([^)]*%\s*\)\s*)?'
    r'(?:'
        r'(?:(?:left|remaining|hold)\s+)?\b(?:above|below|under|over|beneath|away(?:\s+from)?|overhead|short\s+of|shy\s+of|'
        r'separat(?:es|ing|ed))\b'
        r'|\bto\s+(?:its\s+|the\s+)?(?:(?:immediate|near-term|key|major|primary)\s+)?'
        r'(?:sma\s*(?:\(\s*(?:200|50|20)\s*\)|[\s_-]?(?:200|50|20)\b)|\d+-?day\s+(?:sma|ma)|support|resistance|'
        r'52[\s-]?w(?:eek|k)?\s+(?:high|low)|(?:upper|lower)\s+(?:bollinger|band|bb\b)|'
        + _PRICE_TOKEN_PAT + r'\s+(?:(?:immediate|near-term|key|major|primary)\s+)?(?:support|resistance|sma\d*|52[\s-]?w))'
        r'|\b(?:higher|lower)\b(?!\s+(?:bollinger|band|bound|channel|limit|end|range|bb\b|low|high|support|resistance|level))'
        r'|\b(?:off|from)\s+(?:its\s+|the\s+)?(?:spot|current\s+price|support|resistance|'
        r'sma|52[\s-]?w|high|low|peak|trough|floor|ceiling|target|band|ma\b|'
        r'moving\s+average|(?:hk|us)?\$\d|ccy\s+\d)'
    r')',
    re.IGNORECASE,
)

_PRICE_DELTA_WITHIN_BEFORE_RE = re.compile(
    r'\bwithin\s+(?:roughly\s+|about\s+|approximately\s+|~)?\s*$',
    re.IGNORECASE,
)

_PRICE_DELTA_WITHIN_AFTER_RE = re.compile(
    r'^\s+(?:of|from)\b',
    re.IGNORECASE,
)

_PRICE_DELTA_DIRECT_SPOT_AFTER_RE = re.compile(
    r'^\s*(?:\([^)]*%\s*\)\s*)?(?:(?:below|above|under|over)\s+(?:spot|current\s+price)\b|away\b|overhead\b)',
    re.IGNORECASE,
)

_PRICE_DELTA_PAREN_ATR_AFTER_RE = re.compile(
    r'^\s*,\s*(?:over|under|below|above|less\s+than|more\s+than|about|roughly|~|'
    r'nearly|almost|inside|within|\d+(?:\.\d+)?x)\s+[^)]*\batr\b',
    re.IGNORECASE,
)

# Bare post-positional technical or EPS label immediately following a preceding
# price, stripped from `before` so e.g. "$375.12 support reclaiming $401.55",
# "HK$124.4 52-week high at HK$73.2", or "$4.90 TTM EPS trades at $500.00"
# cannot leak the first value's label forward.
_PREV_PRICE_BARE_LABEL_RE = re.compile(
    r'^\s*(?:[\*_`]+)?\s*'
    r'(?:(?:immediate|near-term|key|major|primary|static|dynamic|critical|fresh|new|52[\s-]?w(?:eek|k)?|ttm|trailing|diluted|basic|gaap|non-gaap|adjusted|reported)\s+){0,2}'
    r'(?:'
        r'52[\s-]?w(?:eek|k)?\s+(?:high|low)'
        r'|(?:200|50|20)[\s-]?day\s+(?:sma|ma|moving\s+average)'
        r'|sma(?:\s*\(\s*(?:200|50|20)\s*\)|[\s_-]?(?:200|50|20)\b|\b)'
        r'|(?:lower|upper|middle)\s+(?:bollinger(?:\s+band)?|band|bb\b)'
        r'|atr\s*(?:\(\d+\))?'
        r'|eps\b|earnings\s+per\s+share\b'
        r'|support|resistance'
    r')'
    r'(?:\s+(?:support|resistance|level|zone|band|line|mark|area))?'
    r'(?:\s*[\*_`]+)?(?=\s|$|[,.;:()\[\]–—/-])',
    re.IGNORECASE,
)

# Transitive action verbs between a preceding technical indicator and this price
# indicating movement toward / interaction with a DIFFERENT level
# (e.g. "below SMA20/SMA50 pressing $392.43 support", "One ATR covers HK$411.4 support").
_TECH_TO_PRICE_BARRIER_WORDS: frozenset[str] = frozenset({
    "press", "presses", "pressing",
    "cover", "covers", "covering",
    "exceed", "exceeds", "exceeding",
    "test", "tests", "testing",
    "retest", "retests", "retesting",
    "target", "targets", "targeting",
    "reclaim", "reclaims", "reclaiming",
    "break", "breaks", "breaking", "broke",
    "breach", "breaches", "breaching", "breached",
    "threaten", "threatens", "threatening",
    "expose", "exposes", "exposing",
    "open", "opens", "opening",
    "clear", "clears", "clearing",
    "lose", "loses", "losing", "lost",
    "defend", "defends", "defending",
    "challenge", "challenges", "challenging",
    "approach", "approaches", "approaching",
    "eye", "eyes", "eyeing",
    "face", "faces", "facing",
    "push", "pushes", "pushing",
    "pull", "pulls", "pulling",
})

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
    "vol ", "vol)", "vol,", "volatility",
)


_TECH_PRICE_PATTERNS: list[tuple[str, str]] = [
    (r'52[\s-]?w(?:eek|k)?\s+high', "week_52_high"),
    (r'52[\s-]?w(?:eek|k)?\s+low', "week_52_low"),
    (r'(?:200[\s-]?day\s+(?:sma|ma|moving\s+average)|sma(?:\s*\(\s*200\s*\)|[\s_-]?200\b))', "sma_200"),
    (r'(?:50[\s-]?day\s+(?:sma|ma|moving\s+average)|sma(?:\s*\(\s*50\s*\)|[\s_-]?50\b))', "sma_50"),
    (r'(?:20[\s-]?day\s+(?:sma|ma|moving\s+average)|sma(?:\s*\(\s*20\s*\)|[\s_-]?20\b))', "sma_20"),
    (r'(?:lower\s+bollinger(?:\s+band)?|bollinger\s+lower(?:\s+band)?|\blower\s+bb\b|\bbb[\s_-]?lower\b|\blower\s+band\b)', "bb_lower"),
    (r'(?:upper\s+bollinger(?:\s+band)?|bollinger\s+upper(?:\s+band)?|\bupper\s+bb\b|\bbb[\s_-]?upper\b|\bupper\s+band\b)', "bb_upper"),
    (r'(?:middle\s+bollinger(?:\s+band)?|bollinger\s+mid(?:dle)?(?:\s+band)?|\bmiddle\s+bb\b|\bbb[\s_-]?mid(?:dle)?\b)', "bb_middle"),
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
    "bb_lower",
    "bb_upper",
    "bb_middle",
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
    (r'\bpeaks?\b', "price_level"),
    (r'\btroughs?\b', "price_level"),
    (r'\b(?:break|breakdown|breakout|breach|reclaim|retest)\b', "price_level"),
    (r'\b(?:highs?|lows?)\b(?!\s+(?:volume|volatility|vol\b|risk|beta|valuation|multiple|conviction|margin|momentum|leverage|turnover|liquidity|yield|growth|rate|cost|price|pe\b|p/e|rsi|quality|bar))', "price_level"),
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
    "until", "till", "since", "though", "although", "because", "given",
    "then", "not", "no",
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
    "carefully", "closely",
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
    r'^(?:[\*_`]+)?'
    r'(?:\s+(?:level|zone|area|band|line|mark|price|threshold|barrier|cap|floor|ceiling)\b)?'
    r'(?:\s+(?:is|are|sits|stands|lies|remains|currently|now|located|pegged|set|seen|found|placed)\b){0,2}'
    r'(?:\s*(?::|=|\()|\s+(?:at|of|near|around|circa)\b)?'
    r'\s*(?:the\s+)?(?:roughly\s+|about\s+|approximately\s+|~)?\s*'
    r'(?:[\*_`]+)?\s*(?:(?:hk|us)?\$\d|ccy\s+\d|\d[\d,]*(?:\.\d{1,4})?\s+ccy\b)',
    re.IGNORECASE,
)

# Parenthetical delta right after a bare post-positional level label, e.g.
# "$164.53 support ($12.17, over 2x ATR(14) of $5.43)" or "$383.71 SMA50 ($7.11 below spot)".
# Such a parenthetical describes the cushion/distance, NOT a second support/SMA price.
_POST_LABEL_PAREN_DELTA_RE = re.compile(
    r'^\s*(?:[\*_`]+)?(?:\s+(?:level|zone|area|band|line))?\s*\(\s*'
    r'(?:only\s+|just\s+|roughly\s+|about\s+|~)?'
    + _PRICE_TOKEN_PAT
    + r'\s*(?:'
        r'(?:above|below|under|over|away)\b'
        r'|,\s*(?:over|under|below|above|less\s+than|more\s+than|about|roughly|~|nearly|almost|inside|within|\d+(?:\.\d+)?x)\s+[^)]*\batr\b'
    r')',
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
        next_dollar = _PRICE_TOKEN_RE.search(inner)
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
        next_dollar = _PRICE_TOKEN_RE.search(tail)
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
            # (unless it's a bare post-label followed by a parenthetical delta/ATR note)
            abs_end = slice_offset + m.end()
            if _INTRODUCES_NEXT_PRICE_RE.match(tail[abs_end:]):
                if is_paren or not _POST_LABEL_PAREN_DELTA_RE.match(tail[abs_end:]):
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


def _is_price_delta(raw_before: str, raw_after: str, before: str, *, has_direct_tech_before: bool = False) -> bool:
    """True when a dollar figure represents a relative distance/cushion/buffer/offset
    rather than an absolute spot price or technical level."""
    tail = re.sub(r'^[\*_`]+', '', raw_after)
    ends_with_spot_prep = _SPOT_PREPOSITION_BEFORE_RE.search(raw_before) is not None
    # Bollinger-position offset ("BB 1.12 at $9.97 above upper band") is a delta, not spot.
    if ends_with_spot_prep and re.search(
        r'\bbb(?:\s+position)?\s+[-+]?\d+(?:\.\d+)?\s+at\s*$',
        raw_before,
        re.IGNORECASE,
    ) and re.match(r'^\s*(?:above|below|under|over)\s+(?:the\s+)?(?:upper|lower|middle)\s+(?:bollinger|band|bb\b)', tail, re.IGNORECASE):
        return True

    # 1. Explicit cushion/buffer/gap/spread/move noun directly before or after
    #    ("cushion of $12.17", "cushion (**$0.59**)", "HK$16.80 cushion",
    #     "$7.11 buffer", "$12.17 support cushion", "HK$0.90 SMA50 cushion",
    #     "HK$1.32 gap", "$18.30 upside to resistance", "decline of $10.00")
    if _PRICE_DELTA_BEFORE_NOUN_RE.search(before):
        return True
    if _PRICE_DELTA_SUBJECT_IS_BEFORE_RE.search(raw_before):
        return True
    if not ends_with_spot_prep and _PRICE_DELTA_AFTER_NOUN_RE.match(tail):
        return True

    # 2. "within $1.88 of $352.84 support", "within HK$9.0 of its HK$377.6 52-week low"
    if _PRICE_DELTA_WITHIN_BEFORE_RE.search(raw_before) and _PRICE_DELTA_WITHIN_AFTER_RE.match(tail):
        return True

    # 3. Parenthetical cushion value compared against ATR, e.g.
    #    "downside cushion to $164.53 support ($12.17, over 2x ATR(14) of $5.43)".
    #    Guarded by `not has_direct_tech_before` so "buffer above SMA50 (HK$82.46)"
    #    still verifies HK$82.46 as sma_50.
    if not has_direct_tech_before and re.search(r'\(\s*(?:only\s+|just\s+|roughly\s+|about\s+|~)?\s*$', raw_before):
        if _PRICE_DELTA_PAREN_ATR_AFTER_RE.match(tail):
            return True
        if re.search(r'\b(?:cushion|buffer|gap|spread|distance|headroom)\b', raw_before):
            return True

    # 4. Unambiguous relative distance to spot / "away" / "overhead" even when a tech
    #    label appeared earlier ("$400.62 resistance just $9.80 away",
    #    "$410.20 resistance is only $3.68 overhead", "$383.71 SMA50 ($7.11 below spot)")
    if not ends_with_spot_prep and _PRICE_DELTA_DIRECT_SPOT_AFTER_RE.match(tail):
        return True

    # 5. Directional offset directly after the number ("$0.63 above $176.49 support",
    #    "$5.12 below SMA20", "only $3.43 (+0.5%) above SMA50", "$4.59 left above support",
    #    "just HK$2.72 to SMA50", "Only $1.28 separates spot from support"),
    #    guarded against spot prepositions ("trades at $341.0 below SMA50") and
    #    preceding technical labels ("20-day SMA is $139.31 above key support"),
    #    except when an explicit small-distance quantifier ("just/only/barely/merely")
    #    directly precedes the offset ("below SMA20/SMA50 just HK$0.60 above HK$69.2 support").
    has_small_quantifier = re.search(r'\b(?:only|just|barely|merely)\s+(?:[\*_`]+)?$', raw_before) is not None
    if (
        not ends_with_spot_prep
        and (not has_direct_tech_before or has_small_quantifier)
        and _PRICE_DELTA_AFTER_DIR_RE.match(tail)
    ):
        return True

    return False


def _has_tech_barrier(between: str) -> bool:
    """True when text between a preceding tech indicator and the price contains a
    transitive action verb shifting reference to a different level."""
    cleaned = re.sub(r'[\*_`()/:–—]+', ' ', between).strip()
    if not cleaned:
        return False
    tokens = [tok.strip("-,.") for tok in cleaned.split() if tok.strip("-,.")]
    return any(tok in _TECH_TO_PRICE_BARRIER_WORDS for tok in tokens)


def _classify_price_claim(line: str, start: int, end: int) -> str:
    """Distinguish spot stock price from technical levels, 52W bounds, deltas, and price targets."""
    raw_before = line[max(0, start - 65):start].lower()
    raw_after = line[end:min(len(line), end + 85)].lower()

    # Check explicit range notation like "$1228 – $1252", "$190-$200"
    if (
        re.match(r'^\s*[–—-]\s*' + _PRICE_START_PAT, raw_after)
        or re.search(_PRICE_TOKEN_PAT + r'\s*[–—-]\s*$', raw_before)
    ):
        range_left = raw_before[-30:]
        range_right = raw_after[:30]
        for sep in ('"', ". ", "; ", ", "):
            pos = range_left.rfind(sep)
            if pos != -1:
                range_left = range_left[pos + len(sep):]
            pos = range_right.find(sep)
            if pos != -1:
                range_right = range_right[:pos]
        local_range = f"{range_left} {range_right}"
        if "52-week" in local_range or "52w" in local_range:
            return "week_52_low" if re.match(r'^\s*[–—-]\s*' + _PRICE_START_PAT, raw_after) else "week_52_high"
        return "price_level"

    # Explicit 52-week range with "to" or "and":
    # "52W range $164.53 to $234.83", "52-week range ($963.6175 to $1715.79)"
    if (
        re.search(r'\b52[\s-]?w(?:eek|k)?\s+range\s*(?:of|:|=|\()?\s*(?:roughly\s+|about\s+|around\s+)?~?\s*$', raw_before)
        and re.match(r'^\s+(?:to|and)\s+~?' + _PRICE_START_PAT, raw_after)
    ):
        return "week_52_low"
    if re.search(
        r'\b52[\s-]?w(?:eek|k)?\s+range\s*(?:of|:|=|\()?\s*(?:roughly\s+|about\s+|around\s+)?~?'
        + _PRICE_TOKEN_PAT + r'\s+(?:to|and)\s+~?\s*$',
        raw_before,
    ):
        return "week_52_high"

    # General range notation: "between HK$334.4 and HK$359.2",
    # "range of $190 to $200", "between HK$118.37 support and HK$132.48",
    # "$198.58 to $195.74 support zone".
    if (
        re.search(r'\b(?:between|range(?:\s+of)?)\s*(?::|\()?\s*(?:roughly\s+|about\s+|around\s+)?~?\s*$', raw_before)
        and re.match(r'^\s+(?:and|to)\s+~?' + _PRICE_START_PAT, raw_after)
    ):
        return "price_level"
    if re.match(
        r'^\s+to\s+~?' + _PRICE_TOKEN_PAT
        + r'\s+(?:(?:key|near-term|immediate|major|critical)\s+)?'
        r'(?:support|resistance|demand|supply|target|buy|sell|entry|exit|price)?\s*'
        r'(?:zone|band|range|area|cluster|pocket)\b',
        raw_after,
    ):
        return "price_level"
    if re.search(
        r'\b(?:between|rang(?:e|ing)\s*(?:of|from)?|band\s+(?:of|from))\s*(?::|\()?\s*'
        r'(?:roughly\s+|about\s+|around\s+)?~?' + _PRICE_TOKEN_PAT
        + r'(?:\s+(?:(?:key|near-term|immediate)\s+)?(?:support|resistance|floor|ceiling|sma\d*))?'
        + r'\s+(?:and|to)\s+~?\s*$',
        raw_before,
    ):
        # Preserve an explicit post-positional tech label on the second bound
        # (e.g. "between $195.20 support and $212.45 resistance")
        post_on_second = _match_post_positional(raw_after, _TECH_PRICE_PATTERNS)
        if post_on_second is not None:
            return post_on_second
        return "price_level"

    # Product/service pricing like "$1,000+/month" is not a share price
    if _NON_STOCK_UNIT_RE.match(raw_after):
        return "price_level"

    # Prior price in a transition phrase: "fell from ~$420 to $394.06"
    if re.search(r'\bfrom\s*~?\s*$', raw_before) and re.match(r'^\s+to\s+~?' + _PRICE_START_PAT, raw_after):
        return "price_level"

    # Slash-paired reference levels after a directional/level cue:
    # "below HK$73.8/HK$73.83 moving averages", "below HK$73.8/HK$73.83"
    if re.search(
        r'\b(?:below|above|under|over|between|near|toward|towards|break(?:s|ing)?|broke|reclaim(?:s|ing)?|test(?:s|ing)?)\s+'
        r'(?:both\s+)?(?:the\s+)?~?' + _PRICE_TOKEN_PAT + r'\s*/\s*$',
        raw_before,
    ):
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
    prev_dollar = list(_PRICE_TOKEN_RE.finditer(before))
    had_prev_dollar = bool(prev_dollar)
    if prev_dollar:
        before = before[prev_dollar[-1].end():]
        # Strip an immediate parenthetical or bare post-positional technical label
        # belonging to the preceding price so its label cannot leak forward
        # (e.g. "HK$345.06 (20-day SMA) below HK$376.66",
        #  "$375.12 support reclaiming $401.55",
        #  "HK$124.4 52-week high at HK$73.2").
        before = re.sub(r'^\s*\([^)]*\)', '', before)
        before = _PREV_PRICE_BARE_LABEL_RE.sub('', before, count=1)

    # Pick the closest technical label appearing BEFORE this price.
    # For technical-label scoping, also stop at spatial/relational prepositions
    # ("above", "below", "under", "over", "beyond", "into", "with", and "to" after
    # a preceding price) so a post-positional modifier on an earlier price
    # (e.g. "$207.20 resistance above $186.34 support") cannot leak onto this price,
    # while keeping `before` intact for `_PRICE_LEVEL_CUES` ("above HK$376.66").
    tech_before = before
    tech_seps = (" above ", " below ", " under ", " over ", " beyond ", " into ", " onto ", " with ")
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

    # Discard a preceding technical label if a transitive level-action verb
    # separates it from this price ("below SMA20/SMA50 pressing $392.43 support",
    # "One ATR covers HK$411.4 support").
    if best_before_type is not None and best_before_match is not None:
        if _has_tech_barrier(before_masked[best_before_match.end():]):
            best_before_type = None
            best_before_match = None

    # Special spot-price phrasing around 52-week high/low:
    # 1) "sits -25.9% below its 52-week high at $362.86" / "dropped 31.9% off its 52-week high to $162.59"
    #    ("at"/"to" after "% below/off/from its 52-week high" states SPOT price, whereas "of $X" states 52W high).
    if best_before_type in ("week_52_high", "week_52_low") and re.search(
        r'[+-]?\d+(?:\.\d+)?%\s+(?:below|under|off|from|above)\s+(?:its\s+|the\s+)?'
        r'52[\s-]?w(?:eek|k)?\s+(?:high|low)\s+(?:at|to)\s*$',
        raw_before,
    ):
        return "price"

    # 2) Parenthetical spot-vs-level comparison: "sits near its 52W high (HK$83.55 vs HK$88.78)"
    if (
        best_before_type is not None
        and re.search(r'\(\s*$', raw_before)
        and re.match(r'^\s+(?:vs\.?|versus)\s+' + _PRICE_START_PAT, raw_after)
    ):
        return "price"

    # Relative price distances / cushions / buffers / spreads / upside-downside offsets
    # ("$0.63 above $176.49 support", "HK$16.80 cushion above HK$496.22",
    #  "cushion of $12.17", "$5.12 below SMA20", "Only $1.28 separates spot from support")
    if _is_price_delta(raw_before, raw_after, before, has_direct_tech_before=(best_before_type is not None)):
        return "price_delta"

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

    # Coordinated support/resistance pair with parenthetical first level, e.g.
    # "resistance at SMA50 (HK$124.33) and HK$129.58"
    coord_sr_match = re.search(
        r'\b(support|resistance)\s+(?:at|near|of)\s+(?:[a-z0-9_-]+\s*)?\(\s*'
        + _PRICE_TOKEN_PAT + r'\s*\)\s+and\s+~?\s*$',
        raw_before,
    )
    if coord_sr_match:
        return "support_level" if coord_sr_match.group(1) == "support" else "resistance_level"

    # Explicit role predicate after a watched/monitored level:
    # "watch HK$411.8 as key support" / "Treat $351.49 as a hard downside guardrail"
    # Guarded by an explicit monitoring/role verb before the price so a spot sentence
    # like "NVDA trades at $500.00 as support holds" is never misread as support.
    if (
        not _SPOT_PREPOSITION_BEFORE_RE.search(raw_before)
        and re.search(
            r'\b(?:watch(?:ing)?|monitor(?:ing)?|us(?:e|es|ing)|treat(?:s|ing)?|'
            r'view(?:s|ing)?|mark(?:s|ing)?|regard(?:s|ing)?|set(?:s|ting)?)\s+(?:the\s+)?~?\s*$',
            raw_before,
        )
    ):
        role_as_match = re.match(
            r'^\s*(?:[\*_`]+)?\s+as\s+(?:the\s+|a\s+)?'
            r'(?:(?:key|critical|major|immediate|primary|near-term|downside|upside|hard|soft|tactical|structural|technical|final|first|next|invalidation)\s+){0,3}'
            r'(support|resistance|floor|ceiling|guardrail|threshold|trigger|invalidation|level|line|stop|barrier|cap|pivot)\b',
            raw_after,
        )
        if role_as_match:
            role_word = role_as_match.group(1)
            if role_word == "support":
                return "support_level"
            if role_word == "resistance":
                return "resistance_level"
            return "price_level"

    # Other non-spot levels (targets, stops, buyback avg prices, thresholds, breakouts past X)
    if any(cue in before for cue in _PRICE_LEVEL_CUES):
        return "price_level"
    if _DIRECT_LEVEL_VERB_BEFORE_RE.search(before):
        return "price_level"
    if re.search(r'\bpast\s+(?:the\s+|its\s+)?~?\s*$', before):
        return "price_level"
    if re.search(
        r'\b(?:watch|watching|monitor|monitoring|defend|defending|toward|towards|'
        r'break\s+of|breach\s+of|test\s+of|retest\s+of|below|above|under|over)\s+'
        r'(?:the\s+)?~?' + _PRICE_TOKEN_PAT + r'\s+(?:and|or)\s+~?\s*$',
        raw_before,
    ):
        return "price_level"
    if re.search(r'\b(?:from|off)\s+(?:its|the)\s+~?\s*$', raw_before) and re.match(
        r'^\s*(?:[\*_`]+)?\s*(?:highs?|lows?|peaks?|troughs?)\b', raw_after
    ):
        return "price_level"
    if (
        _CONDITIONAL_LEVEL_BEFORE_RE.search(before)
        or re.search(r'\b(?:unless|until|if)\b(?:[^.;]|\.\d)*\b(?:and|or)\s+~?\s*$', raw_before)
    ) and _CONDITIONAL_LEVEL_AFTER_RE.match(raw_after):
        return "price_level"
    if re.search(r'\b(?:toward|towards|vs\.?|versus|against|from)\s+~?\s*$', raw_before):
        return "price_level"
    if _match_post_positional(raw_after, _POST_PRICE_LEVEL_PATTERNS) is not None:
        return "price_level"

    return "price"


def _is_historical_or_estimated(line: str, start: int, end: int) -> bool:
    local = _SOURCE_TAG_RE.sub("", line[max(0, start - 75):min(len(line), end + 75)])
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
    for sep in (". ", "; ", " — ", " - ", "), ", ") ", ", ", " while ", " whereas "):
        pos = left_slice.lower().rfind(sep)
        if pos != -1:
            left_slice = left_slice[pos + len(sep):]
    for sep in (". ", "; ", " — ", "), ", ", ", " while ", " whereas "):
        pos = right_slice.lower().find(sep)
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

    # Strip inline [SOURCE: SEC ...] tags before checking historical period markers
    # so "$148.51B TTM revenue [SOURCE: SEC NVDA 10-Q]" is not misclassified as quarterly.
    raw_no_src = _SOURCE_TAG_RE.sub("", raw_local)
    sent_no_src = _SOURCE_TAG_RE.sub("", sentence_local)
    is_explicit_ttm = re.search(r'\bttm\b', tight_local) is not None

    # Quarterly, segment, or prior fiscal-year SEC filing numbers are not TTM snapshot figures.
    if (
        (not is_explicit_ttm and (_HISTORICAL_PERIOD_RE.search(raw_no_src) or _HISTORICAL_PERIOD_RE.search(sent_no_src)))
        or _is_segment_metric(tight_local)
    ):
        return "money_historical"

    revenue = any(word in tight_local for word in ("revenue", "sales", "top line", "top-line"))
    cap = any(word in tight_local for word in ("market cap", "market-cap", "market capitalization", "valuation"))
    if revenue and not cap:
        # YoY growth phrases like "revenue +56% YoY to $19.8B" on single-quarter filings
        if not is_explicit_ttm and re.search(r'\byoy\b|\bqoq\b|\bbeat\b', sent_no_src, re.IGNORECASE):
            return "money_historical"
        return "revenue"
    if cap and not revenue:
        return "market_cap"
    return "money_unspecified"


def _margin_kind(text: str) -> str:
    lower = text.lower()
    if re.search(r'\bfcf\b|free\s+cash\s+flow', lower):
        return "fcf"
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
    elif claim.claim_type == "bb_lower":
        actual = ta_data.get("bb_lower")
    elif claim.claim_type == "bb_upper":
        actual = ta_data.get("bb_upper")
    elif claim.claim_type == "bb_middle":
        actual = ta_data.get("bb_middle")
    elif claim.claim_type == "atr_14":
        actual = ta_data.get("atr_14")
    elif claim.claim_type == "typical_weekly_move":
        actual = ta_data.get("typical_week_move_pct")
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
        field = {
            "gross": "gross_margin",
            "operating": "operating_margin",
            "net": "profit_margin",
            "fcf": "fcf_margin",
        }[kind]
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
    elif claim.claim_type in ("eps", "eps_ttm"):
        clean_text = _SOURCE_TAG_RE.sub("", claim.claim_text)
        if _EPS_NON_TTM_RE.search(clean_text):
            _leave_unchecked(claim, "Quarterly/historical/forward EPS is not compared to TTM snapshot")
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
    if claim_type in (
        "market_cap", "revenue", "money_delta", "money_historical",
        "money_reported_ccy", "money_unspecified",
    ):
        if value >= 1e12:
            return f"{prefix}{value/1e12:.2f}T"
        elif value >= 1e9:
            return f"{prefix}{value/1e9:.1f}B"
        elif value >= 1e6:
            return f"{prefix}{value/1e6:.0f}M"
        else:
            return f"{prefix}{value:,.0f}"
    elif claim_type in (
        "price", "price_level", "price_delta", "week_52_high", "week_52_low",
        "sma_20", "sma_50", "sma_200", "bb_lower", "bb_upper", "bb_middle",
        "support_level", "resistance_level", "atr_14",
    ):
        return f"{prefix}{value:.2f}"
    elif "pct" in claim_type or claim_type in ("margin", "margin_historical", "percent_generic", "typical_weekly_move"):
        return f"{value:+.1f}%"
    elif claim_type in ("pe_ratio", "forward_pe"):
        return f"{value:.1f}x"
    elif claim_type in ("rsi", "macd"):
        return f"{value:.1f}"
    elif claim_type in ("eps", "eps_ttm", "eps_historical"):
        return f"{prefix}{value:.2f}"
    else:
        return f"{value:.2f}"
