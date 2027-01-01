"""
Permanent Fast Offline CI Regression Smoke Suite for the MarketPulse Evaluation Stack.

Exercises the complete offline evaluation pipeline end-to-end (< 3s, 0 live network,
DISABLE_DEEPSEEK=1) so GitHub Actions CI permanently locks in every invariant:
  1. ``fetch_point_in_time(..., include_macro=True, include_fundamentals=True, include_filings=True)``
  2. ``anonymize_pit_snapshot`` & ``macro_for_blinded_prompt``
  3. ``_serialize_single_llm_snapshot``
  4. ``build_analysis_prompt(..., blinded=True/False)``
  5. ``validate_numbers``
  6. ``calibrated_rule_based_verdict`` & ``calibrated_house_horizons``
  7. ``evals/backtest_stats.py:grade_backtest_outputs(..., verdict_policy="both")``
  8. ``evals/prospective_ledger.py`` CLI (``freeze-week`` -> ``record-predictions`` ->
     ``settle`` 5d+20d -> ``verify-integrity`` -> ``report``)
  9. ``evals/run_backtest.py`` CLI ``--help`` + ``DISABLE_DEEPSEEK=1`` safety guard

Explicit permanent canary checks:
  - 0 lookahead dates (SEC XBRL, SEC filings, Yahoo macro, archived news)
  - HKEX 90d annual / 60d interim statutory publication lag + ``stock.info`` tripwire
  - SEC XBRL 10:1 stock-split consistency for TTM EPS & PIT P/E
  - 0 blinding leaks across US & HKEX JSON, single-LLM payload, and full-desk prompt
  - 5d + 20d quorum forecast clearing (``probability_up=None``, ``expected_move_pct=None``) on ``NO_EDGE``
"""

from __future__ import annotations

import copy
import json
import math
import re
import socket
import sys
import urllib.request
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock, patch

import numpy as np
import pandas as pd
import pytest
import requests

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
from evals.point_in_time import fetch_point_in_time  # noqa: E402
from utils.numerical_validator import validate_numbers  # noqa: E402
from utils.prompts import HKEX_CURRENCY_GUARDRAIL, build_analysis_prompt  # noqa: E402

_LOCAL_USER_PATH_RE = re.compile(r"[A-Za-z]:\\Users\\|/Users/", re.IGNORECASE)


@pytest.fixture(autouse=True)
def _ci_smoke_strict_offline_and_fast_guards(monkeypatch: pytest.MonkeyPatch) -> None:
    """Guarantee 0 live network calls and avoid redundant git subprocess spawns in CI smoke."""
    def _deny_network(*args: Any, **kwargs: Any) -> Any:
        raise RuntimeError(f"Live network call forbidden in offline CI smoke suite: args={args!r}")

    monkeypatch.setattr(socket.socket, "connect", _deny_network)
    monkeypatch.setattr(socket, "create_connection", _deny_network)
    monkeypatch.setattr(requests.Session, "request", _deny_network)
    monkeypatch.setattr(urllib.request, "urlopen", _deny_network)
    monkeypatch.setattr(bs, "get_git_sha", lambda: "ci-smoke-sha")
    monkeypatch.setattr(pl, "get_git_sha", lambda: "ci-smoke-sha")
    monkeypatch.setattr(rb, "get_git_sha", lambda: "ci-smoke-sha")


# ── Compact Deterministic Offline Fixtures ───────────────────────────────────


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


def _make_macro_frames(cutoff: str, *, include_future_poison: bool = True) -> dict[str, pd.DataFrame]:
    pre_dates = pd.bdate_range(end=cutoff, periods=65)
    post_dates = pd.bdate_range(start=pd.Timestamp(cutoff) + pd.Timedelta(days=3), periods=4)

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
        "^VIX": _series(16.0, 0.03, 92.0),
        "^TNX": _series(4.15, 0.004, 9.80),
        "DX-Y.NYB": _series(99.0, 0.01, 150.0),
        "SPY": _series(520.0, 0.9, 2500.0),
        "^HSI": _series(20500.0, 40.0, 99000.0),
        "2800.HK": _series(21.0, 0.04, 99.0),
        "SOXX": _series(195.0, 0.7, 5000.0),
        "3067.HK": _series(9.5, 0.02, 99.0),
        "KWEB": _series(30.0, 0.05, 300.0),
        "QQQ": _series(450.0, 0.8, 2200.0),
    }


def _make_nvda_companyfacts(*, include_future_poison: bool = True) -> dict[str, Any]:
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
    debt = [{"end": "2025-04-27", "filed": "2025-05-28", "form": "10-Q", "val": 8_464_000_000}]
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
                "LongTermDebtNoncurrent": {"units": {"USD": debt}},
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
        descs.insert(0, "FUTURE POISON 10-K")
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


def _make_hkex_ticker_stub():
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
            pd.Timestamp("2025-12-31"): [180e9, 310e9],  # FYE requires 90d lag (blocked 2026-03-06)
            pd.Timestamp("2025-06-30"): [145e9, 340e9],  # H1 interim requires 60d lag (allowed 2026-03-06)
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


