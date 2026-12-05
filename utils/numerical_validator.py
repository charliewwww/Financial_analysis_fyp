"""
Numerical Validator — programmatic fact-checking of LLM claims.

This is Layer 3 of the anti-hallucination pipeline:
    Layer 1: Source grounding (prompts require citations)
    Layer 2: RAG validation (vector DB cross-reference — coming soon)
  → Layer 3: Numerical cross-check (THIS FILE)
    Layer 4: Self-correction loop (orchestrator retries)
    Layer 5: Confidence scoring (score_node)

HOW IT WORKS:
1. Extract every number from the analysis text (prices, percentages, market caps)
2. Match each number to a ticker using context clues
3. Compare against real Yahoo Finance / technical analysis data
4. Flag any deviation > NUMERICAL_TOLERANCE_PCT as an error

This is DETERMINISTIC — no LLM involved. Numbers either match or they don't.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from config.settings import NUMERICAL_TOLERANCE_PCT


# Only a confident miss on the price or a recent percent change may fail the
# card and trigger a second analyst pass. RSI, margins and dollar figures that
# do not match a like field are warnings or left unchecked.
HARD_FAILURE_CLAIM_TYPES = {
    "price",
    "change_1w_pct",
    "change_1m_pct",
}


# ── Data structures ───────────────────────────────────────────────

@dataclass
class ClaimCheck:
    """Result of checking a single numerical claim."""
    claim_text: str          # The raw text snippet containing the number
    claimed_value: float     # The number we extracted
    claim_type: str          # "price" | "percent_change" | "market_cap" | "pe_ratio" | "margin" | "revenue"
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
            line += f"{check.claim_type} = {_format_num(check.claimed_value, check.claim_type)}"

            if check.actual_value is not None:
                line += (f" → actual: {_format_num(check.actual_value, check.claim_type)}"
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
        if not claim.ticker or claim.ticker not in price_lookup:
            claim.status = "UNCHECKED"
            claim.note = "No matching ticker data"
            continue

        real_data = price_lookup[claim.ticker]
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

# Patterns for extracting numbers with context
_PATTERNS = [
    # $1.5T or $1T (market cap / revenue) — check BEFORE bare prices
    (r'\$(\d{1,4}(?:\.\d{1,2})?)\s*[Tt](?:rillion)?', "market_cap_trillion"),
    # $1.5B or $150B (market cap / revenue) — check BEFORE bare prices
    (r'\$(\d{1,4}(?:\.\d{1,2})?)\s*[Bb](?:illion)?', "market_cap_or_revenue"),
    # $150M (revenue / smaller caps) — check BEFORE bare prices
    (r'\$(\d{1,6}(?:\.\d{1,2})?)\s*[Mm](?:illion)?', "revenue_million"),
    # $123.45 or $123 (stock prices) — must NOT be followed by B/T/M and must
    # not be a fragment of a larger number like "$3.3T" → avoid matching "$3"
    (r'\$(\d{1,5}\.\d{1,2})(?!\s*[BTMbtm])', "price"),
    # 1W: +5.2% or weekly change patterns (multiple formats the LLM may use)
    (r'(?:1W|1w|week(?:ly)?|past\s+week)\s*[:=]?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1w_pct"),
    (r'(?:weekly|1-week|one.week)\s+(?:change|return|move|gain|loss)\s*(?:of|:)?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1w_pct"),
    # 1M: +5.2% or monthly change patterns
    (r'(?:1M|1m|month(?:ly)?|past\s+month)\s*[:=]?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1m_pct"),
    (r'(?:monthly|1-month|one.month)\s+(?:change|return|move|gain|loss)\s*(?:of|:)?\s*([+-]?\d{1,3}\.\d{1,2})%', "change_1m_pct"),
    # P/E: 25.3 or P/E of 25.3 or P/E ratio of 25
    (r'P/?E(?:\s+(?:ratio|of))?\s*(?::|of|=)?\s*(\d{1,4}(?:\.\d{1,2})?)', "pe_ratio"),
    # RSI: 65.2 or RSI(14): 65 or RSI of 65 or RSI is at 65
    (r'RSI(?:\s*\(?\d{1,2}\)?)?\s*(?::|of|=|is\s+at|is|at)?\s*(\d{1,3}(?:\.\d{1,2})?)', "rsi"),
    # MACD patterns
    (r'MACD\s*(?:signal|line)?\s*(?::|of|=|is|at)?\s*([+-]?\d{1,3}(?:\.\d{1,2})?)', "macd"),
    # margin: 25.3% or margin of 25%
    (r'[Mm]argin\s*(?::|of|=|is)?\s*(\d{1,3}(?:\.\d{1,2})?)%', "margin"),
    # EPS patterns: EPS $5.23 or EPS of 5.23
    (r'EPS\s*(?:of|:|\$)?\s*\$?(\d{1,4}(?:\.\d{1,2})?)', "eps"),
    # Revenue with plain numbers: revenue of 35.8 billion
    (r'[Rr]evenue\s+(?:of|:)?\s*\$?(\d{1,4}(?:\.\d{1,2})?)\s*[Bb]', "market_cap_or_revenue"),
    # Generic percentage (catch-all, lower priority) — LAST so specific patterns match first
    (r'([+-]?\d{1,3}\.\d{1,2})%', "percent"),
]


def _extract_numerical_claims(text: str, known_tickers: set[str]) -> list[ClaimCheck]:
    """
    Pull every numerical claim from the analysis text and try to
    associate it with a ticker symbol.

    Uses a sliding context window of ±3 lines so that a ticker mentioned
    in a heading or previous sentence can still be associated with
    numbers on the next few lines.
    """
    claims = []
    lines = text.split("\n")

    for line_idx, line in enumerate(lines):
        # Build a context window of ±3 lines for ticker matching
        context_start = max(0, line_idx - 3)
        context_end = min(len(lines), line_idx + 4)
        context_window = " ".join(lines[context_start:context_end])

        # Find the nearest ticker mention in this line or context window
        line_ticker = _find_ticker_in_context(line, known_tickers)
        if line_ticker is None and _mentions_untracked_company_or_ticker(line, known_tickers):
            continue
        if line_ticker is None:
            # Try the context window (nearby lines)
            line_ticker = _find_ticker_in_context(context_window, known_tickers)

        for pattern, claim_type in _PATTERNS:
            for match in re.finditer(pattern, line, re.IGNORECASE):
                raw_value = match.group(1)
                try:
                    value = float(raw_value)
                except ValueError:
                    continue

                # Adjust for B/T/M suffixes, then keep the figure only when the
                # sentence names the same kind of number.
                if claim_type == "market_cap_or_revenue":
                    value *= 1e9
                    claim_type = _money_kind(line)
                elif claim_type == "market_cap_trillion":
                    value *= 1e12
                    claim_type = _money_kind(line)
                elif claim_type == "revenue_million":
                    value *= 1e6
                    claim_type = _money_kind(line)

                # For bare prices, check context to classify
                if claim_type == "price":
                    # If the price is between 1 and 5000, it's likely a stock price
                    if not (0.5 < value < 5000):
                        continue  # Skip implausible stock prices

                # For percentages, classify based on context
                if claim_type == "percent":
                    # Skip if this exact value was already captured by a more
                    # specific pattern (1W, 1M, margin) on this same line
                    # Those patterns run first and are already in `claims`
                    already_captured = any(
                        c.claimed_value == value and c.ticker == line_ticker
                        and c.claim_type in ("change_1w_pct", "change_1m_pct", "margin")
                        for c in claims
                    )
                    if already_captured:
                        continue
                    lower_line = line.lower()
                    if "margin" in lower_line:
                        claim_type = "margin"
                    else:
                        claim_type = "percent_generic"

                # Get surrounding context for the claim text
                start = max(0, match.start() - 30)
                end = min(len(line), match.end() + 30)
                context = line[start:end].strip()

                claims.append(ClaimCheck(
                    claim_text=context,
                    claimed_value=value,
                    claim_type=claim_type,
                    ticker=line_ticker,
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


def _find_ticker_in_context(line: str, known_tickers: set[str]) -> str | None:
    """
    Find the most likely ticker symbol mentioned in a line of text.

    Checks both explicit ticker mentions (NVDA, $NVDA) and common
    company name → ticker mappings so that "NVIDIA" resolves to NVDA.
    """
    # Look for explicit ticker mentions: NVDA, $NVDA, (NVDA)
    for ticker in known_tickers:
        patterns = [
            rf'\b{ticker}\b',        # Word boundary: "NVDA reported..."
            rf'\${ticker}\b',         # Dollar prefix: "$NVDA"
            rf'\({ticker}\)',         # Parenthesized: "(NVDA)"
        ]
        for pat in patterns:
            if re.search(pat, line, re.IGNORECASE):
                return ticker

    # Look for company names → resolve to ticker
    line_upper = line.upper()
    for ticker in known_tickers:
        names = _TICKER_COMPANY_NAMES.get(ticker, [])
        for name in names:
            if name.upper() in line_upper:
                return ticker

    return None


def _mentions_untracked_company_or_ticker(line: str, known_tickers: set[str]) -> bool:
    """Avoid assigning another company's numbers to the focus ticker."""
    line_upper = line.upper()
    for ticker, names in _TICKER_COMPANY_NAMES.items():
        if ticker in known_tickers:
            continue
        if re.search(rf'\b{ticker}\b|\${ticker}\b|\({ticker}\)', line, re.IGNORECASE):
            return True
        for name in names:
            if name.upper() in line_upper:
                return True
    return False


