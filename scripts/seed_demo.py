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
    run_stage_metrics,
    run_stats,
    signal_cards,
)
from app.services.accuracy_resolver import build_metrics_lessons  # noqa: E402
from app.services.horizon import combine_horizon_stances, is_correct  # noqa: E402
from app.services.performance import build_performance  # noqa: E402

DEMO_PREFIX = "demo-seed-"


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


def _make_horizons(s_stance: str, m_stance: str, l_stance: str, conv: int, thesis: str, risk: str) -> dict[str, Any]:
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
            "why": f"1-3m fundamental and relative-strength trend: {thesis}",
            "invalidated_if": f"Quarterly revisions reverse: {risk}",
        },
        "long": {
            "window": "6-12 months",
            "stance": l_stance,
            "conviction": max(1, min(5, conv - 1 if l_stance == "NO_EDGE" else conv)),
            "why": f"6-12m structural valuation and margin profile: {thesis}",
            "invalidated_if": f"Structural thesis breaks: {risk}",
        },
    }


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
                return {"skipped": 1, "tickers": 0, "cards": 0, "verdicts": 0}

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

                    horizons = _make_horizons(s_st, m_st, l_st, conviction, one_line, risk)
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

                    demo_sources = _make_demo_sources(ticker, item, catalyst, agent_name)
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
                            "price": item["price_entry"],
                            "market_cap": item["market_cap"],
                            "pe_ratio": item["pe_ratio"],
                            "change_1w_pct": item["change_1w_prior"],
                        }],
                        "technicals": [{
                            "ticker": ticker,
                            "current_price": item["price_entry"],
                            "rsi_14": item["rsi"],
                            "sma_50": item["sma_50"],
                        }],
                        "horizons": horizons,
                        "confidence_breakdown": {
                            "news_coverage": 2.0,
                            "price_data": 2.0,
                            "technicals": 1.0,
                            "filings": 0.5,
                            "macro_data": 1.0,
                            "source_diversity": 0.75,
                            "validation": 2.0,
                        },
                        "total_llm_prompt_tokens": 5200 + a_idx * 450,
                        "total_llm_completion_tokens": 980 + a_idx * 120,
                        "llm_model": "demo-seeded",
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
                            confidence=0.84,
                            signal_type="FUNDAMENTAL_SHIFT" if agent_name == "Value Analyst" else "MEDIA_NARRATIVE",
                            validation_score="PASSED",
                            supply_chain_impact=[],
                            sources=demo_sources,
                            numerical_claims=[],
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
                            llm_prompt_tokens=raw_state["total_llm_prompt_tokens"],
                            llm_completion_tokens=raw_state["total_llm_completion_tokens"],
                            llm_model="demo-seeded",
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
                            model="demo-seeded",
                            prompt_version="v2-grounded",
                            benchmark_ticker=item["benchmark"],
                            benchmark_return_5d=item["bench_ret"],
                            excess_return_5d=excess_ret,
                            realized_vol_5d=2.1,
                            resolution_status="resolved",
                            user_email=user_email,
                        )
                    )

                    # Observability per-stage metrics + run_stats
                    for s_node, dur, p_tok, c_tok in (
                        ("fetch", 3.4, 0, 0),
                        ("summarize", 2.8, 1200, 260),
                        ("analyze", 12.5, 3200, 620),
                        ("validate", 4.1, 800, 180),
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
                                model="demo-seeded" if p_tok else "",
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
                            cost_usd=0.0,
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
            f"{result['verdicts']} weighted house verdicts."
        )


if __name__ == "__main__":
    main()