def _make_us_snapshot(cutoff: str = "2025-06-06") -> dict[str, Any]:
    pit_macro.clear_pit_macro_cache()
    pit_fundamentals.clear_pit_fundamentals_cache()

    price = {
        "ticker": "NVDA", "name": "NVIDIA Corporation", "price": 141.20, "prev_close": 135.64,
        "change_1w_pct": 4.10, "change_1m_pct": 11.80, "52w_high": 153.13, "52w_low": 90.69,
        "market_cap": 3_450_000_000_000.0, "currency": "USD", "error": None,
    }
    ta = {
        "ticker": "NVDA", "error": None, "current_price": 141.20, "sma_20": 134.50, "sma_50": 125.00,
        "above_sma_20": True, "above_sma_50": True, "rsi_14": 63.4, "macd_line": 3.40,
        "macd_signal": 2.65, "macd_histogram": 0.75, "macd_bullish": True,
        "bb_upper": 146.80, "bb_middle": 134.50, "bb_lower": 122.20, "bb_position": 0.77,
        "volume_ratio": 1.28, "support_level": 139.75, "resistance_level": 148.50,
        "52w_high": 153.13, "52w_low": 90.69, "change_5d_pct": 4.10, "change_20d_pct": 11.80,
        "atr_14": 4.85, "typical_week_move_pct": 4.2, "benchmark": "SPY",
        "excess_5d_pct": 2.60, "excess_21d_pct": 7.40,
        "summary": "NVDA RSI=63.4 | MACD bullish | Outperformed SPY in USD",
    }
    frames = _make_macro_frames(cutoff, include_future_poison=True)
    facts = _make_nvda_companyfacts(include_future_poison=True)
    subs = _make_nvda_submissions(include_future_poison=True)
    tickers_json = {"0": {"cik_str": 1045810, "ticker": "NVDA", "title": "NVIDIA CORP"}}
    sector = {"name": "NVDA — NVIDIA", "description": "NVIDIA (NVDA) — Semiconductors / AI.", "tickers": ["NVDA"], "keywords": ["NVDA", "NVIDIA"]}
    sample_news = [{
        "title": "NVIDIA (NVDA) gains +4.1% vs SPY and SOXX on AI demand",
        "source": "Reuters",
        "link": "https://reuters.com/nvda-2025-06-05",
        "published": "2025-06-05",
        "summary": "NVIDIA traded at $141.20 in USD after SEC EDGAR 10-Q; Jensen Huang cited demand vs QQQ.",
    }]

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
        raise AssertionError(f"Unexpected SEC URL: {url}")

    with (
        patch("evals.point_in_time.get_stock_snapshot", return_value=copy.deepcopy(price)),
        patch("evals.point_in_time.compute_technicals", return_value=copy.deepcopy(ta)),
        patch("evals.point_in_time.news_as_of", return_value=copy.deepcopy(sample_news)),
        patch("yfinance.Ticker", side_effect=_fake_yf),
        patch.object(pit_fundamentals, "_sec_fetch_json", side_effect=_fake_sec),
    ):
        snap = fetch_point_in_time(
            ["NVDA"], sector, cutoff,
            include_macro=True, include_fundamentals=True, include_filings=True,
        )
    pit_macro.clear_pit_macro_cache()
    pit_fundamentals.clear_pit_fundamentals_cache()
    return snap


def _make_hk_snapshot(cutoff: str = "2026-03-06") -> dict[str, Any]:
    pit_macro.clear_pit_macro_cache()
    pit_fundamentals.clear_pit_fundamentals_cache()

    price = {
        "ticker": "0700.HK", "name": "Tencent Holdings (騰訊)", "price": 510.0, "prev_close": 498.5,
        "change_1w_pct": 2.30, "change_1m_pct": 6.40, "52w_high": 544.0, "52w_low": 365.0,
        "market_cap": 4_650_000_000_000.0, "currency": "HKD", "revenue_ttm": None, "eps_ttm": None,
        "error": None,
    }
    ta = {
        "ticker": "0700.HK", "error": None, "current_price": 510.0, "sma_20": 495.0, "sma_50": 470.0,
        "above_sma_20": True, "above_sma_50": True, "rsi_14": 58.2, "macd_line": 6.80,
        "macd_signal": 5.10, "macd_histogram": 1.70, "macd_bullish": True,
        "bb_upper": 528.0, "bb_middle": 495.0, "bb_lower": 462.0, "bb_position": 0.73,
        "volume_ratio": 1.15, "support_level": 497.5, "resistance_level": 532.0,
        "52w_high": 544.0, "52w_low": 365.0, "change_5d_pct": 2.30, "change_20d_pct": 6.40,
        "atr_14": 11.40, "typical_week_move_pct": 3.1, "benchmark": "^HSI",
        "excess_5d_pct": 1.40, "excess_21d_pct": 3.20,
        "summary": "Tencent (騰訊) RSI=58.2 | Outperformed ^HSI in HKD",
    }
    frames = _make_macro_frames(cutoff, include_future_poison=True)
    hk_stub = _make_hkex_ticker_stub()
    sector = {"name": "0700.HK — Tencent", "description": "Tencent (0700.HK) — HKEX Internet.", "tickers": ["0700.HK"], "keywords": ["0700.HK", "Tencent"]}
    sample_news = [{
        "title": "Tencent (騰訊) 0700.HK gains +2.3% on HKEXnews filing vs 2800.HK and 3067.HK",
        "source": "AAStocks",
        "link": "https://aastocks.com/0700-hk",
        "published": "2026-03-05",
        "summary": "騰訊 (700.HK) closed at HK$510.00 in HKD outperforming ^HSI on HKEX.",
    }]

    def _fake_yf(symbol: str):
        if symbol == "0700.HK":
            return hk_stub
        m = MagicMock()
        m.history.return_value = frames.get(symbol, pd.DataFrame()).copy()
        return m

    with (
        patch("evals.point_in_time.get_stock_snapshot", return_value=copy.deepcopy(price)),
        patch("evals.point_in_time.compute_technicals", return_value=copy.deepcopy(ta)),
        patch("evals.point_in_time.news_as_of", return_value=copy.deepcopy(sample_news)),
        patch("yfinance.Ticker", side_effect=_fake_yf),
    ):
        snap = fetch_point_in_time(
            ["0700.HK"], sector, cutoff,
            include_macro=True, include_fundamentals=True, include_filings=True,
        )
    pit_macro.clear_pit_macro_cache()
    pit_fundamentals.clear_pit_fundamentals_cache()
    return snap


# ── Canary 1: Zero Lookahead Dates Across All Modalities ─────────────────────


