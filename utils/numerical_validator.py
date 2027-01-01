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

import math
import re
from dataclasses import dataclass, field
from config.settings import NUMERICAL_TOLERANCE_PCT


# Only a confident miss on the spot price, TTM EPS, quarterly EPS contradicting
# supplied SEC filing excerpts, or a recent percent change may fail the card and
# trigger a second analyst pass. Technical levels (SMA, 52W high/low,
# support/resistance), RSI, margins and dollar figures are warnings or unchecked.
HARD_FAILURE_CLAIM_TYPES = {
    "price",
    "eps_ttm",
    "eps_quarterly",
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
    filing_excerpts: list[dict] | None = None,
    fundamentals: dict | list[dict] | None = None,
    pit_snapshot: dict | None = None,
) -> ValidationResult:
    """
    Extract numerical claims from analysis and verify against real data.

    Args:
        analysis_text: The LLM-generated analysis report (Markdown)
        prices: Real stock data from Yahoo Finance
        technicals: Real technical analysis data
        tolerance_pct: Max allowed % deviation (default 5%)
        filing_excerpts: Optional list of SEC filing excerpt dicts/strings for
            grounding and verifying quarterly/interim EPS claims.
        fundamentals: Optional fundamentals dict/list (auto-scanned for embedded
            ``filing_excerpts`` when present).
        pit_snapshot: Optional PIT snapshot dict (auto-scanned for embedded
            ``filing_excerpts`` when present).

    Returns:
        ValidationResult with per-claim verdicts and overall status
    """
    # Build lookup tables from real data
    price_lookup = _build_price_lookup(prices)
    ta_lookup = _build_ta_lookup(technicals) if technicals else {}
    all_tickers = set(price_lookup.keys()) | set(ta_lookup.keys())
    excerpt_eps_lookup = _build_excerpt_eps_lookup(
        prices=prices,
        technicals=technicals,
        filing_excerpts=filing_excerpts,
        fundamentals=fundamentals,
        pit_snapshot=pit_snapshot,
        known_tickers=all_tickers,
    )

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
        excerpt_eps = excerpt_eps_lookup.get(claim.ticker) or excerpt_eps_lookup.get("*") or []

        _check_claim(claim, real_data, ta_data, tolerance_pct, excerpt_eps=excerpt_eps)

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
    # "EPS $5.23", "TTM EPS down to $5.74", "diluted EPS for Q1 of $2.93",
    # "Q1 EPS $4.44/sh", "earnings per share of $8.26").
    # Run BEFORE bare price so EPS dollars are never misread as spot stock prices.
    (
        r'(?<![A-Za-z0-9])'
        r'([-+]?(?:(?:HK|US)?\$|(?:CNY|RMB|HKD|USD|EUR|GBP|JPY)\s+)[-+]?\d{1,4}(?:\.\d{1,3})?)'
        r'(?!\d|\.\d|%|\s*(?:[BTMKbtmk]\b|billion\b|trillion\b|million\b|thousand\b))'
        r'(?:[\*_`]+)?\s*'
        r'(?:'
            r'(?:(?:Q[1-4]|[1-4]Q|quarterly|TTM|trailing|diluted|basic|GAAP|non-GAAP|adjusted|reported|annual|fiscal|normalized)\s+){0,3}'
            r'(?:[\*_`]+)?(?:\bEPS\b|earnings\s+per\s+share\b)'
            r'|\(\s*(?:(?:Q[1-4]|[1-4]Q|quarterly|TTM|trailing|diluted|basic|GAAP|non-GAAP|adjusted|reported)\s+){0,3}'
            r'(?:\bEPS\b|earnings\s+per\s+share\b)\s*\)'
        r')',
        "eps_ttm",
    ),
    (
        r'(?<![A-Za-z0-9.$])'
        r'([-+]?\d{1,4}\.\d{1,3})'
        r'(?!\d|\.\d|%|\s*(?:[BTMKbtmk]\b|billion\b|trillion\b|million\b|thousand\b))'
        r'(?:[\*_`]+)?\s+'
        r'(?:(?:Q[1-4]|[1-4]Q|quarterly|TTM|trailing|diluted|basic|GAAP|non-GAAP|adjusted|reported|annual|fiscal|normalized)\s+){0,3}'
        r'(?:[\*_`]+)?(?:\bEPS\b|earnings\s+per\s+share\b)',
        "eps_ttm",
    ),
    (
        r'(?:\b(?:(?:Q[1-4]|[1-4]Q|quarterly|TTM|trailing|diluted|basic|GAAP|non-GAAP|adjusted|reported|annual|fiscal)\s+){0,3}'
        r'(?:\bEPS\b|earnings\s+per\s+share\b))'
        r'(?:[\*_`]+)?'
        r'(?:\s+(?:for|in)\s+(?:the\s+)?(?:'
            r'Q[1-4](?:\s+20\d{2})?'
            r'|[1-4]Q(?:\s*20\d{2})?'
            r'|(?:first|second|third|fourth|1st|2nd|3rd|4th)[- ]quarter(?:\s+20\d{2})?'
            r'|FY\s*20\d{2}E?|20\d{2}E?|quarter|period'
        r'))?'
        r'(?:'
            r'\s*(?:of|:|is(?:\s+at)?|are(?:\s+at)?|was(?:\s+at)?|were(?:\s+at)?|at|=|to)\s*(?:[\*_`]+)?'
            r'|\s+(?:reached|reaching|hit|hitting|printed|printing|reported|reporting|posted|posting)\s*(?:[\*_`]+)?'
            r'|\s+(?:down|up|back|lower|higher|climbed|climbing|jumped|jumping|leaped|leaping|rose|rising|fell|falling|'
            r'dropped|dropping|slipped|slipping|slid|sliding|sank|sinking|dipped|dipping|plunged|plunging|'
            r'retreated|retreating|declined|declining|increased|increasing|'
            r'grew|growing|expanded|expanding|compressed|compressing|eased|easing|'
            r'contracted|contracting|rebounded|rebounding|recovered|recovering|'
            r'improved|improving|surged|surging|settled|settling|'
            r'halved|halving|doubled|doubling|tripled|tripling|cut|slashed|'
            r'shrank|shrinking|collapsed|collapsing|tumbled|tumbling|soared|soaring|'
            r'stood|stands|sits|came\s+in)\s+(?:to|at)\s*(?:[\*_`]+)?'
            r'|\s*\(\s*(?:[\*_`]+)?'
            r'|\s+(?:[\*_`]+)?'
        r')'
        r'([-+]?(?:(?:HK|US)?\$|(?:CNY|RMB|HKD|USD|EUR|GBP|JPY)\s+)[-+]?\d{1,4}(?:\.\d{1,3})?|[-+]?\d{1,4}\.\d{1,3})'
        r'(?!\d|\.\d|%|x\b|\s*(?:[BTMKbtmk]\b|billion\b|trillion\b|million\b|thousand\b))'
        r'(?:\s*/\s*sh(?:are)?\b(?:\s+(?:diluted|basic))?|\s+per\s+(?:(?:diluted|basic|common)\s+)?share(?:\s*[-–—]\s*(?:diluted|basic))?\b)?',
        "eps_ttm",
    ),
    # Explicit "trailing earnings are $0.52" / "TTM earnings of $4.90" (never matching
    # P/E multiples like "7.3x trailing earnings at $25.55 support" or $B/$M net income).
    (
        r'(?<!x\s)\b(?:TTM|trailing(?:\s+12[- ]month)?|LTM)\s+'
        r'(?:(?:diluted|basic|GAAP|non-GAAP|adjusted|reported)\s+)?earnings\b'
        r'(?:[\*_`]+)?'
        r'\s*(?:of|:|is|are|was|were|=)\s*(?:[\*_`]+)?'
        r'([-+]?(?:(?:HK|US)?\$|(?:CNY|RMB|HKD|USD|EUR|GBP|JPY)\s+)[-+]?\d{1,4}(?:\.\d{1,3})?)'
        r'(?!\d|\.\d|%|x\b|\s*(?:[BTMKbtmk]\b|billion\b|trillion\b|million\b|thousand\b|support\b|resistance\b|sma\b|level\b))'
        r'(?:\s*/\s*sh(?:are)?\b|\s+per\s+(?:(?:diluted|basic|common)\s+)?share\b)?',
        "eps_ttm",
    ),
    # Per-share shorthand ("$4.44/sh", "$1.43/share", "$2.48/share diluted",
    # "$2.97 per share - diluted", "$1.43 per diluted share") — disambiguated
    # between EPS (earnings/quarterly context or explicit diluted/basic) and spot price.
    (
        r'(?<![A-Za-z0-9])'
        r'([-+]?(?:(?:HK|US)?\$|(?:CNY|RMB|HKD|USD|EUR|GBP|JPY)\s+)[-+]?\d{1,4}(?:\.\d{1,3})?)'
        r'(?!\d|\.\d|%|\s*(?:[BTMKbtmk]\b|billion\b|trillion\b|million\b|thousand\b))'
        r'(?:[\*_`]+)?'
        r'(?:'
            r'\s*/\s*sh(?:are)?\b(?:\s+(?:diluted|basic|gaap|non-gaap|adjusted|reported)\b)?'
            r'|\s+per\s+(?:(?:diluted|basic|common)\s+)?share(?:\s*[-–—]\s*(?:diluted|basic))?\b'
        r')',
        "per_share_candidate",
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
    (r'\b(?:1W|1w|1-week|one-week|week(?:ly)?|past\s+week)\s*[:=]?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1w_pct"),
    (r'\b(?:weekly|1-week|one.week)\s+(?:change|return|move|gain|loss)\s*(?:of|:)?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1w_pct"),
    # 1M: +5.2% or monthly change patterns (both pre-positional "1M +5.2%", "1-month: -12.4%"
    # and post-positional "-12.4% 1M", "-12.4% 1-month" when not relative-strength / vol / forecast)
    (r'\b(?:1M|1m|1-month|one-month|month(?:ly)?|past\s+month)\s*[:=]?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1m_pct"),
    (r'\b(?:monthly|1-month|one.month)\s+(?:change|return|move|gain|loss)\s*(?:of|:)?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1m_pct"),
    (
        r'(?<![A-Za-z0-9])([+-]?\d{1,3}\.\d{1,2})%\s*'
        r'(?:1M|1m|1-month|one-month)\b'
        r'(?!\s*(?:rs\b|relative[\s-]+(?:strength|weakness|resilience|lag|lead|return|performance|outperformance|underperformance|momentum)|'
        r'excess\b|lag\b|lead\b|outperform|underperform|vs\.?\b|versus\b|'
        r'vol\b|volatility|implied|expected|target|forecast|projected|forward|upside|downside|range))',
        "change_1m_pct_post",
    ),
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
_EXPLICIT_TTM_EPS_RE = re.compile(
    r'\b(?:ttm|trailing(?:[- ]12[- ]month)?|ltm|annual|full[- ]year)\b',
    re.IGNORECASE,
)
_EPS_QUARTERLY_CUE_RE = re.compile(
    r'(?:'
    r'\bQ[1-4]\b'
    r'|\b[1-4]Q(?:\s*20\d{2})?\b'
    r'|\b(?:first|second|third|fourth|1st|2nd|3rd|4th)[- ]quarter\b'
    r'|\b(?:quarterly|single[- ]quarter|interim|three[- ]months?(?:\s+ended)?)\b'
    r'|\bfor\s+(?:the\s+)?quarter\b'
    r')',
    re.IGNORECASE,
)
_EPS_NON_TTM_RE = re.compile(
    r'(?:'
    r'\b(?:Q[1-4]|[1-4]Q|quarterly|single-quarter|first[- ]quarter|second[- ]quarter|third[- ]quarter|fourth[- ]quarter|'
    r'FY\s*20\d{2}E?|20\d{2}E|prior[- ]year|prior|previous|last[- ]year(?:\'?s)?|year[- ]ago)\s+'
    r'(?:(?:diluted|basic|gaap|non-gaap|adjusted|reported)\s+)?(?:eps|earnings\s+per\s+share)\b'
    r'|\b(?:eps|earnings\s+per\s+share)\s+(?:in|for)\s+(?:the\s+)?(?:Q[1-4]|[1-4]Q|(?:first|second|third|fourth|1st|2nd|3rd|4th)[- ]quarter|FY\s*20\d{2}E?|20\d{2}E?|quarter)\b'
    r'|\b(?:forward|fwd|next[- ]year|ntm|consensus|street|estimated|est\.?|projected|expected|guided|guidance)\s+'
    r'(?:(?:diluted|basic|gaap|non-gaap|adjusted|reported)\s+)?(?:eps|earnings\s+per\s+share)\b'
    r'|\[estimate\]'
    r')',
    re.IGNORECASE,
)
_EPS_HISTORICAL_OR_FORWARD_RE = re.compile(
    r'(?:'
    r'\b(?:FY\s*20\d{2}E?|20\d{2}E|prior[- ]year|previous|last[- ]year(?:\'?s)?|year[- ]ago)\b'
    r'|\ba\s+year\s+(?:ago|earlier|prior)\b'
    r'|\b(?:forward|fwd|next[- ]year|ntm|consensus|street|estimated|est\.?|projected|expected|guided|guidance)\s+'
    r'(?:(?:diluted|basic|gaap|non-gaap|adjusted|reported)\s+)?(?:eps|earnings\s+per\s+share)\b'
    r'|\[estimate\]'
    r')',
    re.IGNORECASE,
)
_EPS_PRIOR_MONTH_AFTER_RE = re.compile(
    r'^\s*(?:[\*_`]+)?\s*(?:(?:diluted|basic|gaap|adjusted|reported)\s+)?'
    r'(?:in\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)\b|'
    r'a\s+year\s+(?:ago|earlier|prior)\b)',
    re.IGNORECASE,
)
_EPS_UP_DOWN_FROM_BEFORE_RE = re.compile(
    r'\b(?:up|down|fell|rose|dropped|slipped|declined|grew|increased|jumped|eased)\s+from\b(?:[^.;()]|\.\d)*$',
    re.IGNORECASE,
)
_EPS_IMPACT_ADJ_RE = re.compile(
    r'\b(?:benefit|boost|drag|charge|impact|headwind|tailwind|useful[- ]life|severance|impairment|settlement|equity[- ]security\s+gain)\b',
    re.IGNORECASE,
)
_EARNINGS_CONTEXT_RE = re.compile(
    r'\b(?:earnings|net\s+income|profit|profits|loss|eps|gaap|non-gaap|adjusted|diluted|basic|rotce|roe|dividend|'
    r'benefit|drag|gain|charge|impact|Q[1-4]|[1-4]Q|quarter(?:ly)?|8-K|10-Q|10-K)\b',
    re.IGNORECASE,
)
_PER_SHARE_SPOT_VERB_BEFORE_RE = re.compile(
    r'\b(?:trading|trades|trade|closed|closes|priced|sits|sitting|holds|holding|'
    r'currently|quoted|settled|last|stock\s+(?:is|was)?|shares?\s+(?:are|were|trading)?)\s+'
    r'(?:at|near|around|circa)\s*(?:roughly\s+|about\s+|approximately\s+|~)?(?:[\*_`]+)?\s*$',
    re.IGNORECASE,
)
_PER_SHARE_EXPLICIT_DILUTED_RE = re.compile(r'\b(?:diluted|basic)\b', re.IGNORECASE)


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
    for sep in (" and ", " or ", " vs ", " vs. ", " versus ", " beat ", " beats "):
        pos = left.lower().rfind(sep)
        if pos != -1:
            left = left[pos + len(sep):]
        pos = right.lower().find(sep)
        if pos != -1:
            right = right[:pos]
    return (left + sub[rel_start:rel_end] + right).strip()


def _is_explicit_ttm_eps(line: str, start: int, end: int, raw_match: str) -> bool:
    """True when an EPS mention is explicitly labeled TTM/trailing/annual/full-year."""
    if _EXPLICIT_TTM_EPS_RE.search(raw_match):
        return True
    before_tight = line[max(0, start - 22):start]
    after_tight = line[end:min(len(line), end + 22)]
    # Ignore closed parenthetical modifiers belonging to an earlier metric, e.g. "(TTM 29.0%) and $1.89 diluted EPS"
    before_clean = re.sub(r'\([^)]*\)', '', before_tight)
    for sep in (",", ";", ".", " and ", " or ", " vs ", " vs. "):
        pos = before_clean.lower().rfind(sep)
        if pos != -1:
            before_clean = before_clean[pos + len(sep):]
    if _EXPLICIT_TTM_EPS_RE.search(before_clean):
        return True
    if re.match(r'^\s*\(\s*(?:ttm|trailing|ltm|annual|full[- ]year)\b', after_tight, re.IGNORECASE):
        return True
    return False


def _enclosing_sentence(line: str, start: int, end: int) -> str:
    """Return the enclosing sentence (split on '. ' or '; ') around [start, end),
    preserving sentence-initial period cues like 'Q1 ...' in long first sentences."""
    left_break = max(line.rfind(". ", 0, start), line.rfind("; ", 0, start))
    sent_start = left_break + 2 if left_break != -1 else max(0, start - 220)
    right_candidates = [idx for idx in (line.find(". ", end), line.find("; ", end)) if idx != -1]
    sent_end = min(right_candidates) if right_candidates else min(len(line), end + 120)
    return line[sent_start:sent_end]


def _is_earnings_per_share_context(line: str, start: int, end: int) -> bool:
    """True when a bare dollar figure (e.g. '$1.84' in '$3.2B ($1.84)' or '$2.48' in
    '($2.48 vs $3.48/share)') is an inline EPS shorthand rather than a stock price."""
    raw_before = line[max(0, start - 80):start]
    raw_after = line[end:min(len(line), end + 50)]
    sentence = _SOURCE_TAG_RE.sub("", _enclosing_sentence(line, start, end))

    # 1. Paired comparison with an explicit /sh or /share sibling:
    #    "($2.48 vs $3.48/share)" or "($2.48/share vs $3.48)"
    if re.match(
        r'^\s*(?:[\*_`]+)?\s*(?:vs\.?|versus)\s+(?:(?:HK|US)?\$\d[\d,]*(?:\.\d{1,3})?)\s*/\s*sh(?:are)?\b',
        raw_after,
        re.IGNORECASE,
    ):
        return True
    if re.search(
        r'(?:(?:HK|US)?\$\d[\d,]*(?:\.\d{1,3})?)\s*/\s*sh(?:are)?(?:\s+(?:diluted|basic))?\s*'
        r'(?:[\*_`]+)?\s*(?:vs\.?|versus)\s*(?:[\*_`]+)?\s*$',
        raw_before,
        re.IGNORECASE,
    ):
        return True

    # 2. Paired comparison immediately after an explicit EPS mention:
    #    "$4.96 EPS vs $5.24 reported"
    if re.search(
        r'(?:(?:HK|US)?\$\d[\d,]*(?:\.\d{1,3})?)\s+(?:(?:diluted|basic|gaap|non-gaap|adjusted|reported)\s+)?'
        r'eps\s+(?:vs\.?|versus)\s*(?:[\*_`]+)?\s*$',
        raw_before,
        re.IGNORECASE,
    ):
        return True

    # 3. Parenthetical per-share figure directly following a $B/$M earnings/net-income/profit figure:
    #    "earnings of $2.8B ($1.39 diluted EPS) vs $3.2B ($1.84) a year prior, with adjusted earnings down to $3.0B ($1.52) from $3.6B ($2.06)"
    if re.search(
        r'(?:HK|US)?\$\d[\d.,]*\s*(?:[BM]\b|billion\b|million\b)'
        r'(?:\s+(?:gaap|non-gaap|adjusted|reported|net\s+income|earnings|profit))?'
        r'\s*(?:[\*_`]+)?\s*\(\s*(?:[\*_`]+)?\s*$',
        raw_before,
        re.IGNORECASE,
    ) and re.match(
        r'^\s*(?:[\*_`]+)?\s*(?:\)|,|;|vs\.?\b|versus\b|diluted\b|basic\b|gaap\b|adjusted\b|reported\b)',
        raw_after,
        re.IGNORECASE,
    ):
        if re.search(r'\b(?:earnings|net\s+income|profit|profits|eps|diluted|gaap|adjusted)\b', sentence, re.IGNORECASE):
            # Guard against market cap / revenue / cash / debt / FCF figures directly preceding the paren
            before_bn = re.sub(
                r'(?:HK|US)?\$\d[\d.,]*\s*(?:[BM]\b|billion\b|million\b).*$',
                '',
                raw_before,
                flags=re.IGNORECASE,
            )[-35:].lower()
            if not re.search(r'\b(?:market\s+cap|revenue|sales|cash\b|debt\b|fcf\b|buyback|repurchase)\s*(?:of|at|:)?\s*$', before_bn):
                return True

    return False


def _classify_eps_claim(
    line: str,
    start: int,
    end: int,
    raw_match: str,
    ccy: str | None,
    ticker: str | None,
) -> str:
    """Classify an EPS claim into 'eps_ttm', 'eps_quarterly', or 'eps_historical'."""
    if ccy in {"CNY", "RMB", "EUR", "GBP", "JPY"}:
        return "eps_historical"
    is_hk = bool(ticker and ticker.upper().endswith(".HK"))
    if is_hk and ccy == "USD":
        return "eps_historical"
    if not is_hk and ccy == "HKD":
        return "eps_historical"

    sub = _clip_eps_segment(line, start, end)
    if _REPORTED_CCY_RE.search(sub):
        return "eps_historical"

    # Explicit TTM / trailing / annual / full-year always stays eps_ttm
    # (so mislabeling a quarterly EPS as TTM EPS is STILL hard-flagged).
    if _is_explicit_ttm_eps(line, start, end, raw_match):
        return "eps_ttm"

    sub_no_src = _SOURCE_TAG_RE.sub("", sub)
    after_span = line[end:min(len(line), end + 35)]
    before_span = line[max(0, start - 55):start]

    # Forward, consensus, FY20XX, prior-year, prior-month, or comparative prior-period EPS
    if (
        _EPS_HISTORICAL_OR_FORWARD_RE.search(sub_no_src)
        or _EPS_PRIOR_MONTH_AFTER_RE.match(after_span)
        or _EPS_UP_DOWN_FROM_BEFORE_RE.search(before_span)
    ):
        return "eps_historical"

    # One-time per-share benefit/drag/gain adjustments (e.g. "$598M ($0.06/share) server useful-life benefit",
    # "$217M net income drag, $0.02/sh", "$0.12/share diluted EPS boost")
    tight_adj_window = _SOURCE_TAG_RE.sub("", _clip_to_subclause(line, start, end, left_pad=45, right_pad=45))
    if _EPS_IMPACT_ADJ_RE.search(tight_adj_window) and not re.search(
        r'\b(?:net\s+income\s+(?:of|rose|fell|surged|jumped|reached|delivered|was|hit)|'
        r'earnings\s+(?:of|fell|rose|came\s+in|dropped|dropped\s+to|were|hit)|'
        r'profit\s+(?:of|reached|rose|fell))\b',
        sub_no_src,
        re.IGNORECASE,
    ):
        # Only treat as non-headline adjustment if the immediate phrase describes the impact itself
        if re.search(
            r'(?:\b(?:lifted|boosted|reduced|trimmed|added|subtracted|drag|benefit|boost|gain|charge|impact)\b'
            r'[^.;]*$'
            r'|\b(?:boost|benefit|drag|impact|gain|charge)\b)',
            sub_no_src,
            re.IGNORECASE,
        ):
            return "eps_historical"

    # Quarterly / interim EPS cues in tight segment OR enclosing sentence
    sentence = _SOURCE_TAG_RE.sub("", _enclosing_sentence(line, start, end))
    if _EPS_QUARTERLY_CUE_RE.search(sub_no_src):
        return "eps_quarterly"
    if _EPS_QUARTERLY_CUE_RE.search(sentence):
        # Guard: if the tight phrase explicitly anchors a trailing/PIT P/E multiple, keep eps_ttm
        if not re.search(r'\b(?:trailing|pit|ttm)\s+(?:p/e|pe\b)', sub_no_src, re.IGNORECASE):
            return "eps_quarterly"

    return "eps_ttm"


def _is_non_ttm_eps(line: str, start: int, end: int, raw_match: str, ccy: str | None, ticker: str | None) -> bool:
    """True when an EPS mention is quarterly/historical/forward/estimated or in a mismatched reporting currency."""
    return _classify_eps_claim(line, start, end, raw_match, ccy, ticker) != "eps_ttm"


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
                if base_claim_type in ("eps_ttm", "per_share_candidate"):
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
                # Keep an in-parentheses return claim from leaking past its closing ')'
                # into an unrelated benchmark verb ("NVDA (1W +2.0%, 1M +45.0%) lags SPY").
                if base_claim_type in ("change_1w_pct", "change_1m_pct", "change_1m_pct_post"):
                    _pbounds = _enclosing_parens_bounds(line, match.start(), match.end())
                    if _pbounds is not None:
                        _p_open, _p_close = _pbounds
                        subclause = line[max(_p_open, match.start() - 65):min(_p_close + 1, match.end() + 45)]
                local_ticker = _find_local_ticker(line, match.start(), match.end(), known_tickers)
                if local_ticker is None:
                    if _mentions_untracked_company_or_ticker(clause, known_tickers):
                        continue
                    if _mentions_benchmark_or_macro(subclause, known_tickers):
                        continue
                    if (
                        base_claim_type in ("change_1w_pct", "change_1m_pct", "change_1m_pct_post", "percent")
                        and _mentions_benchmark_or_macro(clause, known_tickers)
                    ):
                        continue
                    if (
                        base_claim_type in ("change_1w_pct", "change_1m_pct", "change_1m_pct_post")
                        and _is_relative_strength_or_non_spot_return(line, match.start(), match.end(), known_tickers)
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
                        base_claim_type in ("change_1w_pct", "change_1m_pct", "change_1m_pct_post", "percent")
                        and _mentions_benchmark_or_macro(subclause, known_tickers)
                    ):
                        continue
                    if (
                        base_claim_type in ("change_1w_pct", "change_1m_pct", "change_1m_pct_post")
                        and _is_relative_strength_or_non_spot_return(line, match.start(), match.end(), known_tickers)
                    ):
                        continue
                    claim_ticker = local_ticker

                claim_type = base_claim_type
                if claim_type == "change_1m_pct_post":
                    claim_type = "change_1m_pct"
                    # Unsigned "15.92% 1-month drop/decline/slide/selloff" carries a negative sign.
                    raw_num_str = match.group(1).strip()
                    if not raw_num_str.startswith(("+", "-")) and value > 0:
                        after_1m = line[match.end():min(len(line), match.end() + 28)]
                        if re.match(
                            r'^\s+(?:drop|decline|fall|slide|loss|sell-?off|pullback|drawdown|'
                            r'retreat|dip|plunge|slump|tumble|correction|contraction|rout|fade|slip)\b',
                            after_1m,
                            re.IGNORECASE,
                        ):
                            value = -value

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
                    claim_type = _classify_eps_claim(line, match.start(), match.end(), match.group(0), eps_ccy, claim_ticker)
                elif claim_type == "per_share_candidate":
                    raw_m = match.group(0)
                    before_ps = line[max(0, match.start() - 40):match.start()]
                    clause_no_src = _SOURCE_TAG_RE.sub("", clause)
                    sub_no_src = _SOURCE_TAG_RE.sub("", subclause)
                    is_dividend = (
                        re.search(r'\bdividend', sub_no_src, re.IGNORECASE) is not None
                        and re.search(r'\b(?:eps|earnings|net\s+income)\b', sub_no_src, re.IGNORECASE) is None
                    )
                    if is_dividend:
                        claim_type = "price_level"
                    elif _PER_SHARE_EXPLICIT_DILUTED_RE.search(raw_m):
                        claim_type = _classify_eps_claim(line, match.start(), match.end(), raw_m, eps_ccy, claim_ticker)
                    elif (
                        not _PER_SHARE_SPOT_VERB_BEFORE_RE.search(before_ps)
                        and _EARNINGS_CONTEXT_RE.search(clause_no_src) is not None
                    ):
                        claim_type = _classify_eps_claim(line, match.start(), match.end(), raw_m, eps_ccy, claim_ticker)
                    else:
                        if not (0.5 < value < 25000):
                            continue
                        claim_type = _classify_price_claim(line, match.start(), match.end())
                elif claim_type == "price":
                    if _is_earnings_per_share_context(line, match.start(), match.end()):
                        claim_type = _classify_eps_claim(line, match.start(), match.end(), match.group(0), None, claim_ticker)
                    else:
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
                elif claim_type in ("eps_ttm", "eps_quarterly", "eps_historical"):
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


_RS_UPPER_TOKEN_RE = re.compile(r'\bRS\b')

# Strictly unambiguous relative-strength / excess-return nouns (NEVER bare
# "outperformed", "underperformed", "leads peers", or "lags peers" without spread syntax).
_RS_RETURN_CUE_RE = re.compile(
    r"(?:"
    r"\brelative[\s-]+(?:strength|weakness|resilience|lag|lead|return|performance|outperformance|underperformance|momentum)\b"
    r"|\bexcess\s+(?:return|performance|gain|loss)\b"
    r"|\b(?:positive|negative|strong|weak|solid|defensive|constructive|improving|deteriorating|"
    r"persistent|sustained|broad|peer|sector|index|benchmark|1w|1m|3m|5d|10d|20d|21d|63d)\s+rs\b"
    r"|\brs\s*(?:\(|:|[-+]?\d|vs\.?\b|versus\b|lag\b|lead\b|spread\b|drag\b|tailwind\b|headwind\b)"
    r")",
    re.IGNORECASE,
)

# Relative-performance verbs introducing a spread ONLY when anchored to an explicit
# benchmark/index ("lags BENCH_01 (...)", "lagged SPY across every lookback: ...",
# "outperform a plunging ^HSI by +2.36% 1W and +2.01% 1M") or direct numeric lag ("lagged -3.71% 1W").
_RS_BENCH_TARGET_PAT = (
    r"(?:(?:the|a|an|plunging|rallying|falling|rising|weak|strong|broader|broad)\s+){0,3}"
    r"(?:benchmark|index|market|spy|qqq|iwm|hsi|hscei|hstech|spx|s&p\s*500|hang\s+seng|"
    r"\^[a-z0-9._-]+|bench_\d+|sector_etf)\b"
)

_RS_PAREN_HEAD_BENCH_VERB_RE = re.compile(
    r"(?:"
    r"\b(?:lags?|lagged|lagging|trails?|trailed|trailing|leads?|led|leading|"
    r"beats?|beating|outperform(?:s|ed|ing)?|underperform(?:s|ed|ing)?)\s+"
    + _RS_BENCH_TARGET_PAT
    + r"|\b(?:lags?|lagged|lagging|trails?|trailed|trailing)\s+[+-]?\d+(?:\.\d+)?%"
    r")",
    re.IGNORECASE,
)

_RS_LEFT_SPREAD_VERB_RE = re.compile(
    r"(?:"
    # "outperform(ed) <X> by +2.36% 1W and +2.01% 1M" / "lagging SPY by -5.1% 1M"
    r"\b(?:outperform(?:s|ed|ing)?|underperform(?:s|ed|ing)?|"
    r"lags?|lagged|lagging|trails?|trailed|trailing|leads?|led|leading|beats?|beating)\b"
    r"[^.;,]*?\bby\s*(?:[+-]?\d+(?:\.\d+)?%\s*(?:\(?\s*(?:1w|5d|10d|20d|1-week|1-month|1m|3m|63d)\s*\)?)?\s*(?:,\s*(?:and\s+)?|\s+and\s+)?)?$"
    # "MSFT lagged SPY across every lookback: -0.75% 1W, -5.1% 1M"
    r"|\b(?:lags?|lagged|lagging|trails?|trailed|trailing|leads?|led|leading|"
    r"outperform(?:s|ed|ing)?|underperform(?:s|ed|ing)?)\s+"
    + _RS_BENCH_TARGET_PAT
    + r"[^.;:]*:\s*(?:[+-]?\d+(?:\.\d+)?%\s*(?:\(?\s*(?:1w|5d|10d|20d|1-week|1-month|1m|3m|63d)\s*\)?)?\s*(?:,\s*(?:and\s+)?|\s+and\s+)?)?$"
    # "0005.HK lagged -3.71% 1W"
    r"|\b(?:lags?|lagged|lagging|trails?|trailed|trailing)\s+$"
    r")",
    re.IGNORECASE,
)

_RS_PRIOR_PCT_BEFORE_AND_RE = re.compile(
    r'[+-]?\d+(?:\.\d+)?%\s*(?:\(?\s*(?:1w|5d|10d|20d|1-week|1-month|1m|3m|63d)\s*\)?)?\s*,?\s*$',
    re.IGNORECASE,
)

_RS_COORD_SIBLING_RE = re.compile(
    r'^(?:,\s*(?:and\s+)?|\s+and\s+|\s*/\s*)[+-]?\d+(?:\.\d+)?%\s*'
    r'(?:3m|1m|1w|63d|20d|21d|10d|5d|3-month|1-month|1-week)\b',
    re.IGNORECASE,
)

_FORWARD_RETURN_CUE_RE = re.compile(
    r"\b(?:expected|implied|forecast|projected|target(?:ed)?|estimated|est\.?|forward|hypothetical)\s+"
    r"(?:[a-z0-9-]+\s+){0,2}$",
    re.IGNORECASE,
)


def _has_rs_cue(text: str) -> bool:
    return _RS_UPPER_TOKEN_RE.search(text) is not None or _RS_RETURN_CUE_RE.search(text) is not None


def _enclosing_parens_bounds(line: str, start: int, end: int) -> tuple[int, int] | None:
    """Return ``(open_idx, close_idx)`` of the innermost parentheses enclosing ``[start, end)``."""
    depth = 0
    open_idx = -1
    for i in range(start - 1, -1, -1):
        ch = line[i]
        if ch == ")":
            depth += 1
        elif ch == "(":
            if depth == 0:
                open_idx = i
                break
            depth -= 1
    if open_idx == -1:
        return None
    depth = 0
    close_idx = -1
    for i in range(end, len(line)):
        ch = line[i]
        if ch == "(":
            depth += 1
        elif ch == ")":
            if depth == 0:
                close_idx = i
                break
            depth -= 1
    if close_idx == -1:
        return None
    return open_idx, close_idx


def _is_relative_strength_or_non_spot_return(
    line: str,
    start: int,
    end: int,
    known_tickers: set[str],
) -> bool:
    """True when a 1W/1M return percentage refers to benchmark relative strength (RS),
    a benchmark/macro series inside the same parenthetical, or a forward/hypothetical return
    rather than the stock's own realized trailing return."""
    # 1. Enclosing parenthetical: e.g.
    #    "strong defensive relative strength (1W +4.43%, 1M +5.2%, 3M +7.44% vs BENCH_01)"
    #    "ASSET_01 badly lags BENCH_01 (1W -3.13%, 1M -2.72%, 3M -7.94%)"
    #    "Persistent negative RS (1M -3.22%, 3M -5.13%)"
    #    "RS shines (+0.41% 5d, +5.01% 1M, +13.67% 3M)"
    #    "relative-strength leader (+3.94% 1W, +8.74% 1M, +15.57% 3M)"
    #    Contrast: "NVDA outperformed expectations (1M +45.00%)" and
    #    "NVDA outperformed (1M +45.00%)" are NOT RS parentheticals and stay hard-flagged!
    bounds = _enclosing_parens_bounds(line, start, end)
    if bounds is not None:
        open_idx, close_idx = bounds
        paren_inner = line[open_idx:close_idx + 1]
        if (
            _mentions_benchmark_or_macro(paren_inner, known_tickers)
            or _has_rs_cue(paren_inner)
        ):
            return True
        paren_head = line[max(0, open_idx - 75):open_idx]
        for sep in (". ", "; ", ", ", " while ", " whereas ", " but ", " though ", " although ", " — ", " - "):
            pos = paren_head.lower().rfind(sep)
            if pos != -1:
                paren_head = paren_head[pos + len(sep):]
        if (
            _mentions_benchmark_or_macro(paren_head, known_tickers)
            or _has_rs_cue(paren_head)
            or _RS_PAREN_HEAD_BENCH_VERB_RE.search(paren_head) is not None
        ):
            return True

    # 2. Immediate non-parenthesized left/right context (strictly clipped at parens,
    #    contrast/with/despite prepositions, and clause boundaries so "NVDA is up 1M +50.0%
    #    while RS vs SPY is +2.0%", "NVDA leads peers with 1M +45.00%", "NVDA lags peers
    #    despite 1M +45.00%", and "NVDA has strong RS and +45.00% 1M" still hard-flag!).
    left_raw = line[max(0, start - 90):start]
    # Strip closed parentheticals on the left so "outperform a plunging ^HSI (-6.57% 5d) by +2.36% 1W and "
    # stays intact without letting "(1W +2.0%, 1M +50.0%)" cross an unclosed paren.
    left_ctx = re.sub(r'\([^()]*\)', ' ', left_raw)
    for sep in (". ", "; ", " while ", " whereas ", " but ", " though ", " although ", " despite ", " with ", " — "):
        pos = left_ctx.lower().rfind(sep)
        if pos != -1:
            left_ctx = left_ctx[pos + len(sep):]

    # On " and ", only keep a preceding RS cue when this return is a bare coordinated
    # continuation directly after a prior % return (e.g. "by +2.36% 1W and +2.01% 1M"),
    # NEVER for "NVDA has strong RS and +45.00% 1M" or "NVDA shows strong RS and NVDA posted +45.00% 1M".
    effective_left = left_ctx
    and_idx = effective_left.lower().rfind(" and ")
    if and_idx != -1:
        before_and_left = effective_left[:and_idx]
        after_and_left = effective_left[and_idx + 5:]
        is_coord_pct_cont = (
            not after_and_left.strip()
            and _RS_PRIOR_PCT_BEFORE_AND_RE.search(before_and_left) is not None
        )
        if not is_coord_pct_cont:
            effective_left = after_and_left

    if _RS_LEFT_SPREAD_VERB_RE.search(effective_left) is not None:
        return True

    if _has_rs_cue(effective_left):
        last_comma = effective_left.rfind(", ")
        if (
            last_comma == -1
            or _has_rs_cue(effective_left[last_comma:])
            or re.search(
                r'(?:\bby|\bat|\bto|:)\s+[+-]?\d+(?:\.\d+)?%\s*(?:\(?\s*(?:1w|5d|1-week)\s*\)?)?\s*,\s*$',
                effective_left[:last_comma + 2],
                re.IGNORECASE,
            )
        ):
            return True

    # Right context: skip past coordinated sibling return horizons like
    # ", and +16.53% 3M RS vs ^HSI" or "/ -24.24% 3M lag" without crossing into
    # unrelated comma/conjunction clauses like ", and SPY rose +2.0%".
    right_tail = line[end:min(len(line), end + 85)]
    coord_tail = right_tail
    consumed = 0
    while True:
        sib_m = _RS_COORD_SIBLING_RE.match(coord_tail)
        if sib_m is None:
            break
        consumed += sib_m.end()
        coord_tail = coord_tail[sib_m.end():]
    if consumed > 0:
        # Check the label immediately following the coordinated horizon list
        after_coord = coord_tail
        for sep in (". ", "; ", ", ", ")", " while ", " whereas ", " but ", " though ", " although ", " — "):
            pos = after_coord.lower().find(sep)
            if pos != -1:
                after_coord = after_coord[:pos]
        if (
            _has_rs_cue(after_coord)
            or _mentions_benchmark_or_macro(after_coord, known_tickers)
            or re.match(
                r'^\s*(?:rs\b|lag\b|lead\b|excess\b|relative[\s-]+|vs\.?\b|versus\b|outperformance\b|underperformance\b)',
                after_coord,
                re.IGNORECASE,
            )
        ):
            return True

    right_ctx = right_tail[:50]
    for sep in (". ", "; ", ", ", ")", " while ", " whereas ", " but ", " though ", " although ", " — "):
        pos = right_ctx.lower().find(sep)
        if pos != -1:
            right_ctx = right_ctx[:pos]
    if (
        _has_rs_cue(right_ctx)
        or _mentions_benchmark_or_macro(right_ctx, known_tickers)
    ):
        and_pos = right_ctx.lower().find(" and ")
        if and_pos == -1:
            return True
        before_and = right_ctx[:and_pos]
        after_and = right_ctx[and_pos + 5:]
        if (
            _has_rs_cue(before_and)
            or _mentions_benchmark_or_macro(before_and, known_tickers)
            or re.match(r'^\s*[+-]?\d+(?:\.\d+)?%\s*(?:3m|1m|1w|63d|20d|5d|3-month|1-month|1-week)\b', after_and, re.IGNORECASE)
        ):
            return True

    # Forward/expected/hypothetical 1M return phrasing (e.g. "expected +5.0% 1-month move")
    tight_left = left_ctx[-35:]
    for sep in (", ", " and ", " or ", "(", " after ", " following ", " despite ", " amid ", " given "):
        pos = tight_left.lower().rfind(sep)
        if pos != -1:
            tight_left = tight_left[pos + len(sep):]
    if _FORWARD_RETURN_CUE_RE.search(tight_left) is not None:
        return True

    return False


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
    "below ", "beneath ", "above ", "under ", "beyond ", "reclaim", "retest",
    "re-test", "pullback", "dip to", "dips to", "dip near", "dips near", "dip into", "dips into",
    "buy near", "add near", "accumulate near", "enter near", "entry near", "scale in near",
    "rally to", "rallies to", "rally into", "rallies into",
    "slide to", "slides to", "slide into", "move toward", "move to ",
    "bounce to", "bounces to", "bounce into", "bounces into", "bounce back to",
    "bounce off", "rebound off", "rebounds off", "rebound into", "rebounds into",
    "snapback to", "melt-up to", "dislocation off",
    "drawdown to", "drawdown back to", "retreat back to", "retrace to", "retrace back to",
    "retracement to", "reversion to", "reversion back to",
    "opens air down to", "opens air to", "opens room down to", "opens room to",
    "opens downside to", "opens upside to", "air down to",
    "toward ", "towards ", "downside to", "upside to",
    "room to ", "headroom to ", "cushion to ", "buffer to ", "runway to ", "distance to ", "spread to ",
    "gap to ", "cap to ",
    "drop to", "drops to", "drop into", "fall to", "falls to", "cut to", "raised to", "implying", "implied",
    "as low as ", "as high as ",
    "average price", "repurchase", "buyback",
    "versus ", "vs ", "vs. ", "dividend", "asp",
    "floor", "ceiling", "pivot", "midpoint", "peak", "prior ", "trough", "estimate",
    "guidance", "consensus", "fair value", "intrinsic", "entry ", "exit ",
    "respect for ", "respecting ", "trail risk", "trail stop", "trailing stop", "trailing risk",
)

# Direct transitive level-action verbs that take a target/invalidation price level
# as their immediate object (e.g. "breaking $186.43", "clears HK$114.8", "watch HK$128.05",
# "test HK$64.25 lows", "presses HK$126.16", "exposing $382.18"), without catching
# "breaks out at $500.00".
_DIRECT_LEVEL_VERB_BEFORE_RE = re.compile(
    r'\b(?:breaks|breaking|broke|breaches|breaching|breached|'
    r'violate|violates|violating|violated|'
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

# Transitive motion verbs taking "price" as direct object followed by a relative
# distance offset (e.g. "stretching price HK$7.85 above SMA50 (HK$105.45)").
_MOTION_VERB_PRICE_BEFORE_RE = re.compile(
    r'\b(?:stretch(?:es|ing|ed)?|extend(?:s|ing|ed)?|push(?:es|ing|ed)?|'
    r'pull(?:s|ing|ed)?|lift(?:s|ing|ed)?|send(?:s|ing)?|sent|'
    r'put(?:s|ting)?|plac(?:e|es|ing|ed)|leav(?:e|es|ing)|left|'
    r'driv(?:e|es|ing)|drove|bring(?:s|ing)?|brought|tak(?:e|es|ing)|took)'
    r'\s+(?:the\s+|spot\s+)?price\s*(?:[\*_`]+)?\s*$',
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
    r'(?:cushion|buffer|gap|spread|distance|headroom|room|runway|margin\s+of\s+safety|'
    r'margin(?=\s+(?:to|above|below|under|over|before|until)\b)|'
    r'air(?:\s+pocket)?(?=\s+(?:down|up|to|below|above|under|over|before|until|left|remaining)\b)|'
    r'cap(?=\s+(?:to|above|below|under)\b)|'
    r'upside|downside|offset|delta|difference|discount|premium|drop|decline|slide|rally|'
    r'gain|loss|move|swing|pullback|drawdown)\b',
    re.IGNORECASE,
)

# Predicate cushion/buffer value separated by a parenthetical reference level, e.g.
# "buffer above SMA50 (HK$82.46) is only HK$0.56",
# "buffer to SMA50 ($227.86) stands at $0.82".
_PRICE_DELTA_SUBJECT_IS_BEFORE_RE = re.compile(
    r'\b(?:cushion|buffer|gap|spread|distance|headroom|room|runway|upside|downside)\s+'
    r'(?:above|below|under|over|to|from|between)\b(?:[^.;,]|\.\d)*'
    r'\b(?:is|stands\s+at|sits\s+at|remains(?:\s+at)?)\s+(?:now\s+|still\s+|currently\s+)?'
    r'(?:only\s+|just\s+|barely\s+|merely\s+|roughly\s+|about\s+|approximately\s+|~)?\s*$',
    re.IGNORECASE,
)

_PRICE_DELTA_AFTER_DIR_RE = re.compile(
    r'^\s*(?:\([^)]*%\s*\)\s*)?'
    r'(?:'
        r'(?:(?:left|remaining|hold)\s+)?\b(?:above|below|under|over|beneath|away(?:\s+from)?|overhead|short\s+of|shy\s+of|'
        r'separat(?:es|ing|ed))\b'
        r'|\b(?:down|up)\s+to\s+~?' + _PRICE_START_PAT
        + r'|\bto\s+(?:its\s+|the\s+)?(?:(?:immediate|near-term|key|major|primary)\s+)?'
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

# Relative offset directly following a preceding technical label and introducing the
# actual level, e.g. "major support lies $16.83 lower at $250.28",
# "with major support $29.05 below at $272.60", "resistance sits $13.38 higher at $242.06",
# "with the 52W high just $4.46 away ($205.02)", "major support lies $16.83 lower."
_PRICE_DELTA_TECH_OFFSET_AFTER_RE = re.compile(
    r'^\s*(?:\([^)]*%\s*\)\s*)?'
    r'(?:'
        r'(?:lower|higher|below|above|under|over|down|up|away|overhead)\s+'
        r'(?:(?:spot|current\s+price)\s+)?'
        r'(?:(?:at|near|around)\s*~?' + _PRICE_START_PAT + r'|\(\s*~?' + _PRICE_START_PAT + r')'
        r'|(?:lower|higher)\s*(?:$|[,.;)\]]|\b(?:than|from|vs\.?|versus|and|while)\b)'
    r')',
    re.IGNORECASE,
)

# Bridging relative offset between a preceding technical label and its actual price level:
# "major support lies $16.83 lower at $250.28" -> strip "$16.83 lower at " so $250.28
# inherits `support_level` and is verified against ta_data["support_level"].
_PREV_DELTA_BRIDGE_RE = re.compile(
    r'(?:only\s+|just\s+|barely\s+|merely\s+|roughly\s+|about\s+|approximately\s+|~)?'
    + _PRICE_TOKEN_PAT
    + r'\s*(?:\([^)]*%\s*\)\s*)?'
    r'(?:lower|higher|below|above|under|over|down|up|away|overhead)'
    r'(?:\s+(?:spot|current\s+price))?'
    r'\s*(?:(?:at|near|around)\s*~?|\(\s*~?)\s*$',
    re.IGNORECASE,
)

# Guard preventing parenthetical spot mentions ("Spot ($500.00)", "price ($500.00)")
# from ever being misread as parenthetical cushion/distance deltas.
_PAREN_SPOT_BEFORE_RE = re.compile(
    r'\b(?:spot(?:\s+price)?|price|close|closing\s+price|last|quote|stock|shares?)\s*'
    r'\(\s*(?:only\s+|just\s+|roughly\s+|about\s+|approximately\s+|~)?\s*(?:[\*_`]+)?\s*$',
    re.IGNORECASE,
)

# Clause-local parenthetical dollar distance directly after a delta noun or after a
# referenced technical level within an upside/downside/room/cushion/buffer clause:
#   "Upside to $242.06 resistance ($13.38) far exceeds downside to $225.94 support ($2.74)"
#   "symmetric room to $234.11 resistance ($11.42) versus $211.65 support ($11.04)"
#   "downside cushion to $164.53 support ($12.17)"
_PRICE_DELTA_PAREN_LEVEL_BEFORE_RE = re.compile(
    r'\b(?:cushion|buffer|gap|spread|distance|headroom|runway|room|upside|downside)'
    r'(?:'
        r'\b'
        r'|'
        r'\b(?:[^.;]|(?<=\d)\.(?=\d))*?'
        + _PRICE_TOKEN_PAT
        + r'(?:\s*(?:[\*_`]+)?\s*'
        r'(?:(?:immediate|near-term|key|major|primary|static|dynamic|critical|52[\s-]?w(?:eek|k)?)\s+){0,2}'
        r'(?:support|resistance|floor|ceiling|high|low|level|zone|band|target|'
        r'sma(?:\s*\(\s*(?:200|50|20)\s*\)|[\s_-]?(?:200|50|20)\b|\b)|'
        r'(?:200|50|20)[\s-]?day\s+(?:sma|ma))'
        r'(?:\s+(?:level|zone|band))?)?'
    r')'
    r'\s*(?:[\*_`]+)?\s*\(\s*'
    r'(?:[+-]?\d+(?:\.\d+)?%\s*(?:,|/|or)\s*)?'
    r'(?:only\s+|just\s+|roughly\s+|about\s+|approximately\s+|~)?\s*(?:[\*_`]+)?\s*$',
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
    (r'(?:lower\s+bollinger(?:\s+band)?|bollinger\s+lower(?:\s+band)?|\blower\s+bb\b|\bbb[\s_-]?lower\b|\blower\s+band\b|\b(?:bb|bollinger(?:\s+band)?)\s+(?:(?:position|pos|pct|%|reading)\s+)?(?:[-+]?\d+(?:\.\d+)?\s*)?\(\s*lower\b)', "bb_lower"),
    (r'(?:upper\s+bollinger(?:\s+band)?|bollinger\s+upper(?:\s+band)?|\bupper\s+bb\b|\bbb[\s_-]?upper\b|\bupper\s+band\b|\b(?:bb|bollinger(?:\s+band)?)\s+(?:(?:position|pos|pct|%|reading)\s+)?(?:[-+]?\d+(?:\.\d+)?\s*)?\(\s*upper\b)', "bb_upper"),
    (r'(?:middle\s+bollinger(?:\s+band)?|bollinger\s+mid(?:dle)?(?:\s+band)?|\bmiddle\s+bb\b|\bbb[\s_-]?mid(?:dle)?\b|\b(?:bb|bollinger(?:\s+band)?)\s+(?:(?:position|pos|pct|%|reading)\s+)?(?:[-+]?\d+(?:\.\d+)?\s*)?\(\s*mid(?:dle)?\b)', "bb_middle"),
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
    (r'\binvalidation\b', "price_level"),
    (r'\bguardrails?\b', "price_level"),
    (r'\bthresholds?\b', "price_level"),
    (r'\btriggers?\b', "price_level"),
    (r'\banchors?\b', "price_level"),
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

# Bare parenthetical distance right after a post-positional level label inside an
# upside/downside/room/cushion clause: "Upside to $242.06 resistance ($13.38)".
_POST_LABEL_BARE_PAREN_DELTA_RE = re.compile(
    r'^\s*(?:[\*_`]+)?(?:\s+(?:level|zone|area|band|line))?\s*\(\s*'
    r'(?:[+-]?\d+(?:\.\d+)?%\s*(?:,|/|or)\s*)?'
    r'(?:only\s+|just\s+|roughly\s+|about\s+|approximately\s+|~)?'
    + _PRICE_TOKEN_PAT
    + r'\s*(?:\)|,|/)',
    re.IGNORECASE,
)

# Predicate relative offset directly after a bare post-positional level label, e.g.
# "HK$8.75 support sits HK$0.94 below.", "$410.20 resistance is only $3.68 overhead".
# Must NOT introduce another level ("higher at $242.06" or "below at $272.60").
_POST_LABEL_PRED_DELTA_RE = re.compile(
    r'^\s*(?:[\*_`]+)?(?:\s+(?:level|zone|area|band|line))?'
    r'\s+(?:is|are|sits|stands|lies|remains)\s+'
    r'(?:now\s+|still\s+|currently\s+)?'
    r'(?:only\s+|just\s+|barely\s+|merely\s+|roughly\s+|about\s+|approximately\s+|~)?'
    + _PRICE_TOKEN_PAT
    + r'\s*(?:\([^)]*%\s*\)\s*)?'
    r'(?:below|above|under|over|lower|higher|away|overhead)\b'
    r'(?!\s+(?:(?:spot|current\s+price)\s+)?(?:(?:at|near|around)\s*~?' + _PRICE_START_PAT + r'|\(\s*~?' + _PRICE_START_PAT + r'))',
    re.IGNORECASE,
)

_DELTA_HEAD_NOUN_RE = re.compile(
    r'\b(?:cushion|buffer|gap|spread|distance|headroom|runway|room|upside|downside)\b',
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
    *,
    allow_bare_paren_delta: bool = False,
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
            # (unless it's a bare post-label followed by a parenthetical or predicate delta note)
            abs_end = slice_offset + m.end()
            if _INTRODUCES_NEXT_PRICE_RE.match(tail[abs_end:]):
                is_following_delta = (
                    not is_paren
                    and (
                        _POST_LABEL_PAREN_DELTA_RE.match(tail[abs_end:]) is not None
                        or _POST_LABEL_PRED_DELTA_RE.match(tail[abs_end:]) is not None
                        or (
                            allow_bare_paren_delta
                            and _POST_LABEL_BARE_PAREN_DELTA_RE.match(tail[abs_end:]) is not None
                        )
                    )
                )
                if not is_following_delta:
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


def _is_price_delta(
    raw_before: str,
    raw_after: str,
    before: str,
    *,
    has_direct_tech_before: bool = False,
    sent_before: str = "",
) -> bool:
    """True when a dollar figure represents a relative distance/cushion/buffer/offset
    rather than an absolute spot price or technical level."""
    tail = re.sub(r'^[\*_`]+', '', raw_after)
    ends_with_spot_prep = (
        _SPOT_PREPOSITION_BEFORE_RE.search(raw_before) is not None
        and _MOTION_VERB_PRICE_BEFORE_RE.search(raw_before) is None
    )
    # Bollinger-position offset ("BB 1.12 at $9.97 above upper band") is a delta, not spot.
    if ends_with_spot_prep and re.search(
        r'\bbb(?:\s+position)?\s+[-+]?\d+(?:\.\d+)?\s+at\s*$',
        raw_before,
        re.IGNORECASE,
    ) and re.match(r'^\s*(?:above|below|under|over)\s+(?:the\s+)?(?:upper|lower|middle)\s+(?:bollinger|band|bb\b)', tail, re.IGNORECASE):
        return True

    # Comitative distance clause ("With spot $17.58 above the upper Bollinger Band ($583.04)",
    # "with price $4.20 below SMA50 ($100.00)") — has NO "at"/"of"/"is"/":"/"=" before the dollar
    # figure and immediately specifies a relative distance above/below a technical level.
    if (
        re.search(r'\bwith\s+(?:the\s+)?(?:spot(?:\s+price)?|price)\s+(?:[\*_`]+)?$', raw_before, re.IGNORECASE)
        and re.match(
            r'^\s*(?:\([^)]*%\s*\)\s*)?'
            r'(?:above|below|under|over|off|from)\s+(?:the\s+|its\s+)?'
            r'(?:(?:upper|lower|middle)\s+(?:bollinger(?:\s+band)?|band|bb\b)|'
            r'(?:200|50|20)[\s-]?day\s+(?:sma|ma|moving\s+average)|'
            r'sma(?:\s*\(\s*(?:200|50|20)\s*\)|[\s_-]?(?:200|50|20)\b)|'
            r'52[\s-]?w(?:eek|k)?\s+(?:high|low)|'
            r'(?:(?:immediate|near-term|key|major|primary)\s+)?(?:support|resistance)\b|'
            + _PRICE_TOKEN_PAT + r')',
            tail,
            re.IGNORECASE,
        )
    ):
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

    # 3. Parenthetical distance/cushion value after a referenced level or ATR note, e.g.
    #    "downside cushion to $164.53 support ($12.17, over 2x ATR(14) of $5.43)",
    #    "Upside to $242.06 resistance ($13.38) far exceeds downside to $225.94 support ($2.74)",
    #    "symmetric room to $234.11 resistance ($11.42) versus $211.65 support ($11.04)".
    #    Guarded by `not has_direct_tech_before` so "buffer above SMA50 (HK$82.46)" still
    #    verifies HK$82.46 as sma_50, and by `not _PAREN_SPOT_BEFORE_RE` + same-clause
    #    scoping so "cushion above support. Spot ($500.00)" stays hard-flagged as spot price.
    if (
        not has_direct_tech_before
        and not _PAREN_SPOT_BEFORE_RE.search(raw_before)
        and re.search(
            r'\(\s*(?:[+-]?\d+(?:\.\d+)?%\s*(?:,|/|or)\s*)?'
            r'(?:only\s+|just\s+|roughly\s+|about\s+|approximately\s+|~)?\s*(?:[\*_`]+)?\s*$',
            raw_before,
        )
    ):
        if _PRICE_DELTA_PAREN_ATR_AFTER_RE.match(tail):
            return True
        paren_ctx = sent_before if sent_before else raw_before
        if _PRICE_DELTA_PAREN_LEVEL_BEFORE_RE.search(paren_ctx):
            return True

    # 4. Unambiguous relative distance to spot / "away" / "overhead" or a technical
    #    offset introducing its own level ("major support lies $16.83 lower at $250.28",
    #    "with major support $29.05 below at $272.60", "$400.62 resistance just $9.80 away",
    #    "$410.20 resistance is only $3.68 overhead", "$383.71 SMA50 ($7.11 below spot)")
    if not ends_with_spot_prep and (
        _PRICE_DELTA_DIRECT_SPOT_AFTER_RE.match(tail)
        or _PRICE_DELTA_TECH_OFFSET_AFTER_RE.match(tail)
    ):
        return True

    # 5. Directional offset directly after the number ("$0.63 above $176.49 support",
    #    "$5.12 below SMA20", "only $3.43 (+0.5%) above SMA50", "$4.59 left above support",
    #    "just HK$2.72 to SMA50", "Only $1.28 separates spot from support",
    #    "$23.41 down to $222.50"),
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

    # Slash-paired & enumerated multi-level support / resistance / invalidation / stop / SMA lists:
    # e.g. "invalidation level at $164.83 (5d) / $156.41 (20d)",
    #      "support at $145/$140", "support at $145 / $140 / $135",
    #      "below SMA20/SMA50 ($237.56/$237.49)",
    #      "below HK$73.8/HK$73.83 moving averages",
    #      "with $263.5217 / $257.6224 as well-defined downside anchors."
    clause_start, _ = _local_clause_bounds(line, start, end)
    sent_before = line[max(clause_start, start - 160):start].lower()

    _slash_level_cue_re = (
        r'\b(?:support|resistance|invalidation|invalidate|stop(?:-loss|\s+loss)?|'
        r'target|targets|floor|ceiling|anchor|anchors|guardrail|trigger|threshold|'
        r'level|levels|zone|zones|band|bands|downside|upside|'
        r'below|above|under|over|between|near|toward|towards|'
        r'break(?:s|ing)?|broke|breach(?:es|ing)?|reclaim(?:s|ing)?|test(?:s|ing)?|'
        r'retest(?:s|ing)?|watch(?:ing)?|defend(?:s|ing)?|'
        r'sma(?:\s*\(\s*\d+\s*\)|\d*)?|52[\s-]?w(?:eek|k)?|bollinger|bb\b|moving\s+average)\b'
    )
    _slash_prev_m = re.search(
        r'(?:(?:' + _PRICE_TOKEN_PAT + r'(?:\s*\([^)]{1,24}\))?)\s*/\s*)+~?\s*$',
        sent_before,
    )
    if _slash_prev_m is not None:
        prefix_before_slash = sent_before[:_slash_prev_m.start()].rstrip(" ([*_`")
        if re.search(_slash_level_cue_re, prefix_before_slash[-70:]):
            return "price_level"

    # First item of a slash-paired level list directly introduced by a level header
    # (e.g. "support at $145/$140", "invalidation at $164.83 (5d) / $156.41 (20d)")
    if (
        re.match(r'^(?:\s*\([^)]{1,24}\))?\s*/\s*~?' + _PRICE_START_PAT, raw_after)
        and re.search(
            r'\b(?:support|resistance|invalidation|invalidate|stop(?:-loss|\s+loss)?|'
            r'target|targets|floor|ceiling|anchor|anchors|guardrail|trigger|threshold|'
            r'level|levels|zone|zones|band|bands)'
            r'(?:\s+(?:level|levels|zone|zones|band|bands|at|near|of|around|is|are|sits?|stands?|lies?)){0,4}'
            r'\s*(?:at|near|of|:|=|\()?\s*~?\s*$',
            sent_before,
        )
    ):
        return "price_level"

    # Post-positional role after a price or slash-paired price list:
    # e.g. "with $263.5217 / $257.6224 as well-defined downside anchors"
    _spot_verb_for_role_re = re.compile(
        r'\b(?:trading|trades|trade|closed|closes|priced|sits|sitting|holds|holding|'
        r'currently|quoted|settled|is|was)\s+(?:at|near|around)\s*(?:~)?\s*(?:[\*_`]+)?\s*$',
        re.IGNORECASE,
    )
    if not _spot_verb_for_role_re.search(sent_before):
        _has_slash_after = bool(re.match(r'^(?:\s*\([^)]{1,24}\))?\s*/\s*~?' + _PRICE_START_PAT, raw_after))
        _has_slash_before = _slash_prev_m is not None
        _after_slash_tail = re.sub(
            r'^(?:(?:\s*\([^)]{1,24}\))?\s*/\s*~?' + _PRICE_TOKEN_PAT + r'(?:\s*\([^)]{1,24}\))?)*',
            '',
            raw_after,
        )
        _post_role_m = re.match(
            r'^\s*(?:[\*_`]+)?\s+as\s+(?:a\s+|an\s+|the\s+)?'
            r'(?:[a-z0-9-]+\s+){0,4}'
            r'(support|resistance|floor|ceiling|guardrail|guardrails|threshold|thresholds|'
            r'trigger|triggers|invalidation|level|levels|line|lines|stop|stops|'
            r'barrier|barriers|cap|caps|pivot|pivots|anchor|anchors|zone|zones|target|targets)\b'
            r'(?!\s+(?:holds?|breaks?|fails?|sits?|stands?|lies?|caps?|remains?|acts?)\b)',
            _after_slash_tail,
        )
        if _post_role_m is not None:
            role_w = _post_role_m.group(1)
            if not _has_slash_after and not _has_slash_before:
                if role_w == "support":
                    return "support_level"
                if role_w == "resistance":
                    return "resistance_level"
            return "price_level"

    # Clip `before` at sentence/clause boundaries, coordinating conjunctions,
    # directional/comparative prepositions introducing a new phrase, and
    # neighboring dollar figures so a label from a previous price
    # (e.g. "$195.20 support and $212.45 resistance") never contaminates this price.
    before = raw_before
    for sep in (
        ". ", "; ", ", ", " and ", " or ",
        " vs ", " vs. ", " versus ",
        " against ",
        " after ", " while ", " from ",
    ):
        pos = before.rfind(sep)
        if pos != -1:
            before = before[pos + len(sep):]
    # Preserve a preceding technical label across a bridging relative offset, e.g.
    # "major support lies $16.83 lower at $250.28",
    # "with major support $29.05 below at $272.60",
    # "with the 52W high just $4.46 away ($205.02)",
    # without ever hiding an unlabeled spot claim like "NVDA trades $10 lower at $500.00".
    bridged_tech_before: str | None = None
    _bridge_m = _PREV_DELTA_BRIDGE_RE.search(before)
    if _bridge_m is not None:
        _pre_bridge = before[:_bridge_m.start()]
        _pre_bridge_dollars = list(_PRICE_TOKEN_RE.finditer(_pre_bridge))
        if _pre_bridge_dollars:
            _pre_bridge = _pre_bridge[_pre_bridge_dollars[-1].end():]
            _pre_bridge = re.sub(r'^\s*\([^)]*\)', '', _pre_bridge)
            _pre_bridge = _PREV_PRICE_BARE_LABEL_RE.sub('', _pre_bridge, count=1)
        bridged_tech_before = _pre_bridge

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
    # ("above", "below", "under", "over", "beyond", "into", "with", "toward",
    # "towards", and "to" after a preceding price) so a post-positional modifier
    # on an earlier price (e.g. "$207.20 resistance above $186.34 support") cannot
    # leak onto this price, while keeping `before` intact for `_PRICE_LEVEL_CUES`
    # ("above HK$376.66", "toward the 52-week midpoint near $128.20").
    tech_before = bridged_tech_before if bridged_tech_before is not None else before
    tech_seps = (" above ", " below ", " under ", " over ", " beyond ", " into ", " onto ", " with ", " toward ", " towards ")
    if had_prev_dollar and bridged_tech_before is None:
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
    #  "cushion of $12.17", "$5.12 below SMA20", "Only $1.28 separates spot from support",
    #  "Upside to $242.06 resistance ($13.38)", "major support lies $16.83 lower at $250.28")
    if _is_price_delta(
        raw_before,
        raw_after,
        before,
        has_direct_tech_before=(best_before_type is not None),
        sent_before=sent_before,
    ):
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
    _allow_bare_paren_delta = (
        _DELTA_HEAD_NOUN_RE.search(sent_before) is not None
        and _SPOT_PREPOSITION_BEFORE_RE.search(raw_before) is None
    )
    post_tech = _match_post_positional(
        raw_after,
        _TECH_PRICE_PATTERNS,
        allow_bare_paren_delta=_allow_bare_paren_delta,
    )
    if post_tech is not None:
        return post_tech

    # Coordinated multi-item support/resistance/invalidation/stop/target lists:
    # e.g. "Support sits firmly below at SMA20 ($164.59), SMA50 ($160.05), and $159.55",
    #      "Support is tightly layered at SMA50 (HK$50.40), SMA20 (HK$50.13), and HK$48.31",
    #      "solid support cushion at SMA50 ($245.9512) and $235.6068",
    #      "resistance at SMA50 (HK$124.33) and HK$129.58",
    #      "support at $145, $140, and $135", "invalidation at $145 and $138".
    _coord_list_item = (
        r'(?:(?:(?:200|50|20)[\s-]?day\s+)?(?:sma|ma|ema|bb|bollinger)[a-z0-9_-]*\s*\(\s*'
        + _PRICE_TOKEN_PAT + r'\s*\)'
        r'|' + _PRICE_TOKEN_PAT
        + r'(?:\s*\([^)]{1,24}\)|\s+(?:(?:200|50|20)[\s-]?day\s+(?:sma|ma)|sma\d+|ema\d+|support|resistance|52[\s-]?w(?:eek|k)?\s+(?:high|low)))?)'
    )
    _coord_bare_indicator = (
        r'(?:(?:(?:200|50|20)[\s-]?day\s+)?(?:sma|ma|ema)(?:\s*\(\s*\d+\s*\)|\d+)'
        r'|52[\s-]?w(?:eek|k)?\s+(?:high|low)'
        r'|(?:upper|lower|middle)\s+(?:bollinger(?:\s+band)?|band|bb\b)'
        r'|support|resistance)'
    )
    coord_list_match = re.search(
        r'\b(support|resistance|invalidation|stop(?:-loss|\s+loss)?|target|targets|floor|ceiling)\b'
        r'(?:\s+(?:is|are|sits?|stands?|lies?|holds?|remains?|levels?|zones?|bands?|'
        r'cushion|buffer|shelves?|anchors?|'
        r'firmly|tightly|cleanly|neatly|layered|stacked|clustered|nested|below|above|'
        r'near|at|of|around|downside|upside|key|major|primary|immediate|near-term|'
        r'secondary|multi-level|tight|clean|clear|well-defined|hard|soft)){0,7}'
        r'\s*(?:at|near|of|:|=|around)?\s*'
        r'((?:' + _coord_list_item + r'\s*(?:,\s*(?:and\s+|or\s+)?|\s+and\s+|\s+or\s+|/\s*))+)'
        r'~?\s*$',
        sent_before,
    )
    if coord_list_match:
        header = coord_list_match.group(1)
        items_blob = coord_list_match.group(2)
        if header in ("support", "resistance"):
            # If every preceding item in the list was a named indicator like SMA20 (...),
            # the final bare level is the primary static support/resistance level.
            item_prices = list(_PRICE_TOKEN_RE.finditer(items_blob))
            named_ind_items = list(re.finditer(
                r'(?:sma|ma|ema|bb|bollinger)[a-z0-9_-]*\s*\(\s*' + _PRICE_TOKEN_PAT + r'\s*\)',
                items_blob,
            ))
            if item_prices and len(named_ind_items) == len(item_prices):
                return "support_level" if header == "support" else "resistance_level"
        return "price_level"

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

    # Secondary Bollinger band inside a multi-band parenthetical, e.g.
    # "BB position 0.86 (upper $31.22, lower $19.67)"
    _bb_multi_m = re.search(
        r'\b(?:bb|bollinger(?:\s+band)?)\b(?:[^.;()]|\.\d){0,25}\([^)]*\b(upper|lower|mid(?:dle)?)\s*(?:at|of|:|=)?\s*~?\s*$',
        sent_before,
    )
    if _bb_multi_m is not None:
        _band = _bb_multi_m.group(1)
        if _band == "upper":
            return "bb_upper"
        if _band == "lower":
            return "bb_lower"
        return "bb_middle"

    # Other non-spot levels (targets, stops, buyback avg prices, thresholds, breakouts past X)
    if any(cue in before for cue in _PRICE_LEVEL_CUES):
        return "price_level"
    # Dollar-delta "down to / up to" target levels, e.g.
    # "$23.41 down to $222.50", "$31.37 down to $213.04", "$19.72 down to $288.55",
    # without ever hiding a spot claim like "NVDA is down to $500.00" or "fell down to $500.00".
    _delta_dir_to_m = re.search(
        _PRICE_TOKEN_PAT + r'\s*(?:\([^)]*%\s*\)\s*)?(?:down|up)\s+to\s+~?\s*$',
        raw_before,
    )
    if _delta_dir_to_m is not None and not _SPOT_PREPOSITION_BEFORE_RE.search(raw_before[:_delta_dir_to_m.start()]):
        return "price_level"
    if _DIRECT_LEVEL_VERB_BEFORE_RE.search(before):
        return "price_level"
    # Transitive risk/motion verbs projecting a stock back/down/up to a level
    # ("drags MSFT back to $387.56", "opens air down to HK$58.97"), without hiding "fell down to $500.00".
    if re.search(
        r'\b(?:drag|drags|dragging|pull|pulls|pulling|push|pushes|pushing|'
        r'send|sends|sending|take|takes|taking|knock|knocks|knocking|'
        r'drive|drives|driving|press|presses|pressing|open|opens|opening)\s+'
        r'(?:[a-z0-9._-]+\s+){0,3}(?:back|down|lower|up|higher)\s+to\s+~?\s*$',
        before,
    ):
        return "price_level"
    # Conditional monitoring thresholds ("Monitor whether META holds $364.89 on pullbacks")
    if re.search(
        r'\bwhether\s+(?:[a-z0-9._-]+\s+){0,3}'
        r'(?:holds?|defends?|sustains?|maintains?|reclaims?|clears?|breaks?|breaches?|loses?|tests?|respects?)\s+'
        r'(?:the\s+|its\s+)?~?\s*$',
        before,
    ):
        return "price_level"
    # Next technical shelf/level ("zero immediate technical cushion before $364.66")
    if re.search(
        r'\b(?:cushion|buffer|support|floor|resistance|ceiling|barrier|protection|shelf|ledge|anchor|pad|air(?:\s+pocket)?)\s+'
        r'(?:before|until|till)\s+(?:the\s+|its\s+)?~?\s*$',
        before,
    ):
        return "price_level"
    # Risk / stop-discipline anchoring ("keep risk anchored to HK$14.37", "anchor risk cleanly at HK$77.95",
    # "Tighten risk discipline at HK$2.57", "defined stop discipline near $207.0914", "stop near $207.09")
    if re.search(
        r'\b(?:'
            r'(?:anchor|anchors|anchored|anchoring|tighten|tightens|tightening|'
            r'set|sets|setting|place|places|placing|keep|keeps|keeping|'
            r'define|defines|defining|enforce|enforces|enforcing|manage|manages|managing)\s+'
            r'(?:(?:downside|upside|position|core|hard|tight|defined|strict)\s+){0,2}'
            r'(?:risk|stops?|stop[- ]loss|guardrails?|invalidation)'
            r'(?:\s+(?:discipline|controls?|management|limits?|anchored|pegged|tied|set|cleanly|firmly|tightly|strictly|closely|conservatively|defensively|prudently)){0,2}'
            r'|(?:risk|stops?|stop[- ]loss|downside|invalidation)\s+'
            r'(?:discipline|controls?|guardrails?|anchor|anchored|pegged|tied)'
            r'|stop\s+(?:discipline|level|line|zone|trigger|order|placement)'
            r'|(?:tight|hard|defined|protective|trailing|initial|mental)\s+stops?'
        r')\s+(?:at|to|near|around|below|under|above)\s+(?:the\s+)?~?\s*$',
        before,
    ):
        return "price_level"
    # Prior base/origin price moved away from ("after doubling off HK$8.27", "rallying off $100")
    if re.search(
        r'\b(?:doubl(?:e|es|ed|ing)|tripl(?:e|es|ed|ing)|halv(?:e|es|ed|ing)|'
        r'rall(?:y|ies|ied|ying)|surg(?:e|es|ed|ing)|jump(?:s|ed|ing)?|'
        r'climb(?:s|ed|ing)?|ris(?:e|es|ing)|rose|recover(?:s|ed|ing)?|'
        r'rebound(?:s|ed|ing)?|bounc(?:e|es|ed|ing)?|snap(?:s|ped|ping)?|'
        r'retreat(?:s|ed|ing)?|fall(?:s|ing)?|fell|drop(?:s|ped|ping)?|'
        r'slid(?:e|es|ing)?|slid|pull(?:s|ed|ing)?\s+back|sell(?:s|ing)?\s+off)\s+'
        r'off\s+(?:the\s+|its\s+|a\s+)?~?\s*$',
        before,
    ):
        return "price_level"
    # Prospective entry/add targets ("look for entries consolidating near HK$146.49")
    if re.search(
        r'\b(?:look(?:ing)?\s+for|wait(?:ing)?\s+for|seek(?:ing)?|prefer(?:ring)?|'
        r'favor(?:ing)?|target(?:ing)?|patient\s+for)\s+'
        r'(?:(?:better|cleaner|pullback|dip|fresh|new|tactical|staged|phased|staggered|long|short)\s+){0,2}'
        r'(?:entries|entry|re-?entries|re-?entry|adds?|buys?|exits?|setups?|pullbacks?|dips?)'
        r'(?:\s+[a-z-]+){0,2}\s+(?:near|around|at|toward|towards|into|below|above)\s+(?:the\s+)?~?\s*$',
        before,
    ):
        return "price_level"
    if re.search(
        r'\b(?:tests?|testing|retests?|retesting|probes?|probing|revisits?|revisiting)'
        r'\s+(?:[a-z0-9-]+\s+){0,3}(?:near|at|around|~)\s*$',
        before,
    ):
        return "price_level"
    if re.search(r'\bpast\s+(?:the\s+|its\s+)?~?\s*$', before):
        return "price_level"
    if re.search(
        r'\b(?:watch|watching|monitor|monitoring|defend|defending|toward|towards|'
        r'pullback\s+(?:to|into|toward|towards)|dip\s+(?:to|into)|drop\s+(?:to|into)|'
        r'fall\s+(?:to|into)|slide\s+(?:to|into)|retreat\s+(?:to|into)|bounce\s+(?:to|into)|'
        r'break\s+of|breach\s+of|test\s+of|retest\s+of|below|beneath|above|under|over|beyond)\s+'
        r'(?:the\s+|its\s+)?~?(?:' + _coord_list_item + r'|' + _coord_bare_indicator + r')\s+(?:and|or)\s+~?\s*$',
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


def _first_numeric(*sources: tuple[dict, tuple[str, ...]]) -> float | None:
    """Return the first finite numeric (non-bool) value found across ``(mapping, keys)`` pairs."""
    for mapping, keys in sources:
        if not isinstance(mapping, dict):
            continue
        for key in keys:
            val = mapping.get(key)
            if isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(float(val)):
                return float(val)
    return None


def _check_return_claim_with_alias(
    claim: ClaimCheck,
    primary_actual: float | None,
    alias_actual: float | None,
    tolerance_pct: float,
    *,
    alias_note: str,
) -> None:
    """Verify a trailing return claim against its calendar-period value OR its
    equivalent trading-day alias (e.g. 1M ↔ 20 trading days, 1W ↔ 5 trading days).
    Still hard-flags any fabricated return that matches neither within tolerance."""
    if primary_actual is None and alias_actual is None:
        claim.status = "UNCHECKED"
        claim.note = f"No {claim.claim_type} data available for {claim.ticker}"
        return

    def _eval(actual_val: float) -> tuple[bool, float]:
        if actual_val == 0:
            dev = 0.0 if claim.claimed_value == 0 else 100.0
        else:
            dev = ((claim.claimed_value - actual_val) / abs(actual_val)) * 100.0
        ok = abs(dev) <= tolerance_pct or abs(claim.claimed_value - actual_val) <= 0.15
        return ok, dev

    if primary_actual is not None:
        ok, dev = _eval(primary_actual)
        if ok:
            claim.actual_value = primary_actual
            claim.deviation_pct = dev
            claim.status = "VERIFIED"
            claim.note = "Within tolerance"
            return

    if alias_actual is not None:
        ok_alias, dev_alias = _eval(alias_actual)
        if ok_alias:
            claim.actual_value = alias_actual
            claim.deviation_pct = dev_alias
            claim.status = "VERIFIED"
            claim.note = alias_note
            return

    # Neither primary nor trading-period alias matched -> HARD DISCREPANCY
    ref_actual = primary_actual if primary_actual is not None else alias_actual
    assert ref_actual is not None
    _, ref_dev = _eval(ref_actual)
    claim.actual_value = ref_actual
    claim.deviation_pct = ref_dev
    claim.status = "DISCREPANCY"
    claim.note = f"Exceeds {tolerance_pct}% tolerance"


def _match_excerpt_eps(
    claimed_value: float,
    excerpt_eps: list[float],
    tolerance_pct: float,
) -> tuple[bool, float | None, float | None]:
    """Compare a claimed EPS value against grounded EPS values extracted from SEC excerpts.

    Returns ``(matched, closest_actual, deviation_pct)``.
    """
    if not excerpt_eps:
        return False, None, None
    best_actual: float | None = None
    best_dev: float | None = None
    best_abs_diff = float("inf")
    for actual in excerpt_eps:
        abs_diff = abs(claimed_value - actual)
        if actual == 0:
            dev = 0.0 if claimed_value == 0 else 100.0
        else:
            dev = ((claimed_value - actual) / abs(actual)) * 100.0
        if abs_diff < best_abs_diff:
            best_abs_diff = abs_diff
            best_actual = actual
            best_dev = dev
        if abs(dev) <= tolerance_pct or abs_diff <= 0.02:
            return True, actual, dev
    return False, best_actual, best_dev


def _check_claim(
    claim: ClaimCheck,
    real_data: dict,
    ta_data: dict,
    tolerance_pct: float,
    excerpt_eps: list[float] | None = None,
):
    """Compare a single claim against real data of the same kind."""
    actual = None

    if claim.claim_type in _UNCHECKED_CLAIM_TYPES:
        _leave_unchecked(claim, f"Contextual {claim.claim_type} is not compared to spot/TTM snapshot")
        return

    if claim.claim_type == "money_unspecified":
        _check_unspecified_money(claim, real_data, tolerance_pct)
        return

    if claim.claim_type == "eps_quarterly":
        if excerpt_eps:
            matched, best_actual, best_dev = _match_excerpt_eps(
                claim.claimed_value, excerpt_eps, tolerance_pct
            )
            claim.actual_value = best_actual
            claim.deviation_pct = best_dev
            if matched:
                claim.status = "VERIFIED"
                claim.note = "Matched SEC filing excerpt EPS"
            else:
                claim.status = "DISCREPANCY"
                claim.note = (
                    f"Quarterly EPS contradicts SEC filing excerpts "
                    f"(exceeds {tolerance_pct}% tolerance)"
                )
        else:
            _leave_unchecked(
                claim,
                "Quarterly EPS is not compared to TTM snapshot without filing_excerpts",
            )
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
        primary_1w = _first_numeric(
            (real_data, ("change_1w_pct", "week_change_pct", "return_1w", "return_1w_pct", "ret_1w")),
            (ta_data, ("change_1w_pct", "week_change_pct", "return_1w", "return_1w_pct", "ret_1w")),
        )
        alias_5d = _first_numeric(
            (ta_data, ("change_5d_pct", "return_5d", "return_5d_pct", "ret_5d")),
            (real_data, ("change_5d_pct", "return_5d", "return_5d_pct", "ret_5d")),
        )
        _check_return_claim_with_alias(
            claim,
            primary_1w,
            alias_5d,
            tolerance_pct,
            alias_note="Within tolerance (5d trading-week alias)",
        )
        return
    elif claim.claim_type == "change_1m_pct":
        primary_1m = _first_numeric(
            (real_data, ("change_1m_pct", "month_change_pct", "return_1m", "return_1m_pct", "ret_1m")),
            (ta_data, ("change_1m_pct", "month_change_pct", "return_1m", "return_1m_pct", "ret_1m")),
        )
        alias_20d = _first_numeric(
            (ta_data, ("change_20d_pct", "return_20d", "return_20d_pct", "ret_20d")),
            (real_data, ("change_20d_pct", "return_20d", "return_20d_pct", "ret_20d")),
        )
        _check_return_claim_with_alias(
            claim,
            primary_1m,
            alias_20d,
            tolerance_pct,
            alias_note="Within tolerance (20d trading-month alias)",
        )
        return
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
        if not _EXPLICIT_TTM_EPS_RE.search(clean_text) and _EPS_NON_TTM_RE.search(clean_text):
            _leave_unchecked(claim, "Quarterly/historical/forward EPS is not compared to TTM snapshot")
            return
        actual = real_data.get("eps_ttm")
        # If an unadorned EPS claim (NOT explicitly labeled TTM/trailing/annual)
        # does not match TTM EPS, check whether it verbatim matches an EPS figure
        # reported in supplied SEC filing excerpts (e.g. "diluted EPS of $2.93").
        if excerpt_eps and not _EXPLICIT_TTM_EPS_RE.search(clean_text):
            ttm_ok = False
            if actual is not None:
                ttm_dev = (
                    (0.0 if claim.claimed_value == 0 else 100.0)
                    if actual == 0
                    else ((claim.claimed_value - actual) / abs(actual)) * 100.0
                )
                ttm_ok = abs(ttm_dev) <= tolerance_pct
            if not ttm_ok:
                matched, best_actual, best_dev = _match_excerpt_eps(
                    claim.claimed_value, excerpt_eps, tolerance_pct
                )
                if matched:
                    claim.claim_type = "eps_quarterly"
                    claim.actual_value = best_actual
                    claim.deviation_pct = best_dev
                    claim.status = "VERIFIED"
                    claim.note = "Matched SEC filing excerpt EPS"
                    return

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


# ── Filing-excerpt EPS extraction ─────────────────────────────────

_EXCERPT_TEXT_KEYS: tuple[str, ...] = ("excerpt", "text", "content", "snippet", "summary", "body")

_EXCERPT_POST_EPS_RE = re.compile(
    r'(?<![A-Za-z0-9])'
    r'([-+]?(?:HK|US)?\$\s*(?:\(\s*\d{1,4}(?:\.\d{1,3})?\s*\)|[-+]?\d{1,4}(?:\.\d{1,3})?))'
    r'(?!\d|\.\d|%|\s*(?:[BTMKbtmk]\b|billion\b|trillion\b|million\b|thousand\b|par\s+value\b))'
    r'\s*(?:'
        r'/\s*sh(?:are)?\b'
        r'|per\s+(?:(?:diluted|basic|common|ordinary|class\s+[a-z])\s+){0,2}share(?:\s*[-–—]\s*(?:diluted|basic))?\b'
        r'|(?:(?:diluted|basic|gaap|non-gaap|adjusted|reported|quarterly)\s+){0,2}(?:\beps\b|earnings\s+per\s+share\b)'
    r')',
    re.IGNORECASE,
)

_EXCERPT_PRE_EPS_ANCHOR_RE = re.compile(
    r'(?:'
    r'\b(?:(?:diluted|basic|gaap|non-gaap|adjusted|reported|quarterly|Q[1-4])\s+){0,2}'
    r'(?:earnings\s+per\s+share|\beps\b)'
    r'|\b(?:net\s+)?(?:income|loss)\s+(?:\(\s*loss\s*\)\s+)?per\s+(?:(?:diluted|basic|common)\s+)?share\b'
    r'|\bper\s+(?:(?:diluted|basic|common)\s+)?share\s+of\s+(?:class\s+[a-z0-9,\s]+)?stock\b'
    r')',
    re.IGNORECASE,
)

_EXCERPT_DOLLAR_TOKEN_RE = re.compile(
    r'([-+]?(?:HK|US)?\$\s*(?:\(\s*\d{1,4}(?:\.\d{1,3})?\s*\)|[-+]?\d{1,4}(?:\.\d{1,3})?))'
    r'(?!\d|\.\d|%|\s*(?:[BTMKbtmk]\b|billion\b|trillion\b|million\b|thousand\b|par\s+value\b))',
    re.IGNORECASE,
)

# Non-EPS per-share contexts in SEC 8-K/10-Q/10-K excerpts that MUST NEVER be
# treated as grounded quarterly EPS (dividends, par value, book/tangible book
# value, NAV, buyback/repurchase prices, closing/market/offer/strike prices).
_EXCERPT_NON_EPS_PER_SHARE_RE = re.compile(
    r'(?:'
    r'\bdividends?(?:\s+and\s+dividend\s+equivalents?)?\b'
    r'|\bpar\s+value\b'
    r'|\b(?:tangible\s+)?book\s+value\b'
    r'|\bnet\s+asset\s+value\b|\bnav\b'
    r'|\b(?:share\s+)?repurchas(?:e|ed|es|ing)\b|\bbuybacks?\b'
    r'|\b(?:average|weighted[- ]average|closing|close|market|trading|spot|stock|share|'
    r'offer(?:ing)?|purchase|sale|selling|exercise|strike|grant|conversion|redemption|'
    r'issue|issuance|fair|liquidation|carrying|stated|nominal)\s+price\b'
    r'|\b(?:closed|closing|traded|trading|priced|valued|offered|sold|purchased|bought|acquired)\s+at\b'
    r'|\bdistribution(?:s)?\s+(?:of|declared)\b'
    r')',
    re.IGNORECASE,
)

_EXCERPT_EPS_REASSERT_RE = re.compile(
    r'\b(?:eps|earnings\s+per\s+share|net\s+income|net\s+loss|diluted\s+earnings|'
    r'basic\s+earnings|adjusted\s+earnings|gaap\s+earnings|operating\s+earnings|'
    r'earnings\s+of|income\s+per\s+share)\b',
    re.IGNORECASE,
)


def _is_non_eps_excerpt_span(text: str, start: int, end: int) -> bool:
    """True when a matched dollar-per-share token in an SEC excerpt belongs to a
    non-EPS context (dividend, par value, book value, buyback/closing price)."""
    raw_before = text[max(0, start - 95):start]
    # Clip at sentence boundaries so an earlier sentence does not contaminate this one
    for sep in (". ", "; ", "\n"):
        pos = raw_before.rfind(sep)
        if pos != -1:
            raw_before = raw_before[pos + len(sep):]

    non_eps_matches = list(_EXCERPT_NON_EPS_PER_SHARE_RE.finditer(raw_before))
    if non_eps_matches:
        after_last_non_eps = raw_before[non_eps_matches[-1].end():]
        # Only override the non-EPS cue if a fresh EPS/earnings/net-income clause
        # explicitly starts AFTER the non-EPS mention (closer to the dollar figure).
        if not _EXCERPT_EPS_REASSERT_RE.search(after_last_non_eps):
            return True

    after_ctx = text[end:min(len(text), end + 35)]
    for sep in (", ", ". ", "; ", "\n", ")", "$", " with ", " and ", " or "):
        pos = after_ctx.lower().find(sep)
        if pos != -1:
            after_ctx = after_ctx[:pos]
    if re.search(
        r'\b(?:par\s+value|dividends?|book\s+value|repurchas(?:e|ed|es|ing)|buybacks?)\b',
        after_ctx,
        re.IGNORECASE,
    ):
        return True

    return False


def _parse_excerpt_dollar(raw: str) -> float | None:
    """Parse '$2.97', '$(0.31)', '-$1.20', 'HK$4.50' into a float."""
    s = raw.strip().replace(",", "").replace(" ", "")
    s = re.sub(r'^(?:HK|US)?\$', '', s, flags=re.IGNORECASE)
    neg = False
    if s.startswith("(") and s.endswith(")"):
        neg = True
        s = s[1:-1]
    elif s.startswith("-$") or s.startswith("$-"):
        neg = True
        s = s[2:]
    s = s.replace("$", "")
    try:
        val = float(s)
        return -abs(val) if neg else val
    except ValueError:
        return None


def _extract_excerpt_eps_values(texts: list[str]) -> list[float]:
    """Extract grounded per-share / EPS numeric values from SEC 8-K/10-Q/10-K excerpt texts."""
    values: list[float] = []
    seen: set[float] = set()

    def _add(v: float | None) -> None:
        if v is None:
            return
        key = round(v, 4)
        if key not in seen:
            seen.add(key)
            values.append(v)

    for text in texts:
        if not text:
            continue
        # 1. Post-positional per-share & EPS mentions (e.g. "$2.97 per share - diluted",
        #    "$1.43 per diluted share", "$4.44/sh", "$2.93 diluted EPS")
        for m in _EXCERPT_POST_EPS_RE.finditer(text):
            if _is_non_eps_excerpt_span(text, m.start(), m.end()):
                continue
            _add(_parse_excerpt_dollar(m.group(1)))

        # 2. Pre-positional & tabular EPS lines (e.g. "earnings per share of $4.44",
        #    "reported EPS from $5.24 to $4.96", "Income (loss) per share ... $(0.31) $0.80",
        #    "per share of Class A, Class B, and Class C stock $1.17 $1.89")
        for anchor in _EXCERPT_PRE_EPS_ANCHOR_RE.finditer(text):
            tail_end = min(len(text), anchor.end() + 120)
            while tail_end < len(text) and (text[tail_end].isdigit() or text[tail_end] == "."):
                tail_end += 1
            tail = text[anchor.end():tail_end]
            # Stop at sentence boundary (period followed by whitespace + uppercase, or newline/semicolon)
            stop_m = re.search(r'(?:\.\s+[A-Z]|\n|;)', tail)
            if stop_m:
                tail = tail[:stop_m.start()]
            # Stop BEFORE any non-EPS row header / clause (dividends, par value, book value, buybacks, prices)
            non_eps_stop = _EXCERPT_NON_EPS_PER_SHARE_RE.search(tail)
            if non_eps_stop:
                tail = tail[:non_eps_stop.start()]
            for dm in _EXCERPT_DOLLAR_TOKEN_RE.finditer(tail):
                abs_start = anchor.end() + dm.start()
                abs_end = anchor.end() + dm.end()
                if _is_non_eps_excerpt_span(text, abs_start, abs_end):
                    continue
                _add(_parse_excerpt_dollar(dm.group(1)))
            # Plain-number EPS without dollar sign directly after anchor (e.g. "EPS of 4.44")
            plain_m = re.match(
                r'^\s*(?:of|:|is|was|at|=)?\s*([-+]?\d{1,3}\.\d{1,3})(?!\d|\.\d|%|x\b|\s*(?:[BTMKbtmk]\b|billion\b|million\b))',
                tail,
                re.IGNORECASE,
            )
            if plain_m:
                try:
                    _add(float(plain_m.group(1)))
                except ValueError:
                    pass

    return values


def _extract_texts_from_excerpt_obj(obj) -> list[tuple[str | None, str]]:
    """Normalize an excerpt list/dict/string into [(optional_ticker, text), ...]."""
    out: list[tuple[str | None, str]] = []
    if obj is None:
        return out
    if isinstance(obj, str):
        if obj.strip():
            out.append((None, obj))
        return out
    if isinstance(obj, dict):
        # Single excerpt dict?
        for key in _EXCERPT_TEXT_KEYS:
            val = obj.get(key)
            if isinstance(val, str) and val.strip():
                t = obj.get("ticker") or obj.get("symbol")
                out.append((str(t).upper() if t else None, val))
                return out
        # Container dict with "filing_excerpts" or ticker-keyed map
        if "filing_excerpts" in obj:
            out.extend(_extract_texts_from_excerpt_obj(obj.get("filing_excerpts")))
        if isinstance(obj.get("fundamentals"), (dict, list)):
            out.extend(_extract_texts_from_excerpt_obj(obj.get("fundamentals")))
        for k, v in obj.items():
            if k in ("filing_excerpts", "fundamentals", "prices", "technicals", "news", "macro", "filings"):
                continue
            if isinstance(v, (list, dict)):
                sub = _extract_texts_from_excerpt_obj(v)
                for sub_t, sub_txt in sub:
                    out.append((sub_t or (str(k).upper() if isinstance(k, str) and len(k) <= 12 else None), sub_txt))
        return out
    if isinstance(obj, list):
        for item in obj:
            out.extend(_extract_texts_from_excerpt_obj(item))
    return out


def _build_excerpt_eps_lookup(
    prices: list[dict],
    technicals: list[dict] | None,
    filing_excerpts: list[dict] | None,
    fundamentals: dict | list[dict] | None,
    pit_snapshot: dict | None,
    known_tickers: set[str],
) -> dict[str, list[float]]:
    """Collect SEC filing excerpts from explicit args and embedded snapshot/fundamental
    dicts, returning ``{ticker_or_'*': [grounded_eps_values...]}``."""
    texts_by_ticker: dict[str, list[str]] = {}
    solo_ticker = next(iter(known_tickers)) if len(known_tickers) == 1 else None

    def _register(items: list[tuple[str | None, str]], default_ticker: str | None = None) -> None:
        for item_ticker, txt in items:
            t = item_ticker or default_ticker
            if t is None:
                if solo_ticker is not None:
                    t = solo_ticker
                else:
                    matched_t = _find_ticker_in_context(txt[:300], known_tickers) if known_tickers else None
                    t = matched_t or "*"
            texts_by_ticker.setdefault(t, []).append(txt)

    if filing_excerpts is not None:
        _register(_extract_texts_from_excerpt_obj(filing_excerpts))
    if fundamentals is not None:
        _register(_extract_texts_from_excerpt_obj(fundamentals))
    if pit_snapshot is not None:
        _register(_extract_texts_from_excerpt_obj(pit_snapshot))

    for row in (prices or []):
        if not isinstance(row, dict):
            continue
        row_t = str(row.get("ticker") or "").upper() or None
        for key in ("filing_excerpts", "fundamentals", "pit_snapshot"):
            if key in row and row[key]:
                _register(_extract_texts_from_excerpt_obj(row[key]), default_ticker=row_t)

    for row in (technicals or []):
        if not isinstance(row, dict):
            continue
        row_t = str(row.get("ticker") or "").upper() or None
        if "filing_excerpts" in row and row["filing_excerpts"]:
            _register(_extract_texts_from_excerpt_obj(row["filing_excerpts"]), default_ticker=row_t)

    return {
        ticker: eps_vals
        for ticker, texts in texts_by_ticker.items()
        if (eps_vals := _extract_excerpt_eps_values(texts))
    }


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
    elif claim_type in ("eps", "eps_ttm", "eps_quarterly", "eps_historical"):
        return f"{prefix}{value:.2f}"
    else:
        return f"{value:.2f}"
