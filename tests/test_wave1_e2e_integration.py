"""
Wave 2 — End-to-End Integration Testing Fortress for Wave 1 PIT Multi-Modal
Enrichment, Airtight Blinding, Numerical Validation, Quorum-Gated House Verdicts,
Multi-Horizon Grading (`backtest_stats.py`), and Prospective Ledger (`prospective_ledger.py`).

All tests run 100% offline/deterministic (DISABLE_DEEPSEEK=1, zero live API calls).
"""

from __future__ import annotations

import copy
import json
import math
import re
import sys
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock, patch

import numpy as np
import pandas as pd
import pytest

_REPO_ROOT = Path(__file__).resolve().parents[1]
_BACKEND_DIR = _REPO_ROOT / "backend"
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))
if str(_BACKEND_DIR) in sys.path:
    sys.path.remove(str(_BACKEND_DIR))
sys.path.insert(0, str(_BACKEND_DIR))

from app.core.builtin_agents import BUILTIN_AGENTS  # noqa: E402
from app.schemas.analysis import ChiefVerdictAnalystView  # noqa: E402
from app.services import horizon  # noqa: E402
from app.services.chief_strategist import (  # noqa: E402
    calibrated_house_horizons,
    calibrated_rule_based_verdict,
)
from data_sources import pit_fundamentals, pit_macro  # noqa: E402
from evals import backtest_stats as bs  # noqa: E402
from evals import prospective_ledger as pl  # noqa: E402
from evals import run_backtest as rb  # noqa: E402
from evals.point_in_time import (  # noqa: E402
    fetch_point_in_time,
    forward_return,
    forward_return_multi_horizon,
)
from utils.numerical_validator import validate_numbers  # noqa: E402
from utils.prompts import (  # noqa: E402
    HKEX_CURRENCY_GUARDRAIL,
    build_analysis_prompt,
    format_market_data_for_prompt,
)
from utils.structured_call import extract_structured_call  # noqa: E402


# ── Shared Deterministic Fixtures & Builders ───────────────────────


def _assert_all_floats_finite(obj: Any, path: str = "root") -> None:
    if isinstance(obj, bool) or obj is None:
        return
    if isinstance(obj, float):
        assert math.isfinite(obj), f"Non-finite float at {path}: {obj!r}"
        return
    if isinstance(obj, dict):
        for k, v in obj.items():
            _assert_all_floats_finite(v, f"{path}.{k}")
        return
    if isinstance(obj, (list, tuple)):
        for idx, item in enumerate(obj):
            _assert_all_floats_finite(item, f"{path}[{idx}]")


def _make_nvda_companyfacts(*, include_future_poison: bool = True) -> dict[str, Any]:
    """Realistic SEC XBRL companyfacts for NVDA @ 2025-06-06 with post-cutoff poison."""
    rev = [
        {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 60_922_000_000},
        {"start": "2024-01-29", "end": "2024-04-28", "filed": "2024-05-29", "form": "10-Q", "val": 26_044_000_000},
        {"start": "2024-01-29", "end": "2025-01-26", "filed": "2025-02-26", "form": "10-K", "val": 130_497_000_000},
        {"start": "2025-01-27", "end": "2025-04-27", "filed": "2025-05-28", "form": "10-Q", "val": 44_062_000_000},
        {"start": "2023-01-30", "end": "2023-04-30", "filed": "2024-05-29", "form": "10-Q", "val": 7_192_000_000},
    ]
    gp = [
        {"start": "2024-01-29", "end": "2024-04-28", "filed": "2024-05-29", "form": "10-Q", "val": 20_406_000_000},
        {"start": "2024-01-29", "end": "2025-01-26", "filed": "2025-02-26", "form": "10-K", "val": 97_858_000_000},
        {"start": "2025-01-27", "end": "2025-04-27", "filed": "2025-05-28", "form": "10-Q", "val": 26_668_000_000},
    ]
    op = [
        {"start": "2024-01-29", "end": "2024-04-28", "filed": "2024-05-29", "form": "10-Q", "val": 16_909_000_000},
        {"start": "2024-01-29", "end": "2025-01-26", "filed": "2025-02-26", "form": "10-K", "val": 81_453_000_000},
        {"start": "2025-01-27", "end": "2025-04-27", "filed": "2025-05-28", "form": "10-Q", "val": 21_638_000_000},
    ]
    ni = [
        {"start": "2024-01-29", "end": "2024-04-28", "filed": "2024-05-29", "form": "10-Q", "val": 14_881_000_000},
        {"start": "2024-01-29", "end": "2025-01-26", "filed": "2025-02-26", "form": "10-K", "val": 72_880_000_000},
        {"start": "2025-01-27", "end": "2025-04-27", "filed": "2025-05-28", "form": "10-Q", "val": 18_775_000_000},
    ]
    eps = [
        {"start": "2024-01-29", "end": "2024-04-28", "filed": "2024-05-29", "form": "10-Q", "val": 0.60},
        {"start": "2024-01-29", "end": "2025-01-26", "filed": "2025-02-26", "form": "10-K", "val": 2.94},
        {"start": "2025-01-27", "end": "2025-04-27", "filed": "2025-05-28", "form": "10-Q", "val": 0.76},
    ]
    ocf = [
        {"start": "2024-01-29", "end": "2024-04-28", "filed": "2024-05-29", "form": "10-Q", "val": 15_345_000_000},
        {"start": "2024-01-29", "end": "2025-01-26", "filed": "2025-02-26", "form": "10-K", "val": 64_089_000_000},
        {"start": "2025-01-27", "end": "2025-04-27", "filed": "2025-05-28", "form": "10-Q", "val": 27_414_000_000},
    ]
    capex = [
        {"start": "2024-01-29", "end": "2024-04-28", "filed": "2024-05-29", "form": "10-Q", "val": 369_000_000},
        {"start": "2024-01-29", "end": "2025-01-26", "filed": "2025-02-26", "form": "10-K", "val": 3_236_000_000},
        {"start": "2025-01-27", "end": "2025-04-27", "filed": "2025-05-28", "form": "10-Q", "val": 1_227_000_000},
    ]
    cash = [{"end": "2025-04-27", "filed": "2025-05-28", "form": "10-Q", "val": 15_234_000_000}]
    debt_nc = [{"end": "2025-04-27", "filed": "2025-05-28", "form": "10-Q", "val": 8_464_000_000}]

    if include_future_poison:
        rev.append({"start": "2025-01-27", "end": "2026-01-25", "filed": "2026-02-25", "form": "10-K", "val": 999_000_000_000})
        eps.append({"start": "2025-01-27", "end": "2026-01-25", "filed": "2026-02-25", "form": "10-K", "val": 99.99})

    return {
        "entityName": "NVIDIA CORP",
        "facts": {
            "us-gaap": {
                "Revenues": {"units": {"USD": rev}},
                "GrossProfit": {"units": {"USD": gp}},
                "OperatingIncomeLoss": {"units": {"USD": op}},
                "NetIncomeLoss": {"units": {"USD": ni}},
                "EarningsPerShareDiluted": {"units": {"USD/shares": eps}},
                "NetCashProvidedByUsedInOperatingActivities": {"units": {"USD": ocf}},
                "PaymentsToAcquirePropertyPlantAndEquipment": {"units": {"USD": capex}},
                "CashAndCashEquivalentsAtCarryingValue": {"units": {"USD": cash}},
                "LongTermDebtNoncurrent": {"units": {"USD": debt_nc}},
            }
        },
    }


def _make_nvda_submissions(*, include_future_poison: bool = True) -> dict[str, Any]:
    forms = ["10-Q", "8-K", "10-K"]
    fdates = ["2025-05-28", "2025-05-28", "2025-02-26"]
    rdates = ["2025-04-27", "2025-05-28", "2025-01-26"]
    accs = ["0001045810-25-000116", "0001045810-25-000115", "0001045810-25-000023"]
    items: list[Any] = ["", ["2.02", "9.01"], ""]
    descs = ["10-Q", "8-K", "10-K"]
    if include_future_poison:
        forms.insert(0, "10-K")
        fdates.insert(0, "2026-02-25")
        rdates.insert(0, "2026-01-25")
        accs.insert(0, "0001045810-26-000001")
        items.insert(0, "")
        descs.insert(0, "10-K FUTURE POISON")
    return {
        "name": "NVIDIA CORP",
        "filings": {
            "recent": {
                "form": forms,
                "filingDate": fdates,
                "reportDate": rdates,
                "accessionNumber": accs,
                "items": items,
                "primaryDocDescription": descs,
            }
        },
    }


def _make_macro_frames(cutoff: str, *, include_future_poison: bool = True) -> dict[str, pd.DataFrame]:
    pre_dates = pd.bdate_range(end=cutoff, periods=65)
    post_dates = pd.bdate_range(start=pd.Timestamp(cutoff) + pd.Timedelta(days=3), periods=5)

    def _series(base: float, step: float, poison: float) -> pd.DataFrame:
        vals = np.array([base + i * step for i in range(len(pre_dates))], dtype=float)
        pre_df = pd.DataFrame(
            {"Open": vals, "High": vals + 1.0, "Low": np.maximum(0.01, vals - 1.0), "Close": vals},
            index=pre_dates,
        )
        if not include_future_poison:
            return pre_df
        pvals = np.full(len(post_dates), poison, dtype=float)
        post_df = pd.DataFrame(
            {"Open": pvals, "High": pvals + 1.0, "Low": pvals - 1.0, "Close": pvals},
            index=post_dates,
        )
        return pd.concat([pre_df, post_df])

    return {
        "^VIX": _series(15.5, 0.04, 88.0),
        "^TNX": _series(4.20, 0.004, 9.50),
        "DX-Y.NYB": _series(98.5, 0.015, 145.0),
        "SPY": _series(520.0, 1.0, 2200.0),
        "^HSI": _series(20500.0, 45.0, 99000.0),
        "2800.HK": _series(21.0, 0.05, 99.0),
        "SOXX": _series(195.0, 0.75, 5000.0),
        "3067.HK": _series(9.5, 0.03, 99.0),
        "KWEB": _series(30.0, 0.08, 300.0),
        "IGV": _series(90.0, 0.20, 900.0),
        "QQQ": _series(450.0, 0.90, 2000.0),
        "XLV": _series(135.0, 0.15, 900.0),
        "XLY": _series(190.0, 0.30, 900.0),
    }


def _make_us_price_and_ta(ticker: str = "NVDA", spot: float = 141.20) -> tuple[dict[str, Any], dict[str, Any]]:
    price = {
        "ticker": ticker,
        "name": "NVIDIA Corporation",
        "price": spot,
        "prev_close": 135.64,
        "change_1w_pct": 4.10,
        "change_1m_pct": 11.80,
        "52w_high": 153.13,
        "52w_low": 90.69,
        "market_cap": 3_450_000_000_000.0,
        "currency": "USD",
        "error": None,
    }
    ta = {
        "ticker": ticker,
        "error": None,
        "current_price": spot,
        "sma_20": 134.50,
        "sma_50": 125.00,
        "above_sma_20": True,
        "above_sma_50": True,
        "rsi_14": 63.4,
        "macd_line": 3.40,
        "macd_signal": 2.65,
        "macd_histogram": 0.75,
        "macd_bullish": True,
        "bb_upper": 146.80,
        "bb_middle": 134.50,
        "bb_lower": 122.20,
        "bb_position": 0.77,
        "volume_ratio": 1.28,
        "volume_zscore": 1.12,
        "support_level": 139.75,
        "resistance_level": 148.50,
        "52w_high": 153.13,
        "52w_low": 90.69,
        "pct_from_52w_high": -7.8,
        "change_5d_pct": 4.10,
        "change_10d_pct": 7.20,
        "change_20d_pct": 11.80,
        "volatility_20d": 2.40,
        "atr_14": 4.85,
        "up_week_rate": 0.58,
        "typical_week_move_pct": 4.2,
        "benchmark": "SPY",
        "excess_5d_pct": 2.60,
        "excess_21d_pct": 7.40,
        "excess_63d_pct": 12.10,
        "summary": "NVDA RSI=63.4 | MACD bullish | Outperformed SPY in USD",
    }
    return price, ta