def test_ci_smoke_canary_zero_lookahead_pit_enrichment() -> None:
    """fetch_point_in_time strips all future poison across macro, SEC XBRL, filings, and news,
    and fails loudly if any mocked macro response ever returns max_bar_date > cutoff."""
    cutoff = "2025-06-06"
    snap = _make_us_snapshot(cutoff)

    fund = snap["fundamentals"][0]
    assert fund["availability"] == "ok"
    assert fund["latest_filing_date"] <= cutoff
    assert fund["latest_period_end"] <= cutoff
    assert fund["ttm_revenue"] == pytest.approx(148_515_000_000.0, rel=1e-4)  # future 999B excluded

    assert snap["macro"]["_meta"]["max_bar_date"] <= cutoff
    for key, entry in snap["macro"].items():
        if isinstance(entry, dict) and entry.get("date"):
            assert entry["date"] <= cutoff, f"Macro {key} leaked future date {entry['date']}"
    assert all(f["filing_date"] <= cutoff for f in snap["filings"])
    assert not any("FUTURE POISON" in str(f.get("description") or "") for f in snap["filings"])
    assert all(str(n["published"])[:10] <= cutoff for n in snap["news"])

    # Hard fail-closed tripwire: future macro max_bar_date raises RuntimeError
    with (
        patch("evals.point_in_time.get_stock_snapshot", return_value={"ticker": "NVDA", "price": 140.0}),
        patch("evals.point_in_time.compute_technicals", return_value={"ticker": "NVDA", "current_price": 140.0}),
        patch("evals.point_in_time.news_as_of", return_value=[]),
        patch("data_sources.pit_macro.get_pit_macro", return_value={"_meta": {"max_bar_date": "2025-06-09"}}),
    ):
        with pytest.raises(RuntimeError, match="lookahead"):
            fetch_point_in_time(["NVDA"], {"name": "NVDA", "tickers": ["NVDA"]}, cutoff, include_macro=True)


# ── Canary 2: HKEX 90d Annual / 60d Interim Statutory Lag & Currency Hygiene ─


def test_ci_smoke_canary_hkex_90d_annual_60d_interim_lag() -> None:
    """0700.HK enforces 90d annual / 60d interim lags, trips if stock.info is touched, and
    keeps HKEX_REPORTED reporting currency isolated from HKD price rows."""
    mar06 = _make_hk_snapshot("2026-03-06")
    apr03 = _make_hk_snapshot("2026-04-03")

    # 2026-03-06: FY2025 (2025-12-31 + 90d = 2026-03-31 > 2026-03-06) MUST be blocked
    f_mar = mar06["fundamentals"][0]
    assert f_mar["availability"] == "ok"
    assert f_mar["currency"] == "HKEX_REPORTED"
    assert f_mar["latest_period_end"] == "2024-12-31"
    assert f_mar["latest_filing_date"] == "2025-03-31"
    assert f_mar["ttm_revenue"] == 660e9
    assert f_mar["cash_and_equivalents"] == 145e9  # H1 2025-06-30 (+60d <= 2026-03-06)
    assert f_mar["pit_pe_ratio"] is None
    assert mar06["prices"][0]["revenue_ttm"] is None
    assert mar06["prices"][0]["eps_ttm"] is None

    # 2026-04-03: FY2025 unlocks cleanly (2026-03-31 <= 2026-04-03)
    f_apr = apr03["fundamentals"][0]
    assert f_apr["latest_period_end"] == "2025-12-31"
    assert f_apr["latest_filing_date"] == "2026-03-31"
    assert f_apr["ttm_revenue"] == 751e9
    assert f_apr["cash_and_equivalents"] == 180e9


# ── Canary 3: SEC XBRL 10:1 Forward Split Consistency ────────────────────────


def test_ci_smoke_canary_xbrl_split_consistency() -> None:
    """10:1 forward stock split across YTD roll-forward normalizes pre-split FY EPS onto
    post-split share basis strictly using facts with filed <= cutoff."""
    pit_fundamentals.clear_pit_fundamentals_cache()

    split_facts = {
        "entityName": "NVIDIA CORP",
        "facts": {
            "us-gaap": {
                "Revenues": {
                    "units": {
                        "USD": [
                            {"start": "2023-01-30", "end": "2023-07-30", "filed": "2023-08-28", "form": "10-Q", "val": 20_700_000_000},
                            {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 60_922_000_000},
                            {"start": "2024-01-29", "end": "2024-07-28", "filed": "2024-08-28", "form": "10-Q", "val": 56_084_000_000},
                        ]
                    }
                },
                "NetIncomeLoss": {
                    "units": {
                        "USD": [
                            {"start": "2023-01-30", "end": "2023-07-30", "filed": "2023-08-28", "form": "10-Q", "val": 8_231_000_000},
                            {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 29_760_000_000},
                            {"start": "2024-01-29", "end": "2024-07-28", "filed": "2024-08-28", "form": "10-Q", "val": 31_480_000_000},
                        ]
                    }
                },
                "WeightedAverageNumberOfDilutedSharesOutstanding": {
                    "units": {
                        "shares": [
                            # Pre-split original filings (2.49B shares)
                            {"start": "2023-01-30", "end": "2023-07-30", "filed": "2023-08-28", "form": "10-Q", "val": 2_490_000_000},
                            {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 2_494_000_000},
                            # Post-10:1-split 10-Q (24.9B shares) with comparative restatement for prior YTD
                            {"start": "2023-01-30", "end": "2023-07-30", "filed": "2024-08-28", "form": "10-Q", "val": 24_900_000_000},
                            {"start": "2024-01-29", "end": "2024-07-28", "filed": "2024-08-28", "form": "10-Q", "val": 24_848_000_000},
                        ]
                    }
                },
                "EarningsPerShareDiluted": {
                    "units": {
                        "USD/shares": [
                            # Pre-split EPS
                            {"start": "2023-01-30", "end": "2023-07-30", "filed": "2023-08-28", "form": "10-Q", "val": 3.30},
                            {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 11.93},
                            # Post-10:1-split EPS (with comparative restated prior YTD)
                            {"start": "2023-01-30", "end": "2023-07-30", "filed": "2024-08-28", "form": "10-Q", "val": 0.33},
                            {"start": "2024-01-29", "end": "2024-07-28", "filed": "2024-08-28", "form": "10-Q", "val": 1.27},
                        ]
                    }
                },
            }
        },
    }
    tickers_json = {"0": {"cik_str": 1045810, "ticker": "NVDA", "title": "NVIDIA CORP"}}

    def _fake_sec(url: str, timeout: int = 25):
        if "company_tickers.json" in url:
            return tickers_json
        if "companyfacts" in url:
            return split_facts
        if "submissions" in url:
            return {"name": "NVIDIA CORP", "filings": {"recent": {}}}
        raise AssertionError(f"Unexpected URL: {url}")

    fake_yf_ticker = MagicMock()
    fake_yf_ticker.splits = pd.Series({pd.Timestamp("2024-06-10"): 10.0})

    with (
        patch.object(pit_fundamentals, "_sec_fetch_json", side_effect=_fake_sec),
        patch("yfinance.Ticker", return_value=fake_yf_ticker),
    ):
        row = pit_fundamentals.get_pit_fundamentals("NVDA", "2024-09-06", spot_price=110.0)
        pre_factor = pit_fundamentals.get_post_cutoff_price_split_factor("NVDA", "2024-05-03")
        pre_row = pit_fundamentals.get_pit_fundamentals(
            "NVDA", "2024-05-03", spot_price=88.0, price_split_factor=pre_factor
        )
    pit_fundamentals.clear_pit_fundamentals_cache()

    # Post-split 2024-09-06: exact post-split TTM EPS = 1.27 + (11.93 / 10.0) - 0.33 = 2.133 (NOT 12.87!)
    assert row["availability"] == "ok"
    assert row["ttm_eps"] == pytest.approx(2.133, abs=0.05)
    assert row["pit_pe_ratio"] == pytest.approx(110.0 / 2.133, abs=1.5)

    # Pre-split 2024-05-03: Yahoo split-adjusted spot $88 aligned via 10:1 post-cutoff factor -> P/E ~73.8x (NEVER 7.38x!)
    assert pre_factor == pytest.approx(10.0, abs=1e-6)
    assert pre_row["availability"] == "ok"
    assert pre_row["pit_pe_ratio"] == pytest.approx(88.0 / 1.193, abs=1.5)


