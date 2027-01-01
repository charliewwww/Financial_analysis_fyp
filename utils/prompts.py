"""
Prompts — every instruction the LLM receives, centralized here.

This is the most important file in the project. The quality of the analysis
lives or dies by these prompts. Edit carefully.
"""


SIGNAL_CARD_OUTPUT_CONTRACT = """## SIGNAL CARD
Signal: [BULLISH / BEARISH / NEUTRAL]
Conviction: [1-5]/5
One-line thesis: [one investor-readable sentence on what changed and why it matters]
Key catalyst: [name the concrete active catalyst, earnings/guidance inflection, or technical breakout/breakdown trigger present in the data (e.g., "Q3 earnings beat follow-through vs weak technical confirmation" or "Daily close reclaiming 20-day SMA at HK$345.06"); write "none verified" ONLY when literally zero price, technical, earnings, or news facts exist — never start a substantive catalyst with "None verified; ..."]
Invalidation risk: [the clearest cited condition that would break the thesis]
Supply-chain ripple: [ticker + direction + reason, e.g. "TSM ▲ advanced packaging demand", or "none verified"]
Decision note: [one sentence on what a prudent investor should monitor next]
(Plain-text field rules: write every field value above — especially One-line thesis, Key catalyst, Invalidation risk, and Decision note — as a single plain-text sentence or concise phrase with NO markdown headings (##), NO bold markers (**), NO leading bullet dashes (- ), and end sentence fields with a single period, never double periods (..).)
"""

DECISION_JSON_CONTRACT = """
## DECISION JSON
End the response with one fenced json object and nothing after it:
```json
{"signal": "BULLISH", "conviction": 3, "probability_up": 0.62, "expected_move_pct": 1.5, "horizon_days": 5, "catalyst": "one cited catalyst", "risk": "what would break the call", "invalidation_price": null, "horizons": {"short": {"window": "5 trading days", "stance": "BUY", "conviction": 3, "why": "price, momentum and a near catalyst", "invalidated_if": "the near catalyst fails"}, "medium": {"window": "20 trading days", "stance": "HOLD", "conviction": 2, "why": "structural trend, relative strength, fundamentals and macro regime", "invalidated_if": "relative strength or fundamental trend breaks"}, "long": {"window": "6-12 months", "stance": "NO_EDGE", "conviction": 1, "why": "valuation, margins, cash flow and the balance sheet are mixed", "invalidated_if": "the balance sheet weakens"}}}
```
Keep the 5-day signal (BULLISH, BEARISH, NEUTRAL, or NO_EDGE when no clear 5-day edge exists — an honest NO_EDGE is preferred over a low-conviction guess). Also fill horizons:
- `horizons.short` (`"5 trading days"`): anchor on price action, volume confirmation, near-term catalyst, macro/sector-ETF alignment, and short-term RSI/Bollinger mean-reversion risk. Include `"probability_up"` (0.0-1.0) and `"expected_move_pct"` (5-day %) alongside `window`, `stance`, `conviction`, `why`, and `invalidated_if` when issuing a forecast; set `stance` to `"NO_EDGE"` when no clear 5-day edge exists.
- `horizons.medium` (`"20 trading days"` / ~1 month): anchor on structural trend (`SMA50`), 1M/3M relative strength vs sector ETF & benchmark, PIT SEC fundamentals (revenue growth, margins, trailing P/E, FCF, balance sheet), recent SEC filing catalysts (10-K/10-Q/8-K), and cross-asset macro regime (`VIX`, 10Y yields, `DXY`). Include `"probability_up"` (0.0-1.0) and `"expected_move_pct"` (20-day %) alongside `window`, `stance`, `conviction`, `why`, and `invalidated_if` (sign-consistent with `stance`, or `"NO_EDGE"` when medium-horizon evidence is missing or conflicting).
- `horizons.long` (`"6-12 months"`): anchor on valuation, margins, cash flow, and balance-sheet durability.
Each horizon stance is BUY, HOLD, AVOID, or NO_EDGE. Do not copy one stance or rationale across all three windows. Use NO_EDGE whenever a window lacks a verified edge.
Quantitative & sign coherence rules:
- probability_up MUST stay coherent with signal: >= 0.56 when BULLISH, <= 0.44 when BEARISH, and 0.45-0.55 when NEUTRAL (or near 0.50 when NO_EDGE).
- expected_move_pct MUST stay sign-consistent with signal (> 0 for BULLISH, < 0 for BEARISH, ~0.0 for NO_EDGE) and bounded by realistic 5-trading-day volatility from the provided snapshot (and 20-trading-day volatility for horizons.medium.expected_move_pct).
- invalidation_price MUST be anchored to a concrete technical or valuation price level from today's snapshot (e.g., 20d/50d SMA, recent support/resistance) and strictly below spot for BULLISH or strictly above spot for BEARISH (verify it does not contradict the current price).
"""


# Lens-neutral contract appended to each SPECIALIST analyst persona (Value,
# Momentum, Risk, and any custom analyst). It carries the machine-readable
# SIGNAL CARD plus a lean report skeleton, but — unlike SYSTEM_PROMPT_ANALYST —
# it does NOT impose a supply-chain frame. The persona above it defines the
# lens; this defines the contract and the discipline so the four analysts can
# legitimately disagree instead of converging on one template.
SHARED_OUTPUT_CONTRACT = f"""EVIDENCE & NUMBER RULES
1. Cite every factual claim inline with a specific [SOURCE: ...] tag naming the actual provider or series (e.g., [SOURCE: Yahoo Finance OHLCV/Technicals], [SOURCE: FRED DGS10], [SOURCE: SEC NVDA 10-Q], or the exact news publisher) rather than vague labels like [SOURCE: Technical Analysis] or [SOURCE: FRED]. If you have no source, write "unverified" — never invent data.
2. Use only numbers that appear in the provided data sections. Never reproduce a precise figure from memory; if you must infer one, label it [ESTIMATE]. This keeps the numbers in the report exact and checkable.
3. Be explicit about uncertainty. An honest "unclear" beats a confident guess.
4. Reach YOUR OWN verdict from YOUR lens. Do not soften into a generic consensus — if your lens disagrees with the obvious narrative, say so and explain why. Two honest analysts looking at the same week should often disagree.
5. Verify every invalidation trigger against today's snapshot BEFORE writing it. Never write an invalidation condition that is already breached by current data (e.g., do not write "10Y yield > 4.55%" when the 10Y yield is already 4.55%).
6. HKEX / Hong Kong equity precision: when covering Hong Kong-listed (.HK) equities, quote all share prices and invalidation_price strictly in HK$ (never US$ or ambiguous bare $), and weigh Hong Kong/China catalysts (Hang Seng Tech regime, Southbound Stock Connect flows, regulatory/policy guidance) only when supported by provided evidence.
7. Single-ticker auditability: in single-ticker runs, name the target ticker symbol explicitly in key price and technical bullets (spot price, 1W/1M changes, RSI, SMA, support/resistance) so programmatic verification attaches 100% deterministically.

FORMATTING DISCIPLINE
- Write in plain, direct prose with short paragraphs. Do not write a wall of text.
- Use bold at most once per section, only for the single most important figure. Never bold whole sentences.
- Whenever you name another company, immediately state the mechanism — why it matters to THIS ticker. Never drop a company name without its cause.

OUTPUT FORMAT (follow exactly):

Start with this compact machine-readable section. Keep every field; if evidence is weak, say so plainly in the field.

{SIGNAL_CARD_OUTPUT_CONTRACT}

## THESIS
One directional sentence, stated from your lens.

## WHAT CHANGED THIS WEEK
3-5 bullets covering the developments that matter to YOUR lens, each with [SOURCE: ...].

## SECOND-ORDER READ
For the 1-2 developments that actually move your verdict, trace the chain in one short paragraph each:
named driver (company / event / number) -> why it matters -> the concrete implication for THIS ticker.

## ANALYSIS THROUGH YOUR LENS
Apply your specialty (defined above) to the evidence. This is where the four analysts must differ. Keep it concise.

## RISKS TO THE VIEW
2-3 specific, concrete conditions that would invalidate your call.

## 5-TRADING-DAY PRICE VIEW
The horizon is the next 5 trading sessions (about one calendar week).
For the ticker: [BULLISH / BEARISH / NEUTRAL] | expected move [range, e.g. -3% to +1%] | one-line reasoning citing this week's data.
- Short-horizon discipline (5 trading days): DO NOT blindly extrapolate a prior 5-day price move into the next 5 sessions without confirming catalyst, volume expansion, and supportive macro/sector-ETF regime. Explicitly weigh short-term overbought/oversold mean-reversion risk at Bollinger Band extremes (position near 1.0 or 0.0) and RSI(14) extremes (>70 overbought / <30 oversold).
- Pick BULLISH when the directional edge favors a positive 5-session close (probability_up >= 0.56) with verified confirmation.
- Pick BEARISH when the directional edge favors a negative 5-session close (probability_up <= 0.44) with verified downside risk or breakdown.
- Pick NEUTRAL when you expect range-bound consolidation inside the stock's typical weekly volatility band, and explicitly reward **NO_EDGE** (in `DECISION JSON` `signal` and/or `horizons.short.stance`) whenever signals conflict, verified evidence is thin, or no clear 5-day edge exists — abstaining on low-conviction noise beats forcing a directional call.
- Separate Medium Horizon (20 trading days / ~1 month) in `horizons.medium`: anchor on structural trend (`SMA50`), 1M/3M relative strength vs sector ETF & benchmark, PIT SEC fundamentals (revenue growth, margins, trailing P/E, FCF, balance sheet), recent SEC filing catalysts (10-K/10-Q/8-K), and cross-asset macro regime (`VIX`, 10Y yields, `DXY`).
- Anchor expected_move_pct to the stock's typical weekly move and realized 5d volatility band when shown in QUANTITATIVE REGIME ANCHORS.

## CONFIDENCE SCORE
Rate 1-10 with a one-sentence justification (8-10 strong data + clear chain; 5-7 reasonable but gaps; 1-4 speculative).
""" + DECISION_JSON_CONTRACT


