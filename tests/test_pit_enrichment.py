"""
Comprehensive zero-lookahead & accuracy tests for Wave 1 PIT enrichment:
  1. data_sources/pit_macro.py — future bar canary rejection, hard assertions,
     poisoned disk cache rejection, cutoff cache isolation, VIX/TNX/DXY/SPY/HSI
     & Sector-ETF excess-return math, and legacy/new prompt formatter compatibility.
  2. data_sources/pit_fundamentals.py — future XBRL facts (`filed > cutoff`),
     post-cutoff restatements, undated facts, derived LLY-style gross/operating
     margins, 4-quarter fallback, future/undated SEC filings blocking, per-CIK
     disk cache reuse across cutoffs, and strict HKEX 60-day statutory lag guard
     (plus hard tripwire proving `stock.info` is NEVER accessed).
  3. evals/point_in_time.py — 100% backward-compatible default 6-key contract,
     opt-in enrichment flags + price-row backfill, anonymization key safety,
     and single-fetch `forward_return_multi_horizon(5d, 20d)` including partial
     completion (completed 5d + None for unfinished 20d) and HKEX 2800.HK -> ^HSI.
"""

from __future__ import annotations

import json
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import MagicMock, patch

import numpy as np
import pandas as pd
import pytest

from data_sources import fred_macro, pit_fundamentals, pit_macro, sec_edgar
from evals.point_in_time import (
    fetch_point_in_time,
    forward_return,
    forward_return_multi_horizon,
    get_pit_snapshot,
)


def _make_close_df(
    start: str,
    periods: int,
    values: list[float] | np.ndarray,
    *,
    open_offset: float = 0.0,
) -> pd.DataFrame:
    dates = pd.bdate_range(start=start, periods=periods)
    closes = np.asarray(values, dtype=float)
    assert len(closes) == len(dates)
    opens = closes + open_offset
    return pd.DataFrame(
        {
            "Open": opens,
            "High": np.maximum(opens, closes) + 0.5,
            "Low": np.maximum(0.01, np.minimum(opens, closes) - 0.5),
            "Close": closes,
            "Volume": np.full(periods, 1_000_000.0),
        },
        index=dates,
    )