# ── Canary 4: Zero Blinding Leaks (US & HKEX) ────────────────────────────────


def test_ci_smoke_canary_zero_blinding_leaks_us_and_hkex() -> None:
    """anonymize_pit_snapshot -> macro_for_blinded_prompt -> _serialize_single_llm_snapshot ->
    build_analysis_prompt(..., blinded=True) produces 0 leaks for BOTH US and HKEX."""
    cases = (
        (
            _make_us_snapshot("2025-06-06"), "NVDA", "NVIDIA", "2025-06-06",
            ("NVDA", "NVIDIA", "Jensen Huang", "SPY", "SOXX", "QQQ", "^VIX", "^TNX", "DX-Y.NYB",
             "VIXCLS", "DGS10", "DXY", "Yahoo Finance", "FRED", "EDGAR", "USD", "US$", "0001045810",
             "2025", "2024", "_anonymization", "reuters.com"),
        ),
        (
            _make_hk_snapshot("2026-03-06"), "0700.HK", "Tencent", "2026-03-06",
            ("0700.HK", "700.HK", "0700", "Tencent", "騰訊", "HKD", "HK$", "USD", "HKEX", "AAStocks",
             "2800.HK", "3067.HK", "^HSI", "SPY", "Yahoo Finance", "FRED", "2026", "2025",
             "_anonymization", "CURRENCY GUARDRAIL"),
        ),
    )
    for raw, tk, comp, cutoff, forbidden in cases:
        blinded = rb._strip_anonymization_metadata(
            rb.anonymize_pit_snapshot(raw, tk, comp, cutoff)
        )
        single_json = rb._serialize_single_llm_snapshot(blinded, max_chars=12000)
        prompt = build_analysis_prompt(
            sector={"name": "ASSET_01", "description": "Blinded Equity", "tickers": ["ASSET_01"]},
            news=blinded["news"],
            prices=blinded["prices"],
            filings=blinded["filings"],
            technicals=blinded["technicals"],
            macro=rb.macro_for_blinded_prompt(blinded["macro"]),
            fundamentals=blinded["fundamentals"],
            blinded=True,
        )
        for label, blob in (
            (f"{tk}_json", json.dumps(blinded, ensure_ascii=False)),
            (f"{tk}_single_llm", single_json),
            (f"{tk}_full_desk", prompt),
        ):
            assert not re.search(r"(?<![A-Za-z])SEC(?![A-Za-z])", blob), f"SEC leaked in {label}"
            for bad in forbidden:
                assert bad not in blob, f"Leaked {bad!r} in {label}"
        assert "Volatility Index (VIX)" in prompt
        assert "Broad Benchmark A" in prompt


# ── Smoke 5: _serialize_single_llm_snapshot Priority & Budget ────────────────


def test_ci_smoke_serialize_single_llm_snapshot_priority_and_budget() -> None:
    """_serialize_single_llm_snapshot preserves core priority order, obeys max_chars, and is pure."""
    raw = _make_us_snapshot("2025-06-06")
    raw["news"] = [{"title": f"Headline {i}", "source": "Wire", "published": "2025-06-05", "summary": "X" * 500} for i in range(12)]
    before = copy.deepcopy(raw)

    std = rb._serialize_single_llm_snapshot(raw, max_chars=12000)
    assert raw == before
    assert len(std) <= 12000
    parsed = json.loads(std)
    assert list(parsed.keys())[:4] == ["prices", "technicals", "fundamentals", "macro"]

    tight = rb._serialize_single_llm_snapshot(raw, max_chars=2000)
    assert len(tight) <= 2000
    parsed_t = json.loads(tight)
    assert parsed_t["prices"] == before["prices"]
    assert parsed_t["news"] == []


# ── Smoke 6: build_analysis_prompt Unblinded vs Blinded Contract ─────────────


def test_ci_smoke_build_analysis_prompt_unblinded_vs_blinded() -> None:
    """Unblinded prompts include fundamentals, macro, filings, and HKEX guardrail only on .HK."""
    us = _make_us_snapshot("2025-06-06")
    hk = _make_hk_snapshot("2026-03-06")

    p_us = build_analysis_prompt(
        sector={"name": "NVDA — NVIDIA", "description": "Semiconductors", "tickers": ["NVDA"]},
        news=us["news"], prices=us["prices"], filings=us["filings"], technicals=us["technicals"],
        macro=us["macro"], fundamentals=us["fundamentals"], blinded=False,
    )
    assert "## POINT-IN-TIME FUNDAMENTALS (SEC XBRL)" in p_us
    assert "## CROSS-ASSET MACRO & SECTOR REGIME" in p_us
    assert "## RECENT SEC FILINGS" in p_us
    assert HKEX_CURRENCY_GUARDRAIL not in p_us

    p_hk = build_analysis_prompt(
        sector={"name": "0700.HK — Tencent", "description": "HKEX", "tickers": ["0700.HK"]},
        news=hk["news"], prices=hk["prices"], filings=hk["filings"], technicals=hk["technicals"],
        macro=hk["macro"], fundamentals=hk["fundamentals"], blinded=False,
    )
    assert HKEX_CURRENCY_GUARDRAIL in p_hk
    assert "HK$510.0" in p_hk