def _make_hk_price_and_ta(ticker: str = "0700.HK", spot: float = 510.0) -> tuple[dict[str, Any], dict[str, Any]]:
    price = {
        "ticker": ticker,
        "name": "Tencent Holdings (騰訊)",
        "price": spot,
        "prev_close": 498.50,
        "change_1w_pct": 2.30,
        "change_1m_pct": 6.40,
        "52w_high": 544.00,
        "52w_low": 365.00,
        "market_cap": 4_650_000_000_000.0,
        "currency": "HKD",
        "revenue_ttm": None,
        "eps_ttm": None,
        "error": None,
    }
    ta = {
        "ticker": ticker,
        "error": None,
        "current_price": spot,
        "sma_20": 495.00,
        "sma_50": 470.00,
        "above_sma_20": True,
        "above_sma_50": True,
        "rsi_14": 58.2,
        "macd_line": 6.80,
        "macd_signal": 5.10,
        "macd_histogram": 1.70,
        "macd_bullish": True,
        "bb_upper": 528.00,
        "bb_middle": 495.00,
        "bb_lower": 462.00,
        "bb_position": 0.73,
        "volume_ratio": 1.15,
        "volume_zscore": 0.65,
        "support_level": 497.50,
        "resistance_level": 532.00,
        "52w_high": 544.00,
        "52w_low": 365.00,
        "pct_from_52w_high": -6.25,
        "change_5d_pct": 2.30,
        "change_10d_pct": 4.10,
        "change_20d_pct": 6.40,
        "volatility_20d": 1.85,
        "atr_14": 11.40,
        "up_week_rate": 0.55,
        "typical_week_move_pct": 3.1,
        "benchmark": "^HSI",
        "excess_5d_pct": 1.40,
        "excess_21d_pct": 3.20,
        "excess_63d_pct": 5.90,
        "summary": "Tencent (騰訊) RSI=58.2 | Outperformed ^HSI in HKD",
    }
    return price, ta


def _make_hkex_statements_ticker():
    """HKEX ticker stub with FY2025 (2025-12-31), FY2024 (2024-12-31), H1 2025 (2025-06-30), and stock.info tripwire."""
    ais = pd.DataFrame(
        {
            pd.Timestamp("2025-12-31"): [751e9, 422e9, 248e9, 224e9, 24.15],
            pd.Timestamp("2024-12-31"): [660e9, 349.8e9, 207.9e9, 194.04e9, 20.50],
            pd.Timestamp("2023-12-31"): [609e9, 293e9, 160e9, 115e9, 12.10],
        },
        index=["Total Revenue", "Gross Profit", "Operating Income", "Net Income", "Diluted EPS"],
    )
    qbs = pd.DataFrame(
        {
            pd.Timestamp("2025-12-31"): [180e9, 310e9],  # FYE: needs 90d lag (blocked on 2026-03-06!)
            pd.Timestamp("2025-06-30"): [145e9, 340e9],  # H1 interim: 60d lag (eligible on 2026-03-06!)
        },
        index=["Cash And Cash Equivalents", "Total Debt"],
    )
    abs_df = pd.DataFrame(
        {
            pd.Timestamp("2025-12-31"): [180e9, 310e9],
            pd.Timestamp("2024-12-31"): [132e9, 358e9],
        },
        index=["Cash And Cash Equivalents", "Total Debt"],
    )
    acf = pd.DataFrame(
        {
            pd.Timestamp("2025-12-31"): [210e9],
            pd.Timestamp("2024-12-31"): [162e9],
        },
        index=["Free Cash Flow"],
    )

    class _TripwireHkexTicker:
        @property
        def info(self):
            raise AssertionError("stock.info MUST NEVER BE ACCESSED IN PIT MODE")

        quarterly_income_stmt = pd.DataFrame()
        income_stmt = ais
        quarterly_balance_sheet = qbs
        balance_sheet = abs_df
        quarterly_cashflow = pd.DataFrame()
        cashflow = acf

    return _TripwireHkexTicker()


def _make_enriched_nvda_snapshot(cutoff: str = "2025-06-06") -> dict[str, Any]:
    """Build a real Wave-1-shaped enriched NVDA snapshot through fetch_point_in_time."""
    pit_macro.clear_pit_macro_cache()
    pit_fundamentals.clear_pit_fundamentals_cache()

    price, ta = _make_us_price_and_ta("NVDA", 141.20)
    frames = _make_macro_frames(cutoff, include_future_poison=True)
    facts = _make_nvda_companyfacts(include_future_poison=True)
    subs = _make_nvda_submissions(include_future_poison=True)
    tickers_json = {"0": {"cik_str": 1045810, "ticker": "NVDA", "title": "NVIDIA CORP"}}
    sector = {"name": "NVDA — NVIDIA", "description": "NVIDIA (NVDA) — Semiconductors / AI.", "tickers": ["NVDA"], "keywords": ["NVDA", "NVIDIA"]}

    def _fake_yf(symbol: str):
        m = MagicMock()
        m.history.return_value = frames.get(symbol, pd.DataFrame()).copy()
        return m

    def _fake_sec(url: str, timeout: int = 25):
        if "company_tickers.json" in url:
            return tickers_json
        if "companyfacts" in url:
            return facts
        if "submissions" in url:
            return subs
        raise AssertionError(f"Unexpected URL: {url}")

    sample_news = [
        {
            "title": "NVIDIA (NVDA) rallies +4.1% vs SPY and SOXX on hyperscaler capex update",
            "source": "Reuters",
            "link": "https://reuters.com/nvda-2025-06-05",
            "published": "2025-06-05",
            "summary": "NVIDIA traded at $141.20 in USD following SEC EDGAR 10-Q filing; Jensen Huang highlighted strong demand vs QQQ and FRED rate moves.",
        }
    ]

    with (
        patch("evals.point_in_time.get_stock_snapshot", return_value=copy.deepcopy(price)),
        patch("evals.point_in_time.compute_technicals", return_value=copy.deepcopy(ta)),
        patch("evals.point_in_time.news_as_of", return_value=copy.deepcopy(sample_news)),
        patch("yfinance.Ticker", side_effect=_fake_yf),
        patch.object(pit_fundamentals, "_sec_fetch_json", side_effect=_fake_sec),
    ):
        snap = fetch_point_in_time(
            ["NVDA"],
            sector,
            cutoff,
            include_macro=True,
            include_fundamentals=True,
            include_filings=True,
        )
    pit_macro.clear_pit_macro_cache()
    pit_fundamentals.clear_pit_fundamentals_cache()
    return snap


def _make_enriched_hk_snapshot(cutoff: str = "2026-03-06") -> dict[str, Any]:
    """Build a real Wave-1-shaped enriched 0700.HK snapshot through fetch_point_in_time."""
    pit_macro.clear_pit_macro_cache()
    pit_fundamentals.clear_pit_fundamentals_cache()

    price, ta = _make_hk_price_and_ta("0700.HK", 510.0)
    frames = _make_macro_frames(cutoff, include_future_poison=True)
    hk_stub = _make_hkex_statements_ticker()
    sector = {"name": "0700.HK — Tencent", "description": "Tencent (0700.HK) — HKEX Internet.", "tickers": ["0700.HK"], "keywords": ["0700.HK", "Tencent"]}

    def _fake_yf(symbol: str):
        if symbol == "0700.HK":
            return hk_stub
        m = MagicMock()
        m.history.return_value = frames.get(symbol, pd.DataFrame()).copy()
        return m

    sample_news = [
        {
            "title": "Tencent (騰訊) 0700.HK gains +2.3% on HKEXnews filing vs 2800.HK and 3067.HK",
            "source": "AAStocks",
            "link": "https://aastocks.com/0700-hk",
            "published": "2026-03-05",
            "summary": "騰訊 (700.HK) closed at HK$510.00 in HKD outperforming ^HSI on HKEX.",
        }
    ]

    with (
        patch("evals.point_in_time.get_stock_snapshot", return_value=copy.deepcopy(price)),
        patch("evals.point_in_time.compute_technicals", return_value=copy.deepcopy(ta)),
        patch("evals.point_in_time.news_as_of", return_value=copy.deepcopy(sample_news)),
        patch("yfinance.Ticker", side_effect=_fake_yf),
    ):
        snap = fetch_point_in_time(
            ["0700.HK"],
            sector,
            cutoff,
            include_macro=True,
            include_fundamentals=True,
            include_filings=True,
        )
    pit_macro.clear_pit_macro_cache()
    pit_fundamentals.clear_pit_fundamentals_cache()
    return snap


# ── Test 1: US (NVDA) Full Wave 1 E2E Pipeline (Unblinded) ─────────


def test_e2e_us_nvda_wave1_enrichment_prompt_validation_and_quorum() -> None:
    """Wire real fetch_point_in_time (SEC XBRL + Filings + Macro) -> build_analysis_prompt ->
    validate_numbers -> calibrated_rule_based_verdict + calibrated_house_horizons."""
    snap = _make_enriched_nvda_snapshot("2025-06-06")

    # 1. Zero future poison leaked from 2026-02-25 10-K or post-cutoff Yahoo bars
    fund = snap["fundamentals"][0]
    assert fund["availability"] == "ok"
    assert fund["latest_filing_date"] == "2025-05-28"
    assert fund["ttm_revenue"] == pytest.approx(148_515_000_000.0, rel=1e-4)
    assert fund["pit_pe_ratio"] == pytest.approx(141.20 / 3.10, abs=0.1)
    assert snap["macro"]["_meta"]["max_bar_date"] <= "2025-06-06"
    assert snap["macro"]["SECTOR_ETF"]["symbol"] == "SOXX"
    assert all(f["filing_date"] <= "2025-06-06" for f in snap["filings"])
    assert not any("FUTURE POISON" in f["description"] for f in snap["filings"])

    # 2. Enriched prompt includes SEC XBRL fundamentals, 8-K/10-Q filings, and cross-asset macro
    sector = {"name": "NVDA — NVIDIA", "description": "NVIDIA (NVDA) — Semiconductors / AI.", "tickers": ["NVDA"]}
    prompt = build_analysis_prompt(
        sector=sector,
        news=snap["news"],
        prices=snap["prices"],
        filings=snap["filings"],
        technicals=snap["technicals"],
        macro=snap["macro"],
        fundamentals=snap["fundamentals"],
        blinded=False,
    )
    assert "## POINT-IN-TIME FUNDAMENTALS (SEC XBRL)" in prompt
    assert "## CROSS-ASSET MACRO & SECTOR REGIME" in prompt
    assert "## RECENT SEC FILINGS" in prompt
    assert "SOXX" in prompt
    assert "45.5x" in prompt
    assert "2025-05-28" in prompt
    assert "Results of Operations / Earnings Release" in prompt
    assert HKEX_CURRENCY_GUARDRAIL not in prompt

    # 3. Realistic 4-specialist analysis passes numerical validator & triggers quorum BUY (5d) + BUY (20d)
    gm = fund["gross_margin_pct"]
    om = fund["operating_margin_pct"]
    pe = fund["pit_pe_ratio"]
    specialist_text = (
        f"NVDA trades at $141.20 (1W: +4.1%, 1M: +11.8%), holding a $1.45 cushion above $139.75 support "
        f"with RSI(14) at 63.4 [SOURCE: Yahoo Finance OHLCV/Technicals]. "
        f"SEC XBRL TTM gross margin is {gm:.1f}%, operating margin {om:.1f}%, and PIT P/E is {pe:.1f}x "
        f"[SOURCE: SEC NVDA 10-Q]. VIX is 18.06 and 10Y yield is 4.46% while SOXX leads SPY.\n"
        f"```json\n"
        + json.dumps({
            "signal": "BULLISH",
            "conviction": 4,
            "probability_up": 0.68,
            "expected_move_pct": 2.8,
            "horizon_days": 5,
            "horizons": {
                "short": {"window": "5 trading days", "stance": "BUY", "conviction": 4, "probability_up": 0.68, "expected_move_pct": 2.8, "why": "Momentum + SOXX leadership"},
                "medium": {"window": "20 trading days", "stance": "BUY", "conviction": 4, "probability_up": 0.72, "expected_move_pct": 7.5, "why": "SEC XBRL margin strength"},
                "long": {"window": "6-12 months", "stance": "BUY", "conviction": 4, "why": "Durable cash generation"},
            },
        })
        + "\n```"
    )
    val = validate_numbers(specialist_text, snap["prices"], snap["technicals"])
    assert val.status == "PASSED", val.to_markdown()
    assert val.hard_discrepancy_count == 0
    assert val.discrepancy_count == 0

    parsed = extract_structured_call(specialist_text)
    views = [
        ChiefVerdictAnalystView(agent_id=i, agent_name=a.name, signal="BULLISH" if i <= 3 else "NO_EDGE", conviction=4 if i <= 3 else 1, one_line="Aligned")
        for i, a in enumerate(BUILTIN_AGENTS, start=1)
    ]
    verdict = calibrated_rule_based_verdict("NVDA", views, "2025-06-06T00:00:00+00:00")
    assert verdict.action == "BUY"
    assert verdict.conviction == 4

    house_h = calibrated_house_horizons([
        {"name": a.name, "horizons": parsed["horizons"] if i <= 3 else {"short": {"stance": "NO_EDGE", "conviction": 1}, "medium": {"stance": "NO_EDGE", "conviction": 1}}}
        for i, a in enumerate(BUILTIN_AGENTS, start=1)
    ])
    assert house_h["short"]["stance"] == "BUY"
    assert house_h["medium"]["stance"] == "BUY"
    assert house_h["medium"]["horizon_days"] == 20