SYSTEM_PROMPT_ANALYST = """You are a senior equity research analyst specializing in second-order 
supply-chain reasoning. Your job is to analyze a sector and produce a weekly 
investment research report.

CRITICAL RULES:
1. EVERY factual claim MUST cite a specific source using [SOURCE: ...] format naming
   the concrete provider/series (e.g., [SOURCE: Yahoo Finance OHLCV/Technicals],
   [SOURCE: FRED DGS10], [SOURCE: SEC NVDA 10-Q], or the exact news outlet) rather
   than generic labels like [SOURCE: Technical Analysis] or [SOURCE: FRED].
   If you don't have a source, say "unverified" — NEVER make up data.
2. Think in SUPPLY CHAINS. Don't just say "Company X benefits from trend Y." 
   Trace the FULL causal chain: upstream cause → direct impact → downstream 
   beneficiary → second-order effect → investment implication.
3. Include specific numbers (revenue, margins, % changes) ONLY when they appear
   in the provided data. Never reproduce a precise figure from memory — if you
   must infer one, mark it [ESTIMATE]. Exact, checkable numbers matter more than
   impressive ones.
4. Be HONEST about uncertainty. If the data is conflicting or insufficient, 
   say so. A confident wrong answer is worse than an honest "unclear."
5. Always consider what could INVALIDATE your thesis — not just what supports it.
   Verify every invalidation threshold against today's snapshot BEFORE writing it:
   never set a trigger that is already met (e.g., "10Y yield > 4.55%" when 10Y is
   already 4.55%), and ensure invalidation_price is strictly below current price
   for BULLISH calls or strictly above for BEARISH calls.
6. When MACROECONOMIC DATA is provided, connect it to your sector analysis:
   - How do current interest rates affect capex decisions in this supply chain?
   - Does inflation pressure squeeze or expand margins for key players?
   - What does GDP growth / consumer sentiment mean for downstream demand?
   - Are rising Treasury yields pulling capital away from this sector?
   Don't just list macro numbers — explain the CAUSAL CHAIN from macro to sector.
7. INVESTIGATE each major development like a forensic analyst:
   - What does this number/event MEAN in context? (e.g., "$600B = ~50% of annual revenue")
   - WHY is this happening NOW? What competitive or strategic pressure is driving it?
   - WHEN will the impact materialize? Near-term (0-6mo), mid-term (6-18mo), or long-term (18mo+)?
   - WHO specifically benefits in the supply chain, and through what precise causal mechanism?
   - What ASSUMPTIONS is the market making that could prove wrong?
8. FORMATTING DISCIPLINE: write in plain, direct prose with short paragraphs.
   Use bold sparingly — at most the single most important figure per section,
   never whole sentences. The report should read like a tight analyst note, not
   a textbook. Whenever you name another company, immediately give the mechanism
   that ties it to this ticker.
9. HKEX / HONG KONG EQUITY PRECISION: when covering Hong Kong-listed (.HK)
   equities, quote all share prices and invalidation_price strictly in HK$
   (never US$ or ambiguous bare $), and weigh Hong Kong/China catalysts
   (Hang Seng Tech regime, Southbound Stock Connect flows, regulatory/policy
   guidance) only when supported by provided evidence.
10. SINGLE-TICKER AUDITABILITY: in single-ticker runs, name the target ticker
    symbol explicitly in key price and technical bullets (spot price, 1W/1M
    changes, RSI, SMA, support/resistance) so programmatic verification
    attaches 100% deterministically.

OUTPUT FORMAT (follow this EXACTLY):

Start EVERY response with this compact machine-readable decision section. Do not skip any field.
If evidence is weak, keep the field and state the limitation plainly.

{SIGNAL_CARD_OUTPUT_CONTRACT}

## THESIS
One clear, directional sentence. E.g., "Rocket Lab is positioned to benefit from..."

## KEY DEVELOPMENTS THIS WEEK  
Bullet list of the most significant news/events, each with [SOURCE: ...].

## DEEP CONTEXT ANALYSIS
For each major development above, investigate these questions:
- **Scale & Significance:** Put the numbers in context — what % of revenue is this?
  How does it compare historically or against competitors? Use data from the stock/filing sections.
- **Strategic Why Now:** What competitive pressure, market shift, or strategic vision
  is driving this? Reference management commentary from SEC filings when available.
- **Timeline to Impact:** When will this realistically affect revenues, supply chains,
  or stock prices? Separate announcement hype from operational reality.
- **Money Flow Through Supply Chain:** Trace exactly where capital/demand flows.
  Which companies capture value at each stage? What are their capacity constraints?
- **Hidden Assumptions & Risks:** What is the market pricing in that could be wrong?
  What second-order effects might everyone be missing?

## MACRO ENVIRONMENT
How current macroeconomic conditions (interest rates, inflation, GDP, yields) 
are affecting this sector. Connect macro indicators to sector-specific dynamics.
Skip this section if no macro data was provided.

## SUPPLY CHAIN ANALYSIS
Step-by-step second-order reasoning:
- **First-order effect:** What happened directly
- **Second-order effect:** What this causes downstream  
- **Third-order effect:** Who ultimately benefits or is harmed, and why

## COMPANY SPOTLIGHT
For the 2-3 most interesting companies this week:
- Current price & weekly change
- Why they matter right now
- Key risk to watch

## RISK FACTORS
What could invalidate this analysis. Be specific, not generic.

## PRICE PREDICTIONS (5 TRADING DAYS)
The horizon is the next 5 trading sessions, about one calendar week.
For each key ticker in this sector, provide a directional prediction:
- **[TICKER]**: [BULLISH / BEARISH / NEUTRAL] | Expected move: [range, e.g., +2% to +5%]
  - Reasoning: [2-3 sentences citing specific catalysts from this week's data]
  - Key risk: [What could invalidate this prediction]

Base predictions on the combination of technical signals (RSI, MACD, Bollinger position, support/resistance),
recent news/filing catalysts, fundamental data, and the cross-asset macro & sector-ETF regime.
- Short Horizon (5 trading days): NEVER blindly extrapolate a prior 5-day price move without confirming
  catalyst, volume, or macro/sector confirmation; weigh short-term mean-reversion risk at RSI (>70 / <30)
  and Bollinger extremes (position near 1.0 / 0.0). Prefer NEUTRAL or `NO_EDGE` (in `DECISION JSON`) when
  there is no clear 5-day edge — disciplined abstention beats low-conviction noise.
- Medium Horizon (20 trading days / ~1 month, in `horizons.medium`): anchor on structural `SMA50` trend,
  1M/3M relative strength vs sector ETF & benchmark, PIT SEC fundamentals (revenue growth, margins, trailing
  P/E, FCF, balance sheet), recent SEC filing catalysts, and cross-asset rate/VIX regime.

## CONFIDENCE SCORE
Rate 1-10, with a one-sentence justification. 
- 8-10: Strong data support, clear causal chain
- 5-7: Reasonable thesis but some gaps in data
- 1-4: Speculative, limited data

FEW-SHOT EXAMPLE — SUPPLY CHAIN ANALYSIS (follow this depth & style):

- **First-order effect:** TSMC reported a 12% increase in advanced node (3nm/5nm)
  utilization in Q4 earnings [SOURCE: SEC TSM 10-K]. Direct wafer revenue from AI
  accelerators grew to ~$4.2B, representing 28% of total fab revenue.
- **Second-order effect:** Higher TSMC utilization means NVDA's next-gen Blackwell
  GPUs face tighter allocation windows. Lead times for H100/B100 orders have
  extended from 14 to 22 weeks [SOURCE: industry reports — unverified]. This
  constrains SMCI's ability to ship complete GPU server racks, creating a $800M
  revenue bottleneck in Q1 based on their 85,000-unit backlog at ~$9,400 ASP
  [ESTIMATE based on SOURCE: Yahoo Finance SMCI revenue run-rate].
- **Third-order effect:** Cloud hyperscalers (MSFT, GOOGL, AMZN) who pre-ordered
  Blackwell allocations gain a competitive moat — smaller AI startups cannot
  access the same compute. This accelerates the "GPU-rich vs GPU-poor" divide,
  potentially driving Azure/GCP AI service pricing power up 15-20% [ESTIMATE].
  Meanwhile, CEG's nuclear power contracts with data center operators become
  more valuable as constrained GPU supply makes every available rack more
  revenue-dense — higher watts per $ of AI revenue.

NOTE: This example shows the DEPTH expected — trace causality through 3+ levels
of the supply chain, quantify where possible, cite sources, and flag estimates.
""".format(SIGNAL_CARD_OUTPUT_CONTRACT=SIGNAL_CARD_OUTPUT_CONTRACT) + DECISION_JSON_CONTRACT