def _build_synthetic_companyfacts(
    *,
    include_post_cutoff_poison: bool = False,
    include_undated_poison: bool = False,
    omit_gp_and_op: bool = False,
) -> dict:
    """Synthetic US-GAAP companyfacts with FY2023, FY2024, Q1 2024, and Q1 2025 (filed 2025-05-28)."""
    rev_recs = [
        # FY2023 (10-K filed 2024-02-20)
        {"start": "2023-01-01", "end": "2023-12-31", "filed": "2024-02-20", "form": "10-K", "val": 80_000_000_000},
        # Q1 2024 (10-Q filed 2024-05-20)
        {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-20", "form": "10-Q", "val": 20_000_000_000},
        # FY2024 (10-K filed 2025-02-20)
        {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 100_000_000_000},
        # Q1 2025 (10-Q filed 2025-05-28) -> TTM = 30B + 100B - 20B = 110B
        {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-05-28", "form": "10-Q", "val": 30_000_000_000},
        # Q1 2023 for prior-year TTM YoY check (prior TTM ending 2024-03-31 = 20B + 80B - 15B = 85B)
        {"start": "2023-01-01", "end": "2023-03-31", "filed": "2024-05-20", "form": "10-Q", "val": 15_000_000_000},
    ]
    cogs_recs = [
        {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-20", "form": "10-Q", "val": 5_000_000_000},
        {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 25_000_000_000},
        {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-05-28", "form": "10-Q", "val": 7_500_000_000},
    ]  # TTM COGS = 27.5B -> GP = 82.5B (75.0%)
    gp_recs = [
        {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-20", "form": "10-Q", "val": 15_000_000_000},
        {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 75_000_000_000},
        {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-05-28", "form": "10-Q", "val": 22_500_000_000},
    ]
    op_recs = [
        {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-20", "form": "10-Q", "val": 10_000_000_000},
        {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 50_000_000_000},
        {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-05-28", "form": "10-Q", "val": 15_000_000_000},
    ]  # TTM OpInc = 55B (50.0%)
    pretax_recs = [
        {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-20", "form": "10-Q", "val": 9_500_000_000},
        {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 48_000_000_000},
        {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-05-28", "form": "10-Q", "val": 14_500_000_000},
    ]  # TTM PreTax = 53B
    nonop_recs = [
        {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-20", "form": "10-Q", "val": -500_000_000},
        {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": -2_000_000_000},
        {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-05-28", "form": "10-Q", "val": -500_000_000},
    ]  # TTM NonOp = -2B -> Derived OpInc = 53B - (-2B) = 55B (50.0%)
    ni_recs = [
        {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-20", "form": "10-Q", "val": 8_000_000_000},
        {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 40_000_000_000},
        {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-05-28", "form": "10-Q", "val": 12_000_000_000},
    ]  # TTM NetInc = 44B (40.0%)
    eps_recs = [
        {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-20", "form": "10-Q", "val": 0.80},
        {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 3.00},
        {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-05-28", "form": "10-Q", "val": 1.00},
    ]  # TTM EPS = 3.20
    ocf_recs = [
        {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-20", "form": "10-Q", "val": 9_000_000_000},
        {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 45_000_000_000},
        {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-05-28", "form": "10-Q", "val": 14_000_000_000},
    ]  # TTM OCF = 50B
    capex_recs = [
        {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-20", "form": "10-Q", "val": 1_000_000_000},
        {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 5_000_000_000},
        {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-05-28", "form": "10-Q", "val": 2_000_000_000},
    ]  # TTM CapEx = 6B -> TTM FCF = 44B (40.0%)
    cash_recs = [
        {"end": "2025-03-31", "filed": "2025-05-28", "form": "10-Q", "val": 18_500_000_000},
    ]
    lt_debt_nc = [
        {"end": "2025-03-31", "filed": "2025-05-28", "form": "10-Q", "val": 8_000_000_000},
    ]
    lt_debt_cur = [
        {"end": "2025-03-31", "filed": "2025-05-28", "form": "10-Q", "val": 1_500_000_000},
    ]

    if include_post_cutoff_poison:
        # Filed 1 day after cutoff 2025-06-06 AND 2026 filings with huge canary values!
        rev_recs.extend([
            {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-06-07", "form": "10-K/A", "val": 999_000_000_000},
            {"start": "2025-01-01", "end": "2025-06-30", "filed": "2025-08-27", "form": "10-Q", "val": 888_000_000_000},
            {"start": "2025-01-01", "end": "2025-12-31", "filed": "2026-02-25", "form": "10-K", "val": 500_000_000_000},
        ])
        eps_recs.append(
            {"start": "2025-01-01", "end": "2025-12-31", "filed": "2026-02-25", "form": "10-K", "val": 99.99}
        )
        cash_recs.append(
            {"end": "2025-12-31", "filed": "2026-02-25", "form": "10-K", "val": 777_000_000_000}
        )
        lt_debt_nc.append(
            {"end": "2025-12-31", "filed": "2026-02-25", "form": "10-K", "val": 666_000_000_000}
        )

    if include_undated_poison:
        rev_recs.extend([
            {"start": "2025-01-01", "end": "2025-05-31", "filed": None, "form": "10-Q", "val": 444_000_000_000},
            {"start": "2025-01-01", "end": "2025-05-31", "filed": "", "form": "10-Q", "val": 444_000_000_000},
            {"start": "2025-01-01", "end": "2025-05-31", "filed": "unknown", "form": "10-Q", "val": 444_000_000_000},
            {"start": "2025-01-01", "end": "2025-05-31", "filed": "2025/05/28", "form": "10-Q", "val": 444_000_000_000},
            # Future period-end even with pre-cutoff filed date -> must be dropped!
            {"start": "2025-04-01", "end": "2025-06-30", "filed": "2025-05-28", "form": "10-Q", "val": 444_000_000_000},
        ])

    us_gaap = {
        "Revenues": {"units": {"USD": rev_recs}},
        "CostOfGoodsAndServicesSold": {"units": {"USD": cogs_recs}},
        "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest": {
            "units": {"USD": pretax_recs}
        },
        "NonoperatingIncomeExpense": {"units": {"USD": nonop_recs}},
        "NetIncomeLoss": {"units": {"USD": ni_recs}},
        "EarningsPerShareDiluted": {"units": {"USD/shares": eps_recs}},
        "NetCashProvidedByUsedInOperatingActivities": {"units": {"USD": ocf_recs}},
        "PaymentsToAcquirePropertyPlantAndEquipment": {"units": {"USD": capex_recs}},
        "CashAndCashEquivalentsAtCarryingValue": {"units": {"USD": cash_recs}},
        "LongTermDebtNoncurrent": {"units": {"USD": lt_debt_nc}},
        "LongTermDebtCurrent": {"units": {"USD": lt_debt_cur}},
    }
    if not omit_gp_and_op:
        us_gaap["GrossProfit"] = {"units": {"USD": gp_recs}}
        us_gaap["OperatingIncomeLoss"] = {"units": {"USD": op_recs}}

    return {"entityName": "SYNTH CORP", "facts": {"us-gaap": us_gaap}}


# ═══════════════════════════════════════════════════════════════════
# 1. PIT Macro Zero-Lookahead, Regime, Sector ETF & Cache Isolation
# ═══════════════════════════════════════════════════════════════════


class TestPitMacroZeroLookahead:
    def setup_method(self):
        pit_macro.clear_pit_macro_cache()

    def teardown_method(self):
        pit_macro.clear_pit_macro_cache()

    def test_future_macro_bars_100pct_blocked_and_hard_asserted(self):
        """Adding a +500% spike after cutoff must produce ZERO change in PIT macro output."""
        cutoff = "2025-06-06"
        pre_dates = pd.bdate_range(end=cutoff, periods=65)
        post_dates = pd.bdate_range(start="2025-06-09", periods=5)
        n_pre = len(pre_dates)

        def _series(base: float, step: float, spike: float | None = None) -> pd.DataFrame:
            pre_vals = np.array([base + i * step for i in range(n_pre)], dtype=float)
            pre_df = pd.DataFrame(
                {"Open": pre_vals, "High": pre_vals + 1, "Low": pre_vals - 1, "Close": pre_vals},
                index=pre_dates,
            )
            if spike is None:
                return pre_df
            post_vals = np.full(len(post_dates), spike, dtype=float)
            post_df = pd.DataFrame(
                {"Open": post_vals, "High": post_vals + 1, "Low": post_vals - 1, "Close": post_vals},
                index=post_dates,
            )
            return pd.concat([pre_df, post_df])

        clean_frames = {
            "^VIX": _series(16.0, 0.05),       # ends ~19.2 -> elevated
            "^TNX": _series(4.10, 0.005),      # ends ~4.42%
            "DX-Y.NYB": _series(98.0, 0.02),   # ends ~99.28
            "SPY": _series(500.0, 1.0),        # ends 564.0 (above SMA50)
            "^HSI": _series(20000.0, 40.0),    # ends 22560
            "SOXX": _series(200.0, 0.8),       # outperforming SPY
        }
        poisoned_frames = {
            "^VIX": _series(16.0, 0.05, spike=85.0),
            "^TNX": _series(4.10, 0.005, spike=9.99),
            "DX-Y.NYB": _series(98.0, 0.02, spike=160.0),
            "SPY": _series(500.0, 1.0, spike=2500.0),
            "^HSI": _series(20000.0, 40.0, spike=99999.0),
            "SOXX": _series(200.0, 0.8, spike=9999.0),
        }

        def _make_ticker_factory(frames: dict[str, pd.DataFrame]):
            def _fake_ticker(symbol: str):
                m = MagicMock()
                m.history.return_value = frames.get(symbol, pd.DataFrame()).copy()
                return m
            return _fake_ticker

        with patch("yfinance.Ticker", side_effect=_make_ticker_factory(clean_frames)):
            clean_res = pit_macro.get_pit_macro(cutoff, tickers=["NVDA"], sector={"name": "Semiconductors"})

        pit_macro.clear_pit_macro_cache()
        with patch("yfinance.Ticker", side_effect=_make_ticker_factory(poisoned_frames)):
            poisoned_res = pit_macro.get_pit_macro(cutoff, tickers=["NVDA"], sector={"name": "Semiconductors"})

        assert clean_res == poisoned_res
        assert clean_res["_meta"]["api_status"] == "ok"
        assert clean_res["_meta"]["max_bar_date"] <= cutoff
        assert clean_res["_meta"]["fetched_at"] == cutoff
        assert clean_res["VIXCLS"]["regime"] == "elevated"
        assert clean_res["DGS10"]["change_20d_bps"] == pytest.approx(10.0, abs=0.2)
        assert clean_res["SPY"]["above_sma_50"] is True
        assert clean_res["SPY"]["realized_vol_20d_pct"] is not None
        assert clean_res["SECTOR_ETF"]["symbol"] == "SOXX"
        assert clean_res["SECTOR_ETF"]["benchmark"] == "SPY"
        assert clean_res["SECTOR_ETF"]["excess_5d_pct"] > 0
        assert clean_res["SECTOR_ETF"]["excess_20d_pct"] > 0

        # Both legacy fred_macro formatter and new pit_macro formatter render cleanly
        legacy_prompt = fred_macro.format_macro_for_prompt(clean_res)
        pit_prompt = pit_macro.format_pit_macro_for_prompt(clean_res)
        assert "VIX" in legacy_prompt and "DGS10" in legacy_prompt
        assert "SOXX" in pit_prompt and "2025-06-06" in pit_prompt

        # Direct hard-assertion check: any bar > cutoff MUST raise RuntimeError
        with pytest.raises(RuntimeError, match="lookahead violation"):
            pit_macro._assert_no_future_bars(
                [(date(2025, 6, 6), 100.0), (date(2025, 6, 7), 101.0)],
                date(2025, 6, 6),
                "SPY",
            )

    def test_macro_cache_isolation_and_poisoned_disk_cache_rejection(self, tmp_path: Path):
        """Cutoff caches never collide, and a poisoned disk cache with future bars is rejected."""
        cutoff_a = "2025-06-06"
        cutoff_b = "2026-06-26"
        df_a = _make_close_df("2025-05-01", 25, np.full(25, 100.0))
        df_b = _make_close_df("2026-05-15", 25, np.full(25, 250.0))

        calls: list[str] = []

        def _fake_ticker(symbol: str):
            m = MagicMock()

            def _hist(start=None, end=None, auto_adjust=True):
                assert auto_adjust is True
                calls.append(f"{symbol}:{end}")
                return df_a.copy() if str(end).startswith("2025") else df_b.copy()

            m.history.side_effect = _hist
            return m

        with patch("yfinance.Ticker", side_effect=_fake_ticker):
            bars_a = pit_macro.fetch_pit_series("SPY", cutoff_a, use_disk_cache=True, cache_dir=tmp_path)
            bars_b = pit_macro.fetch_pit_series("SPY", cutoff_b, use_disk_cache=True, cache_dir=tmp_path)
            # Second call for cutoff_a hits memory cache (no extra fetch)
            bars_a2 = pit_macro.fetch_pit_series("SPY", cutoff_a, use_disk_cache=True, cache_dir=tmp_path)

        assert bars_a[-1][1] == 100.0
        assert bars_b[-1][1] == 250.0
        assert bars_a2 == bars_a
        assert len(calls) == 2

        # Poison the disk cache for cutoff_a with a future bar (2025-06-07 > 2025-06-06)
        poison_file = pit_macro._cache_path("SPY", cutoff_a, cache_dir=tmp_path)
        poison_payload = {
            "symbol": "SPY",
            "as_of_date": cutoff_a,
            "bars": [
                {"date": "2025-06-06", "close": 100.0},
                {"date": "2025-06-07", "close": 999.0},
            ],
        }
        poison_file.write_text(json.dumps(poison_payload), encoding="utf-8")

        pit_macro.clear_pit_macro_cache()
        assert pit_macro._read_disk_cache("SPY", date(2025, 6, 6), cache_dir=tmp_path) is None

    def test_vix_regime_labels_and_sector_etf_mappings(self):
        assert pit_macro._build_vix_entry([(date(2025, 6, 6), 12.5)])["regime"] == "low"
        assert pit_macro._build_vix_entry([(date(2025, 6, 6), 19.9)])["regime"] == "elevated"
        assert pit_macro._build_vix_entry([(date(2025, 6, 6), 25.0)])["regime"] == "high"

        assert pit_macro.resolve_sector_etf(["NVDA"])[0] == "SOXX"
        assert pit_macro.resolve_sector_etf(["MSFT"])[0] == "IGV"
        assert pit_macro.resolve_sector_etf(["LLY"])[0] == "XLV"
        assert pit_macro.resolve_sector_etf(["TSLA"])[0] == "XLY"
        assert pit_macro.resolve_sector_etf(["0700.HK"])[0] == "3067.HK"
        assert pit_macro.resolve_sector_etf(["0700.HK"])[3][0] == "2800.HK"
        assert pit_macro.resolve_sector_etf(["0005.HK"])[0] == "2800.HK"

        for bad in ("", "   ", "2025/06/06", "not-a-date"):
            with pytest.raises(ValueError):
                pit_macro.get_pit_macro(bad)


# ═══════════════════════════════════════════════════════════════════
# 2. SEC EDGAR XBRL & Filings Zero-Lookahead Tests
# ═══════════════════════════════════════════════════════════════════


class TestPitFundamentalsSecZeroLookahead:
    def setup_method(self):
        pit_fundamentals.clear_pit_fundamentals_cache()

    def teardown_method(self):
        pit_fundamentals.clear_pit_fundamentals_cache()

    def test_future_xbrl_facts_and_undated_facts_100pct_blocked(self):
        """Post-cutoff filings (+1d restatement & 2026 10-K) and undated facts must never leak."""
        clean_facts = _build_synthetic_companyfacts()
        poisoned_facts = _build_synthetic_companyfacts(
            include_post_cutoff_poison=True,
            include_undated_poison=True,
        )

        res_clean = pit_fundamentals.extract_pit_fundamentals_from_facts(
            "SYNTH", "2025-06-06", clean_facts, spot_price=128.0
        )
        res_poisoned = pit_fundamentals.extract_pit_fundamentals_from_facts(
            "SYNTH", "2025-06-06", poisoned_facts, spot_price=128.0
        )

        assert res_clean == res_poisoned
        assert res_clean["availability"] == "ok"
        assert res_clean["ttm_method"] == "ytd_rollforward"
        assert res_clean["ttm_revenue"] == 110_000_000_000.0
        # Prior TTM = 20B + 80B - 15B = 85B -> (110 - 85) / 85 = +29.41%
        assert res_clean["yoy_revenue_growth_pct"] == pytest.approx(29.41, abs=0.02)
        assert res_clean["gross_margin_pct"] == 75.0
        assert res_clean["operating_margin_pct"] == 50.0
        assert res_clean["net_margin_pct"] == 40.0
        assert res_clean["fcf_margin_pct"] == 40.0
        assert res_clean["ttm_eps"] == 3.2
        assert res_clean["pit_pe_ratio"] == 40.0  # 128.0 / 3.20
        assert res_clean["free_cash_flow_ttm"] == 44_000_000_000.0
        assert res_clean["cash_and_equivalents"] == 18_500_000_000.0
        assert res_clean["total_debt"] == 9_500_000_000.0  # 8B + 1.5B
        assert res_clean["latest_filing_form"] == "10-Q"
        assert res_clean["latest_filing_date"] == "2025-05-28"
        assert res_clean["days_since_filing"] == 9

        # At a later cutoff (2026-06-26), the 2026-02-25 10-K becomes legitimately visible
        res_2026 = pit_fundamentals.extract_pit_fundamentals_from_facts(
            "SYNTH", "2026-06-26", poisoned_facts, spot_price=199.98
        )
        assert res_2026["ttm_revenue"] == 500_000_000_000.0
        assert res_2026["ttm_eps"] == 99.99
        assert res_2026["latest_filing_date"] == "2026-02-25"
        assert res_2026["cash_and_equivalents"] == 777_000_000_000.0

    def test_derived_gross_and_operating_margins_fallback_like_lly(self):
        """When GrossProfit and OperatingIncomeLoss tags are omitted, derive cleanly from COGS & PreTax-NonOp."""
        facts = _build_synthetic_companyfacts(omit_gp_and_op=True)
        res = pit_fundamentals.extract_pit_fundamentals_from_facts(
            "LLY_SIM", "2025-06-06", facts, spot_price=128.0
        )
        assert res["gross_margin_pct"] == 75.0
        assert res["operating_margin_pct"] == 50.0

    def test_four_quarter_standalone_ttm_fallback(self):
        """When no annual FY fact exists, sum 4 consecutive standalone quarters."""
        facts = {
            "entityName": "QTR ONLY INC",
            "facts": {
                "us-gaap": {
                    "Revenues": {
                        "units": {
                            "USD": [
                                {"start": "2024-04-01", "end": "2024-06-30", "filed": "2024-08-01", "form": "10-Q", "val": 10_000},
                                {"start": "2024-07-01", "end": "2024-09-30", "filed": "2024-11-01", "form": "10-Q", "val": 12_000},
                                {"start": "2024-10-01", "end": "2024-12-31", "filed": "2025-02-15", "form": "10-Q", "val": 13_000},
                                {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-05-01", "form": "10-Q", "val": 15_000},
                            ]
                        }
                    }
                }
            },
        }
        res = pit_fundamentals.extract_pit_fundamentals_from_facts("QTR", "2025-06-06", facts)
        assert res["ttm_method"] == "four_quarters"
        assert res["ttm_revenue"] == 50_000.0

    def test_future_and_undated_sec_filings_100pct_blocked(self):
        """Filings with filingDate > cutoff or missing/malformed filingDate are 100% blocked."""
        submissions = {
            "name": "NVIDIA CORP",
            "filings": {
                "recent": {
                    "form": ["10-K", "10-Q", "8-K", "10-Q", "8-K", "8-K", "10-K"],
                    "filingDate": [
                        "2026-02-25",   # FUTURE (2026) -> BLOCK
                        "2025-06-07",   # FUTURE (+1 day!) -> BLOCK
                        "",             # UNDATED -> BLOCK
                        "2025-05-28",   # VALID
                        "2025-05-28",   # VALID 8-K
                        "unknown",      # MALFORMED -> BLOCK
                        "2025-02-26",   # VALID 10-K
                    ],
                    "reportDate": [
                        "2026-01-25",
                        "2025-04-27",
                        "2025-05-01",
                        "2025-04-27",
                        "2025-05-28",
                        "2025-04-01",
                        "2025-01-26",
                    ],
                    "accessionNumber": [f"0001045810-25-00000{i}" for i in range(7)],
                    "items": ["", "", "8.01", "", ["2.02", "9.01"], "5.02", ""],
                    "primaryDocDescription": ["10-K", "10-Q", "8-K", "10-Q", "8-K", "8-K", "10-K"],
                }
            },
        }
        filings = pit_fundamentals.extract_pit_filings_from_submissions(
            "NVDA", "2025-06-06", submissions, max_filings=10
        )
        assert len(filings) == 3
        assert all(f["filing_date"] <= "2025-06-06" for f in filings)
        assert [f["form"] for f in filings] == ["10-Q", "8-K", "10-K"]
        eight_k = filings[1]
        assert "2.02" in eight_k["items"]
        assert "Results of Operations" in eight_k["description"]
        # Compatible with both formatters
        assert "2025-05-28" in sec_edgar.format_filings_for_prompt(filings)
        assert "2025-05-28" in pit_fundamentals.format_pit_filings_for_prompt(filings)
        assert "2026-02-25" not in pit_fundamentals.format_pit_filings_for_prompt(filings)

    def test_per_cik_disk_cache_fetched_once_and_reused_across_cutoffs(self, tmp_path: Path):
        """Each CIK JSON is fetched once from SEC and reused across 2025 and 2026 cutoffs."""
        poisoned_facts = _build_synthetic_companyfacts(include_post_cutoff_poison=True)
        submissions = {
            "name": "SYNTH CORP",
            "filings": {
                "recent": {
                    "form": ["10-K", "10-Q"],
                    "filingDate": ["2026-02-25", "2025-05-28"],
                    "reportDate": ["2025-12-31", "2025-03-31"],
                    "accessionNumber": ["0001-26-0001", "0001-25-0001"],
                    "items": ["", ""],
                    "primaryDocDescription": ["10-K", "10-Q"],
                }
            },
        }
        tickers_json = {"0": {"cik_str": 123456, "ticker": "SYNTH", "title": "SYNTH CORP"}}
        fetched_urls: list[str] = []

        def _fake_sec_get(url: str, timeout: int = 25):
            fetched_urls.append(url)
            if "company_tickers.json" in url:
                return tickers_json
            if "companyfacts" in url:
                return poisoned_facts
            if "submissions" in url:
                return submissions
            raise AssertionError(f"Unexpected URL: {url}")

        with (
            patch.object(pit_fundamentals, "_sec_fetch_json", side_effect=_fake_sec_get),
            patch("yfinance.Ticker", return_value=MagicMock(splits=pd.Series(dtype=float))),
        ):
            f_2025 = pit_fundamentals.get_pit_fundamentals(
                "SYNTH", "2025-06-06", spot_price=128.0, use_disk_cache=True, cache_dir=tmp_path
            )
            # Clear memory cache so second call must load strictly from disk cache (0 new HTTP calls!)
            pit_fundamentals.clear_pit_fundamentals_cache()
            f_2026 = pit_fundamentals.get_pit_fundamentals(
                "SYNTH", "2026-06-26", spot_price=199.98, use_disk_cache=True, cache_dir=tmp_path
            )

        assert len(fetched_urls) == 3  # tickers + companyfacts + submissions fetched ONCE total
        assert f_2025["ttm_revenue"] == 110_000_000_000.0
        assert f_2025["latest_filing_date"] == "2025-05-28"
        assert f_2026["ttm_revenue"] == 500_000_000_000.0
        assert f_2026["latest_filing_date"] == "2026-02-25"

    def test_ytd_rollforward_10_to_1_split_boundary_exact_and_zero_lookahead(self):
        """10:1 split between FY_prior 10-K and post-split Q3 10-Q normalizes FY_prior onto post-split basis with zero lookahead."""
        def _facts(*, include_shares: bool = True, include_post_cutoff_poison: bool = False) -> dict:
            rev = [
                {"start": "2023-01-30", "end": "2023-10-29", "filed": "2023-11-21", "form": "10-Q", "val": 38_819_000_000},
                {"start": "2023-01-30", "end": "2023-10-29", "filed": "2024-11-20", "form": "10-Q", "val": 38_819_000_000},
                {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 60_922_000_000},
                {"start": "2024-01-29", "end": "2024-10-27", "filed": "2024-11-20", "form": "10-Q", "val": 91_166_000_000},
            ]
            ni = [
                {"start": "2023-01-30", "end": "2023-10-29", "filed": "2023-11-21", "form": "10-Q", "val": 17_475_000_000},
                {"start": "2023-01-30", "end": "2023-10-29", "filed": "2024-11-20", "form": "10-Q", "val": 17_475_000_000},
                {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 29_760_000_000},
                {"start": "2024-01-29", "end": "2024-10-27", "filed": "2024-11-20", "form": "10-Q", "val": 50_789_000_000},
            ]
            eps = [
                # Pre-split 9M FY24 (filed 2023-11-21) vs restated post-split 9M FY24 (filed 2024-11-20)
                {"start": "2023-01-30", "end": "2023-10-29", "filed": "2023-11-21", "form": "10-Q", "val": 7.01},
                {"start": "2023-01-30", "end": "2023-10-29", "filed": "2024-11-20", "form": "10-Q", "val": 0.70},
                # Pre-split FY24 10-K (filed 2024-02-21; NOT yet restated as of 2025-01-17!)
                {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 11.93},
                # Post-split 9M FY25 (filed 2024-11-20)
                {"start": "2024-01-29", "end": "2024-10-27", "filed": "2024-11-20", "form": "10-Q", "val": 2.04},
            ]
            shares = [
                {"start": "2023-01-30", "end": "2023-10-29", "filed": "2023-11-21", "form": "10-Q", "val": 2_494_000_000},
                {"start": "2023-01-30", "end": "2023-10-29", "filed": "2024-11-20", "form": "10-Q", "val": 24_940_000_000},
                {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 2_494_000_000},
                {"start": "2024-01-29", "end": "2024-10-27", "filed": "2024-11-20", "form": "10-Q", "val": 24_837_000_000},
            ]
            if include_post_cutoff_poison:
                # Post-cutoff FY25 10-K & a fake +1d future 5:1 split canary MUST be 100% ignored on 2025-01-17
                eps.extend([
                    {"start": "2023-01-30", "end": "2024-01-28", "filed": "2025-02-26", "form": "10-K", "val": 1.19},
                    {"start": "2024-01-29", "end": "2025-01-26", "filed": "2025-02-26", "form": "10-K", "val": 2.94},
                    {"start": "2023-01-30", "end": "2023-10-29", "filed": "2025-01-18", "form": "10-Q/A", "val": 0.14},
                ])
                shares.extend([
                    {"start": "2023-01-30", "end": "2024-01-28", "filed": "2025-02-26", "form": "10-K", "val": 24_940_000_000},
                    {"start": "2023-01-30", "end": "2023-10-29", "filed": "2025-01-18", "form": "10-Q/A", "val": 124_700_000_000},
                ])
            us_gaap = {
                "Revenues": {"units": {"USD": rev}},
                "NetIncomeLoss": {"units": {"USD": ni}},
                "EarningsPerShareDiluted": {"units": {"USD/shares": eps}},
            }
            if include_shares:
                us_gaap["WeightedAverageNumberOfDilutedSharesOutstanding"] = {"units": {"shares": shares}}
            return {"entityName": "SPLIT CORP", "facts": {"us-gaap": us_gaap}}

        res_clean = pit_fundamentals.extract_pit_fundamentals_from_facts(
            "SPLT", "2025-01-17", _facts(include_shares=True, include_post_cutoff_poison=False), spot_price=137.13
        )
        res_poison = pit_fundamentals.extract_pit_fundamentals_from_facts(
            "SPLT", "2025-01-17", _facts(include_shares=True, include_post_cutoff_poison=True), spot_price=137.13
        )

        # Bit-for-bit identical despite post-cutoff restatements & +1d future split canary
        assert res_clean == res_poison
        assert res_clean["ttm_method"] == "ytd_rollforward"
        assert res_clean["latest_filing_date"] == "2024-11-20"
        # 2.04 + (11.93 / 10.0) - 0.70 = 2.533 (NOT 13.27!)
        assert res_clean["ttm_eps"] == pytest.approx(2.533, abs=0.002)
        assert res_clean["pit_pe_ratio"] == pytest.approx(54.14, abs=0.1)

        # Even when WeightedAverageNumberOfDilutedSharesOutstanding is absent (e.g. multi-class issuer),
        # Tier 3 same-period EPS restatement (7.01 / 0.70) still resolves the 10:1 split cleanly!
        res_no_shares = pit_fundamentals.extract_pit_fundamentals_from_facts(
            "SPLT", "2025-01-17", _facts(include_shares=False), spot_price=137.13
        )
        assert res_no_shares["ttm_eps"] == pytest.approx(2.5313, abs=0.005)
        assert res_no_shares["pit_pe_ratio"] == pytest.approx(54.17, abs=0.2)

    def test_four_quarter_split_boundary_pre_and_post_split_quarters(self):
        """4-quarter EPS summation across a 10:1 split boundary adjusts only pre-split quarters."""
        # Case A: 1 pre-split quarter (Q1) + 3 post-split quarters (Q2, Q3, Q4), no annual 10-K
        facts_1_pre = {
            "entityName": "QTR SPLIT CO",
            "facts": {
                "us-gaap": {
                    "Revenues": {
                        "units": {
                            "USD": [
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-01", "form": "10-Q", "val": 10_000_000_000},
                                {"start": "2024-04-01", "end": "2024-06-30", "filed": "2024-08-01", "form": "10-Q", "val": 12_000_000_000},
                                {"start": "2024-07-01", "end": "2024-09-30", "filed": "2024-11-01", "form": "10-Q", "val": 14_000_000_000},
                                {"start": "2024-10-01", "end": "2024-12-31", "filed": "2025-02-01", "form": "10-Q", "val": 16_000_000_000},
                            ]
                        }
                    },
                    "NetIncomeLoss": {
                        "units": {
                            "USD": [
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-01", "form": "10-Q", "val": 5_000_000_000},
                                {"start": "2024-04-01", "end": "2024-06-30", "filed": "2024-08-01", "form": "10-Q", "val": 6_000_000_000},
                                {"start": "2024-07-01", "end": "2024-09-30", "filed": "2024-11-01", "form": "10-Q", "val": 7_000_000_000},
                                {"start": "2024-10-01", "end": "2024-12-31", "filed": "2025-02-01", "form": "10-Q", "val": 8_000_000_000},
                            ]
                        }
                    },
                    "EarningsPerShareDiluted": {
                        "units": {
                            "USD/shares": [
                                # Pre-split Q1 (1B shares -> $5.00); split 10:1 before Q2 -> $0.60, $0.70, $0.80
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-01", "form": "10-Q", "val": 5.00},
                                {"start": "2024-04-01", "end": "2024-06-30", "filed": "2024-08-01", "form": "10-Q", "val": 0.60},
                                {"start": "2024-07-01", "end": "2024-09-30", "filed": "2024-11-01", "form": "10-Q", "val": 0.70},
                                {"start": "2024-10-01", "end": "2024-12-31", "filed": "2025-02-01", "form": "10-Q", "val": 0.80},
                            ]
                        }
                    },
                    "WeightedAverageNumberOfDilutedSharesOutstanding": {
                        "units": {
                            "shares": [
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-01", "form": "10-Q", "val": 1_000_000_000},
                                {"start": "2024-04-01", "end": "2024-06-30", "filed": "2024-08-01", "form": "10-Q", "val": 10_000_000_000},
                                {"start": "2024-07-01", "end": "2024-09-30", "filed": "2024-11-01", "form": "10-Q", "val": 10_000_000_000},
                                {"start": "2024-10-01", "end": "2024-12-31", "filed": "2025-02-01", "form": "10-Q", "val": 10_000_000_000},
                            ]
                        }
                    },
                }
            },
        }
        res_a = pit_fundamentals.extract_pit_fundamentals_from_facts(
            "QSP", "2025-03-01", facts_1_pre, spot_price=104.0
        )
        assert res_a["ttm_method"] == "four_quarters"
        # 0.50 + 0.60 + 0.70 + 0.80 = 2.60 (NOT 7.10!)
        assert res_a["ttm_eps"] == pytest.approx(2.60, abs=0.002)
        assert res_a["pit_pe_ratio"] == pytest.approx(40.0, abs=0.1)

        # Case B: 2 pre-split quarters + 2 post-split quarters WITH comparative restatement in Q4
        facts_2_pre = {
            "entityName": "QTR SPLIT2 CO",
            "facts": {
                "us-gaap": {
                    "Revenues": {
                        "units": {
                            "USD": [
                                {"start": "2023-10-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-Q", "val": 22_000_000_000},
                                {"start": "2024-01-29", "end": "2024-04-28", "filed": "2024-05-29", "form": "10-Q", "val": 26_000_000_000},
                                {"start": "2024-04-29", "end": "2024-07-28", "filed": "2024-08-28", "form": "10-Q", "val": 30_000_000_000},
                                {"start": "2024-07-29", "end": "2024-10-27", "filed": "2024-11-20", "form": "10-Q", "val": 35_000_000_000},
                            ]
                        }
                    },
                    "EarningsPerShareDiluted": {
                        "units": {
                            "USD/shares": [
                                # Prior-year comparative Q3 (pre-split 3.71 -> post-split 0.37)
                                {"start": "2023-07-31", "end": "2023-10-29", "filed": "2023-11-21", "form": "10-Q", "val": 3.71},
                                {"start": "2023-07-31", "end": "2023-10-29", "filed": "2024-11-20", "form": "10-Q", "val": 0.37},
                                # 2 pre-split + 2 post-split quarters
                                {"start": "2023-10-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-Q", "val": 4.92},
                                {"start": "2024-01-29", "end": "2024-04-28", "filed": "2024-05-29", "form": "10-Q", "val": 5.98},
                                {"start": "2024-04-29", "end": "2024-07-28", "filed": "2024-08-28", "form": "10-Q", "val": 0.67},
                                {"start": "2024-07-29", "end": "2024-10-27", "filed": "2024-11-20", "form": "10-Q", "val": 0.78},
                            ]
                        }
                    },
                    "WeightedAverageNumberOfDilutedSharesOutstanding": {
                        "units": {
                            "shares": [
                                {"start": "2023-07-31", "end": "2023-10-29", "filed": "2023-11-21", "form": "10-Q", "val": 2_494_000_000},
                                {"start": "2023-07-31", "end": "2023-10-29", "filed": "2024-11-20", "form": "10-Q", "val": 24_940_000_000},
                                {"start": "2023-10-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-Q", "val": 2_494_000_000},
                                {"start": "2024-01-29", "end": "2024-04-28", "filed": "2024-05-29", "form": "10-Q", "val": 2_489_000_000},
                                {"start": "2024-04-29", "end": "2024-07-28", "filed": "2024-08-28", "form": "10-Q", "val": 24_848_000_000},
                                {"start": "2024-07-29", "end": "2024-10-27", "filed": "2024-11-20", "form": "10-Q", "val": 24_774_000_000},
                            ]
                        }
                    },
                }
            },
        }
        res_b = pit_fundamentals.extract_pit_fundamentals_from_facts("QSP2", "2025-01-17", facts_2_pre)
        assert res_b["ttm_method"] == "four_quarters"
        # 0.78 + 0.67 + 5.98/10 + 4.92/10 = 2.54 (NOT 12.35!)
        assert res_b["ttm_eps"] == pytest.approx(2.54, abs=0.002)

    def test_reverse_split_and_no_false_trigger_on_q4_split_or_gaap_restatement(self):
        """Handles 1:10 reverse splits cleanly, while never double-adjusting Q4 splits or GAAP earnings restatements."""
        # 1) 1-for-10 reverse split (S = 0.1): FY_prior $0.50 -> $5.00 post-split; TTM = 4.00 + 5.00 - 3.00 = 6.00
        rev_split_facts = {
            "entityName": "REV SPLIT CO",
            "facts": {
                "us-gaap": {
                    "Revenues": {
                        "units": {
                            "USD": [
                                {"start": "2023-01-01", "end": "2023-09-30", "filed": "2024-11-05", "form": "10-Q", "val": 300_000_000},
                                {"start": "2023-01-01", "end": "2023-12-31", "filed": "2024-02-20", "form": "10-K", "val": 500_000_000},
                                {"start": "2024-01-01", "end": "2024-09-30", "filed": "2024-11-05", "form": "10-Q", "val": 400_000_000},
                            ]
                        }
                    },
                    "NetIncomeLoss": {
                        "units": {
                            "USD": [
                                {"start": "2023-01-01", "end": "2023-09-30", "filed": "2023-11-05", "form": "10-Q", "val": 30_000_000},
                                {"start": "2023-01-01", "end": "2023-09-30", "filed": "2024-11-05", "form": "10-Q", "val": 30_000_000},
                                {"start": "2023-01-01", "end": "2023-12-31", "filed": "2024-02-20", "form": "10-K", "val": 50_000_000},
                                {"start": "2024-01-01", "end": "2024-09-30", "filed": "2024-11-05", "form": "10-Q", "val": 40_000_000},
                            ]
                        }
                    },
                    "EarningsPerShareDiluted": {
                        "units": {
                            "USD/shares": [
                                {"start": "2023-01-01", "end": "2023-09-30", "filed": "2023-11-05", "form": "10-Q", "val": 0.30},
                                {"start": "2023-01-01", "end": "2023-09-30", "filed": "2024-11-05", "form": "10-Q", "val": 3.00},
                                {"start": "2023-01-01", "end": "2023-12-31", "filed": "2024-02-20", "form": "10-K", "val": 0.50},
                                {"start": "2024-01-01", "end": "2024-09-30", "filed": "2024-11-05", "form": "10-Q", "val": 4.00},
                            ]
                        }
                    },
                    "WeightedAverageNumberOfDilutedSharesOutstanding": {
                        "units": {
                            "shares": [
                                {"start": "2023-01-01", "end": "2023-09-30", "filed": "2023-11-05", "form": "10-Q", "val": 100_000_000},
                                {"start": "2023-01-01", "end": "2023-09-30", "filed": "2024-11-05", "form": "10-Q", "val": 10_000_000},
                                {"start": "2023-01-01", "end": "2023-12-31", "filed": "2024-02-20", "form": "10-K", "val": 100_000_000},
                                {"start": "2024-01-01", "end": "2024-09-30", "filed": "2024-11-05", "form": "10-Q", "val": 10_000_000},
                            ]
                        }
                    },
                }
            },
        }
        res_rev = pit_fundamentals.extract_pit_fundamentals_from_facts("RVSP", "2025-01-17", rev_split_facts)
        assert res_rev["ttm_eps"] == pytest.approx(6.00, abs=0.002)

        # 2) Q4 split where FY_prior 10-K is ALREADY post-split (like AAPL FY20 10-K & NVDA FY25 10-K):
        #    old ytd_prior (2020-05-01) was pre-split, split happened in Aug 2020, FY20 10-K (2020-10-30) is ALREADY post-split!
        q4_split_facts = {
            "entityName": "Q4 SPLIT CO",
            "facts": {
                "us-gaap": {
                    "Revenues": {
                        "units": {
                            "USD": [
                                {"start": "2019-09-29", "end": "2020-03-28", "filed": "2021-04-29", "form": "10-Q", "val": 150_000_000_000},
                                {"start": "2019-09-29", "end": "2020-09-26", "filed": "2020-10-30", "form": "10-K", "val": 274_515_000_000},
                                {"start": "2020-09-27", "end": "2021-03-27", "filed": "2021-04-29", "form": "10-Q", "val": 201_023_000_000},
                            ]
                        }
                    },
                    "NetIncomeLoss": {
                        "units": {
                            "USD": [
                                {"start": "2019-09-29", "end": "2020-03-28", "filed": "2020-05-01", "form": "10-Q", "val": 33_485_000_000},
                                {"start": "2019-09-29", "end": "2020-03-28", "filed": "2021-04-29", "form": "10-Q", "val": 33_485_000_000},
                                {"start": "2019-09-29", "end": "2020-09-26", "filed": "2020-10-30", "form": "10-K", "val": 57_411_000_000},
                                {"start": "2020-09-27", "end": "2021-03-27", "filed": "2021-04-29", "form": "10-Q", "val": 52_385_000_000},
                            ]
                        }
                    },
                    "EarningsPerShareDiluted": {
                        "units": {
                            "USD/shares": [
                                {"start": "2019-09-29", "end": "2020-03-28", "filed": "2020-05-01", "form": "10-Q", "val": 7.56},
                                {"start": "2019-09-29", "end": "2020-03-28", "filed": "2021-04-29", "form": "10-Q", "val": 1.89},
                                {"start": "2019-09-29", "end": "2020-09-26", "filed": "2020-10-30", "form": "10-K", "val": 3.28},
                                {"start": "2020-09-27", "end": "2021-03-27", "filed": "2021-04-29", "form": "10-Q", "val": 3.08},
                            ]
                        }
                    },
                    "WeightedAverageNumberOfDilutedSharesOutstanding": {
                        "units": {
                            "shares": [
                                {"start": "2019-09-29", "end": "2020-03-28", "filed": "2020-05-01", "form": "10-Q", "val": 4_429_648_000},
                                {"start": "2019-09-29", "end": "2020-03-28", "filed": "2021-04-29", "form": "10-Q", "val": 17_718_591_000},
                                {"start": "2019-09-29", "end": "2020-09-26", "filed": "2020-10-30", "form": "10-K", "val": 17_528_214_000},
                                {"start": "2020-09-27", "end": "2021-03-27", "filed": "2021-04-29", "form": "10-Q", "val": 17_021_423_000},
                            ]
                        }
                    },
                }
            },
        }
        res_q4 = pit_fundamentals.extract_pit_fundamentals_from_facts("Q4SP", "2021-05-15", q4_split_facts)
        # MUST keep exact 3.08 + 3.28 - 1.89 = 4.47 (NOT falsely divide 3.28 by 4!)
        assert res_q4["ttm_eps"] == pytest.approx(4.47, abs=0.002)

        # 3) Non-split GAAP earnings restatement (like TSLA ASU 2023-08 crypto fair value): shares unchanged -> S = 1.0
        gaap_restate_facts = {
            "entityName": "GAAP RESTATE CO",
            "facts": {
                "us-gaap": {
                    "Revenues": {
                        "units": {
                            "USD": [
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2025-04-23", "form": "10-Q", "val": 21_301_000_000},
                                {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-01-30", "form": "10-K", "val": 97_690_000_000},
                                {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-04-23", "form": "10-Q", "val": 19_335_000_000},
                            ]
                        }
                    },
                    "NetIncomeLoss": {
                        "units": {
                            "USD": [
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-04-24", "form": "10-Q", "val": 1_129_000_000},
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2025-04-23", "form": "10-Q", "val": 1_390_000_000},
                                {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-01-30", "form": "10-K", "val": 7_091_000_000},
                                {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-04-23", "form": "10-Q", "val": 409_000_000},
                            ]
                        }
                    },
                    "EarningsPerShareDiluted": {
                        "units": {
                            "USD/shares": [
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-04-24", "form": "10-Q", "val": 0.34},
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2025-04-23", "form": "10-Q", "val": 0.41},
                                {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-01-30", "form": "10-K", "val": 2.04},
                                {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-04-23", "form": "10-Q", "val": 0.12},
                            ]
                        }
                    },
                    "WeightedAverageNumberOfDilutedSharesOutstanding": {
                        "units": {
                            "shares": [
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-04-24", "form": "10-Q", "val": 3_484_000_000},
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2025-04-23", "form": "10-Q", "val": 3_484_000_000},
                                {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-01-30", "form": "10-K", "val": 3_498_000_000},
                                {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-04-23", "form": "10-Q", "val": 3_521_000_000},
                            ]
                        }
                    },
                }
            },
        }
        res_gaap = pit_fundamentals.extract_pit_fundamentals_from_facts("GRST", "2025-06-06", gaap_restate_facts)
        # 0.12 + 2.04 - 0.41 = 1.75 exact (NOT distorted by 0.34/0.41!)
        assert res_gaap["ttm_eps"] == pytest.approx(1.75, abs=0.002)

    def test_layer2_ni_per_diluted_share_fallback_and_preferred_dividend_guard(self):
        """Layer 2 falls back to TTM Net Income / latest diluted shares when rollforward EPS is corrupted without historical shares,
        while preserving exact GAAP EPS for non-split preferred-dividend issuers."""
        # 1) Corrupted split rollforward with ONLY latest post-split diluted shares (no historical share tags, no old ytd_prior)
        fallback_facts = {
            "entityName": "FALLBACK CO",
            "facts": {
                "us-gaap": {
                    "Revenues": {
                        "units": {
                            "USD": [
                                {"start": "2023-01-30", "end": "2023-10-29", "filed": "2024-11-20", "form": "10-Q", "val": 38_819_000_000},
                                {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 60_922_000_000},
                                {"start": "2024-01-29", "end": "2024-10-27", "filed": "2024-11-20", "form": "10-Q", "val": 91_166_000_000},
                            ]
                        }
                    },
                    "NetIncomeLoss": {
                        "units": {
                            "USD": [
                                {"start": "2023-01-30", "end": "2023-10-29", "filed": "2024-11-20", "form": "10-Q", "val": 17_475_000_000},
                                {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 29_760_000_000},
                                {"start": "2024-01-29", "end": "2024-10-27", "filed": "2024-11-20", "form": "10-Q", "val": 50_789_000_000},
                            ]
                        }
                    },
                    "EarningsPerShareDiluted": {
                        "units": {
                            "USD/shares": [
                                {"start": "2023-01-30", "end": "2023-10-29", "filed": "2024-11-20", "form": "10-Q", "val": 0.70},
                                # Pre-split FY_prior without any earlier ytd_prior filing
                                {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 11.93},
                                {"start": "2024-01-29", "end": "2024-10-27", "filed": "2024-11-20", "form": "10-Q", "val": 2.04},
                            ]
                        }
                    },
                    "WeightedAverageNumberOfDilutedSharesOutstanding": {
                        "units": {
                            "shares": [
                                {"start": "2024-01-29", "end": "2024-10-27", "filed": "2024-11-20", "form": "10-Q", "val": 24_837_000_000},
                            ]
                        }
                    },
                }
            },
        }
        res_fb = pit_fundamentals.extract_pit_fundamentals_from_facts(
            "FBCO", "2025-01-17", fallback_facts, spot_price=137.13
        )
        # TTM NI = 50.789B + 29.760B - 17.475B = 63.074B; 63.074B / 24.837B = 2.5395
        assert res_fb["ttm_eps"] == pytest.approx(2.5395, abs=0.005)
        assert res_fb["pit_pe_ratio"] == pytest.approx(54.0, abs=0.2)

        # 2) Preferred-dividend issuer with NO split: NetIncome/shares is 2x Diluted EPS even inside latest 10-Q
        pref_div_facts = {
            "entityName": "PREF BANK",
            "facts": {
                "us-gaap": {
                    "Revenues": {
                        "units": {
                            "USD": [
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2025-05-01", "form": "10-Q", "val": 10_000_000_000},
                                {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 40_000_000_000},
                                {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-05-01", "form": "10-Q", "val": 11_000_000_000},
                            ]
                        }
                    },
                    "NetIncomeLoss": {
                        "units": {
                            "USD": [
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-01", "form": "10-Q", "val": 2_000_000_000},
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2025-05-01", "form": "10-Q", "val": 2_000_000_000},
                                {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 8_000_000_000},
                                {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-05-01", "form": "10-Q", "val": 2_200_000_000},
                            ]
                        }
                    },
                    "EarningsPerShareDiluted": {
                        "units": {
                            "USD/shares": [
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-01", "form": "10-Q", "val": 1.00},
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2025-05-01", "form": "10-Q", "val": 1.00},
                                {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 4.00},
                                {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-05-01", "form": "10-Q", "val": 1.10},
                            ]
                        }
                    },
                    "WeightedAverageNumberOfDilutedSharesOutstanding": {
                        "units": {
                            "shares": [
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2024-05-01", "form": "10-Q", "val": 1_000_000_000},
                                {"start": "2024-01-01", "end": "2024-03-31", "filed": "2025-05-01", "form": "10-Q", "val": 1_000_000_000},
                                {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 1_000_000_000},
                                {"start": "2025-01-01", "end": "2025-03-31", "filed": "2025-05-01", "form": "10-Q", "val": 1_000_000_000},
                            ]
                        }
                    },
                }
            },
        }
        res_pref = pit_fundamentals.extract_pit_fundamentals_from_facts("PBNK", "2025-06-06", pref_div_facts)
        # MUST keep true GAAP Diluted EPS = 1.10 + 4.00 - 1.00 = 4.10 (NOT overwritten by 8.20!)
        assert res_pref["ttm_eps"] == pytest.approx(4.10, abs=0.002)

    def test_sec_vs_yahoo_split_basis_alignment_and_zero_lookahead_contract(self, tmp_path: Path):
        """Covers all 4 split-basis regimes for a 10:1 split on 2024-06-10:
          1. Pre-split cutoff (2024-06-07) with Yahoo split-adjusted spot -> price_split_factor=10 -> 70.42x P/E
          2. Standalone pre-split (2024-06-01, spot_price=None) -> strict PIT $17.09, zero future-split leakage
          3. Post-split-before-10Q (2024-06-10 & 2024-07-12) -> native (eps_filed, cutoff] split -> $1.709 / 75.30x
          4. Post-10Q (2024-09-20, Q2 10-Q filed 2024-08-28) -> S=1.0, zero double-adjustment -> $2.133 / 54.15x
        """
        facts = {
            "entityName": "NVDA SIM CORP",
            "facts": {
                "us-gaap": {
                    "Revenues": {
                        "units": {
                            "USD": [
                                {"start": "2023-01-30", "end": "2023-04-30", "filed": "2024-05-29", "form": "10-Q", "val": 7_192_000_000},
                                {"start": "2023-01-30", "end": "2023-07-30", "filed": "2024-08-28", "form": "10-Q", "val": 20_699_000_000},
                                {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 60_922_000_000},
                                {"start": "2024-01-29", "end": "2024-04-28", "filed": "2024-05-29", "form": "10-Q", "val": 26_044_000_000},
                                {"start": "2024-01-29", "end": "2024-07-28", "filed": "2024-08-28", "form": "10-Q", "val": 56_084_000_000},
                            ]
                        }
                    },
                    "NetIncomeLoss": {
                        "units": {
                            "USD": [
                                {"start": "2023-01-30", "end": "2023-04-30", "filed": "2023-05-26", "form": "10-Q", "val": 2_043_000_000},
                                {"start": "2023-01-30", "end": "2023-04-30", "filed": "2024-05-29", "form": "10-Q", "val": 2_043_000_000},
                                {"start": "2023-01-30", "end": "2023-07-30", "filed": "2023-08-28", "form": "10-Q", "val": 8_232_000_000},
                                {"start": "2023-01-30", "end": "2023-07-30", "filed": "2024-08-28", "form": "10-Q", "val": 8_232_000_000},
                                {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 29_760_000_000},
                                {"start": "2024-01-29", "end": "2024-04-28", "filed": "2024-05-29", "form": "10-Q", "val": 14_881_000_000},
                                {"start": "2024-01-29", "end": "2024-07-28", "filed": "2024-08-28", "form": "10-Q", "val": 31_480_000_000},
                            ]
                        }
                    },
                    "EarningsPerShareDiluted": {
                        "units": {
                            "USD/shares": [
                                # Pre-split Q1 FY24 (0.82) & Q1 FY25 (5.98) + FY24 10-K (11.93) -> TTM = 5.98 + 11.93 - 0.82 = 17.09
                                {"start": "2023-01-30", "end": "2023-04-30", "filed": "2024-05-29", "form": "10-Q", "val": 0.82},
                                {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 11.93},
                                {"start": "2024-01-29", "end": "2024-04-28", "filed": "2024-05-29", "form": "10-Q", "val": 5.98},
                                # Post-split Q2 FY25 (filed 2024-08-28): 6M FY24 restated 3.30 -> 0.33, 6M FY25 = 1.27 -> 1.27 + 1.193 - 0.33 = 2.133
                                {"start": "2023-01-30", "end": "2023-07-30", "filed": "2023-08-28", "form": "10-Q", "val": 3.30},
                                {"start": "2023-01-30", "end": "2023-07-30", "filed": "2024-08-28", "form": "10-Q", "val": 0.33},
                                {"start": "2024-01-29", "end": "2024-07-28", "filed": "2024-08-28", "form": "10-Q", "val": 1.27},
                            ]
                        }
                    },
                    "WeightedAverageNumberOfDilutedSharesOutstanding": {
                        "units": {
                            "shares": [
                                {"start": "2023-01-30", "end": "2023-07-30", "filed": "2023-08-28", "form": "10-Q", "val": 2_494_000_000},
                                {"start": "2023-01-30", "end": "2023-07-30", "filed": "2024-08-28", "form": "10-Q", "val": 24_940_000_000},
                                {"start": "2023-01-30", "end": "2024-01-28", "filed": "2024-02-21", "form": "10-K", "val": 2_494_000_000},
                                {"start": "2024-01-29", "end": "2024-04-28", "filed": "2024-05-29", "form": "10-Q", "val": 2_489_000_000},
                                {"start": "2024-01-29", "end": "2024-07-28", "filed": "2024-08-28", "form": "10-Q", "val": 24_848_000_000},
                            ]
                        }
                    },
                }
            },
        }
        submissions = {
            "name": "NVDA SIM CORP",
            "filings": {
                "recent": {
                    "form": ["10-Q", "10-Q", "10-K"],
                    "filingDate": ["2024-08-28", "2024-05-29", "2024-02-21"],
                    "reportDate": ["2024-07-28", "2024-04-28", "2024-01-28"],
                    "accessionNumber": ["0001-24-0003", "0001-24-0002", "0001-24-0001"],
                    "items": ["", "", ""],
                    "primaryDocDescription": ["10-Q", "10-Q", "10-K"],
                }
            },
        }
        tickers_json = {"0": {"cik_str": 1045810, "ticker": "NVDASIM", "title": "NVDA SIM CORP"}}

        def _fake_sec_get(url: str, timeout: int = 25):
            if "company_tickers.json" in url:
                return tickers_json
            if "companyfacts" in url:
                return facts
            if "submissions" in url:
                return submissions
            raise AssertionError(f"Unexpected URL: {url}")

        splits_series = pd.Series(
            [4.0, 10.0],
            index=pd.DatetimeIndex(
                ["2021-07-20", "2024-06-10"], tz="America/New_York"
            ),
        )
        splits_with_future_canary = pd.Series(
            [4.0, 10.0, 5.0],
            index=pd.DatetimeIndex(
                ["2021-07-20", "2024-06-10", "2025-01-01"], tz="America/New_York"
            ),
        )

        split_fetch_calls = 0

        def _make_yf_factory(series: pd.Series):
            def _fake_yf(symbol: str):
                nonlocal split_fetch_calls
                split_fetch_calls += 1
                m = MagicMock()
                m.splits = series
                return m
            return _fake_yf

        sector = {"name": "AI", "tickers": ["NVDASIM"], "keywords": ["NVDASIM"]}

        with (
            patch.object(pit_fundamentals, "_sec_fetch_json", side_effect=_fake_sec_get),
            patch("yfinance.Ticker", side_effect=_make_yf_factory(splits_series)),
        ):
            # 1) Standalone pre-split (spot_price=None, price_split_factor=1.0): ZERO lookahead -> $17.09!
            standalone_pre = pit_fundamentals.get_pit_fundamentals(
                "NVDASIM", "2024-06-01", use_disk_cache=True, cache_dir=tmp_path
            )
            assert standalone_pre["ttm_eps"] == pytest.approx(17.09, abs=1e-4)
            assert standalone_pre["ttm_eps_unadjusted"] == pytest.approx(17.09, abs=1e-4)
            assert standalone_pre["split_factor_to_spot"] == 1.0
            assert standalone_pre["pit_pe_ratio"] is None

            # 2) Pre-split cutoff (2024-06-07) via fetch_point_in_time with Yahoo split-adjusted spot $120.35
            with (
                patch("evals.point_in_time.get_stock_snapshot", return_value={"ticker": "NVDASIM", "price": 120.35, "currency": "USD", "error": None}),
                patch("evals.point_in_time.compute_technicals", return_value={"ticker": "NVDASIM", "rsi_14": 70.0, "error": None}),
                patch("evals.point_in_time.news_as_of", return_value=[]),
            ):
                snap_pre = fetch_point_in_time(["NVDASIM"], sector, "2024-06-07", include_fundamentals=True)
            f_pre = snap_pre["fundamentals"][0]
            p_pre = snap_pre["prices"][0]
            assert f_pre["ttm_eps_unadjusted"] == pytest.approx(17.09, abs=1e-4)
            assert f_pre["split_factor_to_spot"] == pytest.approx(10.0, abs=1e-6)
            assert f_pre["ttm_eps"] == pytest.approx(1.709, abs=1e-4)
            assert f_pre["pit_pe_ratio"] == pytest.approx(70.42, abs=0.02)
            assert p_pre["eps_ttm"] == pytest.approx(1.709, abs=1e-4)
            assert p_pre["pe_ratio"] == pytest.approx(70.42, abs=0.02)

            # 3) Exact ex-split date (2024-06-10) & post-split-before-10Q (2024-07-12):
            #    Strictly-PIT (eps_filed, cutoff] split applied natively even with spot_price=None!
            standalone_ex = pit_fundamentals.get_pit_fundamentals("NVDASIM", "2024-06-10")
            assert standalone_ex["ttm_eps"] == pytest.approx(1.709, abs=1e-4)
            assert standalone_ex["split_factor_to_spot"] == pytest.approx(10.0, abs=1e-6)

            standalone_post_pre10q = pit_fundamentals.get_pit_fundamentals("NVDASIM", "2024-07-12")
            assert standalone_post_pre10q["ttm_eps"] == pytest.approx(1.709, abs=1e-4)
            assert standalone_post_pre10q["ttm_eps_unadjusted"] == pytest.approx(17.09, abs=1e-4)
            assert standalone_post_pre10q["split_factor_to_spot"] == pytest.approx(10.0, abs=1e-6)

            with (
                patch("evals.point_in_time.get_stock_snapshot", return_value={"ticker": "NVDASIM", "price": 128.68, "currency": "USD", "error": None}),
                patch("evals.point_in_time.compute_technicals", return_value={"ticker": "NVDASIM", "rsi_14": 62.0, "error": None}),
                patch("evals.point_in_time.news_as_of", return_value=[]),
            ):
                snap_post_pre10q = fetch_point_in_time(["NVDASIM"], sector, "2024-07-12", include_fundamentals=True)
            f_jul = snap_post_pre10q["fundamentals"][0]
            assert f_jul["ttm_eps"] == pytest.approx(1.709, abs=1e-4)
            assert f_jul["split_factor_to_spot"] == pytest.approx(10.0, abs=1e-6)
            assert f_jul["pit_pe_ratio"] == pytest.approx(75.30, abs=0.02)

            # 4) Post-10Q cutoff (2024-09-20, Q2 10-Q filed 2024-08-28 > 2024-06-10 split):
            #    ZERO double-adjustment (S=1.0)!
            with (
                patch("evals.point_in_time.get_stock_snapshot", return_value={"ticker": "NVDASIM", "price": 115.50, "currency": "USD", "error": None}),
                patch("evals.point_in_time.compute_technicals", return_value={"ticker": "NVDASIM", "rsi_14": 54.0, "error": None}),
                patch("evals.point_in_time.news_as_of", return_value=[]),
            ):
                snap_post10q = fetch_point_in_time(["NVDASIM"], sector, "2024-09-20", include_fundamentals=True)
            f_sep = snap_post10q["fundamentals"][0]
            assert f_sep["split_factor_to_spot"] == 1.0
            assert f_sep["ttm_eps"] == pytest.approx(2.133, abs=0.002)
            assert f_sep["ttm_eps_unadjusted"] == pytest.approx(2.133, abs=0.002)
            assert f_sep["pit_pe_ratio"] == pytest.approx(54.15, abs=0.1)

            # Splits were fetched ONCE in memory across all 6 calls above
            assert split_fetch_calls == 1

            # Disk cache check: clearing memory cache reuses splits_{tk}.json with 0 new yf calls
            pit_fundamentals.clear_pit_fundamentals_cache()
            assert (
                pit_fundamentals._get_split_factor_after_filing(
                    "NVDASIM", "2024-05-29", use_disk_cache=True, cache_dir=tmp_path
                )
                == 10.0
            )
            assert split_fetch_calls == 1

        # Zero-lookahead canary: adding a future 5:1 split on 2025-01-01 must produce
        # BIT-FOR-BIT identical standalone output on BOTH 2024-06-01 and 2024-07-12!
        pit_fundamentals.clear_pit_fundamentals_cache()
        with (
            patch.object(pit_fundamentals, "_sec_fetch_json", side_effect=_fake_sec_get),
            patch("yfinance.Ticker", side_effect=_make_yf_factory(splits_with_future_canary)),
        ):
            canary_pre = pit_fundamentals.get_pit_fundamentals("NVDASIM", "2024-06-01")
            canary_jul = pit_fundamentals.get_pit_fundamentals("NVDASIM", "2024-07-12")
        assert canary_pre == standalone_pre
        assert canary_jul == standalone_post_pre10q

    def test_split_helpers_double_split_hkex_guard_offline_safety_and_validation(self):
        """Double splits across (eps_filed, cutoff] and (cutoff, +inf), .HK guard, offline fallback, and invalid factor guard."""
        # 1) Double split: 4:1 on 2021-07-20 (in (eps_filed, cutoff]) + 10:1 on 2024-06-10 (> cutoff)
        facts_2021 = {
            "entityName": "DBL SPLIT CO",
            "facts": {
                "us-gaap": {
                    "Revenues": {
                        "units": {
                            "USD": [
                                {"start": "2020-01-27", "end": "2021-01-31", "filed": "2021-02-26", "form": "10-K", "val": 16_675_000_000},
                            ]
                        }
                    },
                    "EarningsPerShareDiluted": {
                        "units": {
                            "USD/shares": [
                                {"start": "2020-01-27", "end": "2021-01-31", "filed": "2021-02-26", "form": "10-K", "val": 6.90},
                            ]
                        }
                    },
                }
            },
        }
        schedule = [("2021-07-20", 4.0), ("2024-06-10", 10.0)]
        # Standalone on 2021-08-01 (price_split_factor=1.0): applies ONLY 4:1 split, ignores future 2024 10:1!
        res_sa = pit_fundamentals.extract_pit_fundamentals_from_facts(
            "DBLS", "2021-08-01", facts_2021, splits=schedule
        )
        assert res_sa["ttm_eps_unadjusted"] == pytest.approx(6.90, abs=1e-4)
        assert res_sa["split_factor_to_spot"] == pytest.approx(4.0, abs=1e-6)
        assert res_sa["ttm_eps"] == pytest.approx(1.725, abs=1e-4)

        # Yahoo split-adjusted spot on 2021-08-01 (price_split_factor=10.0): total factor = 4 * 10 = 40!
        res_spot = pit_fundamentals.extract_pit_fundamentals_from_facts(
            "DBLS", "2021-08-01", facts_2021, splits=schedule, spot_price=19.50, price_split_factor=10.0
        )
        assert res_spot["split_factor_to_spot"] == pytest.approx(40.0, abs=1e-6)
        assert res_spot["ttm_eps"] == pytest.approx(0.1725, abs=1e-4)
        assert res_spot["pit_pe_ratio"] == pytest.approx(19.50 / 0.1725, abs=0.05)

        # 2) HKEX (.HK) guard: NEVER touches yfinance.Ticker.splits and ALWAYS returns 1.0
        with patch("yfinance.Ticker", side_effect=AssertionError("HKEX must never fetch splits")):
            assert pit_fundamentals._get_split_factor_after_filing("1211.HK", "2024-03-30") == 1.0
            assert pit_fundamentals.get_post_cutoff_price_split_factor("1211.HK", "2025-06-06") == 1.0

        # 3) Offline / exception / MagicMock safety: returns 1.0 cleanly and never poisons cache
        pit_fundamentals.clear_pit_fundamentals_cache()
        with patch("yfinance.Ticker", side_effect=ConnectionError("offline")):
            assert pit_fundamentals._get_split_factor_after_filing("OFFL", "2024-05-29") == 1.0
            assert pit_fundamentals.get_post_cutoff_price_split_factor("OFFL", "2024-06-07") == 1.0
        assert "OFFL" not in pit_fundamentals._SPLITS_CACHE

        with patch("yfinance.Ticker", return_value=MagicMock()):
            assert pit_fundamentals._get_split_factor_after_filing("MOCK", "2024-05-29") == 1.0
        assert "MOCK" not in pit_fundamentals._SPLITS_CACHE

        # 4) Invalid price_split_factor raises ValueError loudly
        for bad_factor in (0, -2.0, float("nan"), float("inf")):
            with pytest.raises(ValueError, match="price_split_factor"):
                pit_fundamentals.extract_pit_fundamentals_from_facts(
                    "DBLS", "2021-08-01", facts_2021, price_split_factor=bad_factor
                )
            with pytest.raises(ValueError, match="price_split_factor"):
                pit_fundamentals.get_pit_fundamentals(
                    "DBLS", "2021-08-01", price_split_factor=bad_factor
                )


# ═══════════════════════════════════════════════════════════════════
# 3. HKEX (.HK) 60-Day Statutory Lag Guard & No stock.info Tripwire
# ═══════════════════════════════════════════════════════════════════


class TestPitFundamentalsHkexLagGuard:
    def setup_method(self):
        pit_fundamentals.clear_pit_fundamentals_cache()

    def teardown_method(self):
        pit_fundamentals.clear_pit_fundamentals_cache()

    def test_hkex_enforces_60d_lag_and_never_touches_stock_info(self):
        """Unlagged (<60d), future, and undated HKEX columns are blocked; stock.info triggers tripwire."""
        cutoff = "2025-06-06"
        # 2024-12-31 + 60d = 2025-03-01 <= 2025-06-06 (ELIGIBLE)
        # 2023-12-31 + 60d = 2024-02-29 <= 2025-06-06 (ELIGIBLE)
        # 2025-04-08 + 60d = 2025-06-07 > 2025-06-06  (BLOCKED by 1 day!)
        # 2025-12-31 (FUTURE -> BLOCKED!)
        # "undated" (MALFORMED -> BLOCKED!)
        ais = pd.DataFrame(
            {
                pd.Timestamp("2025-12-31"): [999e9, 900e9, 800e9, 700e9, 99.0],
                pd.Timestamp("2025-04-08"): [888e9, 700e9, 600e9, 500e9, 88.0],
                "undated_col": [777e9, 600e9, 500e9, 400e9, 77.0],
                pd.Timestamp("2024-12-31"): [660e9, 330e9, 198e9, 165e9, 20.0],
                pd.Timestamp("2023-12-31"): [600e9, 290e9, 170e9, 140e9, 17.0],
            },
            index=["Total Revenue", "Gross Profit", "Operating Income", "Net Income", "Diluted EPS"],
        )
        abs_df = pd.DataFrame(
            {
                pd.Timestamp("2025-05-01"): [999e9, 1e9],  # <60d -> BLOCKED
                pd.Timestamp("2024-12-31"): [132e9, 358e9],
            },
            index=["Cash And Cash Equivalents", "Total Debt"],
        )
        acf = pd.DataFrame(
            {
                pd.Timestamp("2025-05-01"): [999e9],  # <60d -> BLOCKED
                pd.Timestamp("2024-12-31"): [162e9],
            },
            index=["Free Cash Flow"],
        )

        class _TripwireTicker:
            @property
            def info(self):
                raise AssertionError("stock.info MUST NEVER BE ACCESSED IN PIT MODE")

            quarterly_income_stmt = pd.DataFrame()
            income_stmt = ais
            quarterly_balance_sheet = pd.DataFrame()
            balance_sheet = abs_df
            quarterly_cashflow = pd.DataFrame()
            cashflow = acf

        with patch("yfinance.Ticker", return_value=_TripwireTicker()):
            res = pit_fundamentals.get_pit_fundamentals("0700.HK", cutoff, spot_price=500.0)

        assert res["availability"] == "ok"
        assert res["ttm_method"] == "hkex_annual_lagged"
        assert res["latest_period_end"] == "2024-12-31"
        assert res["latest_filing_date"] == "2025-03-31"  # 2024-12-31 + 90d (Rule 13.49(1))
        assert res["ttm_revenue"] == 660e9
        assert res["yoy_revenue_growth_pct"] == 10.0  # (660-600)/600
        assert res["gross_margin_pct"] == 50.0
        assert res["operating_margin_pct"] == 30.0
        assert res["net_margin_pct"] == 25.0
        assert res["free_cash_flow_ttm"] == 162e9
        assert res["cash_and_equivalents"] == 132e9
        assert res["total_debt"] == 358e9
        # FX-safe: pit_pe_ratio remains None for HKEX in PIT mode
        assert res["pit_pe_ratio"] is None

    def test_hkex_fails_closed_when_all_statements_unlagged_or_undated(self):
        """If only <60d or undated statements exist, return unavailable_hkex_pit cleanly."""
        cutoff = "2025-06-06"
        unlagged = pd.DataFrame(
            {
                pd.Timestamp("2025-04-15"): [200e9, 100e9],  # +60d = 2025-06-14 > 2025-06-06
                "bad_header": [150e9, 75e9],
            },
            index=["Total Revenue", "Gross Profit"],
        )

        class _UnlaggedTicker:
            @property
            def info(self):
                raise AssertionError("stock.info FORBIDDEN")

            quarterly_income_stmt = unlagged
            income_stmt = unlagged
            quarterly_balance_sheet = unlagged
            balance_sheet = unlagged
            quarterly_cashflow = unlagged
            cashflow = unlagged

        with patch("yfinance.Ticker", return_value=_UnlaggedTicker()):
            res = pit_fundamentals.get_pit_fundamentals("0700.HK", cutoff)

        assert res["availability"] == "unavailable_hkex_pit"
        assert res["ttm_revenue"] is None
        assert res["gross_margin_pct"] is None
        assert res["latest_filing_date"] is None

    def test_hkex_annual_90d_lag_blocks_fy2025_on_2026_03_06_and_allows_on_2026_04_03(self):
        """HKEX Rule 13.49(1) 90d annual lag blocks unannounced FY2025 on 2026-03-06
        (including FYE 2025-12-31 columns in quarterly_balance_sheet!) and unlocks on 2026-04-03."""
        ais = pd.DataFrame(
            {
                pd.Timestamp("2025-12-31"): [350e9, 120e9, -28.6e9, -20e9, -3.2],  # unannounced loss shock
                pd.Timestamp("2024-12-31"): [337e9, 130e9, 36.8e9, 35.8e9, 5.6],
                pd.Timestamp("2023-12-31"): [276e9, 97e9, 13.4e9, 13.8e9, 2.2],
            },
            index=["Total Revenue", "Gross Profit", "Operating Income", "Net Income", "Diluted EPS"],
        )
        # Reproduces real yfinance 3690.HK/1299.HK qbs containing 2025-12-31 alongside 2025-06-30!
        qbs = pd.DataFrame(
            {
                pd.Timestamp("2026-06-30"): [999e9, 1e9],      # future -> blocked on both dates
                pd.Timestamp("2025-12-31"): [50e9, 90e9],      # FYE -> needs 90d lag (blocked 2026-03-06!)
                pd.Timestamp("2025-06-30"): [110e9, 42e9],     # H1 interim -> 60d lag (eligible 2026-03-06!)
            },
            index=["Cash And Cash Equivalents", "Total Debt"],
        )
        abs_df = pd.DataFrame(
            {
                pd.Timestamp("2025-12-31"): [50e9, 90e9],
                pd.Timestamp("2024-12-31"): [105e9, 45e9],
            },
            index=["Cash And Cash Equivalents", "Total Debt"],
        )
        acf = pd.DataFrame(
            {
                pd.Timestamp("2025-12-31"): [-15e9],
                pd.Timestamp("2024-12-31"): [48e9],
            },
            index=["Free Cash Flow"],
        )

        class _MeituanLikeTicker:
            @property
            def info(self):
                raise AssertionError("stock.info FORBIDDEN")

            quarterly_income_stmt = pd.DataFrame()
            income_stmt = ais
            quarterly_balance_sheet = qbs
            balance_sheet = abs_df
            quarterly_cashflow = pd.DataFrame()
            cashflow = acf

        with patch("yfinance.Ticker", return_value=_MeituanLikeTicker()):
            mar06 = pit_fundamentals.get_pit_fundamentals("3690.HK", "2026-03-06")
            apr03 = pit_fundamentals.get_pit_fundamentals("3690.HK", "2026-04-03")

        # 2026-03-06: FY2025 (2025-12-31 + 90d = 2026-03-31 > 2026-03-06) MUST be 100% blocked!
        assert mar06["availability"] == "ok"
        assert mar06["latest_period_end"] == "2024-12-31"
        assert mar06["latest_filing_date"] == "2025-03-31"
        assert mar06["ttm_revenue"] == 337e9
        assert mar06["operating_margin_pct"] > 0  # FY2024 profit, NOT FY2025 -8.18% shock!
        assert mar06["free_cash_flow_ttm"] == 48e9
        # Balance sheet picks H1 2025-06-30 (+60d = 2025-08-29 <= 2026-03-06), NEVER 2025-12-31 (50B/90B)!
        assert mar06["cash_and_equivalents"] == 110e9
        assert mar06["total_debt"] == 42e9

        # 2026-04-03: 2025-12-31 + 90d = 2026-03-31 <= 2026-04-03 -> FY2025 cleanly eligible!
        assert apr03["availability"] == "ok"
        assert apr03["latest_period_end"] == "2025-12-31"
        assert apr03["latest_filing_date"] == "2026-03-31"
        assert apr03["ttm_revenue"] == 350e9
        assert apr03["operating_margin_pct"] < 0
        assert apr03["free_cash_flow_ttm"] == -15e9
        assert apr03["cash_and_equivalents"] == 50e9
        assert apr03["total_debt"] == 90e9

    def test_hkex_price_backfill_omits_mismatched_currency_revenue_and_eps(self):
        """_merge_pit_fundamentals_into_prices must not mix HKEX_REPORTED (CNY/USD) amounts onto HKD price rows."""
        sector = {"name": "HK Tech", "tickers": ["0700.HK"], "keywords": ["0700.HK"]}
        hk_fund = {
            "ticker": "0700.HK",
            "company": "0700.HK",
            "as_of_date": "2026-04-03",
            "point_in_time": True,
            "source": pit_fundamentals.HKEX_PIT_SOURCE,
            "availability": "ok",
            "currency": "HKEX_REPORTED",
            "ttm_revenue": 751_766_000_000.0,  # CNY
            "gross_margin_pct": 56.21,
            "operating_margin_pct": 33.09,
            "net_margin_pct": 29.91,
            "ttm_eps": 24.15,  # CNY
            "pit_pe_ratio": None,
            "latest_filing_date": "2026-03-31",
            "latest_period_end": "2025-12-31",
        }
        with (
            patch("evals.point_in_time.get_stock_snapshot", return_value={"ticker": "0700.HK", "price": 510.0, "currency": "USD", "revenue_ttm": None, "eps_ttm": None, "error": None}),
            patch("evals.point_in_time.compute_technicals", return_value={"ticker": "0700.HK", "rsi_14": 50.0, "error": None}),
            patch("evals.point_in_time.news_as_of", return_value=[]),
            patch("data_sources.pit_fundamentals.get_pit_fundamentals", return_value=hk_fund),
        ):
            res = fetch_point_in_time(["0700.HK"], sector, "2026-04-03", include_fundamentals=True)

        p0 = res["prices"][0]
        assert p0["revenue_ttm"] is None  # CNY NOT stamped onto HKD price row!
        assert p0["eps_ttm"] is None      # CNY NOT stamped onto HKD price row!
        # Dimensionless margins ARE safely backfilled
        assert p0["gross_margin"] == pytest.approx(0.5621, abs=1e-4)
        assert p0["operating_margin"] == pytest.approx(0.3309, abs=1e-4)
        assert p0["profit_margin"] == pytest.approx(0.2991, abs=1e-4)


# ═══════════════════════════════════════════════════════════════════
# 4. evals/point_in_time Wiring, Blinding Safety & Multi-Horizon
# ═══════════════════════════════════════════════════════════════════


class TestPointInTimeWiringAndMultiHorizon:
    def test_fetch_point_in_time_default_backward_compatible_and_opt_in_enrichment(self):
        """Default call returns exact 6 keys without invoking enrichers; opt-in wires all 3 cleanly."""
        sector = {"name": "AI & Semiconductors", "tickers": ["NVDA"], "keywords": ["NVDA"]}

        # 1) Default call (all flags False): exact 6 keys, enrichers NEVER called
        with (
            patch("evals.point_in_time.get_stock_snapshot", return_value={"ticker": "NVDA", "price": 140.0, "error": None}),
            patch("evals.point_in_time.compute_technicals", return_value={"ticker": "NVDA", "rsi_14": 55.0, "error": None}),
            patch("evals.point_in_time.news_as_of", return_value=[]),
            patch("data_sources.pit_macro.get_pit_macro", side_effect=AssertionError("Should not run")),
            patch("data_sources.pit_fundamentals.get_pit_fundamentals", side_effect=AssertionError("Should not run")),
            patch("data_sources.pit_fundamentals.get_pit_filings", side_effect=AssertionError("Should not run")),
        ):
            base = fetch_point_in_time(["NVDA"], sector, "2025-06-06")

        assert set(base.keys()) == {"news", "prices", "technicals", "filings", "macro", "context"}
        assert base["macro"] == {}
        assert base["filings"] == []

        # 2) Opt-in enriched call
        fake_macro = {
            "VIXCLS": {"value": 17.5, "spot": 17.5, "regime": "elevated", "date": "2025-06-06"},
            "_meta": {"api_status": "ok", "indicators_fetched": 1, "as_of_date": "2025-06-06"},
        }
        fake_fund = {
            "ticker": "NVDA",
            "company": "NVIDIA CORP",
            "as_of_date": "2025-06-06",
            "point_in_time": True,
            "source": "SEC EDGAR XBRL PIT",
            "availability": "ok",
            "currency": "USD",
            "ttm_revenue": 148_500_000_000.0,
            "yoy_revenue_growth_pct": 86.2,
            "gross_margin_pct": 70.1,
            "operating_margin_pct": 58.4,
            "net_margin_pct": 51.7,
            "fcf_margin_pct": 48.0,
            "ttm_eps": 3.10,
            "pit_pe_ratio": 45.16,
            "free_cash_flow_ttm": 71_300_000_000.0,
            "cash_and_equivalents": 15_200_000_000.0,
            "total_debt": 8_500_000_000.0,
            "latest_filing_form": "10-Q",
            "latest_filing_date": "2025-05-28",
            "latest_period_end": "2025-04-27",
            "days_since_filing": 9,
            "ttm_method": "ytd_rollforward",
        }
        fake_filings = [
            {
                "ticker": "NVDA",
                "company": "NVIDIA CORP",
                "form": "10-Q",
                "type": "10-Q",
                "filing_date": "2025-05-28",
                "date": "2025-05-28",
                "report_date": "2025-04-27",
                "items": [],
                "item_descriptions": [],
                "description": "10-Q periodic report",
                "days_since_filing": 9,
                "accession_number": "0001045810-25-000116",
                "source": "SEC EDGAR PIT",
                "point_in_time": True,
                "as_of_date": "2025-06-06",
            }
        ]

        with (
            patch("evals.point_in_time.get_stock_snapshot", return_value={"ticker": "NVDA", "price": 140.0, "error": None}),
            patch("evals.point_in_time.compute_technicals", return_value={"ticker": "NVDA", "rsi_14": 55.0, "error": None}),
            patch("evals.point_in_time.news_as_of", return_value=[]),
            patch("data_sources.pit_macro.get_pit_macro", return_value=fake_macro),
            patch("data_sources.pit_fundamentals.get_post_cutoff_price_split_factor", return_value=1.0),
            patch("data_sources.pit_fundamentals.get_pit_fundamentals", return_value=fake_fund),
            patch("data_sources.pit_fundamentals.get_pit_filings", return_value=fake_filings),
        ):
            enriched = fetch_point_in_time(
                ["NVDA"],
                sector,
                "2025-06-06",
                include_macro=True,
                include_fundamentals=True,
                include_filings=True,
            )

        assert set(enriched.keys()) == {
            "news", "prices", "technicals", "filings", "macro", "context", "fundamentals"
        }
        assert isinstance(enriched["fundamentals"], list) and len(enriched["fundamentals"]) == 1
        assert enriched["macro"]["VIXCLS"]["spot"] == 17.5
        assert len(enriched["filings"]) == 1
        # Verify price-row backfill uses decimal margins matching yahoo_finance / prompts.py
        p0 = enriched["prices"][0]
        assert p0["pe_ratio"] == 45.16
        assert p0["revenue_ttm"] == 148_500_000_000.0
        assert p0["eps_ttm"] == 3.10
        assert p0["gross_margin"] == pytest.approx(0.701, abs=1e-4)
        assert p0["operating_margin"] == pytest.approx(0.584, abs=1e-4)
        assert p0["profit_margin"] == pytest.approx(0.517, abs=1e-4)

        # Blinding safety: anonymize_pit_snapshot scrubs ticker/company in fundamentals & filings
        from evals.run_backtest import anonymize_pit_snapshot

        blinded = anonymize_pit_snapshot(enriched, "NVDA", "NVIDIA", "2025-06-06")
        blinded_dump = json.dumps(blinded)
        assert "NVDA" not in blinded_dump
        assert "NVIDIA" not in blinded_dump
        assert blinded["fundamentals"][0]["ticker"] == "ASSET_01"
        assert blinded["filings"][0]["ticker"] == "ASSET_01"

    def test_forward_return_multi_horizon_single_fetch_and_partial_completion(self):
        """Computes 5d + 20d in one Yahoo fetch per symbol and returns None for unfinished 20d."""
        cutoff = "2025-06-06"
        pre_dates = pd.bdate_range(end=cutoff, periods=25)
        post_dates = pd.bdate_range(start="2025-06-09", periods=22)  # enough for 20d next_open (21+)
        all_dates = pre_dates.append(post_dates)

        opens = np.full(len(all_dates), 100.0)
        closes = np.linspace(92.0, 100.0, len(all_dates))
        closes[24] = 999.0  # T_close must be ignored in next_open
        opens[25] = 100.0   # T+1 Open (2025-06-09)
        opens[30] = 110.0   # T+1+5 Open -> +10.0%
        opens[45] = 125.0   # T+1+20 Open -> +25.0%

        stock_df = pd.DataFrame(
            {"Open": opens, "Close": closes, "High": opens + 2, "Low": opens - 2},
            index=all_dates,
        )

        spy_opens = np.full(len(all_dates), 500.0)
        spy_opens[25] = 500.0
        spy_opens[30] = 510.0  # +2.0%
        spy_opens[45] = 525.0  # +5.0%
        spy_df = pd.DataFrame(
            {"Open": spy_opens, "Close": spy_opens, "High": spy_opens + 1, "Low": spy_opens - 1},
            index=all_dates,
        )

        fetch_counts: dict[str, int] = {}

        def _fake_ticker(symbol: str):
            fetch_counts[symbol] = fetch_counts.get(symbol, 0) + 1
            m = MagicMock()
            m.history.return_value = spy_df.copy() if symbol == "SPY" else stock_df.copy()
            return m

        with patch("yfinance.Ticker", side_effect=_fake_ticker):
            mh = forward_return_multi_horizon("NVDA", cutoff, horizons=(5, 20), execution="next_open")

        # Single clean Yahoo fetch per symbol!
        assert fetch_counts == {"NVDA": 1, "SPY": 1}
        assert mh[5] is not None and mh[20] is not None
        assert mh[5]["change_pct"] == 10.0
        assert mh[5]["benchmark_return_pct"] == 2.0
        assert mh[5]["excess_return_pct"] == 8.0
        assert mh[5]["horizon_days"] == 5
        assert mh[20]["change_pct"] == 25.0
        assert mh[20]["benchmark_return_pct"] == 5.0
        assert mh[20]["excess_return_pct"] == 20.0
        assert mh[20]["horizon_days"] == 20
        assert mh[5]["entry_date"] == mh[20]["entry_date"] == "2025-06-09"

        # Exact parity with legacy forward_return()
        with patch("yfinance.Ticker", side_effect=_fake_ticker):
            single_5 = forward_return("NVDA", cutoff, trading_days=5, execution="next_open")
            single_20 = forward_return("NVDA", cutoff, trading_days=20, execution="next_open")
        assert mh[5] == single_5
        assert mh[20] == single_20

        # Partial completion: 10 post-cutoff sessions -> 5d complete, 20d MUST be None
        partial_stock = stock_df.iloc[:35].copy()
        partial_spy = spy_df.iloc[:35].copy()

        def _fake_ticker_partial(symbol: str):
            m = MagicMock()
            m.history.return_value = partial_spy.copy() if symbol == "SPY" else partial_stock.copy()
            return m

        with patch("yfinance.Ticker", side_effect=_fake_ticker_partial):
            mh_partial = forward_return_multi_horizon("NVDA", cutoff, horizons=(5, 20), execution="next_open")

        assert mh_partial[5] is not None
        assert mh_partial[5]["change_pct"] == 10.0
        assert mh_partial[20] is None

    def test_forward_return_multi_horizon_hkex_fallback_and_validation(self):
        """HKEX falls back from empty 2800.HK to ^HSI cleanly across 5d & 20d."""
        cutoff = "2025-06-06"
        pre_dates = pd.bdate_range(end=cutoff, periods=25)
        post_dates = pd.bdate_range(start="2025-06-09", periods=22)
        all_dates = pre_dates.append(post_dates)

        hk_opens = np.full(len(all_dates), 400.0)
        hk_opens[25] = 400.0
        hk_opens[30] = 420.0  # +5.0%
        hk_opens[45] = 460.0  # +15.0%
        hk_df = pd.DataFrame(
            {"Open": hk_opens, "Close": hk_opens, "High": hk_opens + 1, "Low": hk_opens - 1},
            index=all_dates,
        )

        hsi_opens = np.full(len(all_dates), 20000.0)
        hsi_opens[25] = 20000.0
        hsi_opens[30] = 20200.0  # +1.0%
        hsi_opens[45] = 21000.0  # +5.0%
        hsi_df = pd.DataFrame(
            {"Open": hsi_opens, "Close": hsi_opens, "High": hsi_opens + 50, "Low": hsi_opens - 50},
            index=all_dates,
        )

        def _fake_hk(symbol: str):
            m = MagicMock()
            if symbol == "0700.HK":
                m.history.return_value = hk_df.copy()
            elif symbol == "2800.HK":
                m.history.return_value = pd.DataFrame()
            else:
                m.history.return_value = hsi_df.copy()
            return m

        with patch("yfinance.Ticker", side_effect=_fake_hk):
            res = forward_return_multi_horizon("0700.HK", cutoff, horizons=(5, 20), execution="next_open")

        assert res[5] is not None and res[20] is not None
        assert res[5]["benchmark_ticker"] == "^HSI"
        assert res[5]["excess_return_pct"] == 4.0
        assert res[20]["benchmark_ticker"] == "^HSI"
        assert res[20]["excess_return_pct"] == 10.0

        with pytest.raises(ValueError, match="Unsupported execution"):
            forward_return_multi_horizon("0700.HK", cutoff, execution="vwap")
        assert forward_return_multi_horizon("0700.HK", "bad-date", horizons=(5, 20)) == {5: None, 20: None}

    def test_sec_edge_cases_negative_eps_tsla_debt_and_all_future_facts(self):
        """Non-positive EPS yields None P/E; TSLA-style LongTermDebt+DebtCurrent sums cleanly; all-future facts fail closed."""
        # 1) Negative EPS + LongTermDebt + DebtCurrent (no LongTermDebtNoncurrent/LongTermDebtCurrent)
        facts_loss = {
            "entityName": "LOSS CO",
            "facts": {
                "us-gaap": {
                    "Revenues": {
                        "units": {
                            "USD": [
                                {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 10_000_000_000}
                            ]
                        }
                    },
                    "EarningsPerShareDiluted": {
                        "units": {
                            "USD/shares": [
                                {"start": "2024-01-01", "end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": -1.25}
                            ]
                        }
                    },
                    "LongTermDebt": {
                        "units": {
                            "USD": [{"end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 5_000_000_000}]
                        }
                    },
                    "DebtCurrent": {
                        "units": {
                            "USD": [{"end": "2024-12-31", "filed": "2025-02-20", "form": "10-K", "val": 2_200_000_000}]
                        }
                    },
                }
            },
        }
        res_loss = pit_fundamentals.extract_pit_fundamentals_from_facts(
            "LOSS", "2025-06-06", facts_loss, spot_price=50.0
        )
        assert res_loss["availability"] == "ok"
        assert res_loss["ttm_eps"] == -1.25
        assert res_loss["pit_pe_ratio"] is None
        assert res_loss["total_debt"] == 7_200_000_000.0

        # 2) All facts filed strictly after cutoff -> fails closed to unavailable_sec_pit
        future_only = {
            "entityName": "FUTURE CO",
            "facts": {
                "us-gaap": {
                    "Revenues": {
                        "units": {
                            "USD": [
                                {"start": "2025-01-01", "end": "2025-12-31", "filed": "2026-02-20", "form": "10-K", "val": 99_000_000_000}
                            ]
                        }
                    }
                }
            },
        }
        res_future = pit_fundamentals.extract_pit_fundamentals_from_facts("FUT", "2025-06-06", future_only)
        assert res_future["availability"] == "unavailable_sec_pit"
        assert res_future["ttm_revenue"] is None

    def test_fetch_point_in_time_defense_in_depth_and_prompt_rendering(self):
        """fetch_point_in_time raises RuntimeError if a downstream provider leaks future dates,
        and renders seamlessly via utils.prompts.build_analysis_prompt in normal & blinded modes."""
        from utils.prompts import build_analysis_prompt

        sector = {"name": "AI & Semiconductors", "description": "Chips", "tickers": ["NVDA"], "keywords": ["NVDA"]}

        # Defense-in-depth: future macro bar rejected
        with (
            patch("evals.point_in_time.get_stock_snapshot", return_value={"ticker": "NVDA", "price": 140.0, "error": None}),
            patch("evals.point_in_time.compute_technicals", return_value={"ticker": "NVDA", "rsi_14": 55.0, "error": None}),
            patch("evals.point_in_time.news_as_of", return_value=[]),
            patch(
                "data_sources.pit_macro.get_pit_macro",
                return_value={"_meta": {"max_bar_date": "2025-06-07"}},
            ),
        ):
            with pytest.raises(RuntimeError, match="lookahead violation"):
                fetch_point_in_time(["NVDA"], sector, "2025-06-06", include_macro=True)

        # Defense-in-depth: future filing rejected
        with (
            patch("evals.point_in_time.get_stock_snapshot", return_value={"ticker": "NVDA", "price": 140.0, "error": None}),
            patch("evals.point_in_time.compute_technicals", return_value={"ticker": "NVDA", "rsi_14": 55.0, "error": None}),
            patch("evals.point_in_time.news_as_of", return_value=[]),
            patch(
                "data_sources.pit_fundamentals.get_pit_filings",
                return_value=[{"ticker": "NVDA", "form": "10-Q", "filing_date": "2025-06-07"}],
            ),
        ):
            with pytest.raises(RuntimeError, match="lookahead violation"):
                fetch_point_in_time(["NVDA"], sector, "2025-06-06", include_filings=True)

        # End-to-end prompt rendering with utils.prompts.build_analysis_prompt
        sample_macro = {
            "VIXCLS": {"value": 16.77, "spot": 16.77, "change_5d": -1.2, "change_20d": -3.1, "regime": "elevated", "date": "2025-06-06"},
            "DGS10": {"value": 4.51, "spot": 4.51, "change_5d_bps": 4.0, "change_20d_bps": 13.7, "regime": "high", "date": "2025-06-06"},
            "DXY": {"value": 99.19, "spot": 99.19, "change_5d_pct": -0.4, "change_20d_pct": -1.15, "regime": "neutral", "date": "2025-06-06"},
            "SPY": {"value": 588.0, "spot": 588.0, "return_5d_pct": 1.2, "return_20d_pct": 4.1, "above_sma_50": True, "dist_sma_50_pct": 3.5, "realized_vol_20d_pct": 14.2, "date": "2025-06-06"},
            "SECTOR_ETF": {"value": 220.0, "spot": 220.0, "symbol": "SOXX", "sector_label": "Semiconductors", "benchmark": "SPY", "return_5d_pct": 5.6, "return_20d_pct": 11.4, "excess_5d_pct": 4.4, "excess_20d_pct": 7.3, "above_sma_50": True, "date": "2025-06-06"},
            "_regime": {"vix_spot": 16.77, "vix_regime": "elevated", "risk_regime": "risk_on"},
            "_meta": {"api_status": "ok", "as_of_date": "2025-06-06", "max_bar_date": "2025-06-06", "indicators_fetched": 5},
        }
        sample_fund = [{
            "ticker": "NVDA", "availability": "ok", "currency": "USD",
            "ttm_revenue": 148.5e9, "yoy_revenue_growth_pct": 86.2,
            "gross_margin_pct": 70.1, "operating_margin_pct": 58.0, "net_margin_pct": 51.7, "fcf_margin_pct": 48.5,
            "ttm_eps": 3.10, "pit_pe_ratio": 45.5,
            "free_cash_flow_ttm": 72.0e9, "cash_and_equivalents": 15.2e9, "total_debt": 8.46e9,
            "latest_filing_form": "10-Q", "latest_filing_date": "2025-05-28", "latest_period_end": "2025-04-27", "days_since_filing": 9,
        }]
        sample_filings = [{
            "ticker": "NVDA", "form": "10-Q", "type": "10-Q", "filing_date": "2025-05-28", "date": "2025-05-28",
            "report_date": "2025-04-27", "items": [], "item_descriptions": [], "description": "10-Q periodic report",
            "days_since_filing": 9, "point_in_time": True,
        }]
        prompt_normal = build_analysis_prompt(
            sector, [], [{"ticker": "NVDA", "price": 141.14, "change_1w_pct": 2.1, "change_1m_pct": 12.0}],
            sample_filings, [{"ticker": "NVDA", "current_price": 141.14, "rsi_14": 62.0}],
            macro=sample_macro, fundamentals=sample_fund, blinded=False,
        )
        assert "POINT-IN-TIME FUNDAMENTALS" in prompt_normal
        assert "SOXX" in prompt_normal
        assert "45.5x" in prompt_normal
        assert "2025-05-28" in prompt_normal

        prompt_blinded = build_analysis_prompt(
            {"name": "Blinded Equity", "description": "Blinded", "tickers": ["ASSET_01"]},
            [], [{"ticker": "ASSET_01", "price": 240.0, "change_1w_pct": 2.1, "change_1m_pct": 12.0}],
            [{**sample_filings[0], "ticker": "ASSET_01"}],
            [{"ticker": "ASSET_01", "current_price": 240.0, "rsi_14": 62.0}],
            macro=sample_macro, fundamentals=[{**sample_fund[0], "ticker": "ASSET_01"}], blinded=True,
        )
        assert "SOXX" not in prompt_blinded
        assert "NVDA" not in prompt_blinded
        assert "45.5x" in prompt_blinded
        assert "70.1%" in prompt_blinded


# ═══════════════════════════════════════════════════════════════════
# 5. Wave 4A — Strict PIT SEC Filing Excerpt Extractor & Snapshot Wiring
# ═══════════════════════════════════════════════════════════════════


class TestPitSecFilingExcerptsZeroLookahead:
    def setup_method(self):
        pit_fundamentals.clear_pit_fundamentals_cache()

    def teardown_method(self):
        pit_fundamentals.clear_pit_fundamentals_cache()

    def test_strict_filing_date_cutoff_never_fetches_future_or_expired_accession(self):
        """A filing 1 day after cutoff (or undated/expired) MUST NEVER be fetched or inspected."""
        cutoff = "2024-05-10"
        tickers_json = {"0": {"cik_str": 1018724, "ticker": "AMZN", "title": "AMAZON COM INC"}}
        submissions = {
            "name": "AMAZON COM INC",
            "filings": {
                "recent": {
                    "form": ["8-K", "10-Q", "8-K", "10-Q", "8-K", "10-K"],
                    "filingDate": [
                        "2024-05-11",   # +1 day AFTER cutoff -> MUST NEVER FETCH!
                        "2024-06-01",   # Future 10-Q -> MUST NEVER FETCH!
                        "",             # Undated -> MUST NEVER FETCH!
                        "2024-05-01",   # Eligible 10-Q
                        "2024-04-30",   # Eligible 8-K Item 2.02
                        "2023-10-15",   # Older than lookback_days=120 -> MUST NEVER FETCH!
                    ],
                    "accessionNumber": [
                        "0001018724-24-000999",  # forbidden +1d
                        "0001018724-24-000998",  # forbidden future
                        "0001018724-24-000997",  # forbidden undated
                        "0001018724-24-000083",  # valid 10-Q
                        "0001018724-24-000081",  # valid 8-K 2.02
                        "0001018724-23-000010",  # expired (>120d)
                    ],
                    "items": [["2.02", "9.01"], [], ["2.02"], [], ["2.02", "9.01"], []],
                    "primaryDocument": [
                        "future-8k.htm",
                        "future-10q.htm",
                        "undated-8k.htm",
                        "amzn-20240331.htm",
                        "amzn-20240430.htm",
                        "amzn-20230930.htm",
                    ],
                    "primaryDocDescription": ["8-K", "10-Q", "8-K", "10-Q", "8-K", "10-K"],
                }
            },
        }
        forbidden_tokens = ("000101872424000999", "000101872424000998", "000101872424000997", "000101872423000010")
        fetched_urls: list[str] = []

        def _fake_sec_json(url: str, timeout: int = 25):
            fetched_urls.append(url)
            if "company_tickers.json" in url:
                return tickers_json
            if "submissions/CIK0001018724.json" in url:
                return submissions
            raise AssertionError(f"Unexpected _sec_fetch_json URL: {url}")

        def _fake_archive_json(url: str, timeout: int = 12):
            for bad in forbidden_tokens:
                assert bad not in url, f"LOOKAHEAD VIOLATION: fetched forbidden accession URL {url}"
            fetched_urls.append(url)
            if "000101872424000081/index.json" in url:
                return {
                    "directory": {
                        "item": [
                            {"name": "amzn-20240430.htm", "size": "4500"},
                            {"name": "amzn-20240331xex991.htm", "size": "48000"},
                        ]
                    }
                }
            raise AssertionError(f"Unexpected archive index URL: {url}")

        def _fake_doc_fetch(url: str, *, max_bytes: int = 358400, timeout: int = 12):
            for bad in forbidden_tokens:
                assert bad not in url, f"LOOKAHEAD VIOLATION: fetched forbidden doc URL {url}"
            fetched_urls.append(url)
            if "amzn-20240331xex991.htm" in url:
                return (
                    "<html><body>"
                    "<p>Net sales increased 13% to $143.3 billion in the first quarter, compared with $127.4 billion in first quarter 2023.</p>"
                    "<p>AWS segment sales increased 17% year-over-year to $25.0 billion and operating income rose to $9.4 billion.</p>"
                    "</body></html>"
                )
            if "amzn-20240331.htm" in url:
                return (
                    "<html><body>"
                    "<p>Operating income increased to $15.3 billion in Q1 2024 driven by North America retail margin expansion and cloud demand.</p>"
                    "</body></html>"
                )
            raise AssertionError(f"Unexpected doc URL: {url}")

        with (
            patch.object(pit_fundamentals, "_sec_fetch_json", side_effect=_fake_sec_json),
            patch.object(pit_fundamentals, "_sec_fetch_archive_json", side_effect=_fake_archive_json),
            patch.object(pit_fundamentals, "_sec_fetch_filing_document", side_effect=_fake_doc_fetch),
        ):
            excerpts = pit_fundamentals.fetch_pit_sec_filing_excerpts(
                "AMZN", cutoff, max_filings=2, lookback_days=120, max_chars_per_filing=750
            )

        assert len(excerpts) == 2
        expected_keys = {"form", "filing_date", "accession", "items", "section", "excerpt"}
        for item in excerpts:
            assert set(item.keys()) == expected_keys
            assert item["filing_date"] <= cutoff
            assert len(item["excerpt"]) <= 750

        # Rank 1: 8-K Item 2.02 Exhibit 99.1; Rank 2: 10-Q
        assert excerpts[0]["form"] == "8-K"
        assert excerpts[0]["filing_date"] == "2024-04-30"
        assert excerpts[0]["accession"] == "0001018724-24-000081"
        assert "2.02" in excerpts[0]["items"]
        assert excerpts[0]["section"] == "Exhibit 99.1 Earnings Release"
        assert "$143.3 billion" in excerpts[0]["excerpt"]
        assert "AWS" in excerpts[0]["excerpt"]

        assert excerpts[1]["form"] == "10-Q"
        assert excerpts[1]["filing_date"] == "2024-05-01"
        assert excerpts[1]["accession"] == "0001018724-24-000083"
        assert excerpts[1]["items"] == []
        assert "Operating income increased to $15.3 billion" in excerpts[1]["excerpt"]

    def test_exhibit_99_1_preference_boilerplate_stripping_and_length_capping(self):
        """Prefers Exhibit 99.1 over cover sheet/slides, strips SEC boilerplate & XBRL, and caps cleanly."""
        tickers_json = {"0": {"cik_str": 19617, "ticker": "JPM", "title": "JPMORGAN CHASE & CO"}}
        submissions = {
            "name": "JPMORGAN CHASE & CO",
            "filings": {
                "recent": {
                    "form": ["8-K"],
                    "filingDate": ["2024-04-12"],
                    "accessionNumber": ["0000019617-24-000315"],
                    "items": [["2.02", "9.01"]],
                    "primaryDocument": ["jpm-20240412.htm"],
                    "primaryDocDescription": ["8-K"],
                }
            },
        }
        index_payload = {
            "directory": {
                "item": [
                    {"name": "jpm-20240412.htm", "size": "5200"},
                    {"name": "0000019617-24-000315-index.htm", "size": "6000"},
                    {"name": "0000019617-24-000315.txt", "size": "500000"},
                    {"name": "ex10-1_agreement.htm", "size": "32000"},
                    {"name": "jpm-ex99-2_slides.htm", "size": "45000"},
                    {"name": "jpm-ex99_1_earnings.htm", "size": "65000"},
                ]
            }
        }
        ex99_html = """
        <html>
        <head><title>Exhibit 99.1</title><style>.x{color:red}</style><script>var secret=1;</script></head>
        <body>
        <ix:header><xbrli:context id="c1">us-gaap:NetIncomeLoss hidden metadata</xbrli:context></ix:header>
        <p>UNITED STATES SECURITIES AND EXCHANGE COMMISSION Washington, D.C. 20549</p>
        <p>Commission File Number 1-5805. Check the appropriate box below if the Form 8-K filing is intended to simultaneously satisfy the filing obligation.</p>
        <p>Pursuant to the requirements of the Securities Exchange Act of 1934, the registrant has duly caused this report to be signed on its behalf.</p>
        <p>Forward-looking statements within the meaning of the Private Securities Litigation Reform Act are subject to risks and actual results may differ materially.</p>
        <p>JPMorgan Chase &amp; Co. reported first-quarter net income of &#36;13.4 billion, or &#36;4.44 per diluted share, with ROTCE of 21% and CET1 capital ratio of 15.0%.</p>
        <p>Net interest income rose 11% year-over-year to &#36;23.1 billion, while sequential NII declined 4% on deposit margin compression and lower deposit balances in CCB.</p>
        <p>Management maintained full-year NII guidance of approximately &#36;90 billion while flagging persistent inflation, higher interest rates, and geopolitical risks in its outlook.</p>
        <p>Investor Contact: Mikael Grubb Media Contact: Joseph Evangelisti</p>
        </body></html>
        """
        fetched_docs: list[str] = []

        def _fake_doc(url: str, *, max_bytes: int = 524288, timeout: int = 12):
            fetched_docs.append(url)
            assert "jpm-ex99_1_earnings.htm" in url, f"Should prefer Exhibit 99.1, got {url}"
            return ex99_html

        with (
            patch.object(
                pit_fundamentals,
                "_sec_fetch_json",
                side_effect=lambda u, timeout=25: tickers_json if "tickers" in u else submissions,
            ),
            patch.object(pit_fundamentals, "_sec_fetch_archive_json", return_value=index_payload),
            patch.object(pit_fundamentals, "_sec_fetch_filing_document", side_effect=_fake_doc),
        ):
            ex = pit_fundamentals.fetch_pit_sec_filing_excerpts(
                "JPM", "2024-05-10", max_filings=1, max_chars_per_filing=260
            )

        assert len(ex) == 1
        assert len(fetched_docs) == 1
        txt = ex[0]["excerpt"]
        assert len(txt) <= 260
        assert ex[0]["section"] == "Exhibit 99.1 Earnings Release"
        assert "UNITED STATES SECURITIES" not in txt
        assert "Commission File Number" not in txt
        assert "Check the appropriate box" not in txt
        assert "Pursuant to the requirements" not in txt
        assert "Private Securities Litigation" not in txt
        assert "Investor Contact" not in txt
        assert "var secret" not in txt
        assert "$13.4 billion" in txt
        assert "&amp;" not in txt
        # Ends cleanly on a sentence or ellipsis word boundary (never mid-word garbage)
        assert txt.endswith(".") or txt.endswith("...")

    def test_hk_and_index_tickers_return_empty_with_zero_sec_network_calls(self):
        """Non-US (.HK) and index (^HSI, ^VIX) tickers return [] without ANY SEC network call."""
        with (
            patch.object(pit_fundamentals, "_sec_fetch_json", side_effect=AssertionError("SEC call forbidden")),
            patch.object(pit_fundamentals, "_sec_fetch_archive_json", side_effect=AssertionError("SEC call forbidden")),
            patch.object(pit_fundamentals, "_sec_fetch_filing_document", side_effect=AssertionError("SEC call forbidden")),
            patch("requests.get", side_effect=AssertionError("HTTP call forbidden")),
        ):
            for sym in ("0700.HK", "0941.HK", "0005.HK", "9618.HK", "^HSI", "^VIX", "DX-Y.NYB", ""):
                assert pit_fundamentals.fetch_pit_sec_filing_excerpts(sym, "2024-05-10") == []

    def test_disk_cache_hit_avoids_second_network_fetch_keyed_by_cik_acc_doc(self, tmp_path: Path):
        """Disk cache keyed by (cik, accession, doc_name) makes repeated cutoffs zero-network."""
        tickers_json = {"0": {"cik_str": 1652044, "ticker": "GOOGL", "title": "ALPHABET INC."}}
        submissions = {
            "name": "ALPHABET INC.",
            "filings": {
                "recent": {
                    "form": ["8-K"],
                    "filingDate": ["2024-04-25"],
                    "accessionNumber": ["0001652044-24-000050"],
                    "items": [["2.02", "9.01"]],
                    "primaryDocument": ["goog-20240425.htm"],
                    "primaryDocDescription": ["8-K"],
                }
            },
        }
        index_payload = {
            "directory": {
                "item": [
                    {"name": "goog-20240425.htm", "size": "4000"},
                    {"name": "goog-ex991.htm", "size": "32000"},
                ]
            }
        }
        doc_html = (
            "<html><body><p>Consolidated revenues increased 15% year over year to $80.5 billion "
            "in Q1 2024, with Cloud revenue up 28% and operating margin expanding to 32%.</p></body></html>"
        )
        call_counts = {"json": 0, "index": 0, "doc": 0}

        def _fake_json(url: str, timeout: int = 25):
            call_counts["json"] += 1
            return tickers_json if "tickers" in url else submissions

        def _fake_index(url: str, timeout: int = 12):
            call_counts["index"] += 1
            return index_payload

        def _fake_doc(url: str, *, max_bytes: int = 524288, timeout: int = 12):
            call_counts["doc"] += 1
            return doc_html

        with (
            patch.object(pit_fundamentals, "_sec_fetch_json", side_effect=_fake_json),
            patch.object(pit_fundamentals, "_sec_fetch_archive_json", side_effect=_fake_index),
            patch.object(pit_fundamentals, "_sec_fetch_filing_document", side_effect=_fake_doc),
        ):
            first = pit_fundamentals.fetch_pit_sec_filing_excerpts(
                "GOOGL", "2024-05-10", use_disk_cache=True, cache_dir=tmp_path
            )
            # Clear all in-memory caches so repeat call MUST rely strictly on disk cache!
            pit_fundamentals.clear_pit_fundamentals_cache()
            second = pit_fundamentals.fetch_pit_sec_filing_excerpts(
                "GOOGL", "2024-05-17", use_disk_cache=True, cache_dir=tmp_path
            )

        assert first == second
        assert len(first) == 1
        assert "$80.5 billion" in first[0]["excerpt"]
        assert call_counts == {"json": 2, "index": 1, "doc": 1}  # ZERO second fetches!
        cached_file = (
            tmp_path / "excerpts" / "excerpt_CIK0001652044_000165204424000050_goog-ex991.htm.json"
        )
        assert cached_file.is_file()
        cached_data = json.loads(cached_file.read_text(encoding="utf-8"))
        assert cached_data["cik"] == "0001652044"
        assert cached_data["accession"] == "0001652044-24-000050"
        assert cached_data["doc_name"] == "goog-ex991.htm"

    def test_streaming_ixbrl_header_skip_byte_cap_and_error_fallback(self):
        """Huge iXBRL 10-K stream discards >350 KB <ix:header>, stops at cap, and errors fail gracefully."""
        header_chunk = b"<ix:header>" + (b"<xbrli:context>noise</xbrli:context>" * 12000) + b"</ix:header>"
        body_prose = (
            b"<p>Quarterly revenue grew 22% to $12.5 billion with gross margin expanding 180 bps "
            b"driven by custom AI accelerator demand and strong software backlog.</p>"
        )
        tail_filler = b"<p>" + (b"filler text sentence for stream limit testing. " * 20000) + b"</p>"
        full_payload = header_chunk + body_prose + tail_filler

        chunks_yielded = 0

        class _FakeStreamResp:
            encoding = "utf-8"

            def __init__(self):
                self.closed = False

            def raise_for_status(self):
                return None

            def iter_content(self, chunk_size=16384):
                nonlocal chunks_yielded
                for off in range(0, len(full_payload), chunk_size):
                    chunks_yielded += 1
                    yield full_payload[off : off + chunk_size]

            def close(self):
                self.closed = True

        fake_resp = _FakeStreamResp()
        with (
            patch.object(pit_fundamentals, "_sec_rate_limit"),
            patch("requests.get", return_value=fake_resp) as mock_get,
        ):
            text = pit_fundamentals._sec_fetch_filing_document(
                "https://www.sec.gov/Archives/edgar/data/1/2/huge10k.htm",
                max_bytes=32 * 1024,
                timeout=12,
            )

        assert fake_resp.closed is True
        assert mock_get.call_args.kwargs["stream"] is True
        assert mock_get.call_args.kwargs["timeout"] == 12
        assert "User-Agent" in mock_get.call_args.kwargs["headers"]
        assert len(text) <= 32 * 1024 + 64
        assert "Quarterly revenue grew 22%" in text
        # Stopped well before reading the full >1 MB tail filler
        assert chunks_yielded < (len(full_payload) // 16384)

        # Graceful fallback: network failure on submissions returns [] instead of crashing
        with patch.object(pit_fundamentals, "_sec_fetch_json", side_effect=RuntimeError("SEC 503")):
            assert pit_fundamentals.fetch_pit_sec_filing_excerpts("AVGO", "2024-05-10") == []

    def test_overflow_archive_only_fetches_overlapping_pre_cutoff_files(self):
        """Prolific issuers (like JPM) scan only overlapping pre-cutoff overflow archives."""
        tickers_json = {"0": {"cik_str": 19617, "ticker": "JPM", "title": "JPMORGAN CHASE & CO"}}
        submissions = {
            "name": "JPMORGAN CHASE & CO",
            "filings": {
                "recent": {
                    "form": ["424B2"],
                    "filingDate": ["2026-04-01"],
                    "accessionNumber": ["0000019617-26-000001"],
                    "items": [[]],
                    "primaryDocument": ["note.htm"],
                    "primaryDocDescription": ["424B2"],
                },
                "files": [
                    {
                        "name": "CIK0000019617-submissions-002.json",
                        "filingFrom": "2025-01-01",
                        "filingTo": "2025-12-31",
                    },
                    {
                        "name": "CIK0000019617-submissions-001.json",
                        "filingFrom": "2024-03-01",
                        "filingTo": "2024-06-01",
                    },
                ],
            },
        }
        archive_001 = {
            "form": ["8-K", "8-K"],
            "filingDate": ["2024-05-15", "2024-04-12"],  # 05-15 is post-cutoff -> blocked!
            "accessionNumber": ["0000019617-24-000999", "0000019617-24-000315"],
            "items": [["2.02"], ["2.02", "9.01"]],
            "primaryDocument": ["future.htm", "jpm-20240412.htm"],
            "primaryDocDescription": ["8-K", "8-K"],
        }
        fetched_archives: list[str] = []

        def _fake_archive(url: str, timeout: int = 12):
            fetched_archives.append(url)
            assert "submissions-002.json" not in url, "Must NOT fetch post-cutoff 2025 overflow file"
            assert "000001961724000999" not in url, "Must NOT fetch post-cutoff accession"
            if "submissions-001.json" in url:
                return archive_001
            if "000001961724000315/index.json" in url:
                return {"directory": {"item": [{"name": "ex99_1.htm", "size": "15000"}]}}
            raise AssertionError(f"Unexpected archive URL: {url}")

        with (
            patch.object(
                pit_fundamentals,
                "_sec_fetch_json",
                side_effect=lambda u, timeout=25: tickers_json if "tickers" in u else submissions,
            ),
            patch.object(pit_fundamentals, "_sec_fetch_archive_json", side_effect=_fake_archive),
            patch.object(
                pit_fundamentals,
                "_sec_fetch_filing_document",
                return_value="<p>First-quarter net income rose 6% to $13.4 billion with CET1 ratio of 15.0%.</p>",
            ),
        ):
            ex = pit_fundamentals.fetch_pit_sec_filing_excerpts("JPM", "2024-05-10", max_filings=1)

        assert len(ex) == 1
        assert ex[0]["filing_date"] == "2024-04-12"
        assert "$13.4 billion" in ex[0]["excerpt"]

    def test_point_in_time_snapshot_include_filing_excerpts_wiring_and_guard(self):
        """fetch_point_in_time & get_pit_snapshot wire include_filing_excerpts safely (default False)."""
        sector = {"name": "AMZN", "tickers": ["AMZN"], "keywords": ["AMZN"]}
        sample_excerpt = {
            "form": "8-K",
            "filing_date": "2024-04-30",
            "accession": "0001018724-24-000081",
            "items": ["2.02", "9.01"],
            "section": "Exhibit 99.1 Earnings Release",
            "excerpt": "Net sales increased 13% to $143.3 billion in Q1 2024.",
        }

        # 1) Default include_filing_excerpts=False: extractor NEVER called, get_pit_snapshot sets []
        with (
            patch("evals.point_in_time.get_stock_snapshot", return_value={"ticker": "AMZN", "price": 185.0, "error": None}),
            patch("evals.point_in_time.compute_technicals", return_value={"ticker": "AMZN", "rsi_14": 58.0, "error": None}),
            patch("evals.point_in_time.news_as_of", return_value=[]),
            patch(
                "data_sources.pit_fundamentals.fetch_pit_sec_filing_excerpts",
                side_effect=AssertionError("Should not run when include_filing_excerpts=False"),
            ),
        ):
            base = fetch_point_in_time(["AMZN"], sector, "2024-05-10")
            snap_default = get_pit_snapshot("AMZN", "2024-05-10")

        assert "filing_excerpts" not in base  # Preserves exact 6-key contract!
        assert snap_default["filing_excerpts"] == []

        # 2) include_filing_excerpts=True populates snapshot["filing_excerpts"]
        with (
            patch("evals.point_in_time.get_stock_snapshot", return_value={"ticker": "AMZN", "price": 185.0, "error": None}),
            patch("evals.point_in_time.compute_technicals", return_value={"ticker": "AMZN", "rsi_14": 58.0, "error": None}),
            patch("evals.point_in_time.news_as_of", return_value=[]),
            patch(
                "data_sources.pit_fundamentals.fetch_pit_sec_filing_excerpts",
                return_value=[sample_excerpt],
            ),
        ):
            snap_on = get_pit_snapshot("AMZN", "2024-05-10", include_filing_excerpts=True)

        assert snap_on["filing_excerpts"] == [sample_excerpt]

        # 3) Defense-in-depth: future excerpt date raises RuntimeError loudly
        with (
            patch("evals.point_in_time.get_stock_snapshot", return_value={"ticker": "AMZN", "price": 185.0, "error": None}),
            patch("evals.point_in_time.compute_technicals", return_value={"ticker": "AMZN", "rsi_14": 58.0, "error": None}),
            patch("evals.point_in_time.news_as_of", return_value=[]),
            patch(
                "data_sources.pit_fundamentals.fetch_pit_sec_filing_excerpts",
                return_value=[{**sample_excerpt, "filing_date": "2024-05-11"}],
            ),
        ):
            with pytest.raises(RuntimeError, match="lookahead violation"):
                get_pit_snapshot("AMZN", "2024-05-10", include_filing_excerpts=True)

        # 4) Graceful fallback on HKEX or extractor error -> []
        with (
            patch("evals.point_in_time.get_stock_snapshot", return_value={"ticker": "0941.HK", "price": 72.0, "error": None}),
            patch("evals.point_in_time.compute_technicals", return_value={"ticker": "0941.HK", "rsi_14": 52.0, "error": None}),
            patch("evals.point_in_time.news_as_of", return_value=[]),
            patch(
                "data_sources.pit_fundamentals.fetch_pit_sec_filing_excerpts",
                side_effect=ValueError("transient network error"),
            ),
        ):
            snap_err = get_pit_snapshot("0941.HK", "2024-05-10", include_filing_excerpts=True)

        assert snap_err["filing_excerpts"] == []