# ── Smoke 7: validate_numbers Clean Pass & Hallucination Guard ───────────────


def test_ci_smoke_validate_numbers_clean_and_hallucination_guard() -> None:
    """validate_numbers passes accurate unblinded & blinded reports and fails hard on hallucinations."""
    us = _make_us_snapshot("2025-06-06")
    fund = us["fundamentals"][0]
    clean_text = (
        f"NVDA trades at $141.20 (1W: +4.1%, 1M: +11.8%), holding a $1.45 cushion above $139.75 support "
        f"with RSI(14) at 63.4. Gross margin is {fund['gross_margin_pct']:.1f}% and P/E is {fund['pit_pe_ratio']:.1f}x."
    )
    ok = validate_numbers(clean_text, us["prices"], us["technicals"])
    assert ok.status == "PASSED", ok.to_markdown()
    assert ok.hard_discrepancy_count == 0
    assert ok.discrepancy_count == 0

    bad_spot = validate_numbers("NVDA is currently trading at $299.00 today.", us["prices"], us["technicals"])
    assert bad_spot.status == "FAILED"
    assert bad_spot.hard_discrepancy_count >= 1

    bad_1w = validate_numbers("NVDA posted 1W: +28.5% at $141.20.", us["prices"], us["technicals"])
    assert bad_1w.status == "FAILED"
    assert bad_1w.hard_discrepancy_count >= 1

    # Blinded ASSET_01 rescaled spot passes accurately
    blind = rb._strip_anonymization_metadata(rb.anonymize_pit_snapshot(us, "NVDA", "NVIDIA", "2025-06-06"))
    b_spot = blind["prices"][0]["price"]
    b_ok = validate_numbers(f"ASSET_01 trades at ${b_spot:.2f} (1W: +4.1%) with RSI(14) at 63.4.", blind["prices"], blind["technicals"])
    assert b_ok.status == "PASSED", b_ok.to_markdown()


# ── Smoke 8: Calibrated Quorum Verdict & Multi-Horizon Gates ─────────────────


def test_ci_smoke_calibrated_verdict_and_horizons_quorum_gates() -> None:
    """calibrated_rule_based_verdict & calibrated_house_horizons gate weak/split benches."""
    strong_views = [
        ChiefVerdictAnalystView(agent_id=i, agent_name=a.name, signal="BULLISH" if i <= 3 else "NO_EDGE", conviction=4 if i <= 3 else 1, one_line="Aligned")
        for i, a in enumerate(BUILTIN_AGENTS, start=1)
    ]
    v_ok = calibrated_rule_based_verdict("NVDA", strong_views, "2025-06-06T00:00:00+00:00")
    assert v_ok.action == "BUY"
    assert v_ok.conviction == 4

    split_views = [
        ChiefVerdictAnalystView(agent_id=i, agent_name=a.name, signal="BULLISH" if i <= 2 else "BEARISH", conviction=4, one_line="Split")
        for i, a in enumerate(BUILTIN_AGENTS, start=1)
    ]
    v_split = calibrated_rule_based_verdict("NVDA", split_views, "2025-06-06T00:00:00+00:00")
    assert v_split.action == "NO_EDGE"
    assert v_split.conviction == 1


# ── Canary 5: 5d + 20d Quorum Forecast Clearing on NO_EDGE ───────────────────


def test_ci_smoke_canary_quorum_clears_5d_and_20d_forecasts_on_no_edge() -> None:
    """When quorum downgrades 5d or 20d to NO_EDGE, BOTH probability_up and expected_move_pct
    MUST be cleared to None across calibrated_house_horizons, grade_backtest_outputs, and
    reapply_verdict_policy — never leaking stale ungated probabilities into IC/Brier/BSS."""
    # 1. Production calibrated_house_horizons: 2v2 split on both 5d & 20d -> NO_EDGE with None forecasts
    split_analysts = [
        {
            "name": a.name,
            "horizons": {
                "short": {"stance": "BUY" if i <= 2 else "AVOID", "conviction": 4, "probability_up": 0.75 if i <= 2 else 0.25, "expected_move_pct": 3.0 if i <= 2 else -3.0},
                "medium": {"stance": "BUY" if i <= 2 else "AVOID", "conviction": 4, "probability_up": 0.78 if i <= 2 else 0.22, "expected_move_pct": 7.0 if i <= 2 else -7.0},
            },
        }
        for i, a in enumerate(BUILTIN_AGENTS, start=1)
    ]
    hh = calibrated_house_horizons(split_analysts)
    assert hh["short"]["stance"] == "NO_EDGE"
    assert hh["short"]["probability_up"] is None
    assert hh["short"]["expected_move_pct"] is None
    assert hh["medium"]["stance"] == "NO_EDGE"
    assert hh["medium"]["probability_up"] is None
    assert hh["medium"]["expected_move_pct"] is None

    # 2. Offline grade_backtest_outputs(verdict_policy="both") + reapply_verdict_policy("quorum")
    def _resp(sig5: str, c5: int, st20: str, c20: int) -> str:
        return "NVDA trades at $141.20.\n```json\n" + json.dumps({
            "signal": sig5, "conviction": c5, "probability_up": 0.74, "expected_move_pct": 3.2,
            "horizons": {
                "short": {"stance": "BUY" if sig5 == "BULLISH" else "NO_EDGE", "conviction": c5, "probability_up": 0.74, "expected_move_pct": 3.2},
                "medium": {"stance": st20, "conviction": c20, "probability_up": 0.76, "expected_move_pct": 7.5},
            },
        }) + "\n```"

    gt = {
        "cells": {
            "ci__NVDA__2025-06-06": {
                "cell_id": "ci__NVDA__2025-06-06", "track": "track_1b_unblinded", "anonymized": False,
                "ticker": "NVDA", "cutoff": "2025-06-06",
                "forward_return": {"change_pct": 3.0, "benchmark_return_pct": 0.5, "neutral_band_pct": 2.0},
                "forward_return_20d": {"change_pct": 6.0, "benchmark_return_pct": 1.0, "neutral_band_pct": 4.0},
                "pit_snapshot_raw": {"prices": [{"ticker": "NVDA", "price": 141.20}], "technicals": []},
            }
        }
    }
    # Lone analyst fires on baseline, gets downgraded to NO_EDGE on quorum (both 5d & 20d)
    shard = [{
        "cell_id": "ci__NVDA__2025-06-06", "track": "track_1b_unblinded", "anonymized": False,
        "full_desk": {
            "Supply Chain Analyst": _resp("BULLISH", 2, "BUY", 2),
            "Value Analyst": _resp("NO_EDGE", 1, "NO_EDGE", 1),
            "Momentum Analyst": _resp("NO_EDGE", 1, "NO_EDGE", 1),
            "Risk Analyst": _resp("NO_EDGE", 1, "NO_EDGE", 1),
        },
        "single_llm": _resp("BULLISH", 3, "BUY", 3),
    }]

    res = bs.grade_backtest_outputs([{"outputs": shard}], gt, n_resamples=100, seed=42, verdict_policy="both")
    q_cell = res["graded_cells"]["unblinded_full_desk_quorum"][0]
    assert q_cell["predicted_direction"] == "NO_EDGE"
    assert q_cell["probability_up"] is None
    assert q_cell["expected_move_pct"] is None
    assert q_cell["predicted_direction_20d"] == "NO_EDGE"
    assert q_cell["probability_up_20d"] is None
    assert q_cell["expected_move_pct_20d"] is None

    reapplied = bs.reapply_verdict_policy(res["graded_cells"]["unblinded_full_desk"], policy="quorum")[0]
    assert reapplied["predicted_direction"] == "NO_EDGE"
    assert reapplied["probability_up"] is None
    assert reapplied["expected_move_pct"] is None
    assert reapplied["predicted_direction_20d"] == "NO_EDGE"
    assert reapplied["probability_up_20d"] is None
    assert reapplied["expected_move_pct_20d"] is None