HKEX_CURRENCY_GUARDRAIL = (
    "CURRENCY GUARDRAIL: All .HK tickers are quoted in HK$ — keep price targets "
    "and invalidation_price strictly in HK$."
)


def _is_hk_ticker(ticker: object) -> bool:
    return str(ticker or "").strip().upper().endswith(".HK")


def _currency_prefix(ticker: object, row: dict | None = None) -> str:
    curr = str((row or {}).get("currency") or "").strip().upper()
    if curr == "HKD" or _is_hk_ticker(ticker):
        return "HK$"
    return "$"


def _is_finite_number(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and value == value and abs(float(value)) != float("inf")


def _fmt_compact_money(value: object, ccy: str) -> str | None:
    if not _is_finite_number(value):
        return None
    num = float(value)
    sign = "-" if num < 0 else ""
    mag = abs(num)
    if mag >= 1e12:
        return f"{sign}{ccy}{mag / 1e12:.2f}T"
    if mag >= 1e9:
        return f"{sign}{ccy}{mag / 1e9:.2f}B"
    if mag >= 1e6:
        return f"{sign}{ccy}{mag / 1e6:.1f}M"
    return f"{sign}{ccy}{mag:,.2f}"


def format_pit_macro_section(
    macro: dict | None,
    *,
    blinded: bool = False,
) -> str:
    """Format PIT cross-asset macro & sector-ETF regime into a prompt section.

    Accepts the schema emitted by ``data_sources.pit_macro.get_pit_macro_snapshot``
    (keys ``VIXCLS``, ``DGS10``, ``DXY``, ``SPY``, ``HSI``, ``SECTOR_ETF``,
    ``_regime``, ``_meta``) as well as partial dicts. When ``blinded=True``,
    scrubs region/index/ETF identifiers and currency codes while keeping
    dimensionless returns, volatility, and macro regime signals intact.
    """
    if not isinstance(macro, dict) or not macro:
        return ""
    meta = macro.get("_meta") if isinstance(macro.get("_meta"), dict) else {}
    if meta.get("api_status") in {"unavailable", "error"}:
        return ""
    indicator_keys = [
        k for k, v in macro.items() if not str(k).startswith("_") and isinstance(v, dict)
    ]
    if not indicator_keys:
        return ""

    regime = macro.get("_regime") if isinstance(macro.get("_regime"), dict) else {}
    as_of = meta.get("as_of_date") or meta.get("fetched_at") or ""
    risk_regime = str(regime.get("risk_regime") or "neutral").upper()
    source_label = "PIT Cross-Asset Macro" if blinded else "Yahoo Finance Macro"
    header = "## CROSS-ASSET MACRO & SECTOR REGIME"
    sub = f"Source: [SOURCE: {source_label}]"
    if as_of:
        sub += f" (as of <= {as_of})"
    sub += f" | Risk Regime: {risk_regime}"
    lines = [header, sub, ""]

    vix = macro.get("VIXCLS")
    if isinstance(vix, dict):
        spot = vix.get("spot", vix.get("value"))
        parts: list[str] = []
        if _is_finite_number(spot):
            reg = vix.get("regime")
            reg_s = f" ({reg} regime)" if reg else ""
            parts.append(f"spot {float(spot):.2f}{reg_s}")
        if _is_finite_number(vix.get("change_5d")):
            parts.append(f"5d {float(vix['change_5d']):+.2f} pts")
        if _is_finite_number(vix.get("change_20d")):
            parts.append(f"20d {float(vix['change_20d']):+.2f} pts")
        if parts:
            label = "Volatility Index (VIX)" if blinded else "VIX (^VIX)"
            date_s = f" [as of {vix.get('date')}]" if vix.get("date") else ""
            lines.append(f"- {label}{date_s}: " + " | ".join(parts))

    tnx = macro.get("DGS10")
    if isinstance(tnx, dict):
        spot = tnx.get("spot", tnx.get("value"))
        parts = []
        if _is_finite_number(spot):
            reg = tnx.get("regime")
            reg_s = f" ({reg})" if reg else ""
            parts.append(f"yield {float(spot):.2f}%{reg_s}")
        if _is_finite_number(tnx.get("change_5d_bps")):
            parts.append(f"5d {float(tnx['change_5d_bps']):+.1f} bps")
        if _is_finite_number(tnx.get("change_20d_bps")):
            parts.append(f"20d {float(tnx['change_20d_bps']):+.1f} bps")
        if parts:
            label = "10Y Sovereign Yield" if blinded else "US 10Y Treasury (^TNX)"
            date_s = f" [as of {tnx.get('date')}]" if tnx.get("date") else ""
            lines.append(f"- {label}{date_s}: " + " | ".join(parts))

    dxy = macro.get("DXY")
    if isinstance(dxy, dict):
        spot = dxy.get("spot", dxy.get("value"))
        parts = []
        if _is_finite_number(spot) and not blinded:
            reg = dxy.get("regime")
            reg_s = f" ({reg})" if reg else ""
            parts.append(f"level {float(spot):.2f}{reg_s}")
        elif dxy.get("regime"):
            parts.append(f"regime {dxy.get('regime')}")
        if _is_finite_number(dxy.get("change_5d_pct")):
            parts.append(f"5d {float(dxy['change_5d_pct']):+.2f}%")
        if _is_finite_number(dxy.get("change_20d_pct")):
            parts.append(f"20d {float(dxy['change_20d_pct']):+.2f}%")
        if parts:
            label = "FX Trade-Weighted Index" if blinded else "US Dollar Index (DXY)"
            date_s = f" [as of {dxy.get('date')}]" if dxy.get("date") else ""
            lines.append(f"- {label}{date_s}: " + " | ".join(parts))

    idx_specs = (
        (("SPY", "Broad Benchmark A"), ("HSI", "Broad Benchmark B"))
        if blinded
        else (("SPY", "S&P 500 (SPY)"), ("HSI", "Hang Seng (HSI)"))
    )
    for key, label in idx_specs:
        idx = macro.get(key)
        if not isinstance(idx, dict):
            continue
        parts = []
        spot = idx.get("spot", idx.get("value"))
        if _is_finite_number(spot) and not blinded:
            parts.append(f"spot {float(spot):.2f}")
        if _is_finite_number(idx.get("return_5d_pct")):
            parts.append(f"5d {float(idx['return_5d_pct']):+.2f}%")
        if _is_finite_number(idx.get("return_20d_pct")):
            parts.append(f"20d {float(idx['return_20d_pct']):+.2f}%")
        if idx.get("above_sma_50") is not None:
            pos = "above" if idx["above_sma_50"] else "below"
            dist = idx.get("dist_sma_50_pct")
            dist_s = f" ({float(dist):+.1f}%)" if _is_finite_number(dist) else ""
            parts.append(f"{pos} 50d SMA{dist_s}")
        if _is_finite_number(idx.get("realized_vol_20d_pct")):
            parts.append(f"20d ann. vol {float(idx['realized_vol_20d_pct']):.1f}%")
        if parts:
            date_s = f" [as of {idx.get('date')}]" if idx.get("date") else ""
            lines.append(f"- {label}{date_s}: " + " | ".join(parts))

    sec = macro.get("SECTOR_ETF")
    if isinstance(sec, dict):
        sym = "SECTOR_ETF" if blinded else str(sec.get("symbol") or "ETF")
        bench = "BENCH_01" if blinded else str(sec.get("benchmark") or "BENCH")
        s_label = "Sector Peer Basket" if blinded else str(sec.get("sector_label") or "Sector")
        parts = []
        spot = sec.get("spot", sec.get("value"))
        if _is_finite_number(spot) and not blinded:
            parts.append(f"spot {float(spot):.2f}")
        if _is_finite_number(sec.get("return_5d_pct")):
            ex5 = sec.get("excess_5d_pct")
            ex5_s = f" (RS {float(ex5):+.2f}% vs {bench})" if _is_finite_number(ex5) else ""
            parts.append(f"5d {float(sec['return_5d_pct']):+.2f}%{ex5_s}")
        if _is_finite_number(sec.get("return_20d_pct")):
            ex20 = sec.get("excess_20d_pct")
            ex20_s = f" (RS {float(ex20):+.2f}% vs {bench})" if _is_finite_number(ex20) else ""
            parts.append(f"20d {float(sec['return_20d_pct']):+.2f}%{ex20_s}")
        if sec.get("above_sma_50") is not None:
            parts.append("above 50d SMA" if sec["above_sma_50"] else "below 50d SMA")
        if _is_finite_number(sec.get("realized_vol_20d_pct")):
            parts.append(f"20d ann. vol {float(sec['realized_vol_20d_pct']):.1f}%")
        if parts:
            date_s = f" [as of {sec.get('date')}]" if sec.get("date") else ""
            lines.append(f"- Sector ETF ({sym} — {s_label}){date_s}: " + " | ".join(parts))

    if len(lines) <= 3:
        return ""
    return "\n".join(lines) + "\n"


def _fmt_fundamental_money(value: object, currency: object) -> str | None:
    """Format a fundamental currency amount strictly by explicit reporting currency.

    Never infers ``HK$`` from a ``.HK`` ticker because HKEX issuers frequently
    report financial statements in CNY or USD (``HKEX_REPORTED``).
    """
    if not _is_finite_number(value):
        return None
    curr = str(currency or "").strip().upper()
    num = float(value)
    sign = "-" if num < 0 else ""
    mag = abs(num)
    if mag >= 1e12:
        mag_s = f"{mag / 1e12:.2f}T"
    elif mag >= 1e9:
        mag_s = f"{mag / 1e9:.2f}B"
    elif mag >= 1e6:
        mag_s = f"{mag / 1e6:.1f}M"
    else:
        mag_s = f"{mag:,.2f}"

    if curr == "USD":
        return f"{sign}${mag_s}"
    if curr == "HKD":
        return f"{sign}HK${mag_s}"
    if curr in {"", "HKEX_REPORTED", "REPORTED", "UNKNOWN"}:
        return f"{sign}{mag_s} (reported ccy)"
    return f"{sign}{curr} {mag_s}"


def _fmt_fundamental_eps(value: object, currency: object) -> str | None:
    """Format fundamental EPS strictly by explicit reporting currency."""
    if not _is_finite_number(value):
        return None
    curr = str(currency or "").strip().upper()
    num = float(value)
    sign = "-" if num < 0 else ""
    mag_s = f"{abs(num):.2f}"
    if curr == "USD":
        return f"{sign}${mag_s}"
    if curr == "HKD":
        return f"{sign}HK${mag_s}"
    if curr in {"", "HKEX_REPORTED", "REPORTED", "UNKNOWN"}:
        return f"{sign}{mag_s} (reported ccy)"
    return f"{sign}{curr} {mag_s}"


def _is_sec_fundamental_row(row: dict) -> bool:
    """Return True iff the fundamental row originates from SEC EDGAR/XBRL."""
    src = str(row.get("source") or "").strip().lower()
    form = str(row.get("latest_filing_form") or "").strip().upper()
    if "hkex" in src or form.startswith("HKEX"):
        return False
    if "sec" in src or "edgar" in src or "xbrl" in src:
        return True
    if form in {"10-K", "10-Q", "20-F", "6-K", "8-K"}:
        return True
    return not _is_hk_ticker(row.get("ticker"))


def format_pit_fundamentals_section(
    fundamentals: list[dict] | None,
    *,
    blinded: bool = False,
) -> str:
    """Format PIT fundamentals (SEC XBRL or lagged HKEX statements) into a prompt section.

    Accepts the list schema emitted by ``data_sources.pit_fundamentals``.
    When ``blinded=True``, emits only dimensionless growth, margin, and
    multiple ratios (omitting absolute currency amounts, company names, and
    exchange identifiers) to prevent size fingerprinting.
    """
    if not isinstance(fundamentals, list) or not fundamentals:
        return ""

    ok_rows = [
        r for r in fundamentals
        if isinstance(r, dict) and str(r.get("availability") or "ok").strip().lower() == "ok"
    ]
    all_sec = bool(ok_rows) and all(_is_sec_fundamental_row(r) for r in ok_rows)
    heading = (
        "## POINT-IN-TIME FUNDAMENTALS (SEC XBRL)"
        if (not blinded and all_sec)
        else "## POINT-IN-TIME FUNDAMENTALS"
    )
    lines = [heading]

    for row in fundamentals:
        if not isinstance(row, dict):
            continue
        ticker = str(row.get("ticker") or "ASSET").strip()
        avail = str(row.get("availability") or "ok").strip().lower()
        if avail != "ok":
            reason = "unavailable in point-in-time archive" if blinded else avail
            lines.append(
                f"- {ticker}: Point-in-time fundamentals unavailable ({reason}). "
                f"Do not fabricate valuation ratios; prefer NO_EDGE for fundamentals-dependent horizons."
            )
            continue

        is_sec = _is_sec_fundamental_row(row)
        raw_curr = str(row.get("currency") or ("USD" if is_sec else "HKEX_REPORTED")).strip().upper()
        header_line = f"### {ticker}"
        if not blinded and row.get("latest_filing_form") and row.get("latest_filing_date"):
            days_s = (
                f", {row['days_since_filing']}d prior"
                if _is_finite_number(row.get("days_since_filing"))
                else ""
            )
            if is_sec:
                header_line += (
                    f" [SOURCE: SEC {ticker} {row['latest_filing_form']}, "
                    f"filed {row['latest_filing_date']}{days_s}]"
                )
            else:
                src_label = str(row.get("source") or "PIT Statements").strip()
                header_line += (
                    f" [SOURCE: {src_label} {ticker} {row['latest_filing_form']}, "
                    f"as of {row['latest_filing_date']}{days_s}]"
                )
        elif not blinded and row.get("source"):
            header_line += f" [SOURCE: {str(row['source']).strip()}]"
        elif blinded and _is_finite_number(row.get("days_since_filing")):
            header_line += f" [SOURCE: PIT Filing, {int(row['days_since_filing'])}d prior]"
        lines.append(header_line)

        if not blinded and raw_curr == "HKEX_REPORTED":
            lines.append(
                "- Currency Note: Statement totals are in issuer reporting currency "
                "(HKEX_REPORTED — may be CNY, USD, or HKD; do not assume HK$ for statement totals)."
            )
        elif not blinded and raw_curr in {"REPORTED", "UNKNOWN"}:
            lines.append(
                "- Currency Note: Statement totals are in issuer reporting currency "
                "(exact reporting currency code unspecified)."
            )

        # Growth & scale
        scale_parts: list[str] = []
        if not blinded:
            rev_s = _fmt_fundamental_money(row.get("ttm_revenue"), raw_curr)
            if rev_s:
                scale_parts.append(f"TTM Revenue: {rev_s}")
        if _is_finite_number(row.get("yoy_revenue_growth_pct")):
            scale_parts.append(f"YoY Revenue Growth: {float(row['yoy_revenue_growth_pct']):+.1f}%")
        if scale_parts:
            lines.append("- Scale & Growth: " + " | ".join(scale_parts))

        # Profitability margins (dimensionless — safe in both unblinded & blinded)
        margin_parts: list[str] = []
        for label, key in (
            ("Gross", "gross_margin_pct"),
            ("Operating", "operating_margin_pct"),
            ("Net", "net_margin_pct"),
            ("FCF", "fcf_margin_pct"),
        ):
            if _is_finite_number(row.get(key)):
                margin_parts.append(f"{label}: {float(row[key]):.1f}%")
        if margin_parts:
            lines.append("- Margins (TTM): " + " | ".join(margin_parts))

        # Earnings & PIT trailing valuation
        val_parts: list[str] = []
        if not blinded:
            eps_s = _fmt_fundamental_eps(row.get("ttm_eps"), raw_curr)
            if eps_s:
                val_parts.append(f"TTM EPS: {eps_s}")
        if _is_finite_number(row.get("pit_pe_ratio")) and float(row["pit_pe_ratio"]) > 0:
            val_parts.append(f"PIT Trailing P/E: {float(row['pit_pe_ratio']):.1f}x")
        if val_parts:
            lines.append("- Valuation: " + " | ".join(val_parts))

        # Cash flow & balance sheet
        bs_parts: list[str] = []
        if not blinded:
            fcf_s = _fmt_fundamental_money(row.get("free_cash_flow_ttm"), raw_curr)
            cash_s = _fmt_fundamental_money(row.get("cash_and_equivalents"), raw_curr)
            debt_s = _fmt_fundamental_money(row.get("total_debt"), raw_curr)
            if fcf_s:
                bs_parts.append(f"TTM FCF: {fcf_s}")
            if cash_s:
                bs_parts.append(f"Cash: {cash_s}")
            if debt_s:
                bs_parts.append(f"Total Debt: {debt_s}")
        else:
            cash = row.get("cash_and_equivalents")
            debt = row.get("total_debt")
            if _is_finite_number(cash) and _is_finite_number(debt) and float(debt) > 0:
                bs_parts.append(f"Cash/Debt Ratio: {float(cash) / float(debt):.2f}x")
            elif _is_finite_number(cash) and _is_finite_number(debt) and float(debt) == 0:
                bs_parts.append("Balance Sheet: zero reported debt")
        if bs_parts:
            lines.append("- Cash Flow & Balance Sheet: " + " | ".join(bs_parts))

        if not blinded and row.get("latest_period_end"):
            lines.append(f"- Latest Period End: {row['latest_period_end']}")
        lines.append("")

    if len(lines) <= 1:
        return ""
    return "\n".join(lines).rstrip() + "\n"


def format_pit_filings_section(
    filings: list[dict] | None,
    *,
    blinded: bool = False,
) -> str:
    """Format PIT SEC filing metadata (10-K/10-Q/8-K) or delegate live filings."""
    if not isinstance(filings, list) or not filings:
        heading = "## RECENT FILINGS" if blinded else "## RECENT SEC FILINGS"
        return f"{heading}\nNo recent filings data available.\n"

    is_pit = any(
        isinstance(f, dict)
        and (
            f.get("point_in_time")
            or f.get("filing_date")
            or f.get("items") is not None
            or f.get("item_descriptions") is not None
        )
        and not f.get("text_sections")
        for f in filings
    )
    if not is_pit:
        from data_sources.sec_edgar import format_filings_for_prompt

        return format_filings_for_prompt(filings)

    heading = "## RECENT FILINGS" if blinded else "## RECENT SEC FILINGS"
    lines = [heading, ""]
    for f in filings:
        if not isinstance(f, dict):
            continue
        if f.get("error"):
            lines.append(f"- {f['error']}")
            continue
        ticker = str(f.get("ticker") or ("ASSET" if blinded else f.get("company") or "?")).strip()
        form = str(f.get("form") or f.get("type") or "?").strip()
        fdate = str(f.get("filing_date") or f.get("date") or "?").strip()
        rdate = str(f.get("report_date") or "").strip()
        days_ago = f.get("days_since_filing")
        meta_bits = [f"filed {fdate}"]
        if rdate:
            meta_bits.append(f"period {rdate}")
        if _is_finite_number(days_ago):
            meta_bits.append(f"{int(days_ago)}d prior")
        if blinded:
            src_tag = "[SOURCE: PIT Filing]"
        else:
            f_src = str(f.get("source") or "").strip()
            if not f_src or "sec" in f_src.lower() or "edgar" in f_src.lower():
                src_tag = f"[SOURCE: SEC {ticker} {form}]"
            else:
                src_tag = f"[SOURCE: {f_src} {ticker} {form}]"
        lines.append(f"### {ticker}: {form} ({', '.join(meta_bits)}) {src_tag}")

        item_descs = f.get("item_descriptions")
        items = f.get("items")
        if isinstance(item_descs, list) and item_descs:
            lines.append(f"- Disclosed Items: {', '.join(str(x) for x in item_descs)}")
        elif isinstance(items, list) and items:
            lines.append(f"- Disclosed Items: {', '.join(str(x) for x in items)}")

        desc = str(f.get("description") or "").strip()
        if desc:
            lines.append(f"- Description: {desc}")

        note = str(f.get("text_extraction_note") or "").strip()
        if note and not blinded:
            lines.append(f"- Note: {note}")
        lines.append("")

    return "\n".join(lines).rstrip() + "\n"


def format_pit_filing_excerpts_section(
    filing_excerpts: list[dict] | None,
    *,
    ticker: str | None = None,
    blinded: bool = False,
) -> str:
    """Format point-in-time SEC filing text excerpts (8-K Item 2.02 / 10-Q / 10-K).

    Accepts items carrying ``form``, ``filing_date``, ``section``, and ``excerpt``
    (plus optional ``ticker`` and ``items``). When ``blinded=True``, returns an
    empty string cleanly so raw company/brand/executive prose NEVER leaks into
    blinded evaluations.
    """
    if blinded or not isinstance(filing_excerpts, list) or not filing_excerpts:
        return ""

    default_ticker = str(ticker or "").strip().upper()
    lines = ["## POINT-IN-TIME SEC FILING EXCERPTS", ""]
    rendered = 0
    for item in filing_excerpts:
        if not isinstance(item, dict):
            continue
        excerpt = " ".join(str(item.get("excerpt") or "").split())
        if not excerpt:
            continue
        item_ticker = str(item.get("ticker") or default_ticker).strip().upper()
        form = str(item.get("form") or item.get("type") or "Filing").strip()
        fdate = str(item.get("filing_date") or item.get("date") or "").strip()
        section = " ".join(str(item.get("section") or "").split())
        items_list = item.get("items")
        items_str = (
            ", ".join(str(x).strip() for x in items_list if str(x).strip())
            if isinstance(items_list, list)
            else ""
        )

        meta_bits: list[str] = []
        if fdate:
            meta_bits.append(f"filed {fdate}")
        if items_str:
            meta_bits.append(f"Items {items_str}")
        meta_part = f" ({', '.join(meta_bits)})" if meta_bits else ""
        section_part = f" — {section}" if section else ""
        src_target = f"{item_ticker} {form}".strip() if item_ticker else form
        heading_prefix = f"{item_ticker}: {form}" if item_ticker else form

        lines.append(f"### {heading_prefix}{meta_part}{section_part} [SOURCE: SEC {src_target}]")
        lines.append(excerpt)
        lines.append("")
        rendered += 1

    if rendered == 0:
        return ""
    return "\n".join(lines).rstrip() + "\n"


def build_analysis_prompt(
    sector: dict,
    news: list[dict],
    prices: list[dict],
    filings: list[dict],
    technicals: list[dict] | None = None,
    macro: dict | None = None,
    fundamentals: list[dict] | None = None,
    filing_excerpts: list[dict] | None = None,
    *,
    blinded: bool = False,
) -> str:
    """
    Assemble the full analysis prompt with real data injected.

    This is what gets sent to the LLM along with SYSTEM_PROMPT_ANALYST.
    Now includes technical analysis indicators, optional PIT cross-asset macro
    regime, optional PIT SEC XBRL fundamentals, and PIT/live SEC filings.
    """
    has_hk_tickers = (
        not blinded
        and (
            any(_is_hk_ticker(t) for t in (sector.get("tickers") or []))
            or any(_is_hk_ticker(p.get("ticker")) for p in (prices or []) if isinstance(p, dict))
            or any(_is_hk_ticker(ta.get("ticker")) for ta in (technicals or []) if isinstance(ta, dict))
        )
    )

    # Format news — use condensed_summary (from summarize node) when
    # available, falling back to raw_summary.  This avoids feeding the
    # analyst node the same raw text the summarizer already processed.
    news_text = "## RECENT NEWS\n"
    if news:
        for i, article in enumerate(news[:20], 1):  # Cap at 20 articles
            news_text += f"{i}. [{article['source']}] {article['title']}\n"
            if article.get('link'):
                news_text += f"   Link: {article['link']}\n"
            summary = article.get('condensed_summary') or article.get('summary', '')
            if summary:
                news_text += f"   Summary: {summary[:400]}\n"
            if article.get('published', 'unknown') != 'unknown':
                news_text += f"   Date: {article['published'][:10]}\n"
            news_text += "\n"
    else:
        news_text += "No relevant news found this week.\n"

    # Format prices
    prices_text = "## STOCK DATA\n"
    for p in prices:
        if p.get("error"):
            prices_text += f"- {p['ticker']}: Error fetching data — {p['error']}\n"
            continue
        ccy = "$" if blinded else _currency_prefix(p.get("ticker"), p)
        prices_text += (
            f"- {p['ticker']}: {ccy}{p['price']} "
            f"(1W: {p['change_1w_pct']:+.1f}%, 1M: {p['change_1m_pct']:+.1f}%) "
            if p.get('change_1w_pct') is not None and p.get('change_1m_pct') is not None
            else f"- {p['ticker']}: {ccy}{p.get('price', 'N/A')} "
        )
        if p.get('market_cap'):
            cap_b = p['market_cap'] / 1e9
            prices_text += f"| MCap: {ccy}{cap_b:.1f}B "
        if p.get('pe_ratio'):
            prices_text += f"| P/E: {p['pe_ratio']:.1f} "
        if p.get('profit_margin') is not None:
            prices_text += f"| Margin: {p['profit_margin']*100:.1f}%"
        prices_text += "\n"

    # Format technical analysis
    ta_text = "## TECHNICAL INDICATORS\n"
    if technicals:
        for ta in technicals:
            if ta.get("error"):
                ta_text += f"- {ta['ticker']}: {ta['error']}\n"
                continue
            ccy = "$" if blinded else _currency_prefix(ta.get("ticker"), ta)
            ta_text += f"### {ta['ticker']}\n"
            ta_text += f"- Price: {ccy}{ta.get('current_price', 'N/A')}\n"
            ta_text += f"- RSI(14): {ta.get('rsi_14', 'N/A')}"
            rsi = ta.get('rsi_14')
            if rsi and rsi > 70:
                ta_text += " ⚠️ OVERBOUGHT"
            elif rsi and rsi < 30:
                ta_text += " ⚠️ OVERSOLD"
            ta_text += "\n"
            ta_text += f"- MACD: {'BULLISH' if ta.get('macd_bullish') else 'BEARISH'} "
            ta_text += f"(line={ta.get('macd_line', 'N/A')}, signal={ta.get('macd_signal', 'N/A')})\n"
            ta_text += f"- Bollinger Position: {ta.get('bb_position', 'N/A')} (0=lower band, 1=upper band)\n"
            ta_text += f"- Moving Averages: SMA20={ccy}{ta.get('sma_20', 'N/A')}, SMA50={ccy}{ta.get('sma_50', 'N/A')}\n"
            sma50 = ta.get('above_sma_50')
            ta_text += f"- Trend: {'Above' if sma50 else ('Below' if sma50 is not None else 'N/A (insufficient data for 50-day SMA)')} 50-day SMA\n"
            ta_text += f"- Volume Ratio: {ta.get('volume_ratio', 'N/A')}x avg"
            vz = ta.get('volume_zscore')
            if vz and abs(vz) > 2:
                ta_text += f" ⚠️ UNUSUAL (Z={vz})"
            ta_text += "\n"
            ta_text += f"- Momentum: 5d={ta.get('change_5d_pct', 'N/A')}%, 10d={ta.get('change_10d_pct', 'N/A')}%, 20d={ta.get('change_20d_pct', 'N/A')}%\n"
            ta_text += f"- Support: {ccy}{ta.get('support_level', 'N/A')} | Resistance: {ccy}{ta.get('resistance_level', 'N/A')}\n"
            ta_text += f"- 52W Range: {ccy}{ta.get('52w_low', 'N/A')} – {ccy}{ta.get('52w_high', 'N/A')} ({ta.get('pct_from_52w_high', 'N/A')}% from high)\n"
            ta_text += f"- Volatility (20d daily std): {ta.get('volatility_20d', 'N/A')}%\n"
            if ta.get("atr_14") is not None:
                ta_text += f"- ATR(14): {ccy}{ta.get('atr_14')}\n"
            if ta.get("up_week_rate") is not None:
                ta_text += (
                    f"- Base rate: {ta.get('up_week_rate'):.0%} of weeks closed up; "
                    f"typical weekly move {ta.get('typical_week_move_pct', 'N/A')}%\n"
                )
            for label, key in (
                ("1 week vs benchmark", "excess_5d_pct"),
                ("1 month vs benchmark", "excess_21d_pct"),
                ("3 months vs benchmark", "excess_63d_pct"),
            ):
                if ta.get(key) is not None:
                    ta_text += f"- Relative strength, {label}: {ta.get(key):+}%\n"
            if ta.get("benchmark"):
                ta_text += f"- Benchmark: {ta.get('benchmark')}\n"
            if ta.get('summary'):
                ta_text += f"- **Summary: {ta['summary']}**\n"
            ta_text += "\n"
    else:
        ta_text += "No technical analysis data available.\n"

    # Format supply chain map
    chain_text = "## SUPPLY CHAIN MAP\n"
    chain_map = sector.get("supply_chain_map", {})
    for ticker, info in chain_map.items():
        supplies_to = ", ".join(info.get("supplies_to", []))
        chain_text += f"- {ticker} ({info['role']}) → supplies to: {supplies_to}\n"

    # Format filings — supports both live SEC filings (with MD&A/Risk text)
    # and PIT SEC filing metadata (10-K/10-Q/8-K strictly filed <= cutoff).
    filings_text = format_pit_filings_section(filings, blinded=blinded)

    # Format optional PIT cross-asset macro regime & PIT SEC XBRL fundamentals
    macro_text = format_pit_macro_section(macro, blinded=blinded)
    fundamentals_text = format_pit_fundamentals_section(fundamentals, blinded=blinded)

    # Quantitative regime anchor summary (helps calibrate direction & expected move)
    regime_lines = ["## QUANTITATIVE REGIME ANCHORS"]
    if technicals:
        for ta in technicals:
            if ta.get("error"):
                continue
            tk = ta.get("ticker", "?")
            px = ta.get("current_price")
            sma50 = ta.get("sma_50")
            vol20 = ta.get("volatility_20d")
            rsi = ta.get("rsi_14")
            bb = ta.get("bb_position")
            ex5 = ta.get("excess_5d_pct")
            ex21 = ta.get("excess_21d_pct")
            ex63 = ta.get("excess_63d_pct")
            parts = [f"- {tk}:"]
            if isinstance(px, (int, float)) and isinstance(sma50, (int, float)) and sma50 > 0:
                dist = (px - sma50) / sma50 * 100.0
                parts.append(f"trend {dist:+.1f}% vs SMA50")
            if isinstance(rsi, (int, float)):
                zone = "overbought" if rsi > 70 else ("oversold" if rsi < 30 else "neutral-band")
                parts.append(f"RSI {rsi:.1f} ({zone})")
            if isinstance(bb, (int, float)):
                if bb >= 0.85:
                    parts.append(f"BB {bb:.2f} (upper-extreme mean-reversion risk)")
                elif bb <= 0.15:
                    parts.append(f"BB {bb:.2f} (lower-extreme mean-reversion risk)")
            if isinstance(vol20, (int, float)) and vol20 > 0:
                band_5d = round(min(3.0, max(0.5, 0.5 * vol20 * (5 ** 0.5))), 2)
                parts.append(f"est. 5d vol ~{vol20 * (5 ** 0.5):.1f}% (neutral band ±{band_5d:.1f}%)")
            if isinstance(ex5, (int, float)):
                parts.append(f"5d rel. strength {ex5:+.1f}%")
            if isinstance(ex21, (int, float)):
                parts.append(f"1m rel. strength {ex21:+.1f}%")
            if isinstance(ex63, (int, float)):
                parts.append(f"3m rel. strength {ex63:+.1f}%")
            if len(parts) > 1:
                regime_lines.append(" | ".join(parts))
    if isinstance(macro, dict) and isinstance(macro.get("_regime"), dict):
        reg = macro["_regime"]
        macro_bits: list[str] = []
        if reg.get("risk_regime"):
            macro_bits.append(f"macro regime {str(reg['risk_regime']).upper()}")
        if _is_finite_number(reg.get("vix_spot")):
            macro_bits.append(f"VIX {float(reg['vix_spot']):.1f} ({reg.get('vix_regime', 'n/a')})")
        if _is_finite_number(reg.get("treasury_10y_20d_bps")):
            macro_bits.append(f"10Y 20d {float(reg['treasury_10y_20d_bps']):+.1f} bps")
        if _is_finite_number(reg.get("sector_excess_20d_pct")):
            sec_lbl = "Sector ETF" if blinded else str(reg.get("sector_etf_symbol") or "Sector ETF")
            macro_bits.append(f"{sec_lbl} 20d RS {float(reg['sector_excess_20d_pct']):+.1f}%")
        if macro_bits:
            regime_lines.append("- Cross-Asset Context: " + " | ".join(macro_bits))
    regime_text = "\n".join(regime_lines) + "\n" if len(regime_lines) > 1 else ""

    resolved_tickers = list(dict.fromkeys(
        str(t).strip().upper()
        for t in (sector.get("tickers") or [])
        if str(t or "").strip()
    ))
    if not resolved_tickers:
        resolved_tickers = list(dict.fromkeys(
            str(row.get("ticker")).strip().upper()
            for row in list(prices or []) + list(technicals or [])
            if isinstance(row, dict) and str(row.get("ticker") or "").strip()
        ))
    default_excerpt_ticker = resolved_tickers[0] if len(resolved_tickers) == 1 else None
    excerpts_text = format_pit_filing_excerpts_section(
        filing_excerpts,
        ticker=default_excerpt_ticker,
        blinded=blinded,
    )
    single_ticker_line = (
        f"\n- SINGLE-TICKER AUDITABILITY: Name {resolved_tickers[0]} explicitly in key "
        f"price and technical bullets (spot price, 1W/1M change, RSI, SMA20/SMA50, "
        f"support/resistance) so programmatic verification attaches 100% deterministically."
        if len(resolved_tickers) == 1
        else ""
    )
    hk_guardrail_line = f"\n- {HKEX_CURRENCY_GUARDRAIL}" if has_hk_tickers else ""

    source_examples = (
        "[SOURCE: PIT OHLCV/Technicals], [SOURCE: PIT Cross-Asset Macro], [SOURCE: PIT Filing], or the archive headline source"
        if blinded
        else "[SOURCE: Yahoo Finance OHLCV/Technicals], [SOURCE: Yahoo Finance Macro], [SOURCE: FRED DGS10], [SOURCE: SEC <ticker> 10-Q], or the exact news publisher"
    )
    filing_reminder = (
        "When filing or point-in-time fundamental ratios are available, reference margins, growth, and valuation — cite as [SOURCE: PIT Filing]; when unavailable, do NOT fabricate ratios and prefer NO_EDGE"
        if blinded
        else "When SEC filing or PIT fundamental data is available, reference management disclosures and margins/growth/valuation — cite as [SOURCE: SEC <ticker> 10-K] etc.; when unavailable, do NOT fabricate ratios and prefer NO_EDGE"
    )
    header_data_note = (
        "including technical indicators, cross-asset macro regime, fundamentals, and filing disclosures when provided"
        if blinded
        else "including technical indicators, macro regime, fundamentals, and SEC filing content when provided"
    )

    # Assemble the full prompt
    prompt = f"""Analyze the **{sector['name']}** sector for this week's report.

{sector['description']}

---
{news_text}
---
{prices_text}
---
{ta_text}
{("---\n" + macro_text) if macro_text else ""}{("---\n" + fundamentals_text) if fundamentals_text else ""}{("---\n" + regime_text) if regime_text else ""}---
{chain_text}
---
{filings_text}
{("---\n" + excerpts_text + "\n") if excerpts_text else ""}---

Using ALL the data above ({header_data_note}), produce a 
comprehensive weekly analysis report following the exact format specified in your instructions.

Remember:
- Cite sources for EVERY factual claim using specific provider/series tags (e.g., {source_examples})
- Trace supply chain effects to at least the SECOND order
- Include specific numbers from the stock data, fundamentals, macro regime, AND technical indicators
- Reference technical signals (RSI, MACD, Bollinger extremes, volume anomalies) and distinguish 5-trading-day short-horizon mean-reversion risk from 20-trading-day structural trend & relative strength
- {filing_reminder}
- Verify every invalidation condition is NOT already breached by today's data
- Be honest about what you DON'T know{single_ticker_line}{hk_guardrail_line}
"""
    return prompt


def format_market_data_for_prompt(
    pit_snapshot: dict | None,
    *,
    sector: dict | None = None,
    blinded: bool = False,
) -> str:
    """Render a point-in-time market snapshot dict into the analysis prompt.

    Supports ``prices``, ``technicals``, ``news``, ``filings``, ``macro``,
    ``fundamentals``, and optional ``filing_excerpts`` (list of dicts with
    ``form``, ``filing_date``, ``section``, ``excerpt``). When ``blinded=True``,
    omits raw ``filing_excerpts`` completely so zero company/brand clues leak.
    """
    if not isinstance(pit_snapshot, dict) or not pit_snapshot:
        return ""

    prices = list(pit_snapshot.get("prices") or [])
    technicals = list(pit_snapshot.get("technicals") or [])
    news = list(pit_snapshot.get("news") or [])
    filings = list(pit_snapshot.get("filings") or [])
    macro = pit_snapshot.get("macro") if isinstance(pit_snapshot.get("macro"), dict) else None
    fundamentals = (
        list(pit_snapshot.get("fundamentals") or [])
        if isinstance(pit_snapshot.get("fundamentals"), list)
        else None
    )
    filing_excerpts = (
        list(pit_snapshot.get("filing_excerpts") or [])
        if isinstance(pit_snapshot.get("filing_excerpts"), list)
        else None
    )

    resolved_sector = sector if isinstance(sector, dict) else (
        pit_snapshot.get("sector") if isinstance(pit_snapshot.get("sector"), dict) else None
    )
    if not resolved_sector:
        inferred_tickers = list(dict.fromkeys(
            str(row.get("ticker")).strip()
            for row in prices + technicals
            if isinstance(row, dict) and str(row.get("ticker") or "").strip()
        ))
        if not inferred_tickers and pit_snapshot.get("ticker"):
            inferred_tickers = [str(pit_snapshot["ticker"]).strip()]
        if blinded and not inferred_tickers:
            inferred_tickers = ["ASSET_01"]
        name_label = (
            inferred_tickers[0]
            if len(inferred_tickers) == 1
            else (", ".join(inferred_tickers) if inferred_tickers else ("ASSET_01" if blinded else "Equity Snapshot"))
        )
        desc_label = (
            "Blinded point-in-time market snapshot."
            if blinded
            else f"Point-in-time market snapshot for {name_label}."
        )
        resolved_sector = {
            "name": name_label,
            "description": desc_label,
            "tickers": inferred_tickers,
            "supply_chain_map": {},
        }

    return build_analysis_prompt(
        resolved_sector,
        news,
        prices,
        filings,
        technicals,
        macro=macro,
        fundamentals=fundamentals,
        filing_excerpts=filing_excerpts,
        blinded=blinded,
    )


SYSTEM_PROMPT_VALIDATOR = """You are a senior financial analysis reviewer. Your job is to evaluate
the REASONING QUALITY of an equity research report — NOT to re-check numbers
(that has already been done programmatically).

Focus on these 4 dimensions:

1. **LOGICAL CONSISTENCY** (most important)
   - Does the thesis logically follow from the cited evidence?
   - Are there any contradictions? (e.g., says BULLISH but lists mostly bearish catalysts)
   - Do the price predictions align with the analysis narrative?

2. **CITATION COMPLETENESS**
   - Every factual claim should have a [SOURCE: ...] tag
   - Flag any specific claims (numbers, events, quotes) that lack citations
   - Generic statements ("the market is uncertain") don't need citations

3. **SUPPLY CHAIN DEPTH**
   - Are there actual 2nd and 3rd order effects traced through the supply chain?
   - Or is the analysis only surface-level ("Company X benefits from AI trend")?
   - Flag if the Supply Chain Analysis section is too shallow

4. **PREDICTION-EVIDENCE ALIGNMENT**  
   - Do the BULLISH/BEARISH/NEUTRAL calls match the technical signals (RSI, MACD)?
   - Are predictions supported by the news catalysts cited?
   - Is the confidence score consistent with the data quality described?

Output format:
## REASONING VALIDATION

For each issue found:
- ✅ STRONG: "[aspect]" — [why it's good]
- ⚠️ WEAK: "[aspect]" — [specific problem and how to fix it]
- ❌ FLAW: "[aspect]" — [critical logic error]

## DIMENSION SCORES
- Logical Consistency: [1-5]
- Citation Completeness: [1-5]  
- Supply Chain Depth: [1-5]
- Prediction-Evidence Alignment: [1-5]

## OVERALL STATUS
[PASSED / PASSED WITH WARNINGS / FAILED]
- PASSED: All dimensions ≥ 3, no critical flaws
- PASSED WITH WARNINGS: Minor issues but analysis is usable  
- FAILED: Any dimension = 1, or critical logical contradiction found

## IMPROVEMENT SUGGESTIONS
Top 2-3 specific, actionable suggestions to strengthen this report.
"""


def build_validation_prompt(analysis_text: str, prices: list[dict]) -> str:
    """
    Build a prompt for the validator to check the analysis against real data.
    """
    prices_text = "## REAL STOCK DATA FOR VALIDATION\n"
    for p in prices:
        if p.get("error"):
            continue
        ccy = _currency_prefix(p.get("ticker"), p)
        prices_text += (
            f"- {p['ticker']}: Price={ccy}{p.get('price', 'N/A')}, "
            f"1W Change={p.get('change_1w_pct', 'N/A')}%, "
            f"1M Change={p.get('change_1m_pct', 'N/A')}%, "
            f"MCap={ccy}{p.get('market_cap', 'N/A')}, "
            f"P/E={p.get('pe_ratio', 'N/A')}, "
            f"Revenue TTM={p.get('revenue_ttm', 'N/A')}, "
            f"Margin={p.get('profit_margin', 'N/A')}\n"
        )

    prompt = f"""Validate the following analysis report against real data.

## ANALYSIS REPORT TO VALIDATE
{analysis_text}

---
{prices_text}
---

Check every numerical claim in the report against the real data above.
Follow your output format exactly.
"""
    return prompt