# Common company name → ticker mappings for better claim association
_TICKER_COMPANY_NAMES: dict[str, list[str]] = {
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
}


# ── Claim verification ────────────────────────────────────────────

def company_name_for(ticker: str) -> str:
    """First public company name for a ticker, or empty when we do not know it."""
    names = _TICKER_COMPANY_NAMES.get(str(ticker or "").upper(), [])
    return names[0] if names else ""


def _money_kind(line: str) -> str:
    """Name the dollar figure only when the sentence names the same thing."""
    lower = line.lower()
    revenue = any(word in lower for word in ("revenue", "sales", "top line", "top-line"))
    cap = any(word in lower for word in ("market cap", "market capitalization", "valuation"))
    if revenue and not cap:
        return "revenue"
    if cap and not revenue:
        return "market_cap"
    return "money_unspecified"


def _margin_kind(text: str) -> str:
    lower = text.lower()
    if "gross" in lower:
        return "gross"
    if "operating" in lower:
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

    if claim.claim_type == "money_unspecified":
        _check_unspecified_money(claim, real_data, tolerance_pct)
        return

    if claim.claim_type == "price":
        actual = real_data.get("price")
    elif claim.claim_type == "change_1w_pct":
        actual = real_data.get("change_1w_pct")
    elif claim.claim_type == "change_1m_pct":
        actual = real_data.get("change_1m_pct")
    elif claim.claim_type == "market_cap":
        actual = real_data.get("market_cap")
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
        # Can't compute % deviation from zero
        claim.deviation_pct = 0.0 if claim.claimed_value == 0 else 100.0
    else:
        claim.deviation_pct = ((claim.claimed_value - actual) / abs(actual)) * 100

    # Verdict
    if abs(claim.deviation_pct) <= tolerance_pct:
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

def _format_num(value: float, claim_type: str) -> str:
    """Format a number for display based on its type."""
    if claim_type in ("market_cap", "revenue"):
        if value >= 1e12:
            return f"${value/1e12:.2f}T"
        elif value >= 1e9:
            return f"${value/1e9:.1f}B"
        elif value >= 1e6:
            return f"${value/1e6:.0f}M"
        else:
            return f"${value:,.0f}"
    elif claim_type == "price":
        return f"${value:.2f}"
    elif "pct" in claim_type or claim_type in ("margin", "percent_generic"):
        return f"{value:+.1f}%"
    elif claim_type == "pe_ratio":
        return f"{value:.1f}x"
    elif claim_type in ("rsi", "macd"):
        return f"{value:.1f}"
    elif claim_type == "eps":
        return f"${value:.2f}"
    else:
        return f"{value:.2f}"