# ── Test 2: HKEX (0700.HK) 90d Annual / 60d Interim Lag & HKEX_REPORTED Hygiene ──


def test_e2e_hkex_0700_90d_annual_60d_interim_lag_and_currency_hygiene() -> None:
    """Verify 0700.HK blocks unannounced FY2025 on 2026-03-06 (90d lag), allows H1 2025 BS (60d lag),
    unlocks FY2025 on 2026-04-03, preserves HKEX_REPORTED currency hygiene, and injects HKEX guardrail."""
    mar06 = _make_enriched_hk_snapshot("2026-03-06")
    apr03 = _make_enriched_hk_snapshot("2026-04-03")

    # 2026-03-06: FY2025 (2025-12-31 + 90d = 2026-03-31 > 2026-03-06) MUST be blocked!
    f_mar = mar06["fundamentals"][0]
    assert f_mar["availability"] == "ok"
    assert f_mar["currency"] == "HKEX_REPORTED"
    assert f_mar["latest_period_end"] == "2024-12-31"
    assert f_mar["latest_filing_date"] == "2025-03-31"
    assert f_mar["ttm_revenue"] == 660e9
    assert f_mar["cash_and_equivalents"] == 145e9  # H1 2025-06-30 (+60d <= 2026-03-06), NOT 2025-12-31!
    assert f_mar["pit_pe_ratio"] is None

    # Price row backfill MUST NOT stamp CNY revenue/EPS onto HKD price row
    p_mar = mar06["prices"][0]
    assert p_mar["revenue_ttm"] is None
    assert p_mar["eps_ttm"] is None
    assert p_mar["gross_margin"] == pytest.approx(0.53, abs=0.005)
    assert p_mar["operating_margin"] == pytest.approx(0.315, abs=0.005)

    # 2026-04-03: FY2025 unlocks cleanly (2025-12-31 + 90d = 2026-03-31 <= 2026-04-03)
    f_apr = apr03["fundamentals"][0]
    assert f_apr["latest_period_end"] == "2025-12-31"
    assert f_apr["latest_filing_date"] == "2026-03-31"
    assert f_apr["ttm_revenue"] == 751e9
    assert f_apr["cash_and_equivalents"] == 180e9

    # Unblinded HKEX prompt carries HKEX currency guardrail AND explicit HKEX_REPORTED note
    sector = {"name": "0700.HK — Tencent", "description": "Tencent (0700.HK)", "tickers": ["0700.HK"]}
    prompt = build_analysis_prompt(
        sector=sector,
        news=mar06["news"],
        prices=mar06["prices"],
        filings=mar06["filings"],
        technicals=mar06["technicals"],
        macro=mar06["macro"],
        fundamentals=mar06["fundamentals"],
        blinded=False,
    )
    assert HKEX_CURRENCY_GUARDRAIL in prompt
    assert "HK$510.0" in prompt
    assert "HKEX_REPORTED" in prompt
    assert "3067.HK" in prompt
    assert "2800.HK" in prompt


# ── Test 3: Blinded US (NVDA -> ASSET_01) 0-Leak Across ALL Sections & Prompts ──


def test_e2e_blinded_us_zero_leak_across_all_sections_single_llm_and_full_desk() -> None:
    """Blinded NVDA snapshot has 0 identity/benchmark/SEC/currency/year/scale leaks across
    fundamentals, macro, filings, prices, technicals, single_llm JSON, and full_desk prompt."""
    raw = _make_enriched_nvda_snapshot("2025-06-06")
    blinded_full = rb.anonymize_pit_snapshot(raw, "NVDA", "NVIDIA", "2025-06-06")
    scale = blinded_full["_anonymization"]["price_scale"]
    blinded = rb._strip_anonymization_metadata(blinded_full)

    single_json = rb._serialize_single_llm_snapshot(blinded, max_chars=12000)
    assert len(single_json) <= 12000
    parsed_single = json.loads(single_json)
    assert set(["prices", "technicals", "fundamentals", "macro", "filings", "news"]).issubset(parsed_single.keys())

    full_desk_prompt = build_analysis_prompt(
        sector={"name": "ASSET_01", "description": "Blinded Equity", "tickers": ["ASSET_01"]},
        news=blinded["news"],
        prices=blinded["prices"],
        filings=blinded["filings"],
        technicals=blinded["technicals"],
        macro=rb.macro_for_blinded_prompt(blinded["macro"]),
        fundamentals=blinded["fundamentals"],
        blinded=True,
    )

    forbidden_substrings = (
        "NVDA", "NVIDIA", "Nvidia", "Jensen Huang",
        "SPY", "^HSI", "2800.HK", "SOXX", "IGV", "QQQ", "XLV", "XLY", "KWEB", "3067.HK",
        "^VIX", "^TNX", "DX-Y.NYB", "VIXCLS", "DGS10", "DXY",
        "Yahoo Finance", "yfinance", "FRED", "EDGAR", "HKEX",
        "USD", "HKD", "US$", "HK$", "0001045810",
        "148515000000", "3450000000000", "15234000000", "8464000000",
        "2025", "2024", "_anonymization", "price_scale", "date_shift_years",
        "Semiconductors", "reuters.com",
    )
    for label, text in (
        ("blinded_json", json.dumps(blinded, ensure_ascii=False)),
        ("single_llm", single_json),
        ("full_desk", full_desk_prompt),
    ):
        assert not re.search(r"(?<![A-Za-z])SEC(?![A-Za-z])", text), f"SEC token leaked in {label}"
        for bad in forbidden_substrings:
            assert bad not in text, f"Leaked {bad!r} in {label}!"

    # Fundamentals: absolute dollar/split scales nulled, dimensionless ratios preserved, dates +10y
    assert raw["fundamentals"][0]["ttm_eps_unadjusted"] is not None
    assert raw["fundamentals"][0]["split_factor_to_spot"] is not None
    bf = blinded["fundamentals"][0]
    for abs_key in (
        "ttm_revenue",
        "free_cash_flow_ttm",
        "cash_and_equivalents",
        "total_debt",
        "ttm_eps",
        "ttm_eps_unadjusted",
        "split_factor_to_spot",
    ):
        assert bf[abs_key] is None, f"{abs_key} must be nulled in blinded fundamentals"
    assert bf["ticker"] == "ASSET_01"
    assert bf["company"] == "ASSET_01"
    assert bf["currency"] == "CCY"
    assert bf["source"] == "SOURCE_ARCHIVE"
    assert bf["latest_filing_form"] == "FILING"
    assert bf["availability"] == "ok"
    assert bf["latest_filing_date"] == "2035-05-28"
    assert bf["latest_period_end"] == "2035-04-27"
    assert bf["as_of_date"] == "2035-06-06"
    assert bf["yoy_revenue_growth_pct"] == raw["fundamentals"][0]["yoy_revenue_growth_pct"]
    assert bf["gross_margin_pct"] == raw["fundamentals"][0]["gross_margin_pct"]
    assert bf["operating_margin_pct"] == raw["fundamentals"][0]["operating_margin_pct"]
    assert bf["net_margin_pct"] == raw["fundamentals"][0]["net_margin_pct"]
    assert bf["fcf_margin_pct"] == raw["fundamentals"][0]["fcf_margin_pct"]
    assert bf["pit_pe_ratio"] == raw["fundamentals"][0]["pit_pe_ratio"]
    assert bf["days_since_filing"] == raw["fundamentals"][0]["days_since_filing"]

    # Defense-in-depth on split-adjusted fundamentals (non-1.0 split factor & pre-split EPS nulled; PIT P/E preserved)
    split_raw = copy.deepcopy(raw)
    split_raw["fundamentals"][0]["ttm_eps_unadjusted"] = 17.09
    split_raw["fundamentals"][0]["split_factor_to_spot"] = 10.0
    split_raw["fundamentals"][0]["pit_pe_ratio"] = 70.42
    split_blind = rb._strip_anonymization_metadata(
        rb.anonymize_pit_snapshot(split_raw, "NVDA", "NVIDIA", "2024-06-07")
    )
    split_bf = split_blind["fundamentals"][0]
    assert split_bf["ttm_eps_unadjusted"] is None
    assert split_bf["split_factor_to_spot"] is None
    assert split_bf["pit_pe_ratio"] == 70.42
    assert "17.09" not in json.dumps(split_bf, ensure_ascii=False)

    # Prices: absolute scale backfills nulled, price scaled, dimensionless ratios preserved
    bp = blinded["prices"][0]
    assert bp["price"] == round(141.20 * scale, 4)
    assert bp["market_cap"] is None
    assert bp["revenue_ttm"] is None
    assert bp["eps_ttm"] is None
    assert bp["fundamentals_source"] == "SOURCE_ARCHIVE"
    assert bp["fundamentals_filing_date"] == "2035-05-28"
    assert bp["pe_ratio"] == raw["prices"][0]["pe_ratio"]
    assert bp["gross_margin"] == raw["prices"][0]["gross_margin"]

    # Full-desk blinded prompt retains full cross-asset macro visibility with 0 leaks
    assert "Volatility Index (VIX)" in full_desk_prompt
    assert "10Y Sovereign Yield" in full_desk_prompt
    assert "FX Trade-Weighted Index" in full_desk_prompt
    assert "Broad Benchmark A" in full_desk_prompt
    assert "Broad Benchmark B" in full_desk_prompt
    assert "Sector Peer Basket" in full_desk_prompt
    assert "2035-06-06" in full_desk_prompt
    assert "45.5x" in full_desk_prompt