# ── Smoke 10: Complete Offline Evaluation Stack -> grade_backtest_outputs ────


def test_ci_smoke_full_stack_grade_backtest_outputs_verdict_policy_both(tmp_path: Path) -> None:
    """End-to-end mocked US + HKEX unblinded & blinded cells -> grade_backtest_outputs(verdict_policy='both')
    produces finite JSON sidecar + clean Markdown with 0 local user-path leaks."""
    us_raw = _make_us_snapshot("2025-06-06")
    hk_raw = _make_hk_snapshot("2026-03-06")
    us_blind = rb.anonymize_pit_snapshot(us_raw, "NVDA", "NVIDIA", "2025-06-06")
    hk_blind = rb.anonymize_pit_snapshot(hk_raw, "0700.HK", "Tencent", "2026-03-06")

    def _mk_resp(lbl: str, spot: float, ccy: str, sig5: str, c5: int, st20: str, c20: int) -> str:
        return f"{lbl} trades at {ccy}{spot:.2f}.\n```json\n" + json.dumps({
            "signal": sig5, "conviction": c5,
            "probability_up": 0.72 if sig5 == "BULLISH" else (0.28 if sig5 == "BEARISH" else 0.50),
            "expected_move_pct": 2.8 if sig5 == "BULLISH" else (-2.5 if sig5 == "BEARISH" else 0.0),
            "horizons": {
                "short": {"stance": "BUY" if sig5 == "BULLISH" else ("AVOID" if sig5 == "BEARISH" else "NO_EDGE"), "conviction": c5},
                "medium": {
                    "stance": st20, "conviction": c20,
                    "probability_up": 0.74 if st20 == "BUY" else (0.26 if st20 == "AVOID" else 0.50),
                    "expected_move_pct": 7.0 if st20 == "BUY" else (-6.5 if st20 == "AVOID" else 0.0),
                },
            },
        }) + "\n```"

    gt_cells = {
        "sm__NVDA__2025-06-06": {
            "cell_id": "sm__NVDA__2025-06-06", "track": "track_1b_unblinded", "anonymized": False,
            "ticker": "NVDA", "cutoff": "2025-06-06", "market": "us",
            "forward_return": {"change_pct": 4.0, "benchmark_return_pct": 1.0, "benchmark_ticker": "SPY", "neutral_band_pct": 2.0},
            "forward_return_20d": {"change_pct": 9.0, "benchmark_return_pct": 2.0, "benchmark_ticker": "SPY", "neutral_band_pct": 4.0},
            "pit_snapshot_raw": us_raw, "baselines": {"prior_1w_change_pct": 4.1},
        },
        "sm__0700.HK__2026-03-06": {
            "cell_id": "sm__0700.HK__2026-03-06", "track": "track_1b_unblinded", "anonymized": False,
            "ticker": "0700.HK", "cutoff": "2026-03-06", "market": "hk",
            "forward_return": {"change_pct": -3.5, "benchmark_return_pct": -0.5, "benchmark_ticker": "2800.HK", "neutral_band_pct": 2.0},
            "forward_return_20d": {"change_pct": -7.0, "benchmark_return_pct": -1.2, "benchmark_ticker": "2800.HK", "neutral_band_pct": 4.0},
            "pit_snapshot_raw": hk_raw, "baselines": {"prior_1w_change_pct": 2.3},
        },
        "sm_b_001": {
            "cell_id": "sm_b_001", "track": "track_1a_blinded", "anonymized": True,
            "ticker": "NVDA", "cutoff": "2025-06-06", "market": "us",
            "forward_return": {"change_pct": 4.0, "benchmark_return_pct": 1.0, "benchmark_ticker": "SPY", "neutral_band_pct": 2.0},
            "forward_return_20d": {"change_pct": 9.0, "benchmark_return_pct": 2.0, "benchmark_ticker": "SPY", "neutral_band_pct": 4.0},
            "pit_snapshot_raw": us_raw, "pit_snapshot_blinded": us_blind,
        },
        "sm_b_002": {
            "cell_id": "sm_b_002", "track": "track_1a_blinded", "anonymized": True,
            "ticker": "0700.HK", "cutoff": "2026-03-06", "market": "hk",
            "forward_return": {"change_pct": -3.5, "benchmark_return_pct": -0.5, "benchmark_ticker": "2800.HK", "neutral_band_pct": 2.0},
            "forward_return_20d": {"change_pct": -7.0, "benchmark_return_pct": -1.2, "benchmark_ticker": "2800.HK", "neutral_band_pct": 4.0},
            "pit_snapshot_raw": hk_raw, "pit_snapshot_blinded": hk_blind,
        },
    }

    u_spot_b = us_blind["prices"][0]["price"]
    h_spot_b = hk_blind["prices"][0]["price"]
    outputs = [
        {
            "cell_id": "sm__NVDA__2025-06-06", "track": "track_1b_unblinded", "anonymized": False, "model": "ci-mock",
            "full_desk": {a.name: _mk_resp("NVDA", 141.2, "$", "BULLISH", 4, "BUY", 4) for a in BUILTIN_AGENTS},
            "single_llm": _mk_resp("NVDA", 141.2, "$", "BULLISH", 4, "BUY", 4),
        },
        {
            "cell_id": "sm__0700.HK__2026-03-06", "track": "track_1b_unblinded", "anonymized": False, "model": "ci-mock",
            "full_desk": {a.name: _mk_resp("0700.HK", 510.0, "HK$", "BEARISH", 4, "AVOID", 4) for a in BUILTIN_AGENTS},
            "single_llm": _mk_resp("0700.HK", 510.0, "HK$", "BEARISH", 4, "AVOID", 4),
        },
        {
            "cell_id": "sm_b_001", "track": "track_1a_blinded", "anonymized": True, "model": "ci-mock",
            "full_desk": {a.name: _mk_resp("ASSET_01", u_spot_b, "$", "BULLISH", 4, "BUY", 4) for a in BUILTIN_AGENTS},
            "single_llm": _mk_resp("ASSET_01", u_spot_b, "$", "BULLISH", 4, "BUY", 4),
        },
        {
            "cell_id": "sm_b_002", "track": "track_1a_blinded", "anonymized": True, "model": "ci-mock",
            "full_desk": {a.name: _mk_resp("ASSET_01", h_spot_b, "$", "BEARISH", 4, "AVOID", 4) for a in BUILTIN_AGENTS},
            "single_llm": _mk_resp("ASSET_01", h_spot_b, "$", "BEARISH", 4, "AVOID", 4),
        },
    ]

    md_out = tmp_path / "ci_report.md"
    json_out = tmp_path / "ci_results.json"
    res = bs.grade_backtest_outputs(
        [{"outputs": outputs}],
        {"cells": gt_cells},
        report_md_path=md_out,
        output_json_path=json_out,
        model_label="ci-mock",
        n_resamples=100,
        block_length=2,
        seed=42,
        verdict_policy="both",
    )
    _assert_all_floats_finite(res)

    assert set(["unblinded_full_desk", "unblinded_full_desk_quorum", "blinded_full_desk", "blinded_full_desk_quorum", "unblinded_single_llm"]).issubset(res["cohorts"].keys())
    assert res["cohorts"]["unblinded_full_desk"]["itt"]["directional_hits"] == 2
    assert res["cohorts"]["unblinded_full_desk_quorum"]["horizons"]["20d"]["itt"]["directional_hits"] == 2
    assert res["paired_analysis"]["blinding_diff"]["full_desk_unblinded_vs_blinded"]["matched_cells"] == 2
    assert res["cohorts"]["unblinded_full_desk"]["regimes"]["market"]["partition_total_n"] == 2

    md_text = md_out.read_text(encoding="utf-8")
    json_text = json_out.read_text(encoding="utf-8")
    assert not _LOCAL_USER_PATH_RE.search(md_text)
    assert not _LOCAL_USER_PATH_RE.search(json_text)
    json.loads(json_text)


