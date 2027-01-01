"""
Zero-cost idempotent demo seeder for MarketPulse.

Populates a local SQLite (or PostgreSQL) database with realistic US and Hong Kong
equities (`NVDA`, `MSFT`, `LLY`, `0700.HK`, `9988.HK`, `1299.HK`) across all four
built-in specialist analysts (`Supply Chain`, `Value`, `Momentum`, `Risk`),
three-horizon structured calls (Short 5d / Medium 1-3m / Long 6-12m), weighted
House Verdicts, resolved 5-trading-day predictions with SPY / ^HSI benchmarks,
observability stage metrics, and grounded Chief Strategist calibration lessons.

Usage:
    python scripts/seed_demo.py
    python scripts/seed_demo.py --user-email dev@local --reset
    python scripts/seed_demo.py --db-url sqlite+aiosqlite:///./dev.db
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
for _path in (str(REPO_ROOT), str(BACKEND_DIR)):
    if _path not in sys.path:
        sys.path.insert(0, _path)

from sqlalchemy import delete, insert, select  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.db.engine import dispose_engine, init_engine  # noqa: E402
from app.db.repositories import agents as agent_repo  # noqa: E402
from app.db.repositories import chief_strategist_memory as memory_repo  # noqa: E402
from app.db.repositories import watchlist as watchlist_repo  # noqa: E402
from app.db.tables import (  # noqa: E402
    chief_verdicts,
    create_all_tables,
    pipeline_runs,
    predictions,
    reports,
    run_stage_metrics,
    run_stats,
    signal_cards,
)
from app.services.accuracy_resolver import build_metrics_lessons  # noqa: E402
from app.services.horizon import combine_horizon_stances, is_correct  # noqa: E402
from app.services.performance import build_performance  # noqa: E402

DEMO_PREFIX = "demo-seed-"
DEMO_REPORT_MARKER = f"{DEMO_PREFIX}report"

# Cost-optimized multi-model specialist routing (zero paid DeepSeek models):
# - Supply Chain & Risk run on Gemini 2.5 Flash for deep filing & risk synthesis.
# - Momentum runs on Gemini 2.0 Flash for fast technical/flow evaluation.
# - Value runs on self-hosted local Ollama (Qwen 2.5 14B) at zero marginal cost.
SPECIALIST_MODEL_ROUTING: dict[str, str] = {
    "Supply Chain Analyst": "gemini-2.5-flash",
    "Momentum Analyst": "gemini-2.0-flash",
    "Value Analyst": "ollama/qwen2.5:14b",
    "Risk Analyst": "gemini-2.5-flash",
}

# Per-1M-token USD estimates aligned with frontend/src/lib/token-cost.ts
DEMO_MODEL_PRICES_PER_M: dict[str, tuple[float, float]] = {
    "gemini-2.5-flash": (0.15, 0.60),
    "gemini-2.0-flash": (0.10, 0.40),
    "ollama/qwen2.5:14b": (0.0, 0.0),
}

# Base (prompt, completion) token budgets per specialist analyst
_SPECIALIST_BASE_TOKENS: dict[str, tuple[int, int]] = {
    "Supply Chain Analyst": (6250, 1320),
    "Momentum Analyst": (5450, 1140),
    "Value Analyst": (4850, 980),
    "Risk Analyst": (5600, 1180),
}

# Deterministic per-ticker (prompt_delta, completion_delta) reflecting news/filing density
_TICKER_TOKEN_DELTAS: tuple[tuple[int, int], ...] = (
    (1100, 260),   # NVDA — heavy hyperscaler/supply-chain coverage
    (650, 160),    # MSFT — dense cloud/enterprise disclosures
    (250, 70),     # LLY — clinical + capacity filings
    (850, 210),    # 0700.HK — bilingual HKEX + second-hop retrieval
    (400, 110),    # 9988.HK — bilingual HKEX + e-commerce checks
    (-350, -90),   # 1299.HK — concise regional insurance filings
)


def _demo_run_telemetry(t_idx: int, agent_name: str) -> tuple[str, int, int, float]:
    """Return (model, prompt_tokens, completion_tokens, estimated_cost_usd) for a demo run."""
    model = SPECIALIST_MODEL_ROUTING.get(agent_name, "gemini-2.5-flash")
    base_prompt, base_completion = _SPECIALIST_BASE_TOKENS.get(agent_name, (5400, 1120))
    d_prompt, d_completion = _TICKER_TOKEN_DELTAS[t_idx % len(_TICKER_TOKEN_DELTAS)]
    prompt_tokens = base_prompt + d_prompt
    completion_tokens = base_completion + d_completion
    in_rate, out_rate = DEMO_MODEL_PRICES_PER_M.get(model, (0.0, 0.0))
    cost_usd = (
        0.0
        if in_rate == 0.0 and out_rate == 0.0
        else round((prompt_tokens / 1_000_000) * in_rate + (completion_tokens / 1_000_000) * out_rate, 6)
    )
    return model, prompt_tokens, completion_tokens, cost_usd


# Six liquid US & HK names with varied outcomes (hits, misses, holds) so the
# track-record dashboard demonstrates honest evaluation rather than cherry-picking.
DEMO_TICKERS: list[dict[str, Any]] = [
    {
        "ticker": "NVDA",
        "sector_id": "ai_semiconductors",
        "notes": "AI accelerator & CoWoS packaging bellwether",
        "benchmark": "SPY",
        "price_entry": 196.40,
        "price_after": 204.85,
        "bench_ret": 1.15,
        "change_1w_prior": -2.4,
        "rsi": 54.2,
        "sma_50": 192.10,
        "market_cap": 4.82e12,
        "pe_ratio": 31.4,
        "cards": [
            ("Supply Chain Analyst", "BULLISH", 4, "BUY", "BUY", "BUY",
             "TSMC CoWoS wafer allocation checks confirm sustained hyperscaler GPU demand.",
             "Hyperscaler capex revisions up 14% YoY [SOURCE: Yahoo Finance].",
             "Break below 50-day SMA ($192.10) on expanding volume."),
            ("Momentum Analyst", "BULLISH", 4, "BUY", "BUY", "HOLD",
             "Reclaimed 20-day moving average with constructive MACD turn and neutral RSI (54.2).",
             "Institutional accumulation following post-pullback base [SOURCE: Yahoo Finance OHLCV/Technicals].",
             "Close below $190.00 invalidates short-term breakout."),
            ("Value Analyst", "NEUTRAL", 2, "HOLD", "HOLD", "BUY",
             "31.4x trailing P/E prices in robust growth; margin of safety is modest near-term.",
             "Gross margins remain resilient above 70% [SOURCE: SEC NVDA 10-Q].",
             "Data-center gross margin compression below 68%."),
            ("Risk Analyst", "BEARISH", 3, "AVOID", "HOLD", "HOLD",
             "Export-control headlines and top-4 cloud customer concentration cap upside asymmetry.",
             "Elevated 10Y Treasury yields tighten growth multiples [SOURCE: FRED DGS10].",
             "Clarity on next-gen export licensing rules."),
        ],
    },
    {
        "ticker": "MSFT",
        "sector_id": "cloud_enterprise",
        "notes": "Enterprise cloud & Copilot recurring cash flow",
        "benchmark": "SPY",
        "price_entry": 442.10,
        "price_after": 448.60,
        "bench_ret": 0.95,
        "change_1w_prior": 1.2,
        "rsi": 58.6,
        "sma_50": 431.80,
        "market_cap": 3.29e12,
        "pe_ratio": 33.8,
        "cards": [
            ("Supply Chain Analyst", "BULLISH", 3, "BUY", "BUY", "BUY",
             "Azure AI inference workloads expand capacity utilization across regional clusters.",
             "Enterprise cloud backlog rose double digits [SOURCE: SEC MSFT 10-Q].",
             "Azure growth decelerating below 28% YoY."),
            ("Momentum Analyst", "BULLISH", 3, "BUY", "BUY", "HOLD",
             "Steady uptrend above SMA50 ($431.80) with low realized volatility.",
             "Positive 1-month relative strength vs SPY [SOURCE: Yahoo Finance OHLCV/Technicals].",
             "Loss of $432 support on earnings guidance."),
            ("Value Analyst", "BULLISH", 3, "HOLD", "BUY", "BUY",
             "Durable operating margins and net-cash balance sheet justify quality premium.",
             "Free cash flow conversion stays above 30% [SOURCE: Yahoo Finance].",
             "Capex intensity rising without matching Azure monetization."),
            ("Risk Analyst", "NEUTRAL", 2, "HOLD", "HOLD", "NO_EDGE",
             "Elevated AI infrastructure depreciation could weigh on near-term operating leverage.",
             "Capex step-up cycle across hyperscalers [SOURCE: SEC MSFT 10-K].",
             "Margin guidance beats consensus next quarter."),
        ],
    },
    {
        "ticker": "LLY",
        "sector_id": "biotech_pharma",
        "notes": "GLP-1 franchise growth vs high valuation expectations",
        "benchmark": "SPY",
        "price_entry": 1215.80,
        "price_after": 1188.40,
        "bench_ret": 0.60,
        "change_1w_prior": 4.8,
        "rsi": 69.1,
        "sma_50": 1073.03,
        "market_cap": 1.08e12,
        "pe_ratio": 43.9,
        "cards": [
            ("Supply Chain Analyst", "BULLISH", 4, "BUY", "BUY", "BUY",
             "Expanded sterile fill-finish capacity supports Mounjaro and Zepbound volume ramp.",
             "Q1 prescription trends accelerated sharply [SOURCE: SEC LLY 10-Q].",
             "Manufacturing bottleneck or FDA site inspection delay."),
            ("Momentum Analyst", "BULLISH", 3, "BUY", "BUY", "HOLD",
             "Strong relative strength above SMA50 ($1,073.03) though RSI (69.1) nears overbought.",
             "Breakout above prior range highs [SOURCE: Yahoo Finance OHLCV/Technicals].",
             "Momentum rollover below $1,180."),
            ("Value Analyst", "BEARISH", 3, "AVOID", "HOLD", "HOLD",
             "43.9x P/E leaves thin cushion against payer pricing pushback or trial disappointment.",
             "Rich valuation multiple relative to pharma peers [SOURCE: Yahoo Finance].",
             "Oral GLP-1 phase 3 readout exceeding efficacy expectations."),
            ("Risk Analyst", "BEARISH", 3, "AVOID", "AVOID", "HOLD",
             "Crowded positioning after +4.8% week raises mean-reversion risk into macro rate moves.",
             "Payer formulary pressure on high-cost obesity therapies [SOURCE: Reuters].",
             "Sustained breakout above $1,260 on volume."),
        ],
    },
    {
        "ticker": "0700.HK",
        "sector_id": "hk_china_tech",
        "notes": "Tencent (騰訊) — games, WeChat Video Accounts, buybacks",
        "benchmark": "^HSI",
        "price_entry": 388.40,
        "price_after": 402.60,
        "bench_ret": 1.45,
        "change_1w_prior": 0.9,
        "rsi": 56.8,
        "sma_50": 374.20,
        "market_cap": 3.61e12,
        "pe_ratio": 17.6,
        "cards": [
            ("Supply Chain Analyst", "BULLISH", 4, "BUY", "BUY", "BUY",
             "Evergreen mobile titles and AI-targeted WeChat ad inventory lift high-margin mix.",
             "Domestic & international gaming billings re-accelerated [SOURCE: Yahoo Finance].",
             "Gaming monetization slowdown or regulatory tightening."),
            ("Momentum Analyst", "BULLISH", 3, "BUY", "BUY", "HOLD",
             "Outperforming ^HSI with clean support above HK$374.20 SMA50.",
             "Steady northbound Southbound Connect inflows [SOURCE: Yahoo Finance OHLCV/Technicals].",
             "Close below HK$372.00 support."),
            ("Value Analyst", "BULLISH", 4, "BUY", "BUY", "BUY",
             "17.6x P/E with active daily share repurchases offers compelling FCF yield.",
             "Ongoing HK$100B+ buyback program shrinks share count [SOURCE: HKEX Filings].",
             "Sharp contraction in free cash flow or buyback pause."),
            ("Risk Analyst", "NEUTRAL", 2, "HOLD", "HOLD", "HOLD",
             "Macro consumer softness in Mainland China caps multiple expansion pace.",
             "Broader ^HSI beta and FX sensitivity [SOURCE: South China Morning Post].",
             "Sustained domestic consumption recovery."),
        ],
    },
    {
        "ticker": "9988.HK",
        "sector_id": "hk_china_tech",
        "notes": "Alibaba (阿里巴巴) — cloud AI & e-commerce share defense",
        "benchmark": "^HSI",
        "price_entry": 92.50,
        "price_after": 89.20,
        "bench_ret": -0.40,
        "change_1w_prior": -1.6,
        "rsi": 44.5,
        "sma_50": 95.10,
        "market_cap": 1.78e12,
        "pe_ratio": 13.4,
        "cards": [
            ("Supply Chain Analyst", "NEUTRAL", 2, "HOLD", "BUY", "BUY",
             "Alibaba Cloud AI inference demand improves, but core marketplace competition persists.",
             "Cloud enterprise adoption expanding steadily [SOURCE: Yahoo Finance].",
             "Further take-rate erosion in core e-commerce."),
            ("Momentum Analyst", "BEARISH", 3, "AVOID", "HOLD", "HOLD",
             "Trading below 50-day SMA (HK$95.10) with soft RSI (44.5) and weak bounce volume.",
             "Lower highs on weekly chart [SOURCE: Yahoo Finance OHLCV/Technicals].",
             "Reclaim of HK$96.00 on strong turnover."),
            ("Value Analyst", "BULLISH", 3, "HOLD", "BUY", "BUY",
             "13.4x P/E and net-cash cushion provide medium-to-long-term valuation floor.",
             "Consistent capital return via buybacks and dividends [SOURCE: HKEX Filings].",
             "Core EBITA declining for two consecutive quarters."),
            ("Risk Analyst", "BEARISH", 3, "AVOID", "AVOID", "HOLD",
             "Intense domestic e-commerce subsidy competition weighs on near-term margin visibility.",
             "Peer promotional activity remains elevated [SOURCE: Reuters].",
             "Clear GMV share stabilization."),
        ],
    },
    {
        "ticker": "1299.HK",
        "sector_id": "hk_financials",
        "notes": "AIA Group (友邦) — pan-Asian life insurance & VONB growth",
        "benchmark": "^HSI",
        "price_entry": 61.80,
        "price_after": 62.15,
        "bench_ret": 0.35,
        "change_1w_prior": 0.4,
        "rsi": 51.0,
        "sma_50": 60.90,
        "market_cap": 6.82e11,
        "pe_ratio": 14.2,
        "cards": [
            ("Supply Chain Analyst", "NEUTRAL", 2, "HOLD", "BUY", "BUY",
             "Cross-border Hong Kong visitor demand stays healthy, balancing regional rate headwinds.",
             "Value of new business (VONB) growth remains steady [SOURCE: HKEX Filings].",
             "Sharp drop in Mainland visitor policy sales."),
            ("Momentum Analyst", "NEUTRAL", 2, "HOLD", "HOLD", "NO_EDGE",
             "Range-bound near SMA50 (HK$60.90) with neutral RSI (51.0) and muted volume.",
             "Narrow 5-day trading range [SOURCE: Yahoo Finance OHLCV/Technicals].",
             "Breakout above HK$64.00 or breakdown below HK$59.00."),
            ("Value Analyst", "BULLISH", 3, "HOLD", "BUY", "BUY",
             "Embedded value discount and capital return program support 6-12m compounding.",
             "Trading below historical P/EV multiple [SOURCE: Yahoo Finance].",
             "Credit impairment across regional bond portfolio."),
            ("Risk Analyst", "NEUTRAL", 2, "HOLD", "HOLD", "HOLD",
             "Sensitivity to US/HK rate curves and regional equity markets keeps short-term edge low.",
             "Higher yields impact investment portfolio mark-to-market [SOURCE: FRED DGS10].",
             "Stable rate regime with accelerating VONB margins."),
        ],
    },
]


def _make_demo_numerical_claims(ticker: str, item: dict[str, Any]) -> list[dict[str, Any]]:
    prefix = "HK$" if ticker.endswith(".HK") else "$"
    price_fmt = f"{prefix}{item['price_entry']:,.2f}"
    sma_fmt = f"{prefix}{item['sma_50']:,.2f}"
    return [
        {
            "claim": f"{ticker} spot price {price_fmt} vs 50-day SMA {sma_fmt}",
            "verified": True,
            "source": "Yahoo Finance OHLCV",
        },
        {
            "claim": f"RSI(14) reading at {item['rsi']:.1f}",
            "verified": True,
            "source": "Technical Snapshot",
        },
        {
            "claim": f"Trailing P/E multiple {item['pe_ratio']:.1f}x",
            "verified": True,
            "source": "Market Fundamentals",
        },
    ]


def _make_demo_sources(ticker: str, item: dict[str, Any], catalyst: str, agent_name: str) -> list[dict[str, Any]]:
    is_hk = ticker.endswith(".HK")
    filing_title = f"{ticker} Interim Results Filing (HKEX)" if is_hk else f"{ticker} Form 10-Q (SEC EDGAR)"
    filing_domain = "hkexnews.hk" if is_hk else "sec.gov"
    filing_url = (
        f"https://www1.hkexnews.hk/search/titlesearch.xhtml?stock={ticker.split('.')[0]}"
        if is_hk
        else f"https://www.sec.gov/edgar/browse/?ticker={ticker}"
    )
    clean_catalyst = re.sub(r"\s*\[SOURCE:\s*[^\]]+\]", "", catalyst, flags=re.IGNORECASE).strip()
    clean_catalyst = re.sub(r"\s+([.,;:!?])", r"\1", clean_catalyst)
    filing_quote = (
        f"MD&A disclosure ({ticker}): {clean_catalyst} Trailing P/E stands at {item['pe_ratio']:.1f}x; {item['notes']}."
        if clean_catalyst
        else f"MD&A disclosure ({ticker}): {item['notes']} (trailing P/E {item['pe_ratio']:.1f}x)."
    )
    return [
        {
            "id": f"src-{ticker}-filing",
            "url": filing_url,
            "title": filing_title,
            "domain": filing_domain,
            "source_type": "sec_filing",
            "section_path": "Part I > Item 2 — MD&A > Segment Operating Performance"
            if not is_hk
            else "Management Discussion & Analysis > Core Segment Revenue",
            "page_number": 14 if not is_hk else 8,
            "quote": filing_quote,
            "summary": f"Primary filing disclosure supporting {ticker} operating momentum and margin visibility.",
            "retrieval_method": "page_index",
            "published": "2026-06-05",
            "verified": True,
        },
        {
            "id": f"src-{ticker}-news",
            "url": f"https://finance.yahoo.com/quote/{ticker}",
            "title": f"{ticker} Market & Institutional Flow Update",
            "domain": "finance.yahoo.com",
            "source_type": "web_news",
            "quote": f"{ticker} trading at {item['price_entry']:.2f} vs 50-day SMA {item['sma_50']:.2f} (RSI {item['rsi']:.1f}).",
            "summary": f"Hybrid RRF web news and price/technical telemetry snapshot for {ticker}.",
            "retrieval_method": "hybrid_rrf",
            "published": "2026-06-11",
            "verified": True,
        },
        {
            "id": f"src-{ticker}-macro",
            "url": "https://fred.stlouisfed.org/series/DGS10",
            "title": "FRED 10-Year Treasury Yield (DGS10) & Benchmark Regime",
            "domain": "fred.stlouisfed.org",
            "source_type": "fred_macro",
            "quote": f"Benchmark {item['benchmark']} 5d move {item['bench_ret']:+.2f}%; rate-sensitive multiple check applied.",
            "summary": "Macro discount-rate and index benchmark anchor.",
            "retrieval_method": "live_snapshot",
            "published": "2026-06-11",
            "verified": True,
        },
        {
            "id": f"src-{ticker}-memory",
            "url": "",
            "title": f"Prior {agent_name} Episode — {ticker}",
            "domain": "agent_memory",
            "source_type": "episodic_memory",
            "quote": f"Zero-lookahead episodic recall: prior thesis discipline requires explicit invalidation vs SMA50 ({item['sma_50']:.2f}).",
            "summary": "Point-in-time episodic memory recalled strictly prior to cutoff.",
            "retrieval_method": "episodic_memory",
            "published": "2026-05-28",
            "verified": True,
        },
    ]


_HORIZON_NARRATIVES: dict[tuple[str, str], dict[str, tuple[str, str]]] = {
    # ── NVDA ─────────────────────────────────────────────────────────────────
    ("NVDA", "Supply Chain Analyst"): {
        "medium": (
            "Next-quarter data-center revenue guidance should clear consensus as TSMC CoWoS-L packaging expands Blackwell rack output.",
            "Two or more hyperscalers trim full-year AI capex budgets or CoWoS wafer starts stall.",
        ),
        "long": (
            "Full-stack CUDA software lock-in, NVLink networking attach, and 70%+ gross margins compound free cash flow over the next 6-12 months.",
            "Custom hyperscaler ASICs push merchant GPU training share below 75% or data-center margins break under 68%.",
        ),
    },
    ("NVDA", "Momentum Analyst"): {
        "medium": (
            "Post-pullback institutional accumulation and positive earnings-revision breadth favor relative outperformance vs SPY into next quarter.",
            "Weekly close beneath the 50-day SMA ($192.10) on distribution volume negates intermediate leadership.",
        ),
        "long": (
            "Secular AI compute leadership keeps the primary trend constructive, though periodic multiple digestion limits 6-12m trend-following edge.",
            "Sustained lower highs beneath the 200-day moving average signal a broader semiconductor cycle peak.",
        ),
    },
    ("NVDA", "Value Analyst"): {
        "medium": (
            "At 31.4x trailing earnings, next-quarter revenue upside is largely reflected in consensus until Blackwell gross margin trajectory stabilizes.",
            "Data-center gross margins slip below 70% while Street forward EPS estimates flatten.",
        ),
        "long": (
            "55%+ free-cash-flow conversion, net-cash balance sheet, and expanding sovereign AI demand justify owning the franchise on a 6-12m horizon.",
            "Cloud AI inference monetization stalls and triggers a multi-quarter hyperscaler capex digestion cycle.",
        ),
    },
    ("NVDA", "Risk Analyst"): {
        "medium": (
            "Top-4 cloud customer concentration and 10Y Treasury rate sensitivity keep 1-3m upside asymmetric into quarterly capex commentary.",
            "Export-licensing curbs broaden to additional accelerator SKUs or hyperscaler spending slows abruptly.",
        ),
        "long": (
            "Geopolitical export restrictions and rising custom-silicon competition cap valuation re-rating potential despite strong earnings scale.",
            "Structural cloud capex deceleration coincides with tighter global semiconductor trade controls.",
        ),
    },
    # ── MSFT ─────────────────────────────────────────────────────────────────
    ("MSFT", "Supply Chain Analyst"): {
        "medium": (
            "Expanding regional AI inference clusters and double-digit commercial RPO growth support upward next-quarter Azure revenue revisions.",
            "Constant-currency Azure growth decelerates below 28% YoY or data-center power constraints delay GPU cluster bring-up.",
        ),
        "long": (
            "Enterprise Copilot seat attach and hybrid cloud switching costs compound high-margin recurring cash flows across 6-12 months.",
            "Sustained AI infrastructure buildout fails to convert into incremental enterprise cloud workload share.",
        ),
    },
    ("MSFT", "Momentum Analyst"): {
        "medium": (
            "Steady institutional sponsorship above the $431.80 50-day SMA with low realized volatility favors grinding outperformance vs SPY.",
            "Earnings-day gap below $432 support breaks the intermediate ascending channel.",
        ),
        "long": (
            "Defensive mega-cap quality supports steady compounding, though lower beta tempers relative-strength alpha over a full 6-12m window.",
            "Sustained relative-strength breakdown against the Nasdaq-100 across two consecutive quarters.",
        ),
    },
    ("MSFT", "Value Analyst"): {
        "medium": (
            "Durable 40%+ operating margins and disciplined enterprise pricing cushion next-quarter EPS against elevated server depreciation.",
            "Operating margin guidance misses consensus by more than 100 bps as capex depreciation accelerates.",
        ),
        "long": (
            "30%+ free-cash-flow conversion, AAA balance-sheet flexibility, and mission-critical enterprise moat justify the 33.8x quality multiple.",
            "Capex intensity stays elevated without matching Azure AI and M365 ARPU monetization.",
        ),
    },
    ("MSFT", "Risk Analyst"): {
        "medium": (
            "Stepped-up hyperscaler AI infrastructure depreciation creates a 1-3m operating-leverage overhang despite resilient enterprise renewals.",
            "Quarterly free-cash-flow margin contracts materially as data-center capex outpaces cloud gross-profit dollars.",
        ),
        "long": (
            "Long-horizon risk-reward is evenly balanced between wide enterprise cloud moat durability and higher structural capital intensity.",
            "Multi-quarter capex-to-revenue peaks while Azure AI contribution re-expands consolidated operating margins.",
        ),
    },
    # ── LLY ──────────────────────────────────────────────────────────────────
    ("LLY", "Supply Chain Analyst"): {
        "medium": (
            "Newly commissioned sterile fill-finish capacity unlocks higher weekly Mounjaro and Zepbound script volumes into next quarter's print.",
            "FDA manufacturing site delays or cold-chain bottlenecks cap sequential GLP-1 prescription ramp.",
        ),
        "long": (
            "Multi-billion-dollar internal manufacturing scale builds a durable supply moat across obesity, cardiovascular, and metabolic indications.",
            "Competing oral incretins scale faster than expected and erode injectable franchise capacity utilization.",
        ),
    },
    ("LLY", "Momentum Analyst"): {
        "medium": (
            "Breakout above prior range highs and strong healthcare sector leadership support 1-3m trend continuation once overbought RSI resets.",
            "Failed retest of $1,180 support turns the post-earnings breakout into a distribution top.",
        ),
        "long": (
            "Secular healthcare leadership stays intact, yet an extended 13% gap above the 50-day SMA warrants patience for long-horizon entries.",
            "Loss of the $1,073 50-day SMA signals institutional rotation out of high-multiple growth pharma.",
        ),
    },
    ("LLY", "Value Analyst"): {
        "medium": (
            "Robust GLP-1 prescription growth is well anticipated in Street estimates, leaving 1-3m returns sensitive to quarterly net-price commentary.",
            "Major PBM formulary exclusions or steeper rebate concessions compress quarterly pharma gross margins.",
        ),
        "long": (
            "Category-leading incretin franchise underpins rapid FCF expansion, but a 43.9x P/E leaves thin valuation cushion for clinical setbacks.",
            "Oral GLP-1 phase 3 safety or efficacy disappointment narrows the multi-year earnings runway.",
        ),
    },
    ("LLY", "Risk Analyst"): {
        "medium": (
            "Crowded institutional positioning at 43.9x earnings creates sharp 1-3m drawdown asymmetry if payer reimbursement or rate yields tighten.",
            "Sustained breakout above $1,260 accompanied by expanding breadth and favorable PBM coverage decisions.",
        ),
        "long": (
            "Long-term obesity TAM remains vast, though policy scrutiny on GLP-1 drug pricing and intensifying competition restrain multiple expansion.",
            "Broader Medicare coverage expansion pairs with cleaner-than-expected pricing durability over 6-12 months.",
        ),
    },
    # ── 0700.HK ──────────────────────────────────────────────────────────────
    ("0700.HK", "Supply Chain Analyst"): {
        "medium": (
            "Evergreen flagship gaming deferred-revenue recognition and AI-ranked WeChat Video Account ad inventory lift next-quarter gross margins.",
            "Domestic mobile gaming gross receipts decelerate or Mainland brand advertising budgets pull back.",
        ),
        "long": (
            "WeChat super-app engagement, higher-margin mini-games, and cloud AI tooling compound structural operating leverage over 6-12 months.",
            "Renewed domestic gaming regulatory caps or sustained erosion in WeChat commercial ad load.",
        ),
    },
    ("0700.HK", "Momentum Analyst"): {
        "medium": (
            "Steady Southbound Stock Connect inflows and clean support above HK$374.20 SMA50 point to continued relative outperformance vs ^HSI.",
            "Weekly breakdown below HK$372.00 on rising turnover breaks the intermediate uptrend.",
        ),
        "long": (
            "Constructive relative strength vs Hong Kong internet peers holds, though broader ^HSI index beta limits standalone 6-12m trend conviction.",
            "Persistent Southbound Connect outflows push shares back into a multi-month range below HK$360.",
        ),
    },
    ("0700.HK", "Value Analyst"): {
        "medium": (
            "Active daily share repurchases and expanding gross-margin mix provide a steady 1-3m earnings-per-share tailwind into interim results.",
            "Operating cash flow slows unexpectedly or daily buyback pace drops materially below guidance.",
        ),
        "long": (
            "At 17.6x P/E with a HK$100B+ annual buyback program, shrinking share count and high FCF yield drive compelling 6-12m compounding.",
            "Free cash flow conversion contracts sharply or management scales back capital-return commitments.",
        ),
    },
    ("0700.HK", "Risk Analyst"): {
        "medium": (
            "Mainland consumer softness and CNH FX volatility temper 1-3m multiple re-rating even as company-specific margins stay resilient.",
            "Broader ^HSI macro risk-off selloff overwhelms earnings beats and daily repurchase support.",
        ),
        "long": (
            "Balance-sheet strength and ecosystem moat cushion downside, while macro stimulus cadence dictates the speed of 6-12m valuation recovery.",
            "Prolonged Mainland consumption weakness weighs on fintech payment volumes and ad pricing.",
        ),
    },
    # ── 9988.HK ──────────────────────────────────────────────────────────────
    ("9988.HK", "Supply Chain Analyst"): {
        "medium": (
            "Accelerating enterprise adoption of Alibaba Cloud AI inference workloads and merchant software fees support gradual 1-3m margin stabilization.",
            "Core Taobao and Tmall customer-management revenue slips back into negative YoY growth.",
        ),
        "long": (
            "Public-cloud AI infrastructure scale and international commerce narrowing losses improve consolidated earnings quality over 6-12 months.",
            "Cloud revenue growth stalls below double digits while domestic marketplace take rates keep falling.",
        ),
    },
    ("9988.HK", "Momentum Analyst"): {
        "medium": (
            "Price action beneath the HK$95.10 50-day SMA with soft RSI (44.5) favors waiting for base confirmation before adding 1-3m exposure.",
            "Break beneath prior quarterly lows confirms ongoing institutional distribution.",
        ),
        "long": (
            "Longer-term bottoming structure is still forming; durable trend-following upside requires reclaiming key moving averages on strong turnover.",
            "Sustained reclaim above HK$96.00 with expanding Southbound volume reverses the downtrend.",
        ),
    },
    ("9988.HK", "Value Analyst"): {
        "medium": (
            "Disciplined quarterly share repurchases and dividend yield provide a tangible valuation anchor ahead of next-quarter EBITA updates.",
            "Core commerce adjusted EBITA contracts sequentially on escalated promotional spending.",
        ),
        "long": (
            "At 13.4x P/E backed by a deep net-cash cushion, sustained buybacks and Cloud AI margin recovery offer asymmetric 6-12m re-rating upside.",
            "Core EBITA declines for two consecutive quarters and erodes consolidated free-cash-flow generation.",
        ),
    },
    ("9988.HK", "Risk Analyst"): {
        "medium": (
            "Intense domestic e-commerce subsidy competition across peer platforms clouds 1-3m take-rate visibility and caps upward EPS revisions.",
            "Clear GMV share stabilization pairs with quarterly marketplace EBITA beating consensus without fresh subsidies.",
        ),
        "long": (
            "Capital returns establish a valuation floor, yet prolonged competitive reinvestment restrains sustainable multiple expansion over 6-12 months.",
            "Escalating price wars force multi-year merchant subsidies that structurally compress consolidated margins.",
        ),
    },
    # ── 1299.HK ──────────────────────────────────────────────────────────────
    ("1299.HK", "Supply Chain Analyst"): {
        "medium": (
            "Healthy cross-border Hong Kong Mainland-visitor policy demand and ASEAN agency productivity support double-digit quarterly VONB growth.",
            "Mainland visitor arrivals to Hong Kong slow sharply or new-business margins narrow.",
        ),
        "long": (
            "Premier pan-Asian agency distribution and rising regional health-protection penetration compound embedded value across 6-12 months.",
            "Structural slowdown in Mainland China and Hong Kong premier agency recruitment or persistency.",
        ),
    },
    ("1299.HK", "Momentum Analyst"): {
        "medium": (
            "Tight consolidation near the HK$60.90 50-day SMA with muted turnover keeps 1-3m directional momentum range-bound.",
            "Decisive close below HK$59.00 breaks multi-week support and shifts momentum negative.",
        ),
        "long": (
            "Range-bound price structure offers limited standalone 6-12m technical edge compared with fundamental VONB and capital-return catalysts.",
            "High-volume breakout above HK$64.00 signals fresh institutional accumulation.",
        ),
    },
    ("1299.HK", "Value Analyst"): {
        "medium": (
            "Ongoing share buybacks and steady operating-profit-after-tax delivery support gradual multiple recovery into interim VONB disclosure.",
            "New-business value misses consensus or investment-return variance pressures quarterly surplus generation.",
        ),
        "long": (
            "Discounted price-to-embedded-value multiple, strong free-surplus generation, and disciplined capital returns underpin 6-12m compounding.",
            "Credit impairments emerge across the regional fixed-income portfolio or embedded-value growth stalls.",
        ),
    },
    ("1299.HK", "Risk Analyst"): {
        "medium": (
            "US and Hong Kong rate-curve volatility creates near-term mark-to-market noise across the investment book, capping 1-3m risk-adjusted edge.",
            "Sharp widening in regional sovereign and corporate credit spreads hits solvency buffer.",
        ),
        "long": (
            "High-quality regional franchise provides balance-sheet resilience, though rate and FX swings keep 6-12m multiple expansion measured.",
            "Persistent yield-curve inversion compresses new-business investment spreads in core Hong Kong and China markets.",
        ),
    },
}

_FALLBACK_HORIZON_COPY: dict[str, dict[str, tuple[str, str]]] = {
    "medium": {
        "BUY": (
            "Improving next-quarter earnings revisions and resilient operating margins support constructive 1-3m relative performance.",
            "Quarterly revenue guidance misses consensus or operating margins contract sequentially.",
        ),
        "HOLD": (
            "Balanced near-term catalysts and valuation discipline favor awaiting next-quarter guidance before sizing directional exposure.",
            "Forward earnings estimates inflect sharply lower or key technical support breaks on heavy volume.",
        ),
        "AVOID": (
            "Unfavorable near-term margin pressure and negative estimate revisions skew 1-3m risk/reward defensively.",
            "Quarterly execution surprises positively and triggers broad upward consensus revisions.",
        ),
        "NO_EDGE": (
            "Medium-term earnings catalysts and macro cross-currents are too evenly matched to justify an active 1-3m stance.",
            "Next-quarter guidance establishes a clear inflection in revenue growth or margin trajectory.",
        ),
    },
    "long": {
        "BUY": (
            "Durable competitive moat, strong free-cash-flow conversion, and disciplined capital allocation compound intrinsic value over 6-12 months.",
            "Multi-quarter return on invested capital deteriorates or core market share erodes structurally.",
        ),
        "HOLD": (
            "Sound franchise fundamentals anchor downside support, though current valuation multiple already prices in steady 6-12m execution.",
            "Sustained margin compression or deteriorating balance-sheet cash conversion undermines the valuation floor.",
        ),
        "AVOID": (
            "Structural competitive headwinds and uncertain cash-flow durability limit 6-12m valuation re-rating potential.",
            "Core profitability stabilizes across two consecutive quarters with improving free-cash-flow yield.",
        ),
        "NO_EDGE": (
            "Long-horizon valuation and structural growth drivers remain balanced without clear asymmetric 6-12m mispricing.",
            "A durable shift in free-cash-flow trajectory or valuation multiple creates a clearer risk/reward skew.",
        ),
    },
}


def _make_horizons(
    s_stance: str,
    m_stance: str,
    l_stance: str,
    conv: int,
    thesis: str,
    risk: str,
    *,
    ticker: str = "",
    agent_name: str = "",
) -> dict[str, Any]:
    specific = _HORIZON_NARRATIVES.get((ticker.upper(), agent_name), {})
    med_why, med_inv = specific.get(
        "medium",
        _FALLBACK_HORIZON_COPY["medium"].get(m_stance, _FALLBACK_HORIZON_COPY["medium"]["HOLD"]),
    )
    long_why, long_inv = specific.get(
        "long",
        _FALLBACK_HORIZON_COPY["long"].get(l_stance, _FALLBACK_HORIZON_COPY["long"]["HOLD"]),
    )
    return {
        "short": {
            "window": "5 trading days",
            "stance": s_stance,
            "conviction": conv,
            "why": thesis,
            "invalidated_if": risk,
        },
        "medium": {
            "window": "1-3 months",
            "stance": m_stance,
            "conviction": max(1, min(5, conv)),
            "why": med_why,
            "invalidated_if": med_inv,
        },
        "long": {
            "window": "6-12 months",
            "stance": l_stance,
            "conviction": max(1, min(5, conv - 1 if l_stance == "NO_EDGE" else conv)),
            "why": long_why,
            "invalidated_if": long_inv,
        },
    }


# Four archived multi-market sector synthesis memos (2 US + 2 HKEX) using
# Gemini Flash + local Ollama Qwen 2.5 routing across the six demo tickers.
DEMO_SECTOR_REPORTS: list[dict[str, Any]] = [
    {
        "sector_id": "ai_semiconductors",
        "sector_name": "AI & Semiconductors",
        "market": "us",
        "confidence_score": 9.0,
        "validation_status": "PASSED",
        "data_sufficiency": "sufficient",
        "news_used": 14,
        "hours_ago": 18,
        "tickers": ["NVDA"],
        "analysis": (
            "## THESIS\n"
            "AI accelerator demand remains supply-constrained through the next two quarters as TSMC CoWoS-L packaging expansions confirm durable hyperscaler GPU rack orders for NVDA [1].\n\n"
            "## KEY DEVELOPMENTS\n"
            "- Hyperscaler cloud capex revisions rose 14% YoY across the top four US data-center operators, keeping Blackwell rack lead times extended [2].\n"
            "- NVDA gross margins held above 70% in the latest Form 10-Q while networking attach rates (InfiniBand and Spectrum-X) expanded sequentially [1].\n"
            "- Sovereign AI cluster procurements added incremental non-hyperscaler order diversification without softening average selling prices [2].\n\n"
            "## SUPPLY CHAIN ANALYSIS\n"
            "Upstream wafer allocation checks at TSMC CoWoS-L and HBM3E memory packaging partners show high utilization into year-end [1]. "
            "Technicals remain constructive with NVDA holding above its 50-day SMA ($192.10) at neutral RSI (54.2), leaving room for institutional re-accumulation without stretched positioning [2].\n\n"
            "## RISK ASSESSMENT\n"
            "- Top-four hyperscaler customer concentration leaves revenue cadence sensitive to any pause in cloud AI capex guidance [1].\n"
            "- Tighter semiconductor export-licensing curbs or higher 10-year Treasury yields could compress the 31.4x trailing earnings multiple [3].\n\n"
            "## PRICE PREDICTIONS\n"
            "NVDA: BULLISH | Expected move: +3% to +6%\n"
            "- Reasoning: TSMC CoWoS wafer allocation checks and 70%+ data-center gross margins support upward near-term revisions.\n"
            "- Key risk: Break below the 50-day SMA ($192.10) on distribution volume or broader export-control restrictions.\n"
        ),
        "validation": (
            "All numerical price, RSI, SMA50, and Form 10-Q margin claims verified against primary SEC filings, "
            "Yahoo Finance OHLCV telemetry, and FRED DGS10 benchmarks. Zero ungrounded assertions flagged."
        ),
        "news_summary": (
            "Fourteen sector articles synthesized across hyperscaler capex disclosures, TSMC advanced-packaging capacity checks, "
            "and institutional flow updates [1][2]. Consensus points to sustained AI compute demand with manageable rate sensitivity [3]."
        ),
        "prices_snapshot": [
            {
                "ticker": "NVDA",
                "price": 196.40,
                "change_1w_pct": -2.4,
                "pe_ratio": 31.4,
                "currency": "USD",
            }
        ],
        "technicals_snapshot": [
            {
                "ticker": "NVDA",
                "price": 196.40,
                "rsi": 54.2,
                "macd_signal": "bullish_turn",
                "trend": "uptrend",
                "change_1w_pct": -2.4,
                "sma_20": 194.83,
                "sma_50": 192.10,
            }
        ],
        "filings_snapshot": [
            {
                "id": "rep-nvda-10q",
                "ticker": "NVDA",
                "form_type": "10-Q",
                "title": "NVDA Form 10-Q — Data Center Revenue & Gross Margin Disclosure",
                "url": "https://www.sec.gov/edgar/browse/?ticker=NVDA",
                "domain": "sec.gov",
                "source_type": "sec_filing",
                "section_path": "Part I > Item 2 — MD&A > Data Center Segment",
                "page_number": 14,
                "quote": "Data Center revenue expanded on Blackwell rack ramp while consolidated gross margins remained resilient above 70%.",
                "summary": "Primary SEC filing confirming data-center margin durability and hyperscaler compute demand.",
                "retrieval_method": "page_index",
                "published": "2026-06-05",
                "verified": True,
            }
        ],
        "news_snapshot": [
            {
                "id": "rep-nvda-supply",
                "title": "Hyperscaler AI Capex Revisions Lift TSMC CoWoS-L Allocation Visibility",
                "source": "Yahoo Finance",
                "domain": "finance.yahoo.com",
                "url": "https://finance.yahoo.com/quote/NVDA",
                "link": "https://finance.yahoo.com/quote/NVDA",
                "published": "2026-06-11",
                "summary": "Top cloud operators raised full-year AI server budgets by 14% YoY, keeping CoWoS wafer starts tightly booked.",
                "condensed_summary": "Hyperscaler capex revisions up 14% YoY confirm sustained GPU rack demand.",
                "quote": "Hyperscaler capex revisions up 14% YoY alongside expanding CoWoS-L packaging capacity.",
                "source_type": "web_news",
                "retrieval_method": "hybrid_rrf",
                "relevance": "high",
                "used_in_analysis": True,
                "verified": True,
            },
            {
                "id": "rep-nvda-macro",
                "title": "FRED 10-Year Treasury Yield (DGS10) Growth Multiple Check",
                "source": "FRED",
                "domain": "fred.stlouisfed.org",
                "url": "https://fred.stlouisfed.org/series/DGS10",
                "link": "https://fred.stlouisfed.org/series/DGS10",
                "published": "2026-06-11",
                "summary": "Benchmark SPY gained +1.15% over 5 trading days while 10Y yields kept semiconductor valuation multiples disciplined.",
                "condensed_summary": "Macro discount-rate anchor for high-growth semiconductor valuations.",
                "quote": "Elevated 10Y Treasury yields tighten growth multiples across high-beta semiconductor leaders.",
                "source_type": "fred_macro",
                "retrieval_method": "live_snapshot",
                "relevance": "medium",
                "used_in_analysis": True,
                "verified": True,
            },
        ],
        "timing_snapshot": {
            "total_seconds": 36.2,
            "steps": [
                {"name": "fetch", "seconds": 4.4},
                {"name": "summarize", "seconds": 5.8},
                {"name": "analyze", "seconds": 18.4},
                {"name": "validate", "seconds": 7.6},
            ],
        },
    },
    {
        "sector_id": "cloud_enterprise",
        "sector_name": "Cloud & Enterprise",
        "market": "us",
        "confidence_score": 8.0,
        "validation_status": "PASSED",
        "data_sufficiency": "sufficient",
        "news_used": 11,
        "hours_ago": 42,
        "tickers": ["MSFT"],
        "analysis": (
            "## THESIS\n"
            "Enterprise cloud demand and Microsoft 365 Copilot seat monetization continue compounding recurring cash flows for MSFT, offsetting stepped-up AI data-center depreciation [1].\n\n"
            "## KEY DEVELOPMENTS\n"
            "- Commercial remaining performance obligations (RPO) climbed double digits as multi-year Azure AI inference contracts expanded across regional clusters [1].\n"
            "- Free cash flow conversion remained above 30% with durable 40%+ operating margins defending MSFT's quality multiple [2].\n"
            "- Price trend stays constructive above the 50-day SMA ($431.80) with balanced RSI (58.6) and low realized volatility [2].\n\n"
            "## EVIDENCE\n"
            "SEC Form 10-Q segment disclosures show Azure AI workload utilization expanding sequentially as enterprise customers move from pilot deployments to production Copilot rollouts [1]. "
            "Relative strength against SPY remained positive over the trailing month with steady institutional sponsorship [2].\n\n"
            "## RISK ASSESSMENT\n"
            "- Accelerated server and data-center capex raises depreciation expense, risking 100+ bps of near-term operating-margin friction if Azure growth dips below 28% YoY [1].\n"
            "- Enterprise IT software seat optimization could slow incremental M365 ARPU expansion if macro growth softens [2].\n\n"
            "## PRICE PREDICTIONS\n"
            "MSFT: BULLISH | Expected move: +1.5% to +3.5%\n"
            "- Reasoning: Expanding Azure AI inference utilization, double-digit commercial backlog, and 30%+ FCF conversion underpin quality compounding.\n"
            "- Key risk: Constant-currency Azure growth decelerating below 28% YoY or loss of $432 SMA50 support.\n"
        ),
        "validation": (
            "All Azure backlog, FCF conversion, and technical support checks verified against SEC MSFT 10-Q/10-K filings "
            "and Yahoo Finance market telemetry. Validation passed with zero warnings."
        ),
        "news_summary": (
            "Eleven enterprise cloud reports reviewed covering Azure AI cluster bring-up, Copilot seat renewal surveys, "
            "and hyperscaler capex-to-revenue trajectories [1][2]."
        ),
        "prices_snapshot": [
            {
                "ticker": "MSFT",
                "price": 442.10,
                "change_1w_pct": 1.2,
                "pe_ratio": 33.8,
                "currency": "USD",
            }
        ],
        "technicals_snapshot": [
            {
                "ticker": "MSFT",
                "price": 442.10,
                "rsi": 58.6,
                "macd_signal": "positive",
                "trend": "uptrend",
                "change_1w_pct": 1.2,
                "sma_20": 438.56,
                "sma_50": 431.80,
            }
        ],
        "filings_snapshot": [
            {
                "id": "rep-msft-10q",
                "ticker": "MSFT",
                "form_type": "10-Q",
                "title": "MSFT Form 10-Q — Intelligent Cloud & Commercial RPO Backlog",
                "url": "https://www.sec.gov/edgar/browse/?ticker=MSFT",
                "domain": "sec.gov",
                "source_type": "sec_filing",
                "section_path": "Part I > Item 2 — MD&A > Intelligent Cloud",
                "page_number": 16,
                "quote": "Enterprise cloud backlog rose double digits as Azure AI inference workloads expanded regional cluster utilization.",
                "summary": "Primary SEC disclosure detailing Azure growth drivers, Copilot monetization, and server capex cadence.",
                "retrieval_method": "page_index",
                "published": "2026-06-03",
                "verified": True,
            }
        ],
        "news_snapshot": [
            {
                "id": "rep-msft-copilot",
                "title": "Enterprise Copilot Monetization Supports MSFT Free Cash Flow Durability",
                "source": "Yahoo Finance",
                "domain": "finance.yahoo.com",
                "url": "https://finance.yahoo.com/quote/MSFT",
                "link": "https://finance.yahoo.com/quote/MSFT",
                "published": "2026-06-10",
                "summary": "Enterprise renewals point to expanding Copilot seat attach rates while free cash flow conversion stays above 30%.",
                "condensed_summary": "Steady enterprise cloud renewals and 30%+ FCF conversion offset AI infrastructure depreciation.",
                "quote": "Free cash flow conversion stays above 30% with positive 1-month relative strength vs SPY.",
                "source_type": "web_news",
                "retrieval_method": "hybrid_rrf",
                "relevance": "high",
                "used_in_analysis": True,
                "verified": True,
            }
        ],
        "timing_snapshot": {
            "total_seconds": 33.8,
            "steps": [
                {"name": "fetch", "seconds": 3.9},
                {"name": "summarize", "seconds": 5.4},
                {"name": "analyze", "seconds": 17.3},
                {"name": "validate", "seconds": 7.2},
            ],
        },
    },
    {
        "sector_id": "hk_china_tech",
        "sector_name": "HK China Tech",
        "market": "hk",
        "confidence_score": 8.0,
        "validation_status": "PASSED",
        "data_sufficiency": "sufficient",
        "news_used": 12,
        "hours_ago": 24,
        "tickers": ["0700.HK", "9988.HK"],
        "analysis": (
            "## THESIS\n"
            "Hong Kong internet leaders show widening fundamental dispersion: 0700.HK (Tencent 騰訊) pairs expanding high-margin gaming and WeChat Video Account ad mix with HK$100B+ buybacks, while 9988.HK (Alibaba 阿里巴巴) balances improving Cloud AI demand against persistent domestic e-commerce subsidy competition [1][2].\n\n"
            "## KEY DEVELOPMENTS\n"
            "- 0700.HK (Tencent 騰訊) outperformed ^HSI above its HK$374.20 50-day SMA backed by Southbound Stock Connect inflows and active daily share repurchases [1].\n"
            "- WeChat AI-targeted advertising inventory and evergreen mobile title billings lifted gross-margin mix ahead of interim results [1].\n"
            "- 9988.HK (Alibaba 阿里巴巴) saw steady enterprise adoption in Alibaba Cloud AI inference, though shares remained below their HK$95.10 SMA50 (RSI 44.5) amid intense peer marketplace promotions [2].\n\n"
            "## EVIDENCE\n"
            "HKEX filings verify sustained capital-return execution across both names: Tencent trades at 17.6x P/E with shrinking share count, while Alibaba's 13.4x P/E and deep net-cash cushion establish a medium-term valuation floor [1][2]. "
            "Second-hop bilingual retrieval confirmed resilient Mainland mini-game engagement alongside elevated promotional intensity across core retail marketplaces [3].\n\n"
            "## RISK ASSESSMENT\n"
            "- Mainland consumer softness and CNH FX volatility can cap Hang Seng Tech multiple expansion even when company-level cash flows beat expectations [3].\n"
            "- Renewed e-commerce subsidy escalation would delay 9988.HK core EBITA stabilization [2].\n\n"
            "## PRICE PREDICTIONS\n"
            "0700.HK: BULLISH | Expected move: +3% to +5%\n"
            "- Reasoning: High-margin WeChat Video Account ads, evergreen gaming billings, and HK$100B+ buybacks drive EPS compounding.\n"
            "- Key risk: Weekly close below HK$372.00 support or sudden pause in daily share repurchases.\n"
            "9988.HK: NEUTRAL | Expected move: -2% to +2%\n"
            "- Reasoning: Deep 13.4x valuation floor and Cloud AI momentum offset near-term e-commerce take-rate pressure below SMA50.\n"
            "- Key risk: Two consecutive quarters of core EBITA contraction from domestic promotional subsidies.\n"
        ),
        "validation": (
            "Bilingual HKEX filing quotes, Southbound Connect flow checks, and HKD technical levels verified across 0700.HK "
            "and 9988.HK. Validation passed cleanly with full source attribution."
        ),
        "news_summary": (
            "Twelve bilingual Hong Kong & Mainland internet articles synthesized covering Tencent (騰訊) gaming/WeChat monetization, "
            "Alibaba (阿里巴巴) Cloud AI adoption, and Southbound Stock Connect institutional positioning [1][2][3]."
        ),
        "prices_snapshot": [
            {
                "ticker": "0700.HK",
                "price": 388.40,
                "change_1w_pct": 0.9,
                "pe_ratio": 17.6,
                "currency": "HKD",
            },
            {
                "ticker": "9988.HK",
                "price": 92.50,
                "change_1w_pct": -1.6,
                "pe_ratio": 13.4,
                "currency": "HKD",
            },
        ],
        "technicals_snapshot": [
            {
                "ticker": "0700.HK",
                "price": 388.40,
                "rsi": 56.8,
                "macd_signal": "positive",
                "trend": "uptrend",
                "change_1w_pct": 0.9,
                "sma_20": 385.29,
                "sma_50": 374.20,
            },
            {
                "ticker": "9988.HK",
                "price": 92.50,
                "rsi": 44.5,
                "macd_signal": "bearish_drift",
                "trend": "consolidation",
                "change_1w_pct": -1.6,
                "sma_20": 91.76,
                "sma_50": 95.10,
            },
        ],
        "filings_snapshot": [
            {
                "id": "rep-0700-hkex",
                "ticker": "0700.HK",
                "form_type": "HKEX Interim",
                "title": "0700.HK Tencent (騰訊) HKEX Filing — Share Repurchase & Segment Margin Mix",
                "url": "https://www1.hkexnews.hk/search/titlesearch.xhtml?stock=0700",
                "domain": "hkexnews.hk",
                "source_type": "sec_filing",
                "section_path": "Management Discussion & Analysis > Value-Added Services & Online Advertising",
                "page_number": 8,
                "quote": "Ongoing HK$100B+ share repurchase program shrinks diluted share count as WeChat Video Accounts lift gross margins.",
                "summary": "HKEX filing verifying Tencent buyback pace and higher-margin advertising mix.",
                "retrieval_method": "page_index",
                "published": "2026-06-04",
                "verified": True,
            },
            {
                "id": "rep-9988-hkex",
                "ticker": "9988.HK",
                "form_type": "HKEX Interim",
                "title": "9988.HK Alibaba (阿里巴巴) HKEX Filing — Cloud Intelligence & Capital Return",
                "url": "https://www1.hkexnews.hk/search/titlesearch.xhtml?stock=9988",
                "domain": "hkexnews.hk",
                "source_type": "sec_filing",
                "section_path": "Management Discussion & Analysis > Cloud Intelligence Group",
                "page_number": 11,
                "quote": "Alibaba Cloud AI inference adoption expanded steadily alongside disciplined quarterly buybacks and dividends.",
                "summary": "HKEX disclosure detailing Cloud AI growth and marketplace reinvestment balance.",
                "retrieval_method": "page_index",
                "published": "2026-06-04",
                "verified": True,
            },
        ],
        "news_snapshot": [
            {
                "id": "rep-hk-tech-connect",
                "title": "Southbound Connect Flows Favor Tencent While HK E-Commerce Peers Defend Share",
                "source": "South China Morning Post",
                "domain": "scmp.com",
                "url": "https://finance.yahoo.com/quote/0700.HK",
                "link": "https://finance.yahoo.com/quote/0700.HK",
                "published": "2026-06-11",
                "summary": "Institutional Southbound allocations favored high-margin gaming and buyback visibility in 0700.HK over promotional retail competition.",
                "condensed_summary": "Steady Southbound Connect inflows back 0700.HK outperformance vs ^HSI.",
                "quote": "Steady Southbound Connect inflows support Tencent above HK$374.20 SMA50 while e-commerce subsidies linger.",
                "source_type": "web_news",
                "retrieval_method": "hybrid_rrf",
                "relevance": "high",
                "used_in_analysis": True,
                "verified": True,
            }
        ],
        "timing_snapshot": {
            "total_seconds": 41.5,
            "steps": [
                {"name": "fetch", "seconds": 5.2},
                {"name": "summarize", "seconds": 6.8},
                {"name": "analyze", "seconds": 21.1},
                {"name": "validate", "seconds": 8.4},
            ],
        },
    },
    {
        "sector_id": "hk_financials",
        "sector_name": "HK Financials",
        "market": "hk",
        "confidence_score": 7.0,
        "validation_status": "PASSED (1 warning)",
        "data_sufficiency": "sufficient",
        "news_used": 9,
        "hours_ago": 54,
        "tickers": ["1299.HK"],
        "analysis": (
            "## THESIS\n"
            "Pan-Asian life insurance fundamentals for 1299.HK (AIA 友邦) remain underpinned by steady Mainland-visitor policy demand and discounted embedded-value pricing, though US/HK yield-curve swings cap near-term directional momentum [1][2].\n\n"
            "## KEY DEVELOPMENTS\n"
            "- Value of New Business (VONB) maintained healthy double-digit growth across Hong Kong cross-border and ASEAN agency channels [1].\n"
            "- 1299.HK trades near its HK$60.90 50-day SMA with neutral RSI (51.0) and narrow 5-day volatility, reflecting range-bound institutional positioning [2].\n"
            "- Ongoing share buybacks and a discounted price-to-embedded-value multiple support 6-12m compounding [1].\n\n"
            "## MACROECONOMIC CONTEXT\n"
            "Higher US and Hong Kong benchmark yields create quarterly mark-to-market noise across fixed-income investment books while supporting long-run reinvestment spreads [2]. "
            "Until regional rate curves stabilize or interim solvency updates clarify bond-book unrealized moves, short-horizon technical edge remains muted [2].\n\n"
            "## RISK ASSESSMENT\n"
            "- A slowdown in Mainland visitor arrivals to Hong Kong would directly weigh on high-margin cross-border VONB [1].\n"
            "- Credit-spread widening across regional sovereign or corporate bond holdings could pressure near-term surplus generation [2].\n\n"
            "## PRICE PREDICTIONS\n"
            "1299.HK: NEUTRAL | Expected move: -1.5% to +2.0%\n"
            "- Reasoning: Resilient cross-border VONB and buyback support offset muted technical momentum and regional yield-curve mark-to-market noise.\n"
            "- Key risk: Breakdown below HK$59.00 support or sharp drop in Mainland visitor policy sales.\n"
        ),
        "validation": (
            "PASSED (1 warning): Core HKEX VONB growth, P/E (14.2x), and HK$60.90 SMA50 verified against primary filings "
            "and market telemetry. Warning: regional fixed-income mark-to-market sensitivity relies on prior-quarter portfolio "
            "duration disclosure pending upcoming interim release."
        ),
        "news_summary": (
            "Nine regional insurance and rate-regime articles reviewed covering AIA Group (友邦) Hong Kong Mainland-visitor "
            "policy volume, ASEAN agency margins, and US/HK sovereign yield curves [1][2]."
        ),
        "prices_snapshot": [
            {
                "ticker": "1299.HK",
                "price": 61.80,
                "change_1w_pct": 0.4,
                "pe_ratio": 14.2,
                "currency": "HKD",
            }
        ],
        "technicals_snapshot": [
            {
                "ticker": "1299.HK",
                "price": 61.80,
                "rsi": 51.0,
                "macd_signal": "neutral",
                "trend": "range_bound",
                "change_1w_pct": 0.4,
                "sma_20": 61.31,
                "sma_50": 60.90,
            }
        ],
        "filings_snapshot": [
            {
                "id": "rep-1299-hkex",
                "ticker": "1299.HK",
                "form_type": "HKEX Operational Update",
                "title": "1299.HK AIA Group (友邦) HKEX Filing — VONB & Capital Return Update",
                "url": "https://www1.hkexnews.hk/search/titlesearch.xhtml?stock=1299",
                "domain": "hkexnews.hk",
                "source_type": "sec_filing",
                "section_path": "Business Highlights > Value of New Business (VONB)",
                "page_number": 6,
                "quote": "Cross-border Hong Kong Mainland-visitor demand and ASEAN agency productivity delivered steady VONB expansion.",
                "summary": "HKEX operational release confirming VONB trajectory and share buyback execution.",
                "retrieval_method": "page_index",
                "published": "2026-06-02",
                "verified": True,
            }
        ],
        "news_snapshot": [
            {
                "id": "rep-1299-rates",
                "title": "US & HK Yield Curves Keep Asian Life Insurer Multiples Range-Bound",
                "source": "FRED / Yahoo Finance",
                "domain": "fred.stlouisfed.org",
                "url": "https://fred.stlouisfed.org/series/DGS10",
                "link": "https://fred.stlouisfed.org/series/DGS10",
                "published": "2026-06-11",
                "summary": "Rate-curve volatility weighs on short-term insurer mark-to-market sentiment despite healthy underwriting spreads.",
                "condensed_summary": "Regional yield volatility keeps 1299.HK range-bound near HK$60.90 SMA50.",
                "quote": "Higher US and Hong Kong yields create near-term investment portfolio mark-to-market sensitivity.",
                "source_type": "fred_macro",
                "retrieval_method": "live_snapshot",
                "relevance": "high",
                "used_in_analysis": True,
                "verified": True,
            }
        ],
        "timing_snapshot": {
            "total_seconds": 31.4,
            "steps": [
                {"name": "fetch", "seconds": 3.8},
                {"name": "summarize", "seconds": 4.9},
                {"name": "analyze", "seconds": 15.8},
                {"name": "validate", "seconds": 6.9},
            ],
        },
    },
]

DEMO_REPORT_SECTOR_IDS: tuple[str, ...] = tuple(
    spec["sector_id"] for spec in DEMO_SECTOR_REPORTS
)


def _is_seeded_demo_report(pipeline_state_val: Any) -> bool:
    """Return True if a reports.pipeline_state payload carries the demo seed marker."""
    parsed = pipeline_state_val
    if isinstance(parsed, str):
        try:
            parsed = json.loads(parsed)
        except (json.JSONDecodeError, ValueError):
            return False
    return isinstance(parsed, dict) and parsed.get("seed_marker") == DEMO_REPORT_MARKER


# Per-ticker base data-quality inputs (aligned with workflows/nodes.py score_node caps:
# news_coverage<=2.5, price_data<=2.0, technicals<=1.0, filings<=0.5,
# macro_data<=1.0, source_diversity<=1.0, validation<=2.0).
_TICKER_EVIDENCE_BASE: dict[str, dict[str, float]] = {
    "NVDA":    {"news_coverage": 2.3, "price_data": 2.0, "technicals": 1.0, "filings": 0.5, "macro_data": 0.85, "source_diversity": 0.85},
    "MSFT":    {"news_coverage": 2.1, "price_data": 2.0, "technicals": 1.0, "filings": 0.5, "macro_data": 0.85, "source_diversity": 0.80},
    "LLY":     {"news_coverage": 1.9, "price_data": 2.0, "technicals": 0.9, "filings": 0.5, "macro_data": 0.75, "source_diversity": 0.75},
    "0700.HK": {"news_coverage": 2.0, "price_data": 2.0, "technicals": 1.0, "filings": 0.5, "macro_data": 0.75, "source_diversity": 0.80},
    "9988.HK": {"news_coverage": 1.8, "price_data": 2.0, "technicals": 0.9, "filings": 0.4, "macro_data": 0.70, "source_diversity": 0.70},
    "1299.HK": {"news_coverage": 1.6, "price_data": 2.0, "technicals": 0.8, "filings": 0.4, "macro_data": 0.75, "source_diversity": 0.65},
}

# Per-specialist lens adjustments reflecting each desk's evidence mix & validation score.
_AGENT_EVIDENCE_DELTA: dict[str, dict[str, float]] = {
    "Supply Chain Analyst": {"news_coverage": 0.0,  "source_diversity": 0.00,  "validation": 1.80},
    "Value Analyst":        {"news_coverage": -0.15, "source_diversity": -0.05, "validation": 1.85},
    "Momentum Analyst":     {"news_coverage": -0.35, "source_diversity": -0.15, "validation": 1.55},
    "Risk Analyst":         {"news_coverage": -0.45, "source_diversity": -0.10, "validation": 1.40},
}


def _demo_evidence_profile(ticker: str, agent_name: str) -> tuple[float, dict[str, float]]:
    """Compute math-consistent confidence (0..1) and 7-dimension breakdown matching score_node."""
    base = _TICKER_EVIDENCE_BASE.get(
        ticker.upper(),
        {"news_coverage": 1.8, "price_data": 2.0, "technicals": 0.9, "filings": 0.5, "macro_data": 0.8, "source_diversity": 0.75},
    )
    delta = _AGENT_EVIDENCE_DELTA.get(
        agent_name,
        {"news_coverage": 0.0, "source_diversity": 0.0, "validation": 1.7},
    )
    breakdown = {
        "news_coverage": round(max(0.5, min(2.5, base["news_coverage"] + delta["news_coverage"])), 2),
        "price_data": round(base["price_data"], 2),
        "technicals": round(base["technicals"], 2),
        "filings": round(base["filings"], 2),
        "macro_data": round(base["macro_data"], 2),
        "source_diversity": round(max(0.25, min(1.0, base["source_diversity"] + delta["source_diversity"])), 2),
        "validation": round(max(0.0, min(2.0, delta["validation"])), 2),
    }
    total_pts = min(round(sum(breakdown.values()), 1), 10.0)
    confidence = round(total_pts / 10.0, 2)
    return confidence, breakdown


async def seed_demo(user_email: str = "dev@local", reset: bool = False) -> dict[str, int]:
    """Seed realistic multi-market demo data. Idempotent unless ``reset=True``."""
    engine = init_engine()
    try:
        await create_all_tables(engine)
        await agent_repo.ensure_builtin_agents_for_engine(engine)

        async with engine.begin() as conn:
            existing_demo = (
                await conn.execute(
                    select(pipeline_runs.c.run_id)
                    .where(pipeline_runs.c.run_id.like(f"{DEMO_PREFIX}%"))
                    .where(pipeline_runs.c.user_email == user_email)
                    .limit(1)
                )
            ).first()

            if existing_demo and not reset:
                return {"skipped": 1, "tickers": 0, "cards": 0, "verdicts": 0, "reports": 0}

            if reset:
                demo_card_ids = [
                    row[0]
                    for row in (
                        await conn.execute(
                            select(signal_cards.c.id)
                            .where(signal_cards.c.run_id.like(f"{DEMO_PREFIX}%"))
                            .where(signal_cards.c.user_email == user_email)
                        )
                    ).all()
                ]
                if demo_card_ids:
                    await conn.execute(
                        delete(predictions).where(predictions.c.signal_card_id.in_(demo_card_ids))
                    )
                demo_report_ids = [
                    row[0]
                    for row in (
                        await conn.execute(
                            select(reports.c.id, reports.c.pipeline_state)
                            .where(reports.c.user_email == user_email)
                            .where(reports.c.sector_id.in_(DEMO_REPORT_SECTOR_IDS))
                        )
                    ).all()
                    if _is_seeded_demo_report(row[1])
                ]
                if demo_report_ids:
                    await conn.execute(
                        delete(predictions).where(predictions.c.report_id.in_(demo_report_ids))
                    )
                    await conn.execute(
                        delete(reports).where(reports.c.id.in_(demo_report_ids))
                    )
                await conn.execute(
                    delete(signal_cards)
                    .where(signal_cards.c.run_id.like(f"{DEMO_PREFIX}%"))
                    .where(signal_cards.c.user_email == user_email)
                )
                await conn.execute(
                    delete(chief_verdicts)
                    .where(chief_verdicts.c.run_id.like(f"{DEMO_PREFIX}%"))
                    .where(chief_verdicts.c.user_email == user_email)
                )
                await conn.execute(
                    delete(run_stage_metrics).where(run_stage_metrics.c.run_id.like(f"{DEMO_PREFIX}%"))
                )
                await conn.execute(
                    delete(run_stats).where(run_stats.c.run_id.like(f"{DEMO_PREFIX}%"))
                )
                await conn.execute(
                    delete(pipeline_runs)
                    .where(pipeline_runs.c.run_id.like(f"{DEMO_PREFIX}%"))
                    .where(pipeline_runs.c.user_email == user_email)
                )

            builtin_rows = await agent_repo.list_agents(conn)
            agent_id_by_name = {row.name: row.id for row in builtin_rows}

            now = datetime.now(timezone.utc)
            base_created = now - timedelta(days=9)

            cards_created = 0
            verdicts_created = 0

            for t_idx, item in enumerate(DEMO_TICKERS):
                ticker = item["ticker"]
                created_at = base_created + timedelta(hours=t_idx * 3)
                checked_at = created_at + timedelta(days=7)

                await watchlist_repo.add(
                    conn,
                    user_email,
                    ticker,
                    notes=item["notes"],
                    sector_id=item["sector_id"],
                )

                actual_change = round(
                    ((item["price_after"] - item["price_entry"]) / item["price_entry"]) * 100.0, 2
                )
                excess_ret = round(actual_change - item["bench_ret"], 2)

                analyst_views_for_horizon: list[dict[str, Any]] = []
                analyst_snapshot: list[dict[str, Any]] = []
                last_run_id = ""

                for a_idx, spec in enumerate(item["cards"]):
                    (
                        agent_name, signal, conviction, s_st, m_st, l_st,
                        one_line, catalyst, risk,
                    ) = spec
                    agent_id = agent_id_by_name.get(agent_name)
                    run_id = f"{DEMO_PREFIX}{ticker.lower().replace('.', '-')}-{a_idx}"
                    last_run_id = run_id

                    horizons = _make_horizons(
                        s_st,
                        m_st,
                        l_st,
                        conviction,
                        one_line,
                        risk,
                        ticker=ticker,
                        agent_name=agent_name,
                    )
                    analyst_views_for_horizon.append({
                        "name": agent_name,
                        "horizons": horizons,
                        "hit_rate": 0.62 if agent_name in ("Supply Chain Analyst", "Value Analyst") else 0.55,
                        "hit_rates": {5: 0.60, 63: 0.65, 252: 0.68},
                    })
                    analyst_snapshot.append({
                        "agent_name": agent_name,
                        "signal": signal,
                        "conviction": conviction,
                    })

                    prob_up = 0.66 if signal == "BULLISH" else (0.34 if signal == "BEARISH" else 0.50)
                    exp_move = 2.6 if signal == "BULLISH" else (-2.4 if signal == "BEARISH" else 0.3)

                    specialist_model, prompt_tokens, completion_tokens, run_cost_usd = (
                        _demo_run_telemetry(t_idx, agent_name)
                    )
                    demo_confidence, demo_confidence_breakdown = _demo_evidence_profile(
                        ticker, agent_name
                    )
                    demo_sources = _make_demo_sources(ticker, item, catalyst, agent_name)
                    demo_claims = _make_demo_numerical_claims(ticker, item)
                    is_hk = ticker.endswith(".HK")
                    price_entry = item["price_entry"]
                    sma_50 = item["sma_50"]
                    raw_state = {
                        "analysis_text": (
                            f"## SIGNAL CARD\nSignal: {signal}\nConviction: {conviction}/5\n"
                            f"One-line thesis: {one_line}\n\n"
                            f"## THESIS\n{one_line} [1]\n\n"
                            f"## KEY CATALYST\n{catalyst} [2]\n\n"
                            f"## RISKS TO THE VIEW\n{risk} [3]\n\n"
                            f"## MEMORY & CALIBRATION\nPrior {agent_name} regime review checked against SMA50 ({item['sma_50']:.2f}) [4].\n"
                        ),
                        "news_summary": catalyst,
                        "data_sufficiency": "sufficient",
                        "sufficiency_reasoning": "Price, technicals, fundamentals, PageIndex filings, and episodic memory present.",
                        "rag_metadata": {
                            "retrieval_mode": "agentic_hybrid_pageindex",
                            "total_results": 4,
                            "news_hits": 1,
                            "filing_hits": 1,
                            "analysis_hits": 1,
                            "page_index_hits": 1,
                            "hybrid_hits": 1,
                            "memory_hits": 1,
                            "second_hop_triggers": 1 if ticker.endswith(".HK") else 0,
                            "same_ticker_share": 1.0,
                            "citation_grounding_rate": 1.0,
                        },
                        "prices": [{
                            "ticker": ticker,
                            "price": price_entry,
                            "pe_ratio": item["pe_ratio"],
                            "market_cap": item["market_cap"],
                            "change_1w_pct": item["change_1w_prior"],
                            "currency": "HKD" if is_hk else "USD",
                        }],
                        "technicals": [{
                            "ticker": ticker,
                            "current_price": price_entry,
                            "sma_20": round(price_entry * 0.992, 2),
                            "sma_50": sma_50,
                            "support_level": round(min(price_entry, sma_50) * 0.97, 2),
                            "resistance_level": round(max(price_entry, sma_50) * 1.055, 2),
                            "rsi_14": item["rsi"],
                        }],
                        "horizons": horizons,
                        "confidence_breakdown": demo_confidence_breakdown,
                        "total_llm_prompt_tokens": prompt_tokens,
                        "total_llm_completion_tokens": completion_tokens,
                        "llm_model": specialist_model,
                        "conviction_stated": True,
                    }

                    card_res = await conn.execute(
                        insert(signal_cards)
                        .values(
                            ticker=ticker,
                            run_id=run_id,
                            agent_id=agent_id,
                            signal=signal,
                            conviction=conviction,
                            one_line=one_line,
                            key_catalyst=catalyst,
                            key_risk=risk,
                            confidence=demo_confidence,
                            signal_type="FUNDAMENTAL_SHIFT" if agent_name == "Value Analyst" else "MEDIA_NARRATIVE",
                            validation_score="PASSED",
                            supply_chain_impact=[],
                            sources=demo_sources,
                            numerical_claims=demo_claims,
                            sector_context={"sector_id": item["sector_id"]},
                            raw_pipeline_state=raw_state,
                            created_at=created_at,
                            status="active",
                            user_email=user_email,
                        )
                        .returning(signal_cards.c.id)
                    )
                    card_id = int(card_res.scalar_one())
                    cards_created += 1

                    await conn.execute(
                        insert(pipeline_runs).values(
                            run_id=run_id,
                            ticker=ticker,
                            sector_id=item["sector_id"],
                            agent_id=agent_id,
                            agent_name=agent_name,
                            status="completed",
                            current_node="save",
                            created_at=created_at,
                            started_at=created_at,
                            finished_at=created_at + timedelta(seconds=24 + a_idx * 3),
                            signal_card_id=card_id,
                            node_executions=[
                                {"node": "fetch", "status": "completed"},
                                {"node": "analyze", "status": "completed"},
                                {"node": "validate", "status": "completed"},
                                {"node": "score", "status": "completed"},
                                {"node": "save", "status": "completed"},
                            ],
                            user_email=user_email,
                            llm_prompt_tokens=prompt_tokens,
                            llm_completion_tokens=completion_tokens,
                            llm_model=specialist_model,
                        )
                    )

                    # Resolved 5-trading-day prediction row
                    pred_hit = is_correct(signal, actual_change)
                    await conn.execute(
                        insert(predictions).values(
                            signal_card_id=card_id,
                            ticker=ticker,
                            price_at_report=item["price_entry"],
                            change_1w_at_report=item["change_1w_prior"],
                            price_1w_later=item["price_after"],
                            actual_change_1w=actual_change,
                            checked_at=checked_at,
                            prediction_correct=pred_hit,
                            ai_direction=signal,
                            ai_predicted_change=f"{exp_move:+.1f}%",
                            ai_reasoning=one_line,
                            ai_risk=risk,
                            probability_up=prob_up,
                            expected_move_pct=exp_move,
                            horizon_days=5,
                            model=specialist_model,
                            prompt_version="v2-grounded",
                            benchmark_ticker=item["benchmark"],
                            benchmark_return_5d=item["bench_ret"],
                            excess_return_5d=excess_ret,
                            realized_vol_5d=2.1,
                            resolution_status="resolved",
                            user_email=user_email,
                        )
                    )

                    # Observability per-stage metrics + run_stats (sums match run totals)
                    sum_p = round(prompt_tokens * 0.23)
                    val_p = round(prompt_tokens * 0.16)
                    ana_p = prompt_tokens - sum_p - val_p
                    sum_c = round(completion_tokens * 0.24)
                    val_c = round(completion_tokens * 0.17)
                    ana_c = completion_tokens - sum_c - val_c
                    for s_node, dur, p_tok, c_tok in (
                        ("fetch", 3.4, 0, 0),
                        ("summarize", 2.8, sum_p, sum_c),
                        ("analyze", 12.5, ana_p, ana_c),
                        ("validate", 4.1, val_p, val_c),
                        ("score", 0.1, 0, 0),
                    ):
                        await conn.execute(
                            insert(run_stage_metrics).values(
                                run_id=run_id,
                                node_name=s_node,
                                started_at=created_at.isoformat(),
                                finished_at=(created_at + timedelta(seconds=dur)).isoformat(),
                                duration_seconds=dur,
                                slot_wait_ms=45 if p_tok else 0,
                                prompt_tokens=p_tok,
                                completion_tokens=c_tok,
                                retries=0,
                                model=specialist_model if p_tok else "",
                                outcome="ok",
                            )
                        )
                    await conn.execute(
                        insert(run_stats).values(
                            run_id=run_id,
                            articles_by_source=json.dumps({"Yahoo Finance": 4, "Reuters": 3}),
                            relevance_mix=json.dumps({"ticker": 5, "sector": 2}),
                            retrieval_hits=5,
                            retrieval_scores=json.dumps([0.84, 0.79, 0.73]),
                            same_ticker_share=0.92,
                            sufficiency="sufficient",
                            refetch_count=0,
                            reanalyze_count=0,
                            validation_status="PASSED",
                            signal=signal,
                            duration_seconds=22.9,
                            cost_usd=run_cost_usd,
                            created_at=created_at.isoformat(),
                        )
                    )

                # Weighted House Verdict using deterministic combine_horizon_stances()
                house_horizons = combine_horizon_stances(analyst_views_for_horizon)
                short_block = house_horizons["short"]
                short_stance = short_block["stance"]
                action_map = {"BUY": "BUY", "AVOID": "SELL", "HOLD": "HOLD", "NO_EDGE": "NO_EDGE"}
                house_action = action_map.get(short_stance, "HOLD")
                verdict_hit = None if house_action == "NO_EDGE" else is_correct(house_action, actual_change)

                await conn.execute(
                    insert(chief_verdicts).values(
                        ticker=ticker,
                        run_id=last_run_id,
                        user_email=user_email,
                        action=house_action,
                        conviction=short_block["conviction"],
                        deciding_reason=short_block["why"],
                        summary=(
                            f"Weighted house stance across 4 specialist analysts: "
                            f"Short={house_horizons['short']['stance']}, "
                            f"Medium={house_horizons['medium']['stance']}, "
                            f"Long={house_horizons['long']['stance']}."
                        ),
                        agreement="mixed",
                        dissent="Risk and valuation views weighed against momentum and supply chain.",
                        risk_assessment=short_block["invalidated_if"],
                        analyst_count=len(analyst_snapshot),
                        analyst_snapshot=analyst_snapshot,
                        price_at_verdict=item["price_entry"],
                        price_at_verdict_at=created_at,
                        price_1w_later=item["price_after"],
                        actual_change_1w=actual_change,
                        checked_at=checked_at,
                        verdict_correct=verdict_hit,
                        horizon_days=5,
                        probability_up=0.62 if house_action == "BUY" else (0.38 if house_action == "SELL" else 0.50),
                        expected_move_pct=2.0 if house_action == "BUY" else (-2.0 if house_action == "SELL" else 0.0),
                        benchmark_ticker=item["benchmark"],
                        benchmark_return_5d=item["bench_ret"],
                        excess_return_5d=excess_ret,
                        resolution_status="resolved",
                        horizons=house_horizons,
                        created_at=created_at,
                    )
                )
                verdicts_created += 1

            # Seed 4 archived multi-market sector synthesis memos (2 US + 2 HKEX)
            reports_created = 0
            for spec in DEMO_SECTOR_REPORTS:
                report_created_at = now - timedelta(hours=spec["hours_ago"])
                await conn.execute(
                    insert(reports).values(
                        sector_id=spec["sector_id"],
                        sector_name=spec["sector_name"],
                        created_at=report_created_at,
                        status="active",
                        analysis=spec["analysis"],
                        validation=spec["validation"],
                        news_summary=spec["news_summary"],
                        confidence_score=spec["confidence_score"],
                        validation_status=spec["validation_status"],
                        data_sufficiency=spec["data_sufficiency"],
                        news_used=spec["news_used"],
                        prices_snapshot=spec["prices_snapshot"],
                        technicals_snapshot=spec["technicals_snapshot"],
                        news_snapshot=spec["news_snapshot"],
                        filings_snapshot=spec["filings_snapshot"],
                        timing_snapshot=spec["timing_snapshot"],
                        pipeline_state={
                            "seed_marker": DEMO_REPORT_MARKER,
                            "demo_run_id": f"{DEMO_PREFIX}report-{spec['sector_id']}",
                            "market": spec["market"],
                            "tickers": spec["tickers"],
                            "model_routing": "gemini-2.5-flash + ollama/qwen2.5:14b",
                        },
                        user_email=user_email,
                    )
                )
                reports_created += 1

            # Populate deterministic metrics-driven Chief Strategist calibration lessons
            perf_summary = await build_performance(conn, user_email=user_email)
            lessons = build_metrics_lessons(perf_summary)
            if lessons:
                await memory_repo.upsert_lessons(
                    conn,
                    user_email,
                    lessons,
                    sample_size=int((perf_summary.get("counts") or {}).get("scored") or 0),
                    hit_rate=perf_summary.get("hit_rate"),
                )

        return {
            "skipped": 0,
            "tickers": len(DEMO_TICKERS),
            "cards": cards_created,
            "verdicts": verdicts_created,
            "reports": reports_created,
        }
    finally:
        await dispose_engine()


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed MarketPulse with zero-cost US & HK demo data.")
    parser.add_argument("--user-email", default=os.getenv("AUTH_BYPASS_EMAIL", "dev@local"))
    parser.add_argument("--db-url", default="", help="Override DATABASE_URL (e.g. sqlite+aiosqlite:///./dev.db)")
    parser.add_argument("--reset", action="store_true", help="Replace existing demo-seed rows before inserting")
    args = parser.parse_args()

    if args.db_url:
        settings.database_url = args.db_url

    result = asyncio.run(seed_demo(user_email=args.user_email, reset=args.reset))
    if result.get("skipped"):
        print(f"Demo data already present for {args.user_email} (pass --reset to re-seed).")
    else:
        print(
            f"Seeded MarketPulse demo for {args.user_email}: "
            f"{result['tickers']} US/HK tickers, {result['cards']} specialist signal cards, "
            f"{result['verdicts']} weighted house verdicts, "
            f"{result['reports']} archived sector reports."
        )


if __name__ == "__main__":
    main()