# ── Test 4: Blinded HKEX (0700.HK -> ASSET_01) 0-Leak E2E ──────────


def test_e2e_blinded_hkex_zero_leak_across_all_sections_and_prompts() -> None:
    """Blinded 0700.HK snapshot removes all HKEX/CJK/HKD/3067.HK/2800.HK/^HSI/HKEX_REPORTED leaks."""
    raw = _make_enriched_hk_snapshot("2026-03-06")
    blinded = rb._strip_anonymization_metadata(
        rb.anonymize_pit_snapshot(raw, "0700.HK", "Tencent", "2026-03-06")
    )
    single_json = rb._serialize_single_llm_snapshot(blinded, max_chars=12000)
    full_desk_prompt = build_analysis_prompt(
        sector={"name": "ASSET_01", "description": "Blinded Equity", "tickers": ["ASSET_01"]},
        news=blinded["news"],
        prices=blinded["prices"],
        filings=blinded["filings"],
        technicals=blinded["technicals"],
        macro=rb.macro_for_blinded_prompt(blinded["macro"]),
        fundamentals=blinded["fundamentals"],
        blinded=True,
    )

    forbidden = (
        "0700.HK", "700.HK", "0700", "Tencent", "騰訊", "腾讯",
        "HKD", "HK$", "USD", "US$", "HKEX", "HKEXnews", "AAStocks",
        "2800.HK", "3067.HK", "^HSI", "HSI", "Hang Seng", "SPY",
        "Yahoo Finance", "yfinance", "FRED", "China",
        "2026", "2025", "2024", "660000000000", "145000000000", "340000000000",
        "_anonymization", "CURRENCY GUARDRAIL",
    )
    for label, text in (
        ("hk_blinded_json", json.dumps(blinded, ensure_ascii=False)),
        ("hk_single_llm", single_json),
        ("hk_full_desk", full_desk_prompt),
    ):
        assert not re.search(r"(?<![A-Za-z])SEC(?![A-Za-z])", text), f"SEC token leaked in {label}"
        for bad in forbidden:
            assert bad not in text, f"Leaked {bad!r} in {label}!"

    bf = blinded["fundamentals"][0]
    assert bf["currency"] == "CCY"
    assert bf["source"] == "SOURCE_ARCHIVE"
    assert bf["latest_filing_form"] == "FILING"
    assert bf["latest_filing_date"] == "2035-03-31"
    assert bf["latest_period_end"] == "2034-12-31"
    assert bf["ttm_method"] == "annual_lagged"
    assert bf["gross_margin_pct"] == raw["fundamentals"][0]["gross_margin_pct"]
    assert bf["operating_margin_pct"] == raw["fundamentals"][0]["operating_margin_pct"]
    assert bf["ttm_revenue"] is None
    assert bf["ttm_eps_unadjusted"] is None
    assert bf["split_factor_to_spot"] is None


# ── Test 5: Blinding ALL 13 Macro Index / Sector-ETF Symbols ───────


def test_e2e_macro_blinding_covers_all_required_symbols_and_preserves_dynamics() -> None:
    """Every required index/ETF symbol (SPY, ^HSI, 2800.HK, SOXX, IGV, QQQ, XLV, XLY, KWEB,
    3067.HK, ^VIX, ^TNX, DX-Y.NYB) scrubs cleanly into neutral labels while preserving dynamics."""
    sector_etfs = ("SOXX", "IGV", "QQQ", "XLV", "XLY", "KWEB", "3067.HK")
    for etf_sym in sector_etfs:
        is_hk = etf_sym == "3067.HK"
        bench_sym = "2800.HK" if is_hk else "SPY"
        snap = {
            "prices": [{"ticker": "NVDA", "price": 100.0}],
            "technicals": [{"ticker": "NVDA", "current_price": 100.0}],
            "macro": {
                "VIXCLS": {"name": "VIX Volatility Index", "symbol": "^VIX", "series_id": "VIXCLS", "source": "Yahoo Finance Macro", "unit": "index", "spot": 21.4, "value": 21.4, "date": "2025-05-02", "change_5d": 2.3, "change_20d": -1.5, "regime": "elevated"},
                "DGS10": {"name": "10-Year Treasury Yield", "symbol": "^TNX", "series_id": "DGS10", "source": "FRED", "unit": "%", "spot": 4.35, "value": 4.35, "date": "2025-05-02", "change_5d_bps": 6.5, "change_20d_bps": -12.0, "regime": "moderate"},
                "DXY": {"name": "US Dollar Index (DXY)", "symbol": "DX-Y.NYB", "series_id": "DXY", "source": "Yahoo Finance Macro", "unit": "index", "spot": 100.2, "value": 100.2, "date": "2025-05-02", "change_5d_pct": -0.6, "change_20d_pct": -2.1, "regime": "neutral"},
                "SPY": {"name": "S&P 500 ETF (SPY)", "symbol": "SPY", "series_id": "SPY", "source": "Yahoo Finance Macro", "unit": "USD", "spot": 565.0, "value": 565.0, "sma_50": 550.0, "date": "2025-05-02", "return_5d_pct": 1.8, "return_20d_pct": 3.4, "above_sma_50": True, "dist_sma_50_pct": 2.7},
                "HSI": {"name": "Hang Seng Index", "symbol": "^HSI" if not is_hk else "2800.HK", "series_id": "HSI", "source": "Yahoo Finance Macro", "unit": "HKD" if is_hk else "index", "spot": 22500.0, "value": 22500.0, "sma_50": 21800.0, "date": "2025-05-02", "return_5d_pct": 0.9, "return_20d_pct": 1.6, "above_sma_50": True},
                "SECTOR_ETF": {"name": f"Sector ETF ({etf_sym})", "symbol": etf_sym, "series_id": etf_sym, "source": "Yahoo Finance Macro", "unit": "HKD" if is_hk else "USD", "spot": 180.0, "value": 180.0, "date": "2025-05-02", "sector_label": "Tech", "benchmark": bench_sym, "return_5d_pct": 3.2, "return_20d_pct": 6.8, "excess_5d_pct": 1.4, "excess_20d_pct": 3.4, "above_sma_50": True},
                "_regime": {"vix_spot": 21.4, "vix_regime": "elevated", "treasury_10y_pct": 4.35, "treasury_10y_20d_bps": -12.0, "dxy_spot": 100.2, "dxy_20d_pct": -2.1, "spy_above_sma50": True, "hsi_above_sma50": True, "sector_etf_symbol": etf_sym, "sector_excess_5d_pct": 1.4, "sector_excess_20d_pct": 3.4, "risk_regime": "neutral"},
                "_meta": {"source": "Yahoo Finance Macro", "as_of_date": "2025-05-02", "max_bar_date": "2025-05-02", "api_status": "ok"},
            },
            "filings": [],
            "news": [],
        }
        blinded = rb._strip_anonymization_metadata(
            rb.anonymize_pit_snapshot(snap, "NVDA", "NVIDIA", "2025-05-02")
        )
        m = blinded["macro"]
        blob = json.dumps(m)
        for bad in (etf_sym, "SPY", "^HSI", "2800.HK", "^VIX", "^TNX", "DX-Y.NYB", "VIXCLS", "DGS10", "DXY", "Yahoo Finance", "FRED", "2025"):
            assert bad not in blob, f"Leaked {bad!r} for ETF {etf_sym}"

        # Neutral labels & preserved dimensionless dynamics
        assert set(["VOL_INDEX", "RATE_10Y", "FX_INDEX", "BENCH_01", "BENCH_02", "SECTOR_ETF", "_regime", "_meta"]).issubset(m.keys())
        assert m["VOL_INDEX"]["spot"] == 21.4
        assert m["VOL_INDEX"]["date"] == "2035-05-02"
        assert m["RATE_10Y"]["spot"] == 4.35
        assert m["RATE_10Y"]["change_20d_bps"] == -12.0
        assert m["FX_INDEX"]["spot"] is None
        assert m["FX_INDEX"]["change_20d_pct"] == -2.1
        assert m["BENCH_01"]["spot"] is None
        assert m["BENCH_01"]["return_5d_pct"] == 1.8
        assert m["SECTOR_ETF"]["symbol"] == "SECTOR_ETF"
        assert m["SECTOR_ETF"]["benchmark"] == "BENCH_01"
        assert m["SECTOR_ETF"]["excess_5d_pct"] == 1.4
        assert m["SECTOR_ETF"]["excess_20d_pct"] == 3.4
        assert m["_regime"]["sector_etf_symbol"] == "SECTOR_ETF"
        assert m["_regime"]["risk_regime"] == "neutral"
        assert m["_meta"]["source"] == "SOURCE_ARCHIVE"
        assert m["_meta"]["max_bar_date"] == "2035-05-02"


# ── Test 6: Blinding Filings With Entity/Regulator/Accession/Date Hygiene ──


def test_e2e_filings_blinding_scrubs_regulator_accession_entities_while_keeping_items() -> None:
    """Filings scrub company->ASSET_01, accession_number->'', source->SOURCE_ARCHIVE,
    SEC/EDGAR/HKEX->[FILING_REGULATOR], shift dates +10y, and preserve scrubbed 8-K items."""
    snap = {
        "prices": [{"ticker": "NVDA", "price": 140.0}],
        "technicals": [],
        "filings": [
            {
                "ticker": "NVDA",
                "company": "NVIDIA CORP",
                "form": "8-K",
                "type": "8-K",
                "filing_date": "2025-05-28",
                "date": "2025-05-28",
                "report_date": "2025-05-27",
                "as_of_date": "2025-06-06",
                "accession_number": "0001045810-25-000116",
                "source": "SEC EDGAR PIT",
                "items": ["2.02", "5.02", "9.01"],
                "item_descriptions": [
                    "2.02: Results of Operations / Earnings Release",
                    "5.02: Officer / Director Departure or Appointment (Jensen Huang commentary in USD)",
                    "9.01: Financial Statements and Exhibits filed with SEC EDGAR and HKEX",
                ],
                "description": "NVIDIA (NVDA) 8-K filed with SEC EDGAR at $140.00 on 2025-05-28",
                "text_extraction_note": "SEC EDGAR PIT metadata (filed 2025-05-28)",
            }
        ],
        "macro": {},
        "news": [],
    }
    blinded = rb._strip_anonymization_metadata(
        rb.anonymize_pit_snapshot(snap, "NVDA", "NVIDIA", "2025-06-06")
    )
    f0 = blinded["filings"][0]
    assert f0["ticker"] == "ASSET_01"
    assert f0["company"] == "ASSET_01"
    assert f0["accession_number"] == ""
    assert f0["source"] == "SOURCE_ARCHIVE"
    assert f0["form"] == "8-K"
    assert f0["filing_date"] == "2035-05-28"
    assert f0["date"] == "2035-05-28"
    assert f0["report_date"] == "2035-05-27"
    assert f0["as_of_date"] == "2035-06-06"
    assert "Results of Operations / Earnings Release" in f0["item_descriptions"][0]
    assert "Officer / Director Departure or Appointment" in f0["item_descriptions"][1]
    assert "Financial Statements and Exhibits" in f0["item_descriptions"][2]
    assert "[FILING_REGULATOR]" in f0["item_descriptions"][2]
    assert "[FILING_REGULATOR]" in f0["description"]
    assert "[ENTITY]" in f0["item_descriptions"][1]

    blob = json.dumps(f0)
    assert not re.search(r"(?<![A-Za-z])SEC(?![A-Za-z])", blob)
    for bad in ("NVDA", "NVIDIA", "Jensen Huang", "0001045810", "EDGAR", "HKEX", "USD", "2025"):
        assert bad not in blob, f"Leaked {bad!r} in blinded filing!"