# ── Smoke 11: Prospective Ledger Full CLI Lifecycle (5d + 20d) ───────────────


def test_ci_smoke_prospective_ledger_cli_lifecycle_5d_and_20d(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    """Prospective ledger CLI freeze-week -> record-predictions -> settle 5d+20d ->
    verify-integrity -> report runs completely offline with immutable hash chains."""
    nvda_snap = _make_us_snapshot("2025-06-06")
    hk_snap = _make_hk_snapshot("2025-06-06")
    monkeypatch.setattr(
        pl, "fetch_point_in_time",
        lambda tickers, sector_dict, as_of_date: copy.deepcopy(hk_snap if tickers[0].endswith(".HK") else nvda_snap),
    )

    ledger_dir = tmp_path / "ledger"
    packet_path = tmp_path / "packet.json"
    assert pl.main([
        "freeze-week", "--as-of", "2025-06-06", "--tickers", "NVDA,0700.HK",
        "--ledger-dir", str(ledger_dir), "--packet-out", str(packet_path),
    ]) == 0
    frozen = json.loads(capsys.readouterr().out)
    assert packet_path.exists()

    def _pred_resp(sig5: str, st20: str) -> str:
        return f"Signal: {sig5}\n```json\n" + json.dumps({
            "signal": sig5, "conviction": 4,
            "probability_up": 0.72 if sig5 == "BULLISH" else 0.28,
            "expected_move_pct": 2.6 if sig5 == "BULLISH" else -2.4,
            "horizon_days": 5,
            "horizons": {
                "short": {"stance": "BUY" if sig5 == "BULLISH" else "AVOID", "conviction": 4, "why": "5d"},
                "medium": {"stance": st20, "conviction": 4, "why": "20d"},
            },
        }) + "\n```"

    preds_file = tmp_path / "preds.json"
    preds_file.write_text(json.dumps({
        "as_of_date": "2025-06-06",
        "inputs_sha256": frozen["inputs_sha256"],
        "model_id": "ci-mock-model",
        "predictions": [
            {
                "ticker": "NVDA",
                "full_desk": {a.name: _pred_resp("BULLISH", "BUY") for a in BUILTIN_AGENTS},
                "single_llm": {"raw_response": _pred_resp("BULLISH", "BUY")},
            },
            {
                "ticker": "0700.HK",
                "full_desk": {a.name: _pred_resp("BEARISH", "AVOID") for a in BUILTIN_AGENTS},
                "single_llm": {"raw_response": _pred_resp("BEARISH", "AVOID")},
            },
        ],
    }), encoding="utf-8")

    assert pl.main(["record-predictions", "--input", str(preds_file), "--ledger-dir", str(ledger_dir)]) == 0
    rec_out = json.loads(capsys.readouterr().out)
    assert rec_out["appended_count"] == 4
    ledger_bytes_before = (ledger_dir / "ledger.jsonl").read_bytes()

    def _fake_close(ticker: str, as_of: str, trading_days: int = 5, execution: str = "next_open", use_hk_total_return_bench: bool = True):
        chg = (3.5 if ticker == "NVDA" else -3.2) if trading_days == 5 else (8.0 if ticker == "NVDA" else -6.5)
        return {
            "price_at": 100.0, "price": 100.0 + chg, "change_pct": chg,
            "benchmark_ticker": "SPY" if ticker == "NVDA" else "2800.HK",
            "benchmark_return_pct": 0.5, "excess_return_pct": chg - 0.5,
            "realized_vol_pct": 3.0, "resolution_status": "resolved",
            "entry_date": "2025-06-09",
            "settled_on": "2025-06-16" if trading_days == 5 else "2025-07-08",
        }

    monkeypatch.setattr(pl, "close_at_horizon", _fake_close)
    assert pl.main(["settle", "--horizons", "5,20", "--ledger-dir", str(ledger_dir), "--json"]) == 0
    settle_out = json.loads(capsys.readouterr().out)
    assert settle_out["newly_settled"] == 8
    assert (ledger_dir / "ledger.jsonl").read_bytes() == ledger_bytes_before

    assert pl.main(["verify-integrity", "--ledger-dir", str(ledger_dir), "--json"]) == 0
    ver_out = json.loads(capsys.readouterr().out)
    assert ver_out["ok"] is True

    assert pl.main(["report", "--ledger-dir", str(ledger_dir)]) == 0
    rep_out = json.loads(capsys.readouterr().out)
    assert rep_out["integrity_ok"] is True
    assert rep_out["by_horizon"]["5d"]["settled"] == 4
    assert rep_out["by_horizon"]["20d"]["settled"] == 4
    md = (ledger_dir / "PROSPECTIVE_REPORT.md").read_text(encoding="utf-8")
    assert "## Multi-Horizon Prospective Scorecard" in md
    assert not _LOCAL_USER_PATH_RE.search(md)


# ── Smoke 12: Prospective Ledger Tamper Detection Canary ─────────────────────


def test_ci_smoke_prospective_ledger_tamper_detection_canary(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Any post-hoc edit to ledger.jsonl immediately fails verify-integrity (exit code 1)."""
    nvda_snap = _make_us_snapshot("2025-06-06")
    monkeypatch.setattr(pl, "fetch_point_in_time", lambda tickers, sector_dict, as_of_date: copy.deepcopy(nvda_snap))

    ledger_dir = tmp_path / "tamper_ledger"
    frozen = pl.freeze_week(as_of_date="2025-06-06", tickers=["NVDA"], ledger_dir=ledger_dir)
    pl.record_predictions(
        {
            "as_of_date": "2025-06-06",
            "inputs_sha256": frozen["inputs_sha256"],
            "model_id": "ci-mock",
            "predictions": [{
                "ticker": "NVDA",
                "single_llm": {"raw_response": '```json\n{"signal": "BULLISH", "conviction": 4}\n```'},
            }],
        },
        ledger_dir=ledger_dir,
    )
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True

    # Tamper with predicted_direction in ledger.jsonl
    lp = ledger_dir / "ledger.jsonl"
    tampered = lp.read_text(encoding="utf-8").replace('"BULLISH"', '"BEARISH"', 1)
    lp.write_text(tampered, encoding="utf-8")

    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is False
    assert pl.main(["verify-integrity", "--ledger-dir", str(ledger_dir)]) == 1


# ── Smoke 13: evals/run_backtest.py CLI --help & DISABLE_DEEPSEEK=1 Guard ────


def test_ci_smoke_run_backtest_cli_help_and_disable_deepseek_guard(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    """run_backtest CLI --help exits cleanly and DISABLE_DEEPSEEK=1 blocks default/deepseek runs."""
    monkeypatch.setenv("DISABLE_DEEPSEEK", "1")

    monkeypatch.setattr(sys, "argv", ["evals.run_backtest", "--help"])
    with pytest.raises(SystemExit) as exc_info:
        rb.main()
    assert exc_info.value.code == 0
    help_out = capsys.readouterr().out
    for flag in ("--mode", "--execution", "--anonymize", "--provider", "--judge-provider"):
        assert flag in help_out

    for bad_provider in ("default", "deepseek"):
        monkeypatch.setattr(sys, "argv", ["evals.run_backtest", "--smoke", "--provider", bad_provider])
        with pytest.raises(RuntimeError, match="DISABLE_DEEPSEEK"):
            rb.main()


# ── Smoke 14: Horizon Scoring & Strict Friction Monotonicity Canary ──────────


def test_ci_smoke_horizon_scoring_and_friction_monotonicity() -> None:
    """Core horizon math, short excess return sign, 15/40 bps frictions, and 2x <= 1x <= 0x hold."""
    assert horizon.is_correct("BUY", 1.5) is True
    assert horizon.is_correct("SELL", -1.5) is True
    assert horizon.is_correct("NO_EDGE", 5.0) is None
    assert horizon.excess_strategy_return("SELL", -3.0, -4.0) == pytest.approx(-1.0, abs=1e-6)
    assert horizon.round_trip_cost_bps("us") == 15.0
    assert horizon.round_trip_cost_bps("hk") == 40.0

    cells = [
        {"ticker": "NVDA", "cutoff": "2025-06-06", "predicted_direction": "BUY", "conviction": 4, "actual": {"change_pct": 3.0, "benchmark_return_pct": 1.0, "neutral_band_pct": 2.0}},
        {"ticker": "0700.HK", "cutoff": "2025-06-06", "predicted_direction": "SELL", "conviction": 4, "actual": {"change_pct": -2.5, "benchmark_return_pct": 0.5, "neutral_band_pct": 2.0}},
    ]
    fs = bs.compute_friction_sensitivity(cells)
    assert fs["stressed_2x"]["avg_net_excess_return_pct"] <= fs["standard_1x"]["avg_net_excess_return_pct"] <= fs["gross_0x"]["avg_net_excess_return_pct"]
    assert fs["stressed_2x"]["long_short"]["compounded_return_pct"] <= fs["standard_1x"]["long_short"]["compounded_return_pct"] <= fs["gross_0x"]["long_short"]["compounded_return_pct"]