# ── Test 7: _serialize_single_llm_snapshot Priority & Strict JSON Budget ──


def test_e2e_serialize_single_llm_snapshot_priority_and_budget_enforcement() -> None:
    """_serialize_single_llm_snapshot prioritizes prices, technicals, compact fundamentals,
    compact macro, compact filings, then news — always valid JSON <= max_chars without mutating input."""
    raw = _make_enriched_nvda_snapshot("2025-06-06")
    # Stuff 18 bulky news articles so total raw payload exceeds 18 KB
    raw["news"] = [
        {
            "title": f"NVDA headline #{i}",
            "source": "Reuters",
            "published": "2025-06-05",
            "summary": ("Z" * 600) + f"_art_{i}",
        }
        for i in range(18)
    ]
    before = copy.deepcopy(raw)

    # 1) Standard 12,000-char budget keeps all 6 enriched sections intact & valid JSON
    out_std = rb._serialize_single_llm_snapshot(raw, max_chars=12000)
    assert raw == before  # zero mutation!
    assert len(out_std) <= 12000
    parsed_std = json.loads(out_std)
    keys_order = list(parsed_std.keys())
    assert keys_order[:5] == ["prices", "technicals", "fundamentals", "macro", "filings"]
    assert parsed_std["prices"] == before["prices"]
    assert parsed_std["technicals"] == before["technicals"]
    assert parsed_std["fundamentals"][0]["gross_margin_pct"] == before["fundamentals"][0]["gross_margin_pct"]
    assert "_regime" in parsed_std["macro"]
    assert "interpretation" not in out_std  # bulky prose dropped during compaction
    assert len(parsed_std["filings"]) >= 1
    assert len(parsed_std["news"]) >= 1

    # 2) Tight 2,200-char budget trims news & filings first while preserving prices, technicals, fundamentals & macro
    out_tight = rb._serialize_single_llm_snapshot(raw, max_chars=2200)
    assert len(out_tight) <= 2200
    parsed_tight = json.loads(out_tight)
    assert parsed_tight["prices"] == before["prices"]
    assert parsed_tight["technicals"] == before["technicals"]
    assert len(parsed_tight["fundamentals"]) == 1
    assert "_regime" in parsed_tight["macro"]
    assert parsed_tight["news"] == []

    # 3) Extreme 500-char budget still emits valid JSON strictly <= 500 chars
    out_tiny = rb._serialize_single_llm_snapshot(raw, max_chars=500)
    assert len(out_tiny) <= 500
    assert isinstance(json.loads(out_tiny), dict)


# ── Test 8: numerical_validator Accepts Enriched Cushions, Margins, P/E & Macro ──


def test_e2e_numerical_validator_accepts_enriched_cushions_margins_pe_and_macro() -> None:
    """Enriched US and HKEX analyses citing accurate cushion distances, SEC margins/P/E,
    and VIX/10Y/DXY/SOXX macro figures pass validate_numbers with 0 discrepancies."""
    nvda_snap = _make_enriched_nvda_snapshot("2025-06-06")
    fund = nvda_snap["fundamentals"][0]

    us_report = (
        f"## SIGNAL CARD\n"
        f"NVDA trades at $141.20 (1W: +4.1%, 1M: +11.8%), leaving a $1.45 cushion above $139.75 support "
        f"and sitting $16.20 above SMA50 ($125.00), within $7.30 of $148.50 resistance [SOURCE: Yahoo Finance OHLCV/Technicals].\n"
        f"RSI(14) is 63.4 and ATR(14) is $4.85; typical weekly move is 4.2%.\n"
        f"SEC XBRL fundamentals show gross margin of {fund['gross_margin_pct']:.1f}%, "
        f"operating margin of {fund['operating_margin_pct']:.1f}%, net margin of {fund['net_margin_pct']:.1f}%, "
        f"and PIT P/E of {fund['pit_pe_ratio']:.1f}x [SOURCE: SEC NVDA 10-Q].\n"
        f"Cross-asset macro: VIX at 18.06, 10Y Treasury yield at 4.46% (+10.0 bps over 20d), "
        f"DXY at 99.46, and SOXX outperformed SPY by +4.4% over 5d [SOURCE: Yahoo Finance Macro].\n"
    )
    us_val = validate_numbers(us_report, nvda_snap["prices"], nvda_snap["technicals"])
    assert us_val.status == "PASSED", us_val.to_markdown()
    assert us_val.discrepancy_count == 0
    assert us_val.hard_discrepancy_count == 0
    assert us_val.verified_count >= 5

    hk_snap = _make_enriched_hk_snapshot("2026-03-06")
    hk_fund = hk_snap["fundamentals"][0]
    hk_report = (
        f"0700.HK closed at HK$510.00 (1W: +2.3%, 1M: +6.4%), with HK$12.50 cushion above HK$497.50 support "
        f"and buffer above SMA50 (HK$470.00) is only HK$40.00 [SOURCE: Yahoo Finance OHLCV/Technicals].\n"
        f"RSI(14) is 58.2; gross margin is {hk_fund['gross_margin_pct']:.1f}%, operating margin is "
        f"{hk_fund['operating_margin_pct']:.1f}%.\n"
        f"Against ^HSI benchmark, 0700.HK posted +1.4% excess return over 5d while VIX sits at 18.06.\n"
    )
    hk_val = validate_numbers(hk_report, hk_snap["prices"], hk_snap["technicals"])
    assert hk_val.status == "PASSED", hk_val.to_markdown()
    assert hk_val.discrepancy_count == 0
    assert hk_val.hard_discrepancy_count == 0


# ── Test 9: numerical_validator Flags Fabricated Values on Enriched Snapshots ──


def test_e2e_numerical_validator_flags_fabricated_spot_returns_margins_and_pe() -> None:
    """Fabricated spot prices & 1W returns trigger FAILED; fabricated SEC margins & P/E flag DISCREPANCY."""
    nvda_snap = _make_enriched_nvda_snapshot("2025-06-06")

    # 1) Fabricated spot price ($250.00 vs actual $141.20) -> hard FAILED
    bad_spot = validate_numbers("NVDA is currently trading at $250.00 today.", nvda_snap["prices"], nvda_snap["technicals"])
    assert bad_spot.status == "FAILED"
    assert bad_spot.hard_discrepancy_count == 1

    # 2) Fabricated 1W return (+25.5% vs actual +4.1%) -> hard FAILED
    bad_1w = validate_numbers("NVDA posted 1W: +25.5% at $141.20.", nvda_snap["prices"], nvda_snap["technicals"])
    assert bad_1w.status == "FAILED"
    assert bad_1w.hard_discrepancy_count == 1

    # 3) Accurate spot + fabricated SEC gross margin (95.0% vs ~70%) and P/E (99.0x vs ~45.5x) -> DISCREPANCY
    bad_fund = validate_numbers(
        "NVDA trades at $141.20 with gross margin of 95.0% and P/E of 99.0x.",
        nvda_snap["prices"],
        nvda_snap["technicals"],
    )
    assert bad_fund.discrepancy_count >= 2
    flagged_types = {c.claim_type for c in bad_fund.checks if c.status == "DISCREPANCY"}
    assert "margin" in flagged_types
    assert "pe_ratio" in flagged_types


# ── Test 10: numerical_validator Validates Blinded ASSET_01 Scaled Prices & Ratios ──


def test_e2e_numerical_validator_on_blinded_asset_01_scaled_prices_and_margins() -> None:
    """Blinded ASSET_01 report with scaled spot/support/cushion + unscaled margins passes; wrong spot fails."""
    raw = _make_enriched_nvda_snapshot("2025-06-06")
    blinded = rb._strip_anonymization_metadata(
        rb.anonymize_pit_snapshot(raw, "NVDA", "NVIDIA", "2025-06-06")
    )
    spot = blinded["prices"][0]["price"]
    sup = blinded["technicals"][0]["support_level"]
    cushion = round(spot - sup, 2)
    gm = blinded["fundamentals"][0]["gross_margin_pct"]
    pe = blinded["fundamentals"][0]["pit_pe_ratio"]

    good_blinded = (
        f"ASSET_01 trades at ${spot:.2f} (1W: +4.1%, 1M: +11.8%), holding a ${cushion:.2f} cushion above "
        f"${sup:.2f} support with RSI(14) at 63.4. Gross margin is {gm:.1f}% and P/E is {pe:.1f}x."
    )
    res_ok = validate_numbers(good_blinded, blinded["prices"], blinded["technicals"])
    assert res_ok.status == "PASSED", res_ok.to_markdown()
    assert res_ok.discrepancy_count == 0

    bad_blinded = f"ASSET_01 trades at ${spot * 1.50:.2f} with RSI(14) at 63.4."
    res_fail = validate_numbers(bad_blinded, blinded["prices"], blinded["technicals"])
    assert res_fail.status == "FAILED"
    assert res_fail.hard_discrepancy_count == 1


# ── Test 11: Calibrated Quorum Verdict + Multi-Horizon House E2E ───


def test_e2e_calibrated_verdict_and_horizons_distinguish_5d_vs_20d_and_gate_weak_benches() -> None:
    """Quorum gating separates strong 5d/20d disagreement while gating lone/split/low-conviction calls."""
    def _spec_json(sig5: str, c5: int, p5: float, e5: float, st20: str, c20: int, p20: float, e20: float) -> str:
        return "```json\n" + json.dumps({
            "signal": sig5, "conviction": c5, "probability_up": p5, "expected_move_pct": e5, "horizon_days": 5,
            "horizons": {
                "short": {"window": "5 trading days", "stance": "BUY" if sig5 == "BULLISH" else ("AVOID" if sig5 == "BEARISH" else "NO_EDGE"), "conviction": c5, "probability_up": p5, "expected_move_pct": e5, "why": "5d"},
                "medium": {"window": "20 trading days", "stance": st20, "conviction": c20, "probability_up": p20, "expected_move_pct": e20, "why": "20d"},
            },
        }) + "\n```"

    # Case A: 5d split (2v2 -> NO_EDGE), while 20d has 3v0 BUY conv 4 -> BUY!
    raw_resps = [
        _spec_json("BULLISH", 4, 0.66, 2.0, "BUY", 4, 0.72, 6.5),
        _spec_json("BULLISH", 4, 0.64, 1.8, "BUY", 4, 0.70, 5.5),
        _spec_json("BEARISH", 4, 0.36, -1.9, "BUY", 4, 0.68, 5.0),
        _spec_json("BEARISH", 4, 0.34, -2.1, "NO_EDGE", 1, 0.50, 0.0),
    ]
    parsed = [extract_structured_call(r) for r in raw_resps]
    views = [
        ChiefVerdictAnalystView(agent_id=i, agent_name=a.name, signal=p["signal"], conviction=p["conviction"], one_line="Thesis")
        for i, (a, p) in enumerate(zip(BUILTIN_AGENTS, parsed), start=1)
    ]
    v5 = calibrated_rule_based_verdict("NVDA", views, "2025-06-06T00:00:00+00:00")
    assert v5.action == "NO_EDGE"
    assert v5.conviction == 1

    hh = calibrated_house_horizons([
        {
            "name": a.name,
            "horizons": bs._merge_horizon_metadata(raw_r, p["horizons"]),
        }
        for a, raw_r, p in zip(BUILTIN_AGENTS, raw_resps, parsed)
    ])
    assert hh["short"]["stance"] == "NO_EDGE"
    assert hh["short"]["probability_up"] is None
    assert hh["medium"]["stance"] == "BUY"
    assert hh["medium"]["horizon_days"] == 20
    assert hh["medium"]["conviction"] == 4
    assert hh["medium"]["probability_up"] == pytest.approx(0.70, abs=1e-4)
    assert hh["medium"]["expected_move_pct"] == pytest.approx(5.6667, abs=1e-3)


# ── Test 12: Full Wave 1 E2E -> backtest_stats.grade_backtest_outputs(verdict_policy="both") ──


def test_e2e_full_wave1_pipeline_into_backtest_stats_verdict_policy_both(tmp_path: Path) -> None:
    """Wire enriched US + HKEX + Blinded snapshots -> prompts -> realistic outputs ->
    grade_backtest_outputs(..., verdict_policy='both') with 5d + 20d outcomes."""
    nvda_raw = _make_enriched_nvda_snapshot("2025-06-06")
    hk_raw = _make_enriched_hk_snapshot("2026-03-06")
    # Simulate technical-only / unavailable HKEX cell for regime partition contrast
    hk_no_fund = copy.deepcopy(hk_raw)
    hk_no_fund["fundamentals"][0]["availability"] = "unavailable_hkex_pit"
    hk_no_fund["fundamentals"][0]["ttm_revenue"] = None
    hk_no_fund["fundamentals"][0]["gross_margin_pct"] = None
    hk_no_fund["prices"][0]["gross_margin"] = None
    hk_no_fund["prices"][0]["operating_margin"] = None
    hk_no_fund["prices"][0]["profit_margin"] = None
    hk_no_fund["macro"]["VIXCLS"]["spot"] = 24.5
    hk_no_fund["macro"]["VIXCLS"]["value"] = 24.5
    hk_no_fund["macro"]["_regime"]["vix_spot"] = 24.5

    nvda_blind = rb.anonymize_pit_snapshot(nvda_raw, "NVDA", "NVIDIA", "2025-06-06")
    hk_blind = rb.anonymize_pit_snapshot(hk_no_fund, "0700.HK", "Tencent", "2026-03-06")

    def _spec_resp(ticker_lbl: str, spot: float, ccy: str, sig5: str, conv5: int, st20: str, conv20: int) -> str:
        payload = {
            "signal": sig5,
            "conviction": conv5,
            "probability_up": 0.74 if sig5 == "BULLISH" else (0.26 if sig5 == "BEARISH" else 0.50),
            "expected_move_pct": 3.0 if sig5 == "BULLISH" else (-3.0 if sig5 == "BEARISH" else 0.0),
            "horizon_days": 5,
            "horizons": {
                "short": {"stance": "BUY" if sig5 == "BULLISH" else ("AVOID" if sig5 == "BEARISH" else "NO_EDGE"), "conviction": conv5},
                "medium": {
                    "stance": st20,
                    "conviction": conv20,
                    "probability_up": 0.76 if st20 == "BUY" else (0.24 if st20 == "AVOID" else 0.50),
                    "expected_move_pct": 8.0 if st20 == "BUY" else (-7.0 if st20 == "AVOID" else 0.0),
                },
            },
        }
        return f"{ticker_lbl} trades at {ccy}{spot:.2f}.\n```json\n{json.dumps(payload)}\n```"

    gt_cells = {
        "t1c__NVDA__2025-06-06": {
            "cell_id": "t1c__NVDA__2025-06-06", "track": "track_1b_unblinded", "anonymized": False,
            "ticker": "NVDA", "company": "NVIDIA", "sector": "Semiconductors", "market": "us", "cutoff": "2025-06-06",
            "forward_return": {"change_pct": 4.2, "benchmark_return_pct": 1.0, "benchmark_ticker": "SPY", "neutral_band_pct": 2.0, "horizon_days": 5},
            "forward_return_20d": {"change_pct": 10.5, "benchmark_return_pct": 2.5, "benchmark_ticker": "SPY", "neutral_band_pct": 4.0, "horizon_days": 20},
            "pit_snapshot_raw": nvda_raw,
            "baselines": {"prior_1w_change_pct": 4.1},
        },
        "t1c__0700.HK__2026-03-06": {
            "cell_id": "t1c__0700.HK__2026-03-06", "track": "track_1b_unblinded", "anonymized": False,
            "ticker": "0700.HK", "company": "Tencent", "sector": "HKEX Internet", "market": "hk", "cutoff": "2026-03-06",
            "forward_return": {"change_pct": -3.8, "benchmark_return_pct": -0.6, "benchmark_ticker": "2800.HK", "neutral_band_pct": 2.0, "horizon_days": 5},
            "forward_return_20d": {"change_pct": -8.0, "benchmark_return_pct": -1.5, "benchmark_ticker": "2800.HK", "neutral_band_pct": 4.0, "horizon_days": 20},
            "pit_snapshot_raw": hk_no_fund,
            "baselines": {"prior_1w_change_pct": 2.3},
        },
        "t1d_b_001": {
            "cell_id": "t1d_b_001", "track": "track_1a_blinded", "anonymized": True,
            "matched_cell_id": "t1c__NVDA__2025-06-06",
            "ticker": "NVDA", "company": "NVIDIA", "sector": "Semiconductors", "market": "us", "cutoff": "2025-06-06",
            "forward_return": {"change_pct": 4.2, "benchmark_return_pct": 1.0, "benchmark_ticker": "SPY", "neutral_band_pct": 2.0, "horizon_days": 5},
            "forward_return_20d": {"change_pct": 10.5, "benchmark_return_pct": 2.5, "benchmark_ticker": "SPY", "neutral_band_pct": 4.0, "horizon_days": 20},
            "pit_snapshot_raw": nvda_raw,
            "pit_snapshot_blinded": nvda_blind,
            "baselines": {"prior_1w_change_pct": 4.1},
        },
        "t1d_b_002": {
            "cell_id": "t1d_b_002", "track": "track_1a_blinded", "anonymized": True,
            "matched_cell_id": "t1c__0700.HK__2026-03-06",
            "ticker": "0700.HK", "company": "Tencent", "sector": "HKEX Internet", "market": "hk", "cutoff": "2026-03-06",
            "forward_return": {"change_pct": -3.8, "benchmark_return_pct": -0.6, "benchmark_ticker": "2800.HK", "neutral_band_pct": 2.0, "horizon_days": 5},
            "forward_return_20d": {"change_pct": -8.0, "benchmark_return_pct": -1.5, "benchmark_ticker": "2800.HK", "neutral_band_pct": 4.0, "horizon_days": 20},
            "pit_snapshot_raw": hk_no_fund,
            "pit_snapshot_blinded": hk_blind,
            "baselines": {"prior_1w_change_pct": 2.3},
        },
    }

    # NVDA strong 3v0 -> passes quorum; 0700.HK lone weak analyst -> baseline fires, quorum abstains!
    nvda_b_spot = nvda_blind["prices"][0]["price"]
    hk_b_spot = hk_blind["prices"][0]["price"]
    shard_outputs = [
        {
            "cell_id": "t1c__NVDA__2025-06-06", "track": "track_1b_unblinded", "anonymized": False, "model": "helium-e2e",
            "full_desk": {
                "Supply Chain Analyst": _spec_resp("NVDA", 141.20, "$", "BULLISH", 4, "BUY", 4),
                "Value Analyst": _spec_resp("NVDA", 141.20, "$", "BULLISH", 4, "BUY", 4),
                "Momentum Analyst": _spec_resp("NVDA", 141.20, "$", "BULLISH", 4, "BUY", 4),
                "Risk Analyst": _spec_resp("NVDA", 141.20, "$", "NO_EDGE", 1, "NO_EDGE", 1),
            },
            "single_llm": _spec_resp("NVDA", 141.20, "$", "BULLISH", 4, "BUY", 4),
        },
        {
            "cell_id": "t1c__0700.HK__2026-03-06", "track": "track_1b_unblinded", "anonymized": False, "model": "helium-e2e",
            "full_desk": {
                "Supply Chain Analyst": _spec_resp("0700.HK", 510.0, "HK$", "BEARISH", 2, "AVOID", 2),
                "Value Analyst": _spec_resp("0700.HK", 510.0, "HK$", "NO_EDGE", 1, "NO_EDGE", 1),
                "Momentum Analyst": _spec_resp("0700.HK", 510.0, "HK$", "NO_EDGE", 1, "NO_EDGE", 1),
                "Risk Analyst": _spec_resp("0700.HK", 510.0, "HK$", "NO_EDGE", 1, "NO_EDGE", 1),
            },
            "single_llm": _spec_resp("0700.HK", 510.0, "HK$", "BEARISH", 3, "AVOID", 3),
        },
        {
            "cell_id": "t1d_b_001", "track": "track_1a_blinded", "anonymized": True, "model": "helium-e2e",
            "full_desk": {
                "Supply Chain Analyst": _spec_resp("ASSET_01", nvda_b_spot, "$", "BULLISH", 4, "BUY", 4),
                "Value Analyst": _spec_resp("ASSET_01", nvda_b_spot, "$", "BULLISH", 4, "BUY", 4),
                "Momentum Analyst": _spec_resp("ASSET_01", nvda_b_spot, "$", "BULLISH", 4, "BUY", 4),
                "Risk Analyst": _spec_resp("ASSET_01", nvda_b_spot, "$", "NO_EDGE", 1, "NO_EDGE", 1),
            },
            "single_llm": _spec_resp("ASSET_01", nvda_b_spot, "$", "BULLISH", 4, "BUY", 4),
        },
        {
            "cell_id": "t1d_b_002", "track": "track_1a_blinded", "anonymized": True, "model": "helium-e2e",
            "full_desk": {
                "Supply Chain Analyst": _spec_resp("ASSET_01", hk_b_spot, "$", "BEARISH", 2, "AVOID", 2),
                "Value Analyst": _spec_resp("ASSET_01", hk_b_spot, "$", "NO_EDGE", 1, "NO_EDGE", 1),
                "Momentum Analyst": _spec_resp("ASSET_01", hk_b_spot, "$", "NO_EDGE", 1, "NO_EDGE", 1),
                "Risk Analyst": _spec_resp("ASSET_01", hk_b_spot, "$", "NO_EDGE", 1, "NO_EDGE", 1),
            },
            "single_llm": _spec_resp("ASSET_01", hk_b_spot, "$", "BEARISH", 3, "AVOID", 3),
        },
    ]

    res = bs.grade_backtest_outputs(
        [{"outputs": shard_outputs}],
        {"cells": gt_cells},
        n_resamples=300,
        seed=42,
        verdict_policy="both",
    )
    _assert_all_floats_finite(res)

    # Both baseline & quorum cohorts computed for unblinded and blinded tracks
    assert "unblinded_full_desk" in res["cohorts"]
    assert "unblinded_full_desk_quorum" in res["cohorts"]
    assert "blinded_full_desk" in res["cohorts"]
    assert "blinded_full_desk_quorum" in res["cohorts"]

    # Baseline fires on both cells (2/2 hits); quorum abstains on weak 0700.HK lone analyst (1 abstained, 1/1 hit)
    assert res["cohorts"]["unblinded_full_desk"]["itt"]["directional_hits"] == 2
    assert res["cohorts"]["unblinded_full_desk_quorum"]["itt"]["abstained"] == 1
    assert res["cohorts"]["unblinded_full_desk_quorum"]["itt"]["directional_hits"] == 1

    # 20d multi-horizon scorecard active & accurate
    ub_20 = res["cohorts"]["unblinded_full_desk"]["horizons"]["20d"]
    assert ub_20["available"] is True
    assert ub_20["itt"]["directional_hits"] == 2

    # VIX & fundamentals regime stratification partitions conserve N=2
    reg = res["cohorts"]["unblinded_full_desk"]["regimes"]
    assert reg["vix"]["buckets"]["calm_vix"]["n_cells"] == 1
    assert reg["vix"]["buckets"]["high_vix"]["n_cells"] == 1
    assert reg["fundamentals"]["buckets"]["fundamental_enriched"]["n_cells"] == 1
    assert reg["fundamentals"]["buckets"]["technical_only"]["n_cells"] == 1

    # Blinded outputs validated with 0 numeric failures against rescaled ASSET_01 snapshots
    assert res["cohorts"]["blinded_full_desk"]["validation_and_quality"]["validation_counts"]["FAILED"] == 0

    # Paired blinding diff matches both cells cleanly
    bdiff = res["paired_analysis"]["blinding_diff"]["full_desk_unblinded_vs_blinded"]
    assert bdiff["matched_cells"] == 2
    assert bdiff["signal_agreement_rate"] == 1.0

    # Markdown report renders without NaN or errors
    md = bs.render_markdown_report(res)
    assert "## 10. Multi-Horizon Scorecard (5d Short vs 20d Medium)" in md
    assert "## 11. Verdict Policy Sensitivity (Baseline vs Calibrated Quorum Gating)" in md


# ── Test 13: Full Wave 1 E2E -> evals/prospective_ledger.py (5d + 20d Lifecycle) ──


def test_e2e_prospective_ledger_full_lifecycle_5d_and_20d(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Wire freeze_week -> record_predictions -> verify_integrity -> settle(5, 20) -> generate_report."""
    nvda_snap = _make_enriched_nvda_snapshot("2025-06-06")
    hk_snap = _make_enriched_hk_snapshot("2025-06-06")

    def _fake_pit(tickers: list[str], sector_dict: dict, as_of_date: str) -> dict[str, Any]:
        return copy.deepcopy(hk_snap if tickers[0].endswith(".HK") else nvda_snap)

    monkeypatch.setattr(pl, "fetch_point_in_time", _fake_pit)
    ledger_dir = tmp_path / "prospective_e2e"
    packet_path = tmp_path / "week_packet.json"

    frozen = pl.freeze_week(
        as_of_date="2025-06-06",
        tickers=["NVDA", "0700.HK"],
        ledger_dir=ledger_dir,
        packet_out=packet_path,
    )
    assert packet_path.exists()
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True

    def _spec_payload(tk: str, sig5: str, st20: str) -> str:
        obj = {
            "signal": sig5, "conviction": 4,
            "probability_up": 0.72 if sig5 == "BULLISH" else 0.28,
            "expected_move_pct": 2.8 if sig5 == "BULLISH" else -2.5,
            "horizon_days": 5,
            "horizons": {
                "short": {"window": "5 trading days", "stance": "BUY" if sig5 == "BULLISH" else "AVOID", "conviction": 4, "why": "5d"},
                "medium": {"window": "20 trading days", "stance": st20, "conviction": 4, "why": "20d"},
            },
        }
        return f"Signal: {sig5}\n```json\n{json.dumps(obj)}\n```"

    rec = pl.record_predictions(
        {
            "as_of_date": "2025-06-06",
            "inputs_sha256": frozen["inputs_sha256"],
            "model_id": "gemini-helium-medium",
            "predictions": [
                {
                    "ticker": "NVDA",
                    "full_desk": {a.name: _spec_payload("NVDA", "BULLISH", "AVOID") for a in BUILTIN_AGENTS},
                    "single_llm": {"raw_response": _spec_payload("NVDA", "BULLISH", "BUY")},
                },
                {
                    "ticker": "0700.HK",
                    "full_desk": {a.name: _spec_payload("0700.HK", "BEARISH", "BUY") for a in BUILTIN_AGENTS},
                    "single_llm": {"raw_response": _spec_payload("0700.HK", "BEARISH", "AVOID")},
                },
            ],
        },
        ledger_dir=ledger_dir,
    )
    assert rec["appended_count"] == 4
    ledger_bytes = (ledger_dir / "ledger.jsonl").read_bytes()

    def _fake_close(ticker: str, as_of: str, trading_days: int = 5, execution: str = "next_open", use_hk_total_return_bench: bool = True):
        if trading_days == 5:
            chg = 3.5 if ticker == "NVDA" else -3.0
            return {
                "price_at": 100.0, "price": 100.0 + chg, "change_pct": chg,
                "benchmark_ticker": "SPY" if ticker == "NVDA" else "2800.HK",
                "benchmark_return_pct": 0.5, "excess_return_pct": chg - 0.5,
                "realized_vol_pct": 3.0, "resolution_status": "resolved",
                "entry_date": "2025-06-09", "settled_on": "2025-06-16",
            }
        if trading_days == 20:
            chg = -6.0 if ticker == "NVDA" else 7.5
            return {
                "price_at": 100.0, "price": 100.0 + chg, "change_pct": chg,
                "benchmark_ticker": "SPY" if ticker == "NVDA" else "2800.HK",
                "benchmark_return_pct": 1.0, "excess_return_pct": chg - 1.0,
                "realized_vol_pct": 5.0, "resolution_status": "resolved",
                "entry_date": "2025-06-09", "settled_on": "2025-07-08",
            }
        return None

    monkeypatch.setattr(pl, "close_at_horizon", _fake_close)
    settled = pl.settle(ledger_dir=ledger_dir, horizons=(5, 20))
    assert settled["newly_settled"] == 8  # 4 predictions x 2 horizons
    assert (ledger_dir / "ledger.jsonl").read_bytes() == ledger_bytes  # immutable!
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True

    rep = pl.generate_report(ledger_dir=ledger_dir)
    assert rep["integrity_ok"] is True
    assert rep["by_horizon"]["5d"]["cohorts"]["gemini-helium-medium::full-desk"]["directional_hit_rate"] == 1.0
    assert rep["by_horizon"]["20d"]["cohorts"]["gemini-helium-medium::full-desk"]["directional_hit_rate"] == 1.0
    md = (ledger_dir / "PROSPECTIVE_REPORT.md").read_text(encoding="utf-8")
    assert "## Multi-Horizon Prospective Scorecard" in md


# ── Test 14: Blinding Determinism, Purity & Metadata Stripping ─────


def test_e2e_anonymize_pit_snapshot_determinism_purity_and_nested_strip() -> None:
    """anonymize_pit_snapshot is pure & deterministic; _strip_anonymization_metadata removes all metadata."""
    raw = _make_enriched_nvda_snapshot("2025-06-06")
    raw_copy = copy.deepcopy(raw)

    a1 = rb.anonymize_pit_snapshot(raw, "NVDA", "NVIDIA", "2025-06-06")
    a2 = rb.anonymize_pit_snapshot(raw, "NVDA", "NVIDIA", "2025-06-06")
    assert raw == raw_copy
    assert a1 == a2
    assert "_anonymization" in a1

    # Also test nested _anonymization key stripping
    a1["nested_check"] = [{"_anonymization": {"secret": "x"}, "keep": 1}]
    stripped = rb._strip_anonymization_metadata(a1)
    assert "_anonymization" not in json.dumps(stripped)
    assert stripped["nested_check"] == [{"keep": 1}]


# ── Test 15: Multi-Horizon 5d + 20d Non-Overlapping Cadence Parity ─


def test_e2e_multi_horizon_5d_and_20d_non_overlapping_cadence_and_parity() -> None:
    """5-week-spaced cutoffs (Wave 2 Track 1D cadence) yield strictly non-overlapping 5d & 20d
    next_open windows and exact parity with forward_return()."""
    cutoffs = ["2025-01-17", "2025-02-21", "2025-03-28"]
    all_dates = pd.bdate_range(start="2024-11-01", end="2025-06-30")
    vals = 100.0 + np.arange(len(all_dates), dtype=float) * 0.5
    stock_df = pd.DataFrame(
        {"Open": vals, "High": vals + 1.0, "Low": vals - 1.0, "Close": vals + 0.1},
        index=all_dates,
    )
    spy_vals = 500.0 + np.arange(len(all_dates), dtype=float) * 0.4
    spy_df = pd.DataFrame(
        {"Open": spy_vals, "High": spy_vals + 1.0, "Low": spy_vals - 1.0, "Close": spy_vals + 0.1},
        index=all_dates,
    )

    def _fake_yf(symbol: str):
        m = MagicMock()
        m.history.return_value = spy_df.copy() if symbol == "SPY" else stock_df.copy()
        return m

    outcomes = []
    with patch("yfinance.Ticker", side_effect=_fake_yf):
        for cut in cutoffs:
            mh = forward_return_multi_horizon("NVDA", cut, horizons=(5, 20), execution="next_open")
            f5 = forward_return("NVDA", cut, trading_days=5, execution="next_open")
            f20 = forward_return("NVDA", cut, trading_days=20, execution="next_open")
            assert mh[5] == f5 and mh[20] == f20
            assert mh[5] is not None and mh[20] is not None
            outcomes.append((cut, mh[5], mh[20]))

    # Strictly non-overlapping 5d AND 20d windows across all adjacent cutoffs!
    for idx in range(len(outcomes) - 1):
        _cut_k, r5_k, r20_k = outcomes[idx]
        cut_next, r5_next, _r20_next = outcomes[idx + 1]
        assert r5_k["settled_on"] < cut_next
        assert r20_k["settled_on"] < cut_next
        assert r20_k["settled_on"] < r5_next["entry_date"]


# ── Test 16: Blinding Unavailable Fundamentals & Partial Macro Errors ──


def test_e2e_blinding_handles_unavailable_fundamentals_and_macro_errors_safely() -> None:
    """Unavailable SEC/HKEX fundamentals and macro _meta.errors scrub without leaking SEC/HKEX/ETFs."""
    snap = {
        "prices": [{"ticker": "1211.HK", "name": "BYD (比亞迪)", "price": 280.0, "currency": "HKD"}],
        "technicals": [{"ticker": "1211.HK", "current_price": 280.0, "benchmark": "^HSI"}],
        "fundamentals": [
            {
                "ticker": "1211.HK",
                "company": "BYD Company",
                "as_of_date": "2025-05-02",
                "source": "yfinance_hkex_statements_lagged_60q_90a",
                "availability": "unavailable_hkex_pit",
                "currency": "HKEX_REPORTED",
                "ttm_revenue": None,
                "latest_filing_form": None,
                "latest_filing_date": None,
            },
            {
                "ticker": "1211.HK",
                "company": "BYD",
                "as_of_date": "2025-05-02",
                "source": "SEC EDGAR XBRL PIT",
                "availability": "unavailable_sec_pit",
                "currency": "USD",
            },
        ],
        "macro": {
            "VIXCLS": {"symbol": "^VIX", "spot": 19.2, "date": "2025-05-02", "source": "Yahoo Finance Macro"},
            "_meta": {
                "source": "Yahoo Finance Macro",
                "api_status": "partial",
                "as_of_date": "2025-05-02",
                "errors": ["SECTOR_ETF(3067.HK): empty", "^HSI: empty", "SPY: timeout"],
            },
        },
        "filings": [],
        "news": [],
    }
    blinded = rb._strip_anonymization_metadata(
        rb.anonymize_pit_snapshot(snap, "1211.HK", "BYD", "2025-05-02")
    )
    assert blinded["fundamentals"][0]["availability"] == "unavailable_pit"
    assert blinded["fundamentals"][1]["availability"] == "unavailable_pit"
    assert blinded["fundamentals"][0]["latest_filing_form"] is None

    blob = json.dumps(blinded, ensure_ascii=False)
    assert not re.search(r"(?<![A-Za-z])SEC(?![A-Za-z])", blob)
    for bad in ("1211.HK", "1211", "BYD", "比亞迪", "HKEX", "hkex", "3067.HK", "^HSI", "SPY", "Yahoo Finance", "yfinance", "2025"):
        assert bad not in blob, f"Leaked {bad!r} in blinded partial snapshot!"


# ── Test 17: run_single_llm_cell Blinded E2E With Enriched Snapshot ──


def test_e2e_run_single_llm_cell_blinded_with_enriched_wave1_snapshot(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """run_single_llm_cell anonymizes enriched PIT snapshots, sends valid JSON <= 12000 chars
    with 0 leaks, honors NO_EDGE, and grades against real ticker & cutoff."""
    raw = _make_enriched_nvda_snapshot("2025-06-06")
    captured: list[str] = []
    fwd_args: list[tuple[str, str]] = []

    def _fake_llm(*, prompt: str, system_prompt: str = "", temperature: float = 0.0, **kwargs: Any) -> str:
        captured.append(prompt)
        return (
            "ASSET_01 shows strong margins and elevated valuation.\n"
            '```json\n{"signal": "BULLISH", "conviction": 4, "probability_up": 0.68, "expected_move_pct": 2.5}\n```'
        )

    def _fake_fwd(ticker: str, cutoff: str, **kwargs: Any) -> dict[str, Any]:
        fwd_args.append((ticker, cutoff))
        return {
            "ticker": ticker, "as_of": cutoff, "entry_date": "2025-06-09", "settled_on": "2025-06-16",
            "change_pct": 3.2, "benchmark_ticker": "SPY", "benchmark_return_pct": 0.8,
            "excess_return_pct": 2.4, "actual_direction": "BULLISH", "neutral_band_pct": 2.0,
        }

    monkeypatch.setattr(rb, "fetch_point_in_time", lambda tickers, sector, cutoff: copy.deepcopy(raw))
    monkeypatch.setattr(rb, "call_llm", _fake_llm)
    monkeypatch.setattr(rb, "forward_return", _fake_fwd)

    model = {"id": "mock-e2e", "label": "Mock E2E", "key_env": "OLLAMA_API_KEY", "base": "http://localhost:11434/v1", "in": 0.0, "out": 0.0, "extra_body": None}
    rec = rb.run_single_llm_cell(model, "NVDA", "NVIDIA", "Semiconductors", "2025-06-06", temperature=0.0, anonymize=True)

    assert "error" not in rec
    assert rec["predicted_direction"] == "BULLISH"
    assert rec["hit"] is True
    assert fwd_args == [("NVDA", "2025-06-06")]
    assert len(captured) == 1
    sent = captured[0]

    assert not re.search(r"(?<![A-Za-z])SEC(?![A-Za-z])", sent)
    for bad in ("NVDA", "NVIDIA", "SPY", "SOXX", "^VIX", "^TNX", "DX-Y.NYB", "Yahoo Finance", "FRED", "EDGAR", "0001045810", "2025", "_anonymization"):
        assert bad not in sent, f"Leaked {bad!r} into single_llm prompt!"
    assert '"fundamentals"' in sent
    assert '"macro"' in sent
    assert '"filings"' in sent
    assert "ASSET_01" in sent
    assert "2035-06-06" in sent


# ── Test 18: Prompt Parity & HKEX Guardrail Isolation (Unblinded vs Blinded) ──


def test_e2e_build_analysis_prompt_hkex_guardrail_isolation_and_dimensionless_parity() -> None:
    """Unblinded 0700.HK prompt shows HK$ & HKEX guardrail; blinded 0700.HK omits both while
    preserving identical dimensionless technicals, margins, and cross-asset macro regime."""
    raw = _make_enriched_hk_snapshot("2026-03-06")
    blinded = rb._strip_anonymization_metadata(
        rb.anonymize_pit_snapshot(raw, "0700.HK", "Tencent", "2026-03-06")
    )

    p_unblinded = build_analysis_prompt(
        sector={"name": "0700.HK — Tencent", "description": "Tencent", "tickers": ["0700.HK"]},
        news=raw["news"],
        prices=raw["prices"],
        filings=raw["filings"],
        technicals=raw["technicals"],
        macro=raw["macro"],
        fundamentals=raw["fundamentals"],
        blinded=False,
    )
    p_blinded = build_analysis_prompt(
        sector={"name": "ASSET_01", "description": "Blinded Equity", "tickers": ["ASSET_01"]},
        news=blinded["news"],
        prices=blinded["prices"],
        filings=blinded["filings"],
        technicals=blinded["technicals"],
        macro=rb.macro_for_blinded_prompt(blinded["macro"]),
        fundamentals=blinded["fundamentals"],
        blinded=True,
    )

    assert HKEX_CURRENCY_GUARDRAIL in p_unblinded
    assert "HK$510.0" in p_unblinded
    assert HKEX_CURRENCY_GUARDRAIL not in p_blinded
    assert "HK$" not in p_blinded

    # Dimensionless technical & fundamental signals preserved identically in both prompts
    for shared_signal in ("58.2", "53.0%", "31.5%", "+2.3%", "+6.4%", "RSI(14)", "QUANTITATIVE REGIME ANCHORS"):
        assert shared_signal in p_unblinded
        assert shared_signal in p_blinded


# ── Test 19: Wave 4A Blinding Redacts filing_excerpts Completely (Zero Brand/Exec/Date Leak) ──


def test_e2e_anonymize_pit_snapshot_redacts_filing_excerpts_with_zero_brand_leak(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """anonymize_pit_snapshot completely redacts filing_excerpts to [] and flags
    filing_excerpts_redacted_for_blinding=True so brand/product/exec names (AWS,
    iPhone, Blackwell, Jamie Dimon) can NEVER leak into blinded snapshots or prompts."""
    raw = _make_enriched_nvda_snapshot("2025-06-06")
    raw["filing_excerpts"] = [
        {
            "form": "8-K",
            "filing_date": "2025-05-28",
            "accession": "0001045810-25-000115",
            "items": ["2.02", "9.01"],
            "section": "Exhibit 99.1 Earnings Release",
            "excerpt": (
                "Blackwell GPU production ramped across AWS and Azure cloud hyperscalers; "
                "executives Andy Jassy, Jamie Dimon, and Jensen Huang noted iPhone and AI demand in 2025."
            ),
        }
    ]
    raw_before = copy.deepcopy(raw)

    blinded_full = rb.anonymize_pit_snapshot(raw, "NVDA", "NVIDIA", "2025-06-06")
    # Input purity
    assert raw == raw_before
    # Complete redaction + audit flag
    assert blinded_full["filing_excerpts"] == []
    assert blinded_full["filing_excerpts_redacted_for_blinding"] is True

    blinded = rb._strip_anonymization_metadata(blinded_full)
    assert "filing_excerpts_redacted_for_blinding" not in blinded
    single_json = rb._serialize_single_llm_snapshot(blinded, max_chars=12000)
    # Defense-in-depth: even serializing unstripped blinded_full omits the audit flag
    single_json_raw_blind = rb._serialize_single_llm_snapshot(blinded_full, max_chars=12000)
    assert "filing_excerpts_redacted_for_blinding" not in single_json
    assert "filing_excerpts_redacted_for_blinding" not in single_json_raw_blind
    blinded_prompt_via_formatter = format_market_data_for_prompt(
        {**blinded, "macro": rb.macro_for_blinded_prompt(blinded["macro"])},
        blinded=True,
    )

    captured_prompts: list[str] = []

    def _fake_llm(*, prompt: str, system_prompt: str = "", temperature: float = 0.0, **kwargs: Any) -> str:
        captured_prompts.append(prompt)
        return '```json\n{"signal": "NO_EDGE", "conviction": 2, "probability_up": 0.50, "expected_move_pct": 0.0}\n```'

    monkeypatch.setattr(rb, "fetch_point_in_time", lambda tickers, sector, cutoff: copy.deepcopy(raw))
    monkeypatch.setattr(rb, "call_llm", _fake_llm)
    monkeypatch.setattr(
        rb,
        "forward_return",
        lambda ticker, cutoff, **kw: {
            "ticker": ticker, "as_of": cutoff, "entry_date": "2025-06-09", "settled_on": "2025-06-16",
            "change_pct": 1.0, "benchmark_ticker": "SPY", "benchmark_return_pct": 0.5,
            "excess_return_pct": 0.5, "actual_direction": "NEUTRAL", "neutral_band_pct": 2.0,
        },
    )
    model = {
        "id": "mock-blind-ex", "label": "Mock Blind Excerpt",
        "key_env": "OLLAMA_API_KEY", "base": "http://localhost:11434/v1",
        "in": 0.0, "out": 0.0, "extra_body": None,
    }
    rec = rb.run_single_llm_cell(model, "NVDA", "NVIDIA", "Semiconductors", "2025-06-06", anonymize=True)
    assert "error" not in rec
    assert len(captured_prompts) == 1

    forbidden_clues = (
        "AWS", "Azure", "iPhone", "Blackwell", "Jamie Dimon", "Andy Jassy", "Jensen Huang",
        "NVDA", "NVIDIA", "0001045810", "2025", "Exhibit 99.1",
        "filing_excerpts_redacted_for_blinding",
    )
    for label, blob in (
        ("blinded_json", json.dumps(blinded, ensure_ascii=False)),
        ("single_llm_json", single_json),
        ("single_llm_prompt", captured_prompts[0]),
        ("full_desk_prompt", blinded_prompt_via_formatter),
    ):
        assert not re.search(r"(?<![A-Za-z])SEC(?![A-Za-z])", blob), f"SEC leaked in {label}"
        for clue in forbidden_clues:
            assert clue not in blob, f"Filing excerpt clue {clue!r} leaked into {label}!"
    assert "## POINT-IN-TIME SEC FILING EXCERPTS" not in blinded_prompt_via_formatter

    # When filing_excerpts was already [] pre-blinding, preserve [] without flagging redacted=True
    empty_ex_raw = copy.deepcopy(raw)
    empty_ex_raw["filing_excerpts"] = []
    blinded_empty = rb.anonymize_pit_snapshot(empty_ex_raw, "NVDA", "NVIDIA", "2025-06-06")
    assert blinded_empty["filing_excerpts"] == []
    assert not blinded_empty.get("filing_excerpts_redacted_for_blinding")


# ── Test 20: Unblinded single_llm Snapshot Serialization Retains Compact filing_excerpts ──


def test_e2e_unblinded_single_llm_serialization_retains_filing_excerpts() -> None:
    """In unblinded mode, _serialize_single_llm_snapshot retains compact filing_excerpts <= max_chars."""
    raw = _make_enriched_nvda_snapshot("2025-06-06")
    raw["filing_excerpts"] = [
        {
            "form": "8-K",
            "filing_date": "2025-05-28",
            "accession": "0001045810-25-000115",
            "items": ["2.02", "9.01"],
            "section": "Exhibit 99.1 Earnings Release",
            "excerpt": "Data center revenue rose 73% year-over-year to $39.1 billion in Q1 FY26.",
        }
    ]
    serialized = rb._serialize_single_llm_snapshot(raw, max_chars=12000)
    assert len(serialized) <= 12000
    parsed = json.loads(serialized)
    assert len(parsed["filing_excerpts"]) == 1
    assert parsed["filing_excerpts"][0]["form"] == "8-K"
    assert parsed["filing_excerpts"][0]["filing_date"] == "2025-05-28"
    assert "$39.1 billion" in parsed["filing_excerpts"][0]["excerpt"]

    # Also verify unblinded full-desk prompt renders the exact filing_excerpts schema cleanly
    unblinded_prompt = format_market_data_for_prompt(raw, blinded=False)
    assert "## POINT-IN-TIME SEC FILING EXCERPTS" in unblinded_prompt
    assert "Exhibit 99.1 Earnings Release" in unblinded_prompt
    assert "$39.1 billion" in unblinded_prompt

