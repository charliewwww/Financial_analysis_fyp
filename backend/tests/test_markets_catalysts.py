"""Tests for GET /api/v1/markets/catalysts, /markets/regime, /markets/fx, and pure helpers."""

from __future__ import annotations

import asyncio
import logging
import sys
import threading
import time
import types
from datetime import date, datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.api.routes import markets as markets_routes
from app.api.routes.markets import (
    FLAGSHIP_WARMUP_TICKERS,
    _build_index_row,
    _classify_market_regime,
    _fetch_usdhkd_rate,
    _load_yfinance_calendar,
    _load_yfinance_index_history,
    _normalize_calendar_payload,
    clear_catalyst_cache,
    clear_fx_cache,
    clear_inflight_tasks,
    clear_quote_cache,
    clear_regime_cache,
    clear_sector_cache,
    get_market_catalysts,
    get_market_fx,
    get_market_quotes,
    get_market_regime,
    get_market_sectors,
    warm_market_caches_async,
)

EXPECTED_FX_KEYS = {
    "pair",
    "rate",
    "inverse_rate",
    "as_of",
    "source",
    "cached",
}

EXPECTED_REGIME_KEYS = {
    "as_of",
    "regime",
    "regime_label",
    "regime_note",
    "vix_level",
    "indices",
}

EXPECTED_REGIME_INDEX_KEYS = {
    "symbol",
    "label",
    "market",
    "last",
    "change_1d_pct",
    "change_5d_pct",
}

EXPECTED_ITEM_KEYS = {
    "ticker",
    "earnings_date",
    "days_to_earnings",
    "is_earnings_estimate",
    "eps_estimate_avg",
    "eps_estimate_low",
    "eps_estimate_high",
    "revenue_estimate_avg",
    "ex_dividend_date",
    "dividend_date",
    "days_to_dividend",
    "upcoming_dividend_date",
    "upcoming_dividend_label",
    "event_risk_level",
}


@pytest.fixture(scope="module")
def client():
    """TestClient with DB/scheduler lifespan hooks patched out (no Postgres needed)."""
    with (
        patch("app.main.init_engine", return_value=None),
        patch("app.main.create_all_tables", new_callable=AsyncMock),
        patch("app.main.agent_repo.ensure_builtin_agents_for_engine", new_callable=AsyncMock),
        patch("app.main._reconcile_orphaned_runs", new_callable=AsyncMock),
        patch("app.main.dispose_engine", new_callable=AsyncMock),
        patch("app.main.start_scheduler"),
        patch("app.main.stop_scheduler"),
    ):
        from app.main import app

        with TestClient(app, raise_server_exceptions=True) as test_client:
            yield test_client


@pytest.fixture(autouse=True)
def _reset_catalyst_cache():
    clear_catalyst_cache()
    yield
    clear_catalyst_cache()


@pytest.fixture(autouse=True)
def _reset_regime_cache():
    clear_regime_cache()
    yield
    clear_regime_cache()


@pytest.fixture(autouse=True)
def _reset_fx_cache():
    clear_fx_cache()
    yield
    clear_fx_cache()


@pytest.fixture(autouse=True)
def _reset_quote_cache():
    clear_quote_cache()
    yield
    clear_quote_cache()


@pytest.fixture(autouse=True)
def _reset_sector_cache():
    clear_sector_cache()
    yield
    clear_sector_cache()


@pytest.fixture(autouse=True)
def _reset_inflight_tasks():
    clear_inflight_tasks()
    yield
    clear_inflight_tasks()


# ══════════════════════════════════════════════════════════════════
# Pure helper tests: _normalize_calendar_payload
# ══════════════════════════════════════════════════════════════════


class TestNormalizeCalendarPayload:
    def test_imminent_earnings(self):
        today = date(2026, 12, 20)
        cal = {
            "Earnings Date": [date(2026, 12, 24), date(2026, 12, 28)],
            "Is Earnings Date Estimate": False,
            "Earnings Average": 3.456,
            "Earnings Low": 3.104,
            "Earnings High": 3.809,
            "Revenue Average": 45_000_000_000,
            "Ex-Dividend Date": date(2026, 12, 22),
            "Dividend Date": date(2027, 1, 5),
        }
        item = _normalize_calendar_payload("msft", cal, today=today)

        assert set(item.keys()) == EXPECTED_ITEM_KEYS
        assert item["ticker"] == "MSFT"
        assert item["earnings_date"] == "2026-12-24"
        assert item["days_to_earnings"] == 4
        assert item["is_earnings_estimate"] is False
        assert item["eps_estimate_avg"] == 3.46
        assert item["eps_estimate_low"] == 3.1
        assert item["eps_estimate_high"] == 3.81
        assert item["revenue_estimate_avg"] == 45_000_000_000.0
        assert item["ex_dividend_date"] == "2026-12-22"
        assert item["dividend_date"] == "2027-01-05"
        assert item["days_to_dividend"] == 2
        assert item["upcoming_dividend_date"] == "2026-12-22"
        assert item["upcoming_dividend_label"] == "Ex-Div"
        # Imminent earnings takes precedence over dividend_soon
        assert item["event_risk_level"] == "imminent"

    def test_approaching_earnings(self):
        today = date(2026, 12, 20)
        cal = {
            "Earnings Date": datetime(2027, 1, 3, 21, 0, tzinfo=timezone.utc),
            "Earnings Average": 1.25,
            "Earnings Low": 1.1,
            "Earnings High": 1.4,
            "Revenue Average": 12_500_000_000.5,
        }
        item = _normalize_calendar_payload("LLY", cal, today=today)

        assert item["ticker"] == "LLY"
        assert item["earnings_date"] == "2027-01-03"
        assert item["days_to_earnings"] == 14
        assert item["is_earnings_estimate"] is True
        assert item["days_to_dividend"] is None
        assert item["upcoming_dividend_date"] is None
        assert item["upcoming_dividend_label"] is None
        assert item["event_risk_level"] == "approaching"

    def test_dividend_soon_nvda_scenario(self):
        today = date(2026, 12, 20)
        cal = {
            "Earnings Date": [date(2027, 2, 24)],
            "Is Earnings Date Estimate": True,
            "Earnings Average": 2.87,
            "Earnings Low": 2.54,
            "Earnings High": 3.11,
            "Revenue Average": 130265250480.0,
            "Ex-Dividend Date": date(2026, 12, 2),
            "Dividend Date": date(2026, 12, 23),
        }
        item = _normalize_calendar_payload("NVDA", cal, today=today)

        assert item == {
            "ticker": "NVDA",
            "earnings_date": "2027-02-24",
            "days_to_earnings": 66,
            "is_earnings_estimate": True,
            "eps_estimate_avg": 2.87,
            "eps_estimate_low": 2.54,
            "eps_estimate_high": 3.11,
            "revenue_estimate_avg": 130265250480.0,
            "ex_dividend_date": "2026-12-02",
            "dividend_date": "2026-12-23",
            "days_to_dividend": 3,
            "upcoming_dividend_date": "2026-12-23",
            "upcoming_dividend_label": "Div",
            "event_risk_level": "dividend_soon",
        }

    def test_clear_hk_ticker_ignores_past_ex_div(self):
        today = date(2026, 12, 20)
        cal = {
            "Earnings Date": ["2027-03-17"],
            "Is Earnings Date Estimate": True,
            "Earnings Average": 6.42,
            "Earnings Low": 6.01,
            "Earnings High": 6.89,
            "Revenue Average": 180_500_000_000.0,
            "Ex-Dividend Date": "2026-05-18",
            "Dividend Date": None,
        }
        item = _normalize_calendar_payload("0700.HK", cal, today=today)

        assert item["ticker"] == "0700.HK"
        assert item["earnings_date"] == "2027-03-17"
        assert item["days_to_earnings"] == 87
        assert item["ex_dividend_date"] == "2026-05-18"
        assert item["dividend_date"] is None
        assert item["days_to_dividend"] is None
        assert item["upcoming_dividend_date"] is None
        assert item["upcoming_dividend_label"] is None
        assert item["event_risk_level"] == "clear"

    def test_none_calendar_graceful_fallback(self):
        today = date(2026, 12, 20)
        item = _normalize_calendar_payload("SPY", None, today=today)

        assert item == {
            "ticker": "SPY",
            "earnings_date": None,
            "days_to_earnings": None,
            "is_earnings_estimate": True,
            "eps_estimate_avg": None,
            "eps_estimate_low": None,
            "eps_estimate_high": None,
            "revenue_estimate_avg": None,
            "ex_dividend_date": None,
            "dividend_date": None,
            "days_to_dividend": None,
            "upcoming_dividend_date": None,
            "upcoming_dividend_label": None,
            "event_risk_level": "clear",
        }

    def test_past_earnings_never_shows_negative_countdown_and_ignores_non_finite(self):
        today = date(2026, 12, 20)
        cal = {
            "Earnings Date": [date(2026, 11, 10), date(2026, 8, 10)],
            "Earnings Average": float("nan"),
            "Earnings Low": float("inf"),
            "Earnings High": float("-inf"),
            "Revenue Average": float("nan"),
        }
        item = _normalize_calendar_payload("AAPL", cal, today=today)

        assert item["earnings_date"] == "2026-11-10"
        assert item["days_to_earnings"] is None
        assert item["eps_estimate_avg"] is None
        assert item["eps_estimate_low"] is None
        assert item["eps_estimate_high"] is None
        assert item["revenue_estimate_avg"] is None
        assert item["event_risk_level"] == "clear"

    def test_mixed_past_and_future_earnings_picks_earliest_upcoming(self):
        today = date(2026, 12, 20)
        cal = {
            "Earnings Date": [date(2026, 11, 1), date(2027, 1, 15), date(2026, 12, 27)],
        }
        item = _normalize_calendar_payload("AMD", cal, today=today)

        assert item["earnings_date"] == "2026-12-27"
        assert item["days_to_earnings"] == 7
        assert item["event_risk_level"] == "imminent"

    def test_upcoming_dividend_picks_earlier_dividend_date_over_later_ex_div(self):
        today = date(2026, 12, 20)
        cal = {
            "Ex-Dividend Date": date(2027, 3, 2),
            "Dividend Date": date(2026, 12, 24),
        }
        item = _normalize_calendar_payload("AAPL", cal, today=today)

        assert item["ex_dividend_date"] == "2027-03-02"
        assert item["dividend_date"] == "2026-12-24"
        assert item["days_to_dividend"] == 4
        assert item["upcoming_dividend_date"] == "2026-12-24"
        assert item["upcoming_dividend_label"] == "Div"
        assert item["event_risk_level"] == "dividend_soon"

    def test_upcoming_dividend_same_day_tie_prefers_ex_div(self):
        today = date(2026, 12, 20)
        cal = {
            "Ex-Dividend Date": date(2026, 12, 20),
            "Dividend Date": date(2026, 12, 20),
        }
        item = _normalize_calendar_payload("0005.HK", cal, today=today)

        assert item["days_to_dividend"] == 0
        assert item["upcoming_dividend_date"] == "2026-12-20"
        assert item["upcoming_dividend_label"] == "Ex-Div"
        assert item["event_risk_level"] == "dividend_soon"

    def test_upcoming_dividend_only_ex_div_upcoming_ignores_past_div_date(self):
        today = date(2026, 12, 20)
        cal = {
            "Ex-Dividend Date": date(2026, 12, 25),
            "Dividend Date": date(2026, 10, 15),
        }
        item = _normalize_calendar_payload("1299.HK", cal, today=today)

        assert item["ex_dividend_date"] == "2026-12-25"
        assert item["dividend_date"] == "2026-10-15"
        assert item["days_to_dividend"] == 5
        assert item["upcoming_dividend_date"] == "2026-12-25"
        assert item["upcoming_dividend_label"] == "Ex-Div"
        assert item["event_risk_level"] == "dividend_soon"

    def test_upcoming_dividend_none_when_both_dates_in_past(self):
        today = date(2026, 12, 20)
        cal = {
            "Ex-Dividend Date": date(2026, 9, 10),
            "Dividend Date": date(2026, 10, 1),
        }
        item = _normalize_calendar_payload("META", cal, today=today)

        assert item["ex_dividend_date"] == "2026-09-10"
        assert item["dividend_date"] == "2026-10-01"
        assert item["days_to_dividend"] is None
        assert item["upcoming_dividend_date"] is None
        assert item["upcoming_dividend_label"] is None
        assert item["event_risk_level"] == "clear"


# ══════════════════════════════════════════════════════════════════
# Loader tests: _load_yfinance_calendar
# ══════════════════════════════════════════════════════════════════


class TestLoadYfinanceCalendar:
    def test_converts_legacy_dataframe_calendar(self, monkeypatch):
        class _FakeDataFrame:
            empty = False
            index = ["Earnings Date", "Earnings Average", "Revenue Average"]
            columns = [0, 1]

            def to_dict(self, orient: str = "dict"):
                assert orient == "index"
                return {
                    "Earnings Date": {0: date(2027, 2, 24), 1: date(2027, 3, 1)},
                    "Earnings Average": {0: 2.87, 1: float("nan")},
                    "Revenue Average": {0: 130_000_000_000.0, 1: None},
                }

        class _FakeTicker:
            def __init__(self, sym: str):
                self.sym = sym
                self.calendar = _FakeDataFrame()

        fake_yf = types.SimpleNamespace(Ticker=_FakeTicker)
        monkeypatch.setitem(sys.modules, "yfinance", fake_yf)

        cal = _load_yfinance_calendar("NVDA")
        assert cal is not None
        assert cal["Earnings Date"] == [date(2027, 2, 24), date(2027, 3, 1)]
        assert cal["Earnings Average"] == 2.87
        assert cal["Revenue Average"] == 130_000_000_000.0

    def test_swallows_yfinance_errors(self, monkeypatch):
        class _BrokenTicker:
            def __init__(self, sym: str):
                raise RuntimeError("Yahoo 429 rate limited")

        fake_yf = types.SimpleNamespace(Ticker=_BrokenTicker)
        monkeypatch.setitem(sys.modules, "yfinance", fake_yf)

        assert _load_yfinance_calendar("NVDA") is None


# ══════════════════════════════════════════════════════════════════
# Route integration tests: GET /api/v1/markets/catalysts
# ══════════════════════════════════════════════════════════════════


class TestMarketsCatalystsEndpoint:
    def test_returns_exact_schema_and_order(self, client, monkeypatch):
        today = datetime.now(timezone.utc).date()
        fixtures = {
            "NVDA": {
                "Earnings Date": [today + timedelta(days=66)],
                "Is Earnings Date Estimate": True,
                "Earnings Average": 2.87,
                "Earnings Low": 2.54,
                "Earnings High": 3.11,
                "Revenue Average": 130265250480.0,
                "Ex-Dividend Date": today - timedelta(days=18),
                "Dividend Date": today + timedelta(days=3),
            },
            "0700.HK": {
                "Earnings Date": [today + timedelta(days=87)],
                "Is Earnings Date Estimate": True,
                "Earnings Average": 6.42,
                "Earnings Low": 6.0,
                "Earnings High": 6.9,
                "Revenue Average": 180_500_000_000.0,
                "Ex-Dividend Date": today - timedelta(days=200),
                "Dividend Date": None,
            },
            "MSFT": {
                "Earnings Date": [today + timedelta(days=4)],
                "Is Earnings Date Estimate": False,
                "Earnings Average": 3.55,
                "Earnings Low": 3.4,
                "Earnings High": 3.7,
                "Revenue Average": 70_000_000_000.0,
            },
        }
        calls: list[str] = []

        def _fake_loader(sym: str):
            calls.append(sym)
            return fixtures.get(sym)

        monkeypatch.setattr(markets_routes, "_load_yfinance_calendar", _fake_loader)

        resp = client.get("/api/v1/markets/catalysts?tickers=NVDA,0700.HK,MSFT")
        assert resp.status_code == 200
        body = resp.json()

        assert "as_of" in body and isinstance(body["as_of"], str)
        assert "items" in body and len(body["items"]) == 3
        assert [row["ticker"] for row in body["items"]] == ["NVDA", "0700.HK", "MSFT"]
        for row in body["items"]:
            assert set(row.keys()) == EXPECTED_ITEM_KEYS

        nvda, tencent, msft = body["items"]
        assert nvda["days_to_earnings"] == 66
        assert nvda["days_to_dividend"] == 3
        assert nvda["upcoming_dividend_date"] == (today + timedelta(days=3)).isoformat()
        assert nvda["upcoming_dividend_label"] == "Div"
        assert nvda["event_risk_level"] == "dividend_soon"
        assert nvda["eps_estimate_avg"] == 2.87

        assert tencent["days_to_earnings"] == 87
        assert tencent["days_to_dividend"] is None
        assert tencent["upcoming_dividend_date"] is None
        assert tencent["upcoming_dividend_label"] is None
        assert tencent["event_risk_level"] == "clear"

        assert msft["days_to_earnings"] == 4
        assert msft["is_earnings_estimate"] is False
        assert msft["upcoming_dividend_date"] is None
        assert msft["upcoming_dividend_label"] is None
        assert msft["event_risk_level"] == "imminent"

        assert sorted(calls) == ["0700.HK", "MSFT", "NVDA"]

    def test_deduplication_and_invalid_token_filtering(self, client, monkeypatch):
        calls: list[str] = []

        def _fake_loader(sym: str):
            calls.append(sym)
            return None

        monkeypatch.setattr(markets_routes, "_load_yfinance_calendar", _fake_loader)

        query = " nvda , MSFT, NVDA, , bad token!, ../etc, 0700.HK, BRK-B, ^HSI, TOOLONGTICKER123456"
        resp = client.get(f"/api/v1/markets/catalysts?tickers={query}")
        assert resp.status_code == 200
        items = resp.json()["items"]
        assert [row["ticker"] for row in items] == ["NVDA", "MSFT", "0700.HK", "BRK-B", "^HSI"]
        assert len(calls) == 5

    def test_caps_at_20_unique_tickers(self, client, monkeypatch):
        calls: list[str] = []

        def _fake_loader(sym: str):
            calls.append(sym)
            return None

        monkeypatch.setattr(markets_routes, "_load_yfinance_calendar", _fake_loader)

        raw = ",".join(f"T{i:02d}" for i in range(1, 26))
        resp = client.get(f"/api/v1/markets/catalysts?tickers={raw}")
        assert resp.status_code == 200
        items = resp.json()["items"]
        assert len(items) == 20
        assert [row["ticker"] for row in items] == [f"T{i:02d}" for i in range(1, 21)]
        assert len(calls) == 20

    def test_empty_and_invalid_only_tickers_return_empty_list(self, client, monkeypatch):
        calls: list[str] = []
        monkeypatch.setattr(
            markets_routes,
            "_load_yfinance_calendar",
            lambda sym: calls.append(sym),
        )

        for url in (
            "/api/v1/markets/catalysts",
            "/api/v1/markets/catalysts?tickers=",
            "/api/v1/markets/catalysts?tickers= , , $$$, bad/sym",
        ):
            resp = client.get(url)
            assert resp.status_code == 200
            body = resp.json()
            assert body["items"] == []
            assert isinstance(body["as_of"], str)

        assert calls == []

    def test_per_ticker_cache_hit_avoids_refetch(self, client, monkeypatch):
        today = datetime.now(timezone.utc).date()
        calls: list[str] = []

        def _fake_loader(sym: str):
            calls.append(sym)
            return {"Earnings Date": [today + timedelta(days=14)]}

        monkeypatch.setattr(markets_routes, "_load_yfinance_calendar", _fake_loader)

        # First call populates cache for NVDA and MSFT
        r1 = client.get("/api/v1/markets/catalysts?tickers=NVDA,MSFT")
        assert r1.status_code == 200
        assert sorted(calls) == ["MSFT", "NVDA"]

        # Second call with identical tickers hits cache — zero additional loader calls
        r2 = client.get("/api/v1/markets/catalysts?tickers=NVDA,MSFT")
        assert r2.status_code == 200
        assert r2.json()["items"] == r1.json()["items"]
        assert len(calls) == 2

        # Third call overlaps MSFT (cached) and adds 0700.HK (uncached)
        r3 = client.get("/api/v1/markets/catalysts?tickers=MSFT,0700.HK")
        assert r3.status_code == 200
        assert [row["ticker"] for row in r3.json()["items"]] == ["MSFT", "0700.HK"]
        assert calls.count("MSFT") == 1
        assert calls.count("0700.HK") == 1
        assert len(calls) == 3

    def test_partial_failure_resilience_returns_200_with_clear_row(self, client, monkeypatch):
        today = datetime.now(timezone.utc).date()

        def _flaky_loader(sym: str):
            if sym == "BOOM":
                raise RuntimeError("upstream yfinance timeout")
            return {
                "Earnings Date": [today + timedelta(days=10)],
                "Earnings Average": 2.5,
            }

        monkeypatch.setattr(markets_routes, "_load_yfinance_calendar", _flaky_loader)

        resp = client.get("/api/v1/markets/catalysts?tickers=NVDA,BOOM,0700.HK")
        assert resp.status_code == 200
        items = resp.json()["items"]
        assert [row["ticker"] for row in items] == ["NVDA", "BOOM", "0700.HK"]

        nvda, boom, tencent = items
        assert nvda["event_risk_level"] == "approaching"
        assert nvda["days_to_earnings"] == 10
        assert nvda["eps_estimate_avg"] == 2.5

        assert boom == {
            "ticker": "BOOM",
            "earnings_date": None,
            "days_to_earnings": None,
            "is_earnings_estimate": True,
            "eps_estimate_avg": None,
            "eps_estimate_low": None,
            "eps_estimate_high": None,
            "revenue_estimate_avg": None,
            "ex_dividend_date": None,
            "dividend_date": None,
            "days_to_dividend": None,
            "upcoming_dividend_date": None,
            "upcoming_dividend_label": None,
            "event_risk_level": "clear",
        }

        assert tencent["event_risk_level"] == "approaching"
        assert tencent["days_to_earnings"] == 10


# ══════════════════════════════════════════════════════════════════
# Pure helper tests: _build_index_row & _classify_market_regime
# ══════════════════════════════════════════════════════════════════


class TestBuildIndexRow:
    def test_computes_last_1d_and_5d_changes(self):
        # 6 closes => closes[-1]=110, closes[-2]=105 (+4.76%), closes[-6]=100 (+10.0%)
        row = _build_index_row(
            "^GSPC",
            "S&P 500",
            "us",
            [100.0, 101.0, 102.0, 103.0, 105.0, 110.004],
        )
        assert set(row.keys()) == EXPECTED_REGIME_INDEX_KEYS
        assert row == {
            "symbol": "^GSPC",
            "label": "S&P 500",
            "market": "us",
            "last": 110.0,
            "change_1d_pct": 4.77,
            "change_5d_pct": 10.0,
        }

    def test_short_empty_and_invalid_histories_return_none_safely(self):
        assert _build_index_row("^VIX", "VIX", "vol", []) == {
            "symbol": "^VIX",
            "label": "VIX",
            "market": "vol",
            "last": None,
            "change_1d_pct": None,
            "change_5d_pct": None,
        }
        assert _build_index_row("^VIX", "VIX", "vol", [17.394]) == {
            "symbol": "^VIX",
            "label": "VIX",
            "market": "vol",
            "last": 17.39,
            "change_1d_pct": None,
            "change_5d_pct": None,
        }
        # Only 2 closes => 1d present, 5d None
        two_day = _build_index_row("^HSI", "Hang Seng", "hk", [20000.0, 20200.0])
        assert two_day["last"] == 20200.0
        assert two_day["change_1d_pct"] == 1.0
        assert two_day["change_5d_pct"] is None

        # Zero / NaN prior close must never raise ZeroDivisionError
        zero_prior = _build_index_row("^GSPC", "S&P 500", "us", [0.0, 1.0, 1.0, 1.0, 0.0, 5000.0])
        assert zero_prior["last"] == 5000.0
        assert zero_prior["change_1d_pct"] is None
        assert zero_prior["change_5d_pct"] is None


class TestClassifyMarketRegime:
    def test_risk_on_with_calm_vix_and_us_hk_rally(self):
        indices = [
            {"symbol": "^GSPC", "label": "S&P 500", "market": "us", "last": 7301.33, "change_1d_pct": 1.46, "change_5d_pct": 3.33},
            {"symbol": "^NDX", "label": "Nasdaq 100", "market": "us", "last": 27826.76, "change_1d_pct": 1.53, "change_5d_pct": 5.75},
            {"symbol": "^HSI", "label": "Hang Seng", "market": "hk", "last": 22006.64, "change_1d_pct": 0.61, "change_5d_pct": -0.99},
            {"symbol": "^VIX", "label": "VIX", "market": "vol", "last": 17.39, "change_1d_pct": -14.67, "change_5d_pct": -25.2},
        ]
        regime, label, note, vix_level = _classify_market_regime(indices)
        assert regime == "risk_on"
        assert label == "Risk-On"
        assert vix_level == 17.39
        assert "17.4" in note and "calm" in note and "constructive" in note

    def test_risk_on_when_vix_missing_and_hk_negative(self):
        indices = [
            {"symbol": "^GSPC", "last": 7000.0, "change_1d_pct": 0.5},
            {"symbol": "^NDX", "last": 25000.0, "change_1d_pct": 0.6},
            {"symbol": "^HSI", "last": 21000.0, "change_1d_pct": -0.4},
            {"symbol": "^VIX", "last": None, "change_1d_pct": None},
        ]
        regime, label, note, vix_level = _classify_market_regime(indices)
        assert regime == "risk_on"
        assert label == "Risk-On"
        assert vix_level is None
        assert note == "Overnight tape constructive"

    def test_neutral_with_mixed_tape_and_all_none_fallback(self):
        mixed = [
            {"symbol": "^GSPC", "last": 7000.0, "change_1d_pct": 0.2},
            {"symbol": "^NDX", "last": 25000.0, "change_1d_pct": -0.1},
            {"symbol": "^HSI", "last": 21500.0, "change_1d_pct": 0.3},
            {"symbol": "^VIX", "last": 16.25, "change_1d_pct": 1.0},
        ]
        regime, label, note, vix_level = _classify_market_regime(mixed)
        assert regime == "neutral"
        assert label == "Neutral"
        assert vix_level == 16.25
        assert "16.2" in note or "16.3" in note
        assert "mixed" in note.lower()

        all_none = [
            {"symbol": "^GSPC", "last": None, "change_1d_pct": None},
            {"symbol": "^NDX", "last": None, "change_1d_pct": None},
            {"symbol": "^HSI", "last": None, "change_1d_pct": None},
            {"symbol": "^VIX", "last": None, "change_1d_pct": None},
        ]
        regime_n, label_n, note_n, vix_n = _classify_market_regime(all_none)
        assert regime_n == "neutral"
        assert label_n == "Neutral"
        assert vix_n is None
        assert "Mixed" in note_n

    def test_cautious_from_elevated_vix_or_soft_us_tape(self):
        vix_driven = [
            {"symbol": "^GSPC", "last": 7000.0, "change_1d_pct": 0.8},
            {"symbol": "^NDX", "last": 25000.0, "change_1d_pct": 0.9},
            {"symbol": "^HSI", "last": 21000.0, "change_1d_pct": 0.1},
            {"symbol": "^VIX", "last": 21.4, "change_1d_pct": 6.0},
        ]
        regime, label, note, vix_level = _classify_market_regime(vix_driven)
        assert regime == "cautious"
        assert label == "Cautious"
        assert vix_level == 21.4
        assert "21.4" in note and "elevated" in note

        tape_driven = [
            {"symbol": "^GSPC", "last": 6900.0, "change_1d_pct": -0.7},
            {"symbol": "^NDX", "last": 24500.0, "change_1d_pct": -0.9},
            {"symbol": "^HSI", "last": 21000.0, "change_1d_pct": -0.2},
            {"symbol": "^VIX", "last": 17.5, "change_1d_pct": 2.0},
        ]
        regime2, label2, note2, vix2 = _classify_market_regime(tape_driven)
        assert regime2 == "cautious"
        assert label2 == "Cautious"
        assert vix2 == 17.5
        assert "Soft overnight tape" in note2

    def test_risk_off_from_vix_stress_or_sharp_drawdown(self):
        vix_stress = [
            {"symbol": "^GSPC", "last": 6800.0, "change_1d_pct": -0.3},
            {"symbol": "^NDX", "last": 24000.0, "change_1d_pct": -0.2},
            {"symbol": "^HSI", "last": 20500.0, "change_1d_pct": -1.1},
            {"symbol": "^VIX", "last": 27.85, "change_1d_pct": 18.0},
        ]
        regime, label, note, vix_level = _classify_market_regime(vix_stress)
        assert regime == "risk_off"
        assert label == "Risk-Off"
        assert vix_level == 27.85
        assert "27.9" in note and "stress" in note

        drawdown_driven = [
            {"symbol": "^GSPC", "last": 6700.0, "change_1d_pct": -1.6},
            {"symbol": "^NDX", "last": 23500.0, "change_1d_pct": -2.2},
            {"symbol": "^HSI", "last": 20200.0, "change_1d_pct": -1.4},
            {"symbol": "^VIX", "last": None, "change_1d_pct": None},
        ]
        regime2, label2, note2, vix2 = _classify_market_regime(drawdown_driven)
        assert regime2 == "risk_off"
        assert label2 == "Risk-Off"
        assert vix2 is None
        assert "Sharp overnight drawdown" in note2


# ══════════════════════════════════════════════════════════════════
# Loader tests: _load_yfinance_index_history
# ══════════════════════════════════════════════════════════════════


class TestLoadYfinanceIndexHistory:
    def test_extracts_positive_finite_closes(self, monkeypatch):
        class _FakeSeries:
            def __init__(self, vals):
                self._vals = vals
                self.dropna_called = False

            def dropna(self):
                self.dropna_called = True
                return [v for v in self._vals if v is not None and v == v]

        series = _FakeSeries([None, 100.0, float("nan"), 0.0, -5.0, float("inf"), 102.5])

        class _FakeHist:
            empty = False

            def __getitem__(self, key):
                assert key == "Close"
                return series

        class _FakeTicker:
            def __init__(self, sym: str):
                self.sym = sym

            def history(self, period: str, interval: str):
                assert period == "10d"
                assert interval == "1d"
                return _FakeHist()

        monkeypatch.setitem(sys.modules, "yfinance", types.SimpleNamespace(Ticker=_FakeTicker))

        closes = _load_yfinance_index_history("^GSPC")
        assert series.dropna_called is True
        assert closes == [100.0, 102.5]

    def test_swallows_yfinance_errors(self, monkeypatch):
        class _BrokenTicker:
            def __init__(self, sym: str):
                raise RuntimeError("Yahoo Finance unavailable")

        monkeypatch.setitem(sys.modules, "yfinance", types.SimpleNamespace(Ticker=_BrokenTicker))

        assert _load_yfinance_index_history("^GSPC") == []


# ══════════════════════════════════════════════════════════════════
# Route integration tests: GET /api/v1/markets/regime
# ══════════════════════════════════════════════════════════════════


class TestMarketsRegimeEndpoint:
    def test_returns_exact_schema_canonical_order_and_metrics(self, client, monkeypatch):
        fixtures = {
            "^GSPC": [7066.0, 7100.0, 7140.0, 7175.0, 7196.26, 7301.33],
            "^NDX": [26313.72, 26500.0, 26900.0, 27100.0, 27407.42, 27826.76],
            "^HSI": [22226.68, 22100.0, 22050.0, 21950.0, 21873.21, 22006.64],
            "^VIX": [23.25, 22.10, 21.40, 20.90, 20.38, 17.39],
        }
        calls: list[str] = []

        def _fake_loader(sym: str) -> list[float]:
            calls.append(sym)
            return fixtures[sym]

        monkeypatch.setattr(markets_routes, "_load_yfinance_index_history", _fake_loader)

        resp = client.get("/api/v1/markets/regime")
        assert resp.status_code == 200
        body = resp.json()

        assert set(body.keys()) == EXPECTED_REGIME_KEYS
        assert isinstance(body["as_of"], str) and body["as_of"].endswith("Z")
        assert body["regime"] == "risk_on"
        assert body["regime_label"] == "Risk-On"
        assert body["vix_level"] == 17.39
        assert "17.4" in body["regime_note"]

        indices = body["indices"]
        assert len(indices) == 4
        assert [row["symbol"] for row in indices] == ["^GSPC", "^NDX", "^HSI", "^VIX"]
        assert [row["label"] for row in indices] == ["S&P 500", "Nasdaq 100", "Hang Seng", "VIX"]
        assert [row["market"] for row in indices] == ["us", "us", "hk", "vol"]
        for row in indices:
            assert set(row.keys()) == EXPECTED_REGIME_INDEX_KEYS

        spx, ndx, hsi, vix = indices
        assert spx["last"] == 7301.33
        assert spx["change_1d_pct"] == 1.46
        assert spx["change_5d_pct"] == 3.33

        assert ndx["last"] == 27826.76
        assert ndx["change_1d_pct"] == 1.53
        assert ndx["change_5d_pct"] == 5.75

        assert hsi["last"] == 22006.64
        assert hsi["change_1d_pct"] == 0.61
        assert hsi["change_5d_pct"] == -0.99

        assert vix["last"] == 17.39
        assert vix["change_1d_pct"] == -14.67
        assert vix["change_5d_pct"] == -25.2

        assert sorted(calls) == ["^GSPC", "^HSI", "^NDX", "^VIX"]

    def test_five_minute_ttl_cache_hit_and_expiry(self, client, monkeypatch):
        calls: list[str] = []

        def _fake_loader(sym: str) -> list[float]:
            calls.append(sym)
            return {
                "^GSPC": [7000.0, 7070.0],
                "^NDX": [25000.0, 25250.0],
                "^HSI": [21000.0, 21105.0],
                "^VIX": [16.5, 16.0],
            }[sym]

        monkeypatch.setattr(markets_routes, "_load_yfinance_index_history", _fake_loader)

        r1 = client.get("/api/v1/markets/regime")
        assert r1.status_code == 200
        assert len(calls) == 4

        # Second call within 5-minute TTL hits cache — zero extra loader calls
        r2 = client.get("/api/v1/markets/regime")
        assert r2.status_code == 200
        assert r2.json() == r1.json()
        assert len(calls) == 4

        # Expire the cache entry past _REGIME_TTL_SECONDS => re-fetches
        assert markets_routes._regime_cache is not None
        cached_ts, cached_payload = markets_routes._regime_cache
        markets_routes._regime_cache = (
            cached_ts - markets_routes._REGIME_TTL_SECONDS - 1.0,
            cached_payload,
        )

        r3 = client.get("/api/v1/markets/regime")
        assert r3.status_code == 200
        assert len(calls) == 8

    def test_partial_failure_resilience_returns_200_and_caches(self, client, monkeypatch):
        calls: list[str] = []

        def _flaky_loader(sym: str) -> list[float]:
            calls.append(sym)
            if sym == "^VIX":
                raise RuntimeError("Yahoo timeout on ^VIX")
            if sym == "^HSI":
                return []
            if sym == "^GSPC":
                return [7000.0, 6860.0]  # -2.0%
            return [25000.0, 24500.0]  # -2.0%

        monkeypatch.setattr(markets_routes, "_load_yfinance_index_history", _flaky_loader)

        r1 = client.get("/api/v1/markets/regime")
        assert r1.status_code == 200
        body = r1.json()
        assert body["regime"] == "risk_off"
        assert body["regime_label"] == "Risk-Off"
        assert body["vix_level"] is None
        assert [row["symbol"] for row in body["indices"]] == ["^GSPC", "^NDX", "^HSI", "^VIX"]

        by_sym = {row["symbol"]: row for row in body["indices"]}
        assert by_sym["^GSPC"]["change_1d_pct"] == -2.0
        assert by_sym["^NDX"]["change_1d_pct"] == -2.0
        assert by_sym["^HSI"]["last"] is None
        assert by_sym["^VIX"]["last"] is None
        assert len(calls) == 4

        # Cached because at least 1 index returned a valid last price
        r2 = client.get("/api/v1/markets/regime")
        assert r2.status_code == 200
        assert len(calls) == 4

    def test_full_upstream_failure_returns_200_and_does_not_cache(self, client, monkeypatch):
        calls: list[str] = []

        def _broken_loader(sym: str) -> list[float]:
            calls.append(sym)
            raise RuntimeError(f"network down for {sym}")

        monkeypatch.setattr(markets_routes, "_load_yfinance_index_history", _broken_loader)

        r1 = client.get("/api/v1/markets/regime")
        assert r1.status_code == 200
        body = r1.json()
        assert body["regime"] == "neutral"
        assert body["regime_label"] == "Neutral"
        assert body["vix_level"] is None
        assert len(body["indices"]) == 4
        assert all(row["last"] is None for row in body["indices"])
        assert len(calls) == 4

        # Must NOT have cached an all-empty failure snapshot — next call retries
        r2 = client.get("/api/v1/markets/regime")
        assert r2.status_code == 200
        assert len(calls) == 8


# ══════════════════════════════════════════════════════════════════
# Loader & route tests: _fetch_usdhkd_rate & GET /api/v1/markets/fx
# ══════════════════════════════════════════════════════════════════


class TestFetchUsdHkdRate:
    def test_extracts_latest_valid_usdhkd_close(self, monkeypatch):
        class _FakeSeries:
            def __init__(self, vals):
                self._vals = vals
                self.dropna_called = False

            def dropna(self):
                self.dropna_called = True
                return [v for v in self._vals if v is not None and v == v]

        series = _FakeSeries([None, 7.775, float("nan"), 7.81234])

        class _FakeHist:
            empty = False

            def __getitem__(self, key):
                assert key == "Close"
                return series

        class _FakeTicker:
            def __init__(self, sym: str):
                assert sym == "HKD=X"

            def history(self, period: str):
                assert period == "5d"
                return _FakeHist()

        monkeypatch.setitem(sys.modules, "yfinance", types.SimpleNamespace(Ticker=_FakeTicker))

        rate = _fetch_usdhkd_rate()
        assert series.dropna_called is True
        assert rate == 7.81234

    def test_rejects_out_of_bounds_and_empty_histories_but_accepts_bounds(self, monkeypatch):
        def _run_with_closes(vals: list, empty: bool = False) -> float | None:
            class _FakeHist:
                def __init__(self):
                    self.empty = empty

                def __getitem__(self, key):
                    assert key == "Close"
                    return vals

            class _FakeTicker:
                def __init__(self, sym: str):
                    assert sym == "HKD=X"

                def history(self, period: str):
                    assert period == "5d"
                    return _FakeHist()

            monkeypatch.setitem(sys.modules, "yfinance", types.SimpleNamespace(Ticker=_FakeTicker))
            return _fetch_usdhkd_rate()

        assert _run_with_closes([], empty=True) is None
        assert _run_with_closes([7.4999]) is None
        assert _run_with_closes([8.1001]) is None
        assert _run_with_closes([float("nan"), float("inf")]) is None
        assert _run_with_closes([7.50]) == 7.50
        assert _run_with_closes([8.10]) == 8.10

    def test_swallows_yfinance_errors(self, monkeypatch):
        class _BrokenTicker:
            def __init__(self, sym: str):
                raise RuntimeError("Yahoo Finance FX unavailable")

        monkeypatch.setitem(sys.modules, "yfinance", types.SimpleNamespace(Ticker=_BrokenTicker))

        assert _fetch_usdhkd_rate() is None


class TestMarketsFxEndpoint:
    def test_live_fetch_returns_schema_and_caches_for_one_hour(self, client, monkeypatch):
        calls = 0

        def _fake_fetch() -> float | None:
            nonlocal calls
            calls += 1
            return 7.81234

        monkeypatch.setattr(markets_routes, "_fetch_usdhkd_rate", _fake_fetch)

        r1 = client.get("/api/v1/markets/fx")
        assert r1.status_code == 200
        b1 = r1.json()
        assert set(b1.keys()) == EXPECTED_FX_KEYS
        assert b1["pair"] == "USDHKD"
        assert b1["rate"] == 7.8123
        assert b1["inverse_rate"] == round(1.0 / 7.81234, 4)
        assert isinstance(b1["as_of"], str) and b1["as_of"].endswith("Z")
        assert b1["source"] == "yfinance"
        assert b1["cached"] is False
        assert calls == 1

        # Second call within 1-hour TTL serves from cache with cached=True and 0 extra fetches
        r2 = client.get("/api/v1/markets/fx")
        assert r2.status_code == 200
        b2 = r2.json()
        assert b2 == {**b1, "cached": True}
        assert calls == 1

        # Verify cached dict is never mutated in place by returning cached=True
        assert markets_routes._fx_cache is not None
        assert markets_routes._fx_cache[1]["cached"] is False

        # Expire cache past _FX_TTL_SECONDS => refetches live rate
        cached_ts, cached_payload = markets_routes._fx_cache
        markets_routes._fx_cache = (
            cached_ts - markets_routes._FX_TTL_SECONDS - 1.0,
            cached_payload,
        )
        r3 = client.get("/api/v1/markets/fx")
        assert r3.status_code == 200
        b3 = r3.json()
        assert b3["source"] == "yfinance"
        assert b3["cached"] is False
        assert calls == 2

    def test_fallback_when_fetch_raises_does_not_cache_and_recovers(self, client, monkeypatch):
        state = {"should_fail": True, "calls": 0}

        def _flaky_fetch() -> float | None:
            state["calls"] += 1
            if state["should_fail"]:
                raise RuntimeError("Yahoo FX timeout")
            return 7.7954

        monkeypatch.setattr(markets_routes, "_fetch_usdhkd_rate", _flaky_fetch)

        r1 = client.get("/api/v1/markets/fx")
        assert r1.status_code == 200
        b1 = r1.json()
        assert set(b1.keys()) == EXPECTED_FX_KEYS
        assert b1["pair"] == "USDHKD"
        assert b1["rate"] == 7.78
        assert b1["inverse_rate"] == round(1.0 / 7.78, 4)
        assert b1["source"] == "fallback"
        assert b1["cached"] is False
        assert markets_routes._fx_cache is None
        assert state["calls"] == 1

        # Recovery on next call populates cache cleanly
        state["should_fail"] = False
        r2 = client.get("/api/v1/markets/fx")
        assert r2.status_code == 200
        b2 = r2.json()
        assert b2["pair"] == "USDHKD"
        assert b2["rate"] == 7.7954
        assert b2["inverse_rate"] == round(1.0 / 7.7954, 4)
        assert b2["source"] == "yfinance"
        assert b2["cached"] is False
        assert markets_routes._fx_cache is not None
        assert state["calls"] == 2

        # Subsequent call hits warm cache
        r3 = client.get("/api/v1/markets/fx")
        assert r3.status_code == 200
        assert r3.json()["cached"] is True
        assert state["calls"] == 2

    @pytest.mark.parametrize("bad_rate", [None, 7.49, 8.11, 0.0, -7.78, float("nan"), float("inf")])
    def test_fallback_when_rate_out_of_bounds_or_invalid_and_recovers(
        self, client, monkeypatch, bad_rate
    ):
        monkeypatch.setattr(markets_routes, "_fetch_usdhkd_rate", lambda: bad_rate)

        r_bad = client.get("/api/v1/markets/fx")
        assert r_bad.status_code == 200
        body = r_bad.json()
        assert body["pair"] == "USDHKD"
        assert body["rate"] == 7.78
        assert body["inverse_rate"] == round(1.0 / 7.78, 4)
        assert body["source"] == "fallback"
        assert body["cached"] is False
        assert markets_routes._fx_cache is None

        # Next live call recovers without clearing cache manually
        monkeypatch.setattr(markets_routes, "_fetch_usdhkd_rate", lambda: 7.8012)
        r_ok = client.get("/api/v1/markets/fx")
        assert r_ok.status_code == 200
        ok_body = r_ok.json()
        assert ok_body["rate"] == 7.8012
        assert ok_body["inverse_rate"] == round(1.0 / 7.8012, 4)
        assert ok_body["source"] == "yfinance"
        assert ok_body["cached"] is False
        assert markets_routes._fx_cache is not None


# ══════════════════════════════════════════════════════════════════
# Startup cache pre-warm tests: warm_market_caches_async & lifespan
# ══════════════════════════════════════════════════════════════════


class TestWarmMarketCachesAsync:
    @staticmethod
    def _sample_sector_cards(sector_defs: list[dict]) -> list[dict]:
        cards: list[dict] = []
        for sector in sector_defs:
            constituents = sector.get("constituents", [])
            leader = constituents[0] if constituents else sector["instrument"]
            cards.append(
                {
                    "id": sector["id"],
                    "name": sector["name"],
                    "instrument": {
                        "ticker": sector["instrument"],
                        "name": sector.get("instrument_name", sector["instrument"]),
                        "price": 210.5,
                        "change_1w_pct": 1.75,
                        "change_1m_pct": 4.2,
                    },
                    "cap_weighted_change_1w_pct": 2.1,
                    "breadth": {
                        "advancers": max(len(constituents) - 1, 1),
                        "decliners": 1 if len(constituents) > 1 else 0,
                        "total": len(constituents),
                    },
                    "constituent_count": len(constituents),
                    "top_movers": [
                        {
                            "ticker": leader,
                            "price": 150.0,
                            "change_1w_pct": 4.5,
                            "market_cap": 1_000_000_000_000,
                        }
                    ],
                    "bottom_movers": [],
                }
            )
        return cards

    def test_populates_both_caches_concurrently_for_zero_upstream_http_hits(
        self, client, monkeypatch
    ):
        assert FLAGSHIP_WARMUP_TICKERS == (
            "NVDA",
            "MSFT",
            "LLY",
            "0700.HK",
            "9988.HK",
            "1299.HK",
        )

        today = datetime.now(timezone.utc).date()
        index_fixtures = {
            "^GSPC": [7066.0, 7100.0, 7140.0, 7175.0, 7196.26, 7301.33],
            "^NDX": [26313.72, 26500.0, 26900.0, 27100.0, 27407.42, 27826.76],
            "^HSI": [22226.68, 22100.0, 22050.0, 21950.0, 21873.21, 22006.64],
            "^VIX": [23.25, 22.10, 21.40, 20.90, 20.38, 17.39],
        }
        calendar_fixtures = {
            sym: {
                "Earnings Date": [today + timedelta(days=15)],
                "Is Earnings Date Estimate": True,
                "Earnings Average": 2.5,
            }
            for sym in FLAGSHIP_WARMUP_TICKERS
        }

        regime_calls: list[str] = []
        catalyst_calls: list[str] = []
        fx_calls: list[str] = []
        quote_calls: list[list[str]] = []
        sector_calls: list[list[str]] = []
        regime_started = threading.Event()
        catalyst_started = threading.Event()
        saw_concurrent_catalyst = False
        saw_concurrent_regime = False

        def _fake_index_loader(sym: str) -> list[float]:
            nonlocal saw_concurrent_catalyst
            regime_calls.append(sym)
            regime_started.set()
            if catalyst_started.wait(timeout=1.0):
                saw_concurrent_catalyst = True
            return index_fixtures[sym]

        def _fake_calendar_loader(sym: str):
            nonlocal saw_concurrent_regime
            catalyst_calls.append(sym)
            catalyst_started.set()
            if regime_started.wait(timeout=1.0):
                saw_concurrent_regime = True
            return calendar_fixtures.get(sym)

        def _fake_fx_loader() -> float | None:
            fx_calls.append("HKD=X")
            return 7.8056

        def _fake_quote_board(tickers: list[str]) -> list[dict]:
            quote_calls.append(list(tickers))
            return [
                {
                    "ticker": sym,
                    "price": 123.45,
                    "change_1d_pct": 1.25,
                    "change_1w_pct": 3.5,
                    "volume": 1_000_000,
                    "error": None,
                }
                for sym in tickers
            ]

        def _fake_fetch_sectors(sector_defs: list[dict]) -> list[dict]:
            sector_calls.append([s["id"] for s in sector_defs])
            return self._sample_sector_cards(sector_defs)

        monkeypatch.setattr(
            markets_routes, "_load_yfinance_index_history", _fake_index_loader
        )
        monkeypatch.setattr(
            markets_routes, "_load_yfinance_calendar", _fake_calendar_loader
        )
        monkeypatch.setattr(
            markets_routes, "_fetch_usdhkd_rate", _fake_fx_loader
        )
        monkeypatch.setattr(
            markets_routes, "get_quote_board", _fake_quote_board
        )
        monkeypatch.setattr(
            markets_routes, "_fetch_market_sectors", _fake_fetch_sectors
        )

        summary = asyncio.run(warm_market_caches_async())

        assert summary == {
            "regime_indices": 4,
            "catalysts": len(FLAGSHIP_WARMUP_TICKERS),
        }
        assert saw_concurrent_catalyst is True
        assert saw_concurrent_regime is True
        assert markets_routes._regime_cache is not None
        assert set(markets_routes._catalyst_cache.keys()) == set(
            FLAGSHIP_WARMUP_TICKERS
        )
        assert markets_routes._fx_cache is not None
        assert set(markets_routes._QUOTE_CACHE.keys()) == {"us", "hk"}
        assert set(markets_routes._SECTOR_CACHE.keys()) == {"us", "hk"}
        assert len(regime_calls) == 4
        assert len(catalyst_calls) == len(FLAGSHIP_WARMUP_TICKERS)
        assert len(fx_calls) == 1
        assert len(quote_calls) == 2
        assert len(sector_calls) == 2

        # Subsequent HTTP requests must hit the warm caches with 0 extra upstream calls
        r_regime = client.get("/api/v1/markets/regime")
        assert r_regime.status_code == 200
        assert r_regime.json()["regime"] == "risk_on"
        assert len(regime_calls) == 4

        r_catalysts = client.get("/api/v1/markets/catalysts?tickers=NVDA,0700.HK")
        assert r_catalysts.status_code == 200
        assert [row["ticker"] for row in r_catalysts.json()["items"]] == [
            "NVDA",
            "0700.HK",
        ]
        assert len(catalyst_calls) == len(FLAGSHIP_WARMUP_TICKERS)

        r_fx = client.get("/api/v1/markets/fx")
        assert r_fx.status_code == 200
        fx_body = r_fx.json()
        assert fx_body["pair"] == "USDHKD"
        assert fx_body["rate"] == 7.8056
        assert fx_body["source"] == "yfinance"
        assert fx_body["cached"] is True
        assert len(fx_calls) == 1

        r_quotes_us = client.get("/api/v1/markets/quotes?market=us")
        assert r_quotes_us.status_code == 200
        assert r_quotes_us.json()["count"] > 0
        r_quotes_hk = client.get("/api/v1/markets/quotes?market=hk")
        assert r_quotes_hk.status_code == 200
        assert r_quotes_hk.json()["count"] > 0
        assert len(quote_calls) == 2

        r_sectors_us = client.get("/api/v1/markets/sectors?market=us")
        assert r_sectors_us.status_code == 200
        assert len(r_sectors_us.json()["sectors"]) == len(
            markets_routes.MARKETS["us"]["sectors"]
        )
        r_sectors_hk = client.get("/api/v1/markets/sectors?market=hk")
        assert r_sectors_hk.status_code == 200
        assert len(r_sectors_hk.json()["sectors"]) == len(
            markets_routes.MARKETS["hk"]["sectors"]
        )
        assert len(sector_calls) == 2

    def test_degrades_gracefully_when_loaders_or_handlers_raise(self, monkeypatch):
        def _broken_index(_sym: str) -> list[float]:
            raise RuntimeError("Yahoo index unavailable")

        def _broken_calendar(_sym: str):
            raise RuntimeError("Yahoo calendar unavailable")

        def _broken_fx() -> float | None:
            raise RuntimeError("Yahoo FX unavailable")

        def _broken_quotes(_tickers: list[str]) -> list[dict]:
            raise RuntimeError("Yahoo quote board unavailable")

        def _broken_sectors(_sector_defs: list[dict]) -> list[dict]:
            raise RuntimeError("Yahoo sectors unavailable")

        monkeypatch.setattr(
            markets_routes, "_load_yfinance_index_history", _broken_index
        )
        monkeypatch.setattr(
            markets_routes, "_load_yfinance_calendar", _broken_calendar
        )
        monkeypatch.setattr(
            markets_routes, "_fetch_usdhkd_rate", _broken_fx
        )
        monkeypatch.setattr(
            markets_routes, "get_quote_board", _broken_quotes
        )
        monkeypatch.setattr(
            markets_routes, "_fetch_market_sectors", _broken_sectors
        )

        summary = asyncio.run(warm_market_caches_async())
        assert summary["regime_indices"] == 0
        assert summary["catalysts"] == len(FLAGSHIP_WARMUP_TICKERS)
        assert markets_routes._regime_cache is None
        assert markets_routes._catalyst_cache == {}
        assert markets_routes._fx_cache is None
        assert markets_routes._QUOTE_CACHE == {}
        assert markets_routes._SECTOR_CACHE == {}

        # Also verify direct coroutine exceptions are swallowed via gather(return_exceptions=True)
        async def _boom_regime():
            raise RuntimeError("regime handler boom")

        async def _boom_catalysts(tickers: str = ""):
            raise RuntimeError("catalysts handler boom")

        async def _boom_fx():
            raise RuntimeError("fx handler boom")

        async def _boom_quotes(market: str = "us", refresh: bool = False):
            raise RuntimeError(f"quotes handler boom ({market})")

        async def _boom_sectors(market: str = "us"):
            raise RuntimeError(f"sectors handler boom ({market})")

        monkeypatch.setattr(markets_routes, "get_market_regime", _boom_regime)
        monkeypatch.setattr(markets_routes, "get_market_catalysts", _boom_catalysts)
        monkeypatch.setattr(markets_routes, "get_market_fx", _boom_fx)
        monkeypatch.setattr(markets_routes, "get_market_quotes", _boom_quotes)
        monkeypatch.setattr(markets_routes, "get_market_sectors", _boom_sectors)

        summary2 = asyncio.run(warm_market_caches_async())
        assert summary2 == {"regime_indices": 0, "catalysts": 0}
        assert markets_routes._fx_cache is None
        assert markets_routes._QUOTE_CACHE == {}
        assert markets_routes._SECTOR_CACHE == {}

    def test_degrades_gracefully_on_partial_handler_failure(self, monkeypatch):
        today = datetime.now(timezone.utc).date()

        async def _boom_regime():
            raise RuntimeError("regime handler boom")

        monkeypatch.setattr(markets_routes, "get_market_regime", _boom_regime)
        monkeypatch.setattr(
            markets_routes,
            "_load_yfinance_calendar",
            lambda _sym: {"Earnings Date": [today + timedelta(days=12)]},
        )
        monkeypatch.setattr(markets_routes, "_fetch_usdhkd_rate", lambda: 7.7921)
        monkeypatch.setattr(
            markets_routes,
            "get_quote_board",
            lambda tickers: [
                {
                    "ticker": sym,
                    "price": 100.0,
                    "change_1d_pct": 0.5,
                    "change_1w_pct": 1.0,
                    "volume": 500_000,
                    "error": None,
                }
                for sym in tickers
            ],
        )
        monkeypatch.setattr(
            markets_routes,
            "_fetch_market_sectors",
            lambda sector_defs: self._sample_sector_cards(sector_defs),
        )

        summary = asyncio.run(
            warm_market_caches_async(tickers=("NVDA", "0700.HK"))
        )
        assert summary == {"regime_indices": 0, "catalysts": 2}
        assert markets_routes._regime_cache is None
        assert set(markets_routes._catalyst_cache.keys()) == {"NVDA", "0700.HK"}
        assert markets_routes._fx_cache is not None
        assert markets_routes._fx_cache[1]["rate"] == 7.7921
        assert set(markets_routes._QUOTE_CACHE.keys()) == {"us", "hk"}
        assert set(markets_routes._SECTOR_CACHE.keys()) == {"us", "hk"}

    def test_warms_fx_concurrently_and_survives_fx_failure(self, client, monkeypatch):
        today = datetime.now(timezone.utc).date()
        index_fixtures = {
            "^GSPC": [7000.0, 7070.0],
            "^NDX": [25000.0, 25250.0],
            "^HSI": [21000.0, 21105.0],
            "^VIX": [16.5, 16.0],
        }
        fx_started = threading.Event()
        regime_started = threading.Event()
        saw_fx_concurrent_with_regime = False

        def _fake_index_loader(sym: str) -> list[float]:
            nonlocal saw_fx_concurrent_with_regime
            regime_started.set()
            if fx_started.wait(timeout=1.0):
                saw_fx_concurrent_with_regime = True
            return index_fixtures[sym]

        def _failing_fx_loader() -> float | None:
            fx_started.set()
            regime_started.wait(timeout=1.0)
            raise RuntimeError("HKD=X upstream 503")

        monkeypatch.setattr(
            markets_routes, "_load_yfinance_index_history", _fake_index_loader
        )
        monkeypatch.setattr(
            markets_routes,
            "_load_yfinance_calendar",
            lambda _sym: {"Earnings Date": [today + timedelta(days=10)]},
        )
        monkeypatch.setattr(markets_routes, "_fetch_usdhkd_rate", _failing_fx_loader)
        monkeypatch.setattr(
            markets_routes,
            "get_quote_board",
            lambda tickers: [
                {
                    "ticker": sym,
                    "price": 100.0,
                    "change_1d_pct": 0.5,
                    "change_1w_pct": 1.0,
                    "volume": 500_000,
                    "error": None,
                }
                for sym in tickers
            ],
        )
        monkeypatch.setattr(
            markets_routes,
            "_fetch_market_sectors",
            lambda sector_defs: self._sample_sector_cards(sector_defs),
        )

        summary = asyncio.run(warm_market_caches_async(tickers=("NVDA", "0700.HK")))
        assert summary == {"regime_indices": 4, "catalysts": 2}
        assert saw_fx_concurrent_with_regime is True
        assert markets_routes._regime_cache is not None
        assert set(markets_routes._catalyst_cache.keys()) == {"NVDA", "0700.HK"}
        # Failed FX warmup must not poison the FX cache
        assert markets_routes._fx_cache is None

        # Also verify direct exception from get_market_fx never blocks/breaks warmup
        clear_regime_cache()
        clear_catalyst_cache()
        clear_quote_cache()
        clear_sector_cache()

        async def _boom_fx():
            raise RuntimeError("unexpected fx coroutine error")

        monkeypatch.setattr(markets_routes, "get_market_fx", _boom_fx)
        monkeypatch.setattr(
            markets_routes,
            "_load_yfinance_index_history",
            lambda sym: index_fixtures[sym],
        )
        summary_after_boom = asyncio.run(
            warm_market_caches_async(tickers=("NVDA", "0700.HK"))
        )
        assert summary_after_boom == {"regime_indices": 4, "catalysts": 2}
        assert markets_routes._regime_cache is not None
        assert set(markets_routes._catalyst_cache.keys()) == {"NVDA", "0700.HK"}
        assert markets_routes._fx_cache is None

    def test_warms_us_and_hk_quotes_concurrently_and_survives_quote_failure(
        self, client, monkeypatch, caplog
    ):
        today = datetime.now(timezone.utc).date()
        index_fixtures = {
            "^GSPC": [7000.0, 7070.0],
            "^NDX": [25000.0, 25250.0],
            "^HSI": [21000.0, 21105.0],
            "^VIX": [16.5, 16.0],
        }
        quote_calls: list[tuple[str, list[str]]] = []
        us_quotes_started = threading.Event()
        hk_quotes_started = threading.Event()
        saw_hk_concurrent_with_us = False
        saw_us_concurrent_with_hk = False

        def _fake_quote_board(tickers: list[str]) -> list[dict]:
            nonlocal saw_hk_concurrent_with_us, saw_us_concurrent_with_hk
            is_hk = any(sym.endswith(".HK") for sym in tickers)
            market_key = "hk" if is_hk else "us"
            quote_calls.append((market_key, list(tickers)))
            if is_hk:
                hk_quotes_started.set()
                if us_quotes_started.wait(timeout=1.0):
                    saw_us_concurrent_with_hk = True
            else:
                us_quotes_started.set()
                if hk_quotes_started.wait(timeout=1.0):
                    saw_hk_concurrent_with_us = True
            return [
                {
                    "ticker": sym,
                    "price": 388.5 if sym.endswith(".HK") else 150.25,
                    "change_1d_pct": -0.6 if sym.endswith(".HK") else 1.8,
                    "change_1w_pct": 4.2,
                    "volume": 2_500_000,
                    "error": None,
                }
                for sym in tickers
            ]

        monkeypatch.setattr(
            markets_routes,
            "_load_yfinance_index_history",
            lambda sym: index_fixtures[sym],
        )
        monkeypatch.setattr(
            markets_routes,
            "_load_yfinance_calendar",
            lambda _sym: {"Earnings Date": [today + timedelta(days=10)]},
        )
        monkeypatch.setattr(markets_routes, "_fetch_usdhkd_rate", lambda: 7.8012)
        monkeypatch.setattr(markets_routes, "get_quote_board", _fake_quote_board)
        monkeypatch.setattr(
            markets_routes,
            "_fetch_market_sectors",
            lambda sector_defs: self._sample_sector_cards(sector_defs),
        )

        with caplog.at_level(logging.DEBUG, logger="app.api.routes.markets"):
            summary = asyncio.run(warm_market_caches_async(tickers=("NVDA", "0700.HK")))

        assert summary == {"regime_indices": 4, "catalysts": 2}
        assert saw_hk_concurrent_with_us is True
        assert saw_us_concurrent_with_hk is True
        assert set(markets_routes._QUOTE_CACHE.keys()) == {"us", "hk"}
        assert sorted(market_key for market_key, _ in quote_calls) == ["hk", "us"]
        assert any(
            "quotes_us=" in rec.message and "quotes_hk=" in rec.message
            for rec in caplog.records
        )

        # Subsequent HTTP GETs must serve immediately from warm cache without refetching
        r_us = client.get("/api/v1/markets/quotes?market=us")
        assert r_us.status_code == 200
        us_body = r_us.json()
        assert us_body["market"]["id"] == "us"
        assert us_body["count"] == len(us_body["rows"]) > 0
        assert any(
            row["ticker"] == "NVDA" and row["price"] == 150.25
            for row in us_body["rows"]
        )

        r_hk = client.get("/api/v1/markets/quotes?market=hk")
        assert r_hk.status_code == 200
        hk_body = r_hk.json()
        assert hk_body["market"]["id"] == "hk"
        assert hk_body["count"] == len(hk_body["rows"]) > 0
        assert any(
            row["ticker"] == "0700.HK" and row["price"] == 388.5
            for row in hk_body["rows"]
        )
        assert len(quote_calls) == 2

        # If get_quote_board raises, warmup still succeeds cleanly for regime, catalysts & FX
        clear_regime_cache()
        clear_catalyst_cache()
        clear_fx_cache()
        clear_quote_cache()
        clear_sector_cache()

        def _failing_quote_board(_tickers: list[str]) -> list[dict]:
            raise RuntimeError("Yahoo Finance quote board 503")

        monkeypatch.setattr(markets_routes, "get_quote_board", _failing_quote_board)

        summary_after_fail = asyncio.run(
            warm_market_caches_async(tickers=("NVDA", "0700.HK"))
        )
        assert summary_after_fail == {"regime_indices": 4, "catalysts": 2}
        assert markets_routes._regime_cache is not None
        assert set(markets_routes._catalyst_cache.keys()) == {"NVDA", "0700.HK"}
        assert markets_routes._fx_cache is not None
        assert markets_routes._fx_cache[1]["rate"] == 7.8012
        assert markets_routes._QUOTE_CACHE == {}

        # Partial failure (US fails, HK succeeds) still warms HK without poisoning US
        clear_regime_cache()
        clear_catalyst_cache()
        clear_fx_cache()
        clear_quote_cache()
        clear_sector_cache()

        def _us_only_failing_quote_board(tickers: list[str]) -> list[dict]:
            if not any(sym.endswith(".HK") for sym in tickers):
                raise RuntimeError("US quote board timeout")
            return [
                {
                    "ticker": sym,
                    "price": 388.5,
                    "change_1d_pct": 0.4,
                    "change_1w_pct": 1.2,
                    "volume": 1_000_000,
                    "error": None,
                }
                for sym in tickers
            ]

        monkeypatch.setattr(
            markets_routes, "get_quote_board", _us_only_failing_quote_board
        )

        summary_partial = asyncio.run(
            warm_market_caches_async(tickers=("NVDA", "0700.HK"))
        )
        assert summary_partial == {"regime_indices": 4, "catalysts": 2}
        assert set(markets_routes._QUOTE_CACHE.keys()) == {"hk"}
        assert markets_routes._regime_cache is not None
        assert set(markets_routes._catalyst_cache.keys()) == {"NVDA", "0700.HK"}
        assert markets_routes._fx_cache is not None

    async def test_warms_us_and_hk_sectors_concurrently_and_serves_warm_cache(
        self, monkeypatch, caplog
    ):
        assert "sectors:us" in markets_routes._WARMUP_SINGLE_FLIGHT_KEYS
        assert "sectors:hk" in markets_routes._WARMUP_SINGLE_FLIGHT_KEYS

        today = datetime.now(timezone.utc).date()
        index_fixtures = {
            "^GSPC": [7000.0, 7070.0],
            "^NDX": [25000.0, 25250.0],
            "^HSI": [21000.0, 21105.0],
            "^VIX": [16.5, 16.0],
        }
        sector_calls: list[tuple[str, list[str]]] = []
        us_sectors_started = threading.Event()
        hk_sectors_started = threading.Event()
        saw_hk_concurrent_with_us = False
        saw_us_concurrent_with_hk = False

        def _fake_fetch_sectors(sector_defs: list[dict]) -> list[dict]:
            nonlocal saw_hk_concurrent_with_us, saw_us_concurrent_with_hk
            is_hk = any(s["id"].startswith("hk_") for s in sector_defs)
            market_key = "hk" if is_hk else "us"
            sector_calls.append((market_key, [s["id"] for s in sector_defs]))
            if is_hk:
                hk_sectors_started.set()
                if us_sectors_started.wait(timeout=1.0):
                    saw_us_concurrent_with_hk = True
            else:
                us_sectors_started.set()
                if hk_sectors_started.wait(timeout=1.0):
                    saw_hk_concurrent_with_us = True
            return self._sample_sector_cards(sector_defs)

        monkeypatch.setattr(
            markets_routes,
            "_load_yfinance_index_history",
            lambda sym: index_fixtures[sym],
        )
        monkeypatch.setattr(
            markets_routes,
            "_load_yfinance_calendar",
            lambda _sym: {"Earnings Date": [today + timedelta(days=10)]},
        )
        monkeypatch.setattr(markets_routes, "_fetch_usdhkd_rate", lambda: 7.8012)
        monkeypatch.setattr(
            markets_routes,
            "get_quote_board",
            lambda tickers: [
                {
                    "ticker": sym,
                    "price": 150.0,
                    "change_1d_pct": 1.0,
                    "change_1w_pct": 2.0,
                    "volume": 1_000_000,
                    "error": None,
                }
                for sym in tickers
            ],
        )
        monkeypatch.setattr(
            markets_routes, "_fetch_market_sectors", _fake_fetch_sectors
        )

        with caplog.at_level(logging.DEBUG, logger="app.api.routes.markets"):
            summary = await warm_market_caches_async(tickers=("NVDA", "0700.HK"))

        expected_us_count = len(markets_routes.MARKETS["us"]["sectors"])
        expected_hk_count = len(markets_routes.MARKETS["hk"]["sectors"])
        assert summary == {"regime_indices": 4, "catalysts": 2}
        assert saw_hk_concurrent_with_us is True
        assert saw_us_concurrent_with_hk is True
        assert sorted(market_key for market_key, _ in sector_calls) == ["hk", "us"]
        assert set(markets_routes._SECTOR_CACHE.keys()) == {"us", "hk"}
        assert len(markets_routes._SECTOR_CACHE["us"][1]) == expected_us_count
        assert len(markets_routes._SECTOR_CACHE["hk"][1]) == expected_hk_count
        assert markets_routes._INFLIGHT_TASKS == {}
        assert any(
            f"sectors_us={expected_us_count}" in rec.message
            and f"sectors_hk={expected_hk_count}" in rec.message
            for rec in caplog.records
        )

        # Follow-up sector reads hit warm cache with zero extra upstream calls
        warm_us = await get_market_sectors(market="us")
        warm_hk = await get_market_sectors(market="hk")
        assert warm_us["market"]["id"] == "us"
        assert len(warm_us["sectors"]) == expected_us_count
        assert warm_hk["market"]["id"] == "hk"
        assert len(warm_hk["sectors"]) == expected_hk_count
        assert len(sector_calls) == 2

    async def test_warms_sectors_degrades_gracefully_when_sector_fetch_raises(
        self, monkeypatch, caplog
    ):
        today = datetime.now(timezone.utc).date()
        index_fixtures = {
            "^GSPC": [7000.0, 7070.0],
            "^NDX": [25000.0, 25250.0],
            "^HSI": [21000.0, 21105.0],
            "^VIX": [16.5, 16.0],
        }
        monkeypatch.setattr(
            markets_routes,
            "_load_yfinance_index_history",
            lambda sym: index_fixtures[sym],
        )
        monkeypatch.setattr(
            markets_routes,
            "_load_yfinance_calendar",
            lambda _sym: {"Earnings Date": [today + timedelta(days=10)]},
        )
        monkeypatch.setattr(markets_routes, "_fetch_usdhkd_rate", lambda: 7.8012)
        monkeypatch.setattr(
            markets_routes,
            "get_quote_board",
            lambda tickers: [
                {
                    "ticker": sym,
                    "price": 150.0,
                    "change_1d_pct": 1.0,
                    "change_1w_pct": 2.0,
                    "volume": 1_000_000,
                    "error": None,
                }
                for sym in tickers
            ],
        )

        expected_us_count = len(markets_routes.MARKETS["us"]["sectors"])
        expected_hk_count = len(markets_routes.MARKETS["hk"]["sectors"])

        # 1. Partial failure: US sectors raises, HK sectors succeeds
        def _us_failing_sectors(sector_defs: list[dict]) -> list[dict]:
            if not any(s["id"].startswith("hk_") for s in sector_defs):
                raise RuntimeError("US sector breadth 503")
            return self._sample_sector_cards(sector_defs)

        monkeypatch.setattr(
            markets_routes, "_fetch_market_sectors", _us_failing_sectors
        )
        with caplog.at_level(logging.DEBUG, logger="app.api.routes.markets"):
            summary_us_fail = await warm_market_caches_async(tickers=("NVDA", "0700.HK"))

        assert summary_us_fail == {"regime_indices": 4, "catalysts": 2}
        assert set(markets_routes._SECTOR_CACHE.keys()) == {"hk"}
        assert "us" not in markets_routes._SECTOR_CACHE
        assert markets_routes._INFLIGHT_TASKS == {}
        assert markets_routes._regime_cache is not None
        assert set(markets_routes._catalyst_cache.keys()) == {"NVDA", "0700.HK"}
        assert markets_routes._fx_cache is not None
        assert set(markets_routes._QUOTE_CACHE.keys()) == {"us", "hk"}
        assert any(
            "Market US sectors warmup failed" in rec.message for rec in caplog.records
        )
        assert any(
            "sectors_us=0" in rec.message
            and f"sectors_hk={expected_hk_count}" in rec.message
            for rec in caplog.records
        )

        # 2. Partial failure: HK sectors raises, US sectors succeeds
        clear_regime_cache()
        clear_catalyst_cache()
        clear_fx_cache()
        clear_quote_cache()
        clear_sector_cache()
        caplog.clear()

        def _hk_failing_sectors(sector_defs: list[dict]) -> list[dict]:
            if any(s["id"].startswith("hk_") for s in sector_defs):
                raise RuntimeError("HK sector breadth 503")
            return self._sample_sector_cards(sector_defs)

        monkeypatch.setattr(
            markets_routes, "_fetch_market_sectors", _hk_failing_sectors
        )
        with caplog.at_level(logging.DEBUG, logger="app.api.routes.markets"):
            summary_hk_fail = await warm_market_caches_async(tickers=("NVDA", "0700.HK"))

        assert summary_hk_fail == {"regime_indices": 4, "catalysts": 2}
        assert set(markets_routes._SECTOR_CACHE.keys()) == {"us"}
        assert "hk" not in markets_routes._SECTOR_CACHE
        assert markets_routes._INFLIGHT_TASKS == {}
        assert any(
            "Market HK sectors warmup failed" in rec.message for rec in caplog.records
        )
        assert any(
            f"sectors_us={expected_us_count}" in rec.message
            and "sectors_hk=0" in rec.message
            for rec in caplog.records
        )

        # 3. Both sector fetches raise -> other 4 market caches still warm cleanly
        clear_regime_cache()
        clear_catalyst_cache()
        clear_fx_cache()
        clear_quote_cache()
        clear_sector_cache()

        def _both_failing_sectors(_sector_defs: list[dict]) -> list[dict]:
            raise RuntimeError("All sector breadth unavailable")

        monkeypatch.setattr(
            markets_routes, "_fetch_market_sectors", _both_failing_sectors
        )
        summary_both_fail = await warm_market_caches_async(tickers=("NVDA", "0700.HK"))

        assert summary_both_fail == {"regime_indices": 4, "catalysts": 2}
        assert markets_routes._SECTOR_CACHE == {}
        assert markets_routes._INFLIGHT_TASKS == {}
        assert markets_routes._regime_cache is not None
        assert set(markets_routes._catalyst_cache.keys()) == {"NVDA", "0700.HK"}
        assert markets_routes._fx_cache is not None
        assert set(markets_routes._QUOTE_CACHE.keys()) == {"us", "hk"}

    async def test_degrades_gracefully_on_timeout(self, monkeypatch):
        release = threading.Event()

        def _slow_index(_sym: str) -> list[float]:
            release.wait(timeout=2.0)
            return [100.0, 101.0]

        def _slow_calendar(_sym: str):
            release.wait(timeout=2.0)
            return {"Earnings Date": [date(2027, 1, 15)]}

        def _slow_fx() -> float | None:
            release.wait(timeout=2.0)
            return 7.79

        def _slow_quotes(_tickers: list[str]) -> list[dict]:
            release.wait(timeout=2.0)
            return []

        def _slow_sectors(_sector_defs: list[dict]) -> list[dict]:
            release.wait(timeout=2.0)
            return []

        monkeypatch.setattr(
            markets_routes, "_load_yfinance_index_history", _slow_index
        )
        monkeypatch.setattr(
            markets_routes, "_load_yfinance_calendar", _slow_calendar
        )
        monkeypatch.setattr(markets_routes, "_fetch_usdhkd_rate", _slow_fx)
        monkeypatch.setattr(markets_routes, "get_quote_board", _slow_quotes)
        monkeypatch.setattr(markets_routes, "_fetch_market_sectors", _slow_sectors)

        started = time.perf_counter()
        try:
            summary = await warm_market_caches_async(timeout_seconds=0.01)
            elapsed = time.perf_counter() - started
        finally:
            release.set()

        assert summary == {"regime_indices": 0, "catalysts": 0}
        assert elapsed < 0.5
        assert markets_routes._regime_cache is None
        assert markets_routes._catalyst_cache == {}
        assert markets_routes._fx_cache is None
        assert markets_routes._QUOTE_CACHE == {}
        assert markets_routes._SECTOR_CACHE == {}

    async def test_lifespan_gating_and_shutdown_cancellation(self, monkeypatch):
        from contextlib import ExitStack

        import app.main as app_main

        def _lifespan_stack() -> ExitStack:
            stack = ExitStack()
            stack.enter_context(patch("app.main.init_engine", return_value=None))
            stack.enter_context(
                patch("app.main.create_all_tables", new_callable=AsyncMock)
            )
            stack.enter_context(
                patch(
                    "app.main.agent_repo.ensure_builtin_agents_for_engine",
                    new_callable=AsyncMock,
                )
            )
            stack.enter_context(
                patch("app.main._reconcile_orphaned_runs", new_callable=AsyncMock)
            )
            stack.enter_context(
                patch("app.main.dispose_engine", new_callable=AsyncMock)
            )
            stack.enter_context(patch("app.main.start_scheduler"))
            stack.enter_context(patch("app.main.stop_scheduler"))
            return stack

        # 1. Under pytest (PYTEST_CURRENT_TEST set), warmup is skipped
        mock_warmup = AsyncMock(return_value={"regime_indices": 4, "catalysts": 6})
        monkeypatch.setattr(app_main, "warm_market_caches_async", mock_warmup)
        with _lifespan_stack():
            async with app_main.lifespan(app_main.app):
                await asyncio.sleep(0)
        assert mock_warmup.await_count == 0

        # 2. Outside pytest but with SKIP_MARKET_WARMUP=true, warmup is skipped
        monkeypatch.delenv("PYTEST_CURRENT_TEST", raising=False)
        monkeypatch.setenv("SKIP_MARKET_WARMUP", "true")
        with _lifespan_stack():
            async with app_main.lifespan(app_main.app):
                await asyncio.sleep(0)
        assert mock_warmup.await_count == 0

        # 3. Normal server boot schedules non-blocking warmup and cancels on shutdown
        monkeypatch.delenv("SKIP_MARKET_WARMUP", raising=False)
        started = asyncio.Event()
        cancelled = False

        async def _blocking_warmup() -> dict[str, int]:
            nonlocal cancelled
            started.set()
            try:
                await asyncio.Future()
            except asyncio.CancelledError:
                cancelled = True
                raise
            return {"regime_indices": 0, "catalysts": 0}

        monkeypatch.setattr(app_main, "warm_market_caches_async", _blocking_warmup)
        with _lifespan_stack():
            async with app_main.lifespan(app_main.app):
                await asyncio.wait_for(started.wait(), timeout=1.0)
                assert cancelled is False
        assert cancelled is True


# ══════════════════════════════════════════════════════════════════
# Single-flight request coalescing tests: regime, fx, quotes, sectors, catalysts
# ══════════════════════════════════════════════════════════════════


class TestSingleFlightCoalescing:
    @staticmethod
    def _sample_regime_indices() -> list[dict]:
        return [
            {
                "symbol": "^GSPC",
                "label": "S&P 500",
                "market": "us",
                "last": 7301.33,
                "change_1d_pct": 1.46,
                "change_5d_pct": 3.33,
            },
            {
                "symbol": "^NDX",
                "label": "Nasdaq 100",
                "market": "us",
                "last": 27826.76,
                "change_1d_pct": 1.53,
                "change_5d_pct": 5.75,
            },
            {
                "symbol": "^HSI",
                "label": "Hang Seng",
                "market": "hk",
                "last": 22006.64,
                "change_1d_pct": 0.61,
                "change_5d_pct": -0.99,
            },
            {
                "symbol": "^VIX",
                "label": "VIX",
                "market": "vol",
                "last": 17.39,
                "change_1d_pct": -14.67,
                "change_5d_pct": -25.2,
            },
        ]

    async def test_regime_coalesces_concurrent_cold_calls_and_clones_responses(
        self, monkeypatch
    ):
        loop = asyncio.get_running_loop()
        call_count = 0
        started = asyncio.Event()
        release = threading.Event()

        def _fake_fetch_regime_indices() -> list[dict]:
            nonlocal call_count
            call_count += 1
            loop.call_soon_threadsafe(started.set)
            release.wait(timeout=2.0)
            return self._sample_regime_indices()

        monkeypatch.setattr(
            markets_routes, "_fetch_regime_indices", _fake_fetch_regime_indices
        )

        tasks = [asyncio.create_task(get_market_regime()) for _ in range(5)]
        try:
            await asyncio.wait_for(started.wait(), timeout=2.0)
            await asyncio.sleep(0)
            assert "regime" in markets_routes._INFLIGHT_TASKS
            assert call_count == 1
        finally:
            release.set()

        results = await asyncio.gather(*tasks)

        assert call_count == 1
        assert "regime" not in markets_routes._INFLIGHT_TASKS
        assert len(results) == 5
        for payload in results:
            assert set(payload.keys()) == EXPECTED_REGIME_KEYS
            assert payload["regime"] == "risk_on"
            assert payload == results[0]

        # Mutating one caller's response must not leak to sibling callers or cache
        results[0]["regime"] = "mutated"
        results[0]["indices"][0]["last"] = -999.0
        results[0]["indices"].append({"symbol": "EXTRA"})

        assert results[1]["regime"] == "risk_on"
        assert results[1]["indices"][0]["last"] == 7301.33
        assert len(results[1]["indices"]) == 4
        assert markets_routes._regime_cache is not None
        assert markets_routes._regime_cache[1]["regime"] == "risk_on"
        assert markets_routes._regime_cache[1]["indices"][0]["last"] == 7301.33
        assert len(markets_routes._regime_cache[1]["indices"]) == 4

    async def test_fx_coalesces_concurrent_cold_calls_and_preserves_cache_flags(
        self, monkeypatch
    ):
        loop = asyncio.get_running_loop()
        call_count = 0
        started = asyncio.Event()
        release = threading.Event()

        def _fake_fetch_usdhkd_rate() -> float | None:
            nonlocal call_count
            call_count += 1
            loop.call_soon_threadsafe(started.set)
            release.wait(timeout=2.0)
            return 7.8042

        monkeypatch.setattr(
            markets_routes, "_fetch_usdhkd_rate", _fake_fetch_usdhkd_rate
        )

        tasks = [asyncio.create_task(get_market_fx()) for _ in range(5)]
        try:
            await asyncio.wait_for(started.wait(), timeout=2.0)
            await asyncio.sleep(0)
            assert "fx" in markets_routes._INFLIGHT_TASKS
            assert call_count == 1
        finally:
            release.set()

        results = await asyncio.gather(*tasks)

        assert call_count == 1
        assert "fx" not in markets_routes._INFLIGHT_TASKS
        assert len(results) == 5
        for payload in results:
            assert set(payload.keys()) == EXPECTED_FX_KEYS
            assert payload["pair"] == "USDHKD"
            assert payload["rate"] == 7.8042
            assert payload["source"] == "yfinance"
            assert payload["cached"] is False
            assert payload == results[0]

        # Shallow-copy isolation across coalesced callers and cache
        results[0]["rate"] = -1.0
        assert results[1]["rate"] == 7.8042
        assert markets_routes._fx_cache is not None
        assert markets_routes._fx_cache[1]["rate"] == 7.8042

        # Subsequent TTL cache hit sets cached=True with zero additional fetches
        follow_up = await get_market_fx()
        assert call_count == 1
        assert follow_up["cached"] is True
        assert follow_up["rate"] == 7.8042

    async def test_quotes_coalesces_concurrent_cold_calls_and_refresh_bypasses(
        self, monkeypatch
    ):
        loop = asyncio.get_running_loop()
        call_count = 0
        price_value = 150.0
        started = asyncio.Event()
        release = threading.Event()
        block_next_call = True

        def _fake_quote_board(tickers: list[str]) -> list[dict]:
            nonlocal call_count, block_next_call
            call_count += 1
            should_block = block_next_call
            if should_block:
                block_next_call = False
                loop.call_soon_threadsafe(started.set)
                release.wait(timeout=2.0)
            return [
                {
                    "ticker": sym,
                    "price": price_value,
                    "change_1d_pct": 1.25,
                    "change_1w_pct": 3.5,
                    "volume": 1_000_000,
                    "error": None,
                }
                for sym in tickers
            ]

        monkeypatch.setattr(markets_routes, "get_quote_board", _fake_quote_board)

        tasks = [
            asyncio.create_task(get_market_quotes(market="us", refresh=False))
            for _ in range(5)
        ]
        try:
            await asyncio.wait_for(started.wait(), timeout=2.0)
            await asyncio.sleep(0)
            assert "quotes:us" in markets_routes._INFLIGHT_TASKS
            assert call_count == 1
        finally:
            release.set()

        results = await asyncio.gather(*tasks)

        assert call_count == 1
        assert "quotes:us" not in markets_routes._INFLIGHT_TASKS
        assert len(results) == 5
        for payload in results:
            assert payload["market"]["id"] == "us"
            assert payload["count"] > 0
            assert payload == results[0]

        # Mutating one caller's response (including nested sectors list) must not leak
        results[0]["rows"][0]["price"] = -1.0
        results[0]["rows"][0]["sectors"].append("MUTATED")
        results[0]["rows"].clear()

        assert len(results[1]["rows"]) == results[1]["count"]
        assert results[1]["rows"][0]["price"] == 150.0
        assert "MUTATED" not in results[1]["rows"][0]["sectors"]

        # refresh=True bypasses the warm cache and forces a fresh fetch
        price_value = 212.5
        refreshed = await get_market_quotes(market="us", refresh=True)
        assert call_count == 2
        assert refreshed["rows"][0]["price"] == 212.5

        # refresh=True also bypasses an active in-flight refresh=False task
        clear_quote_cache()
        started.clear()
        release.clear()
        block_next_call = True
        price_value = 300.0

        inflight_call = asyncio.create_task(
            get_market_quotes(market="us", refresh=False)
        )
        try:
            await asyncio.wait_for(started.wait(), timeout=2.0)
            await asyncio.sleep(0)
            assert "quotes:us" in markets_routes._INFLIGHT_TASKS
            assert call_count == 3

            price_value = 333.0
            forced = await get_market_quotes(market="us", refresh=True)
            assert call_count == 4
            assert forced["rows"][0]["price"] == 333.0
        finally:
            release.set()

        coalesced_res = await inflight_call
        assert coalesced_res["count"] > 0
        assert "quotes:us" not in markets_routes._INFLIGHT_TASKS

    async def test_exception_cleans_up_inflight_key_for_subsequent_retry(
        self, monkeypatch
    ):
        loop = asyncio.get_running_loop()

        # 1. Regime: shared fetch raises -> all callers fail, key cleaned up, retry succeeds
        regime_state = {"calls": 0, "fail": True}
        regime_started = asyncio.Event()
        regime_release = threading.Event()

        def _flaky_regime_indices() -> list[dict]:
            regime_state["calls"] += 1
            if regime_state["fail"]:
                loop.call_soon_threadsafe(regime_started.set)
                regime_release.wait(timeout=2.0)
                raise RuntimeError("Yahoo regime 503")
            return self._sample_regime_indices()

        monkeypatch.setattr(
            markets_routes, "_fetch_regime_indices", _flaky_regime_indices
        )

        regime_tasks = [asyncio.create_task(get_market_regime()) for _ in range(3)]
        try:
            await asyncio.wait_for(regime_started.wait(), timeout=2.0)
            await asyncio.sleep(0)
            assert "regime" in markets_routes._INFLIGHT_TASKS
        finally:
            regime_release.set()

        regime_outcomes = await asyncio.gather(*regime_tasks, return_exceptions=True)
        assert regime_state["calls"] == 1
        assert all(isinstance(out, RuntimeError) for out in regime_outcomes)
        assert "regime" not in markets_routes._INFLIGHT_TASKS
        assert markets_routes._regime_cache is None

        regime_state["fail"] = False
        recovered_regime = await get_market_regime()
        assert regime_state["calls"] == 2
        assert recovered_regime["regime"] == "risk_on"
        assert markets_routes._regime_cache is not None

        # 2. Quotes: shared fetch raises -> all callers fail, key cleaned up, retry succeeds
        quote_state = {"calls": 0, "fail": True}
        quote_started = asyncio.Event()
        quote_release = threading.Event()

        def _flaky_quote_board(tickers: list[str]) -> list[dict]:
            quote_state["calls"] += 1
            if quote_state["fail"]:
                loop.call_soon_threadsafe(quote_started.set)
                quote_release.wait(timeout=2.0)
                raise RuntimeError("Yahoo quote board 503")
            return [
                {
                    "ticker": sym,
                    "price": 188.0,
                    "change_1d_pct": 0.9,
                    "change_1w_pct": 2.1,
                    "volume": 900_000,
                    "error": None,
                }
                for sym in tickers
            ]

        monkeypatch.setattr(markets_routes, "get_quote_board", _flaky_quote_board)

        quote_tasks = [
            asyncio.create_task(get_market_quotes(market="us", refresh=False))
            for _ in range(3)
        ]
        try:
            await asyncio.wait_for(quote_started.wait(), timeout=2.0)
            await asyncio.sleep(0)
            assert "quotes:us" in markets_routes._INFLIGHT_TASKS
        finally:
            quote_release.set()

        quote_outcomes = await asyncio.gather(*quote_tasks, return_exceptions=True)
        assert quote_state["calls"] == 1
        assert all(isinstance(out, RuntimeError) for out in quote_outcomes)
        assert "quotes:us" not in markets_routes._INFLIGHT_TASKS
        assert "us" not in markets_routes._QUOTE_CACHE

        quote_state["fail"] = False
        recovered_quotes = await get_market_quotes(market="us", refresh=False)
        assert quote_state["calls"] == 2
        assert recovered_quotes["count"] > 0
        assert recovered_quotes["rows"][0]["price"] == 188.0
        assert "us" in markets_routes._QUOTE_CACHE

        # 3. FX: coalesced upstream error returns fallback, cleans key, retry recovers
        fx_state = {"calls": 0, "fail": True}
        fx_started = asyncio.Event()
        fx_release = threading.Event()

        def _flaky_fx() -> float | None:
            fx_state["calls"] += 1
            if fx_state["fail"]:
                loop.call_soon_threadsafe(fx_started.set)
                fx_release.wait(timeout=2.0)
                raise RuntimeError("Yahoo FX 503")
            return 7.7985

        monkeypatch.setattr(markets_routes, "_fetch_usdhkd_rate", _flaky_fx)

        fx_tasks = [asyncio.create_task(get_market_fx()) for _ in range(3)]
        try:
            await asyncio.wait_for(fx_started.wait(), timeout=2.0)
            await asyncio.sleep(0)
            assert "fx" in markets_routes._INFLIGHT_TASKS
        finally:
            fx_release.set()

        fx_fallback = await asyncio.gather(*fx_tasks)
        assert fx_state["calls"] == 1
        assert all(row["source"] == "fallback" for row in fx_fallback)
        assert "fx" not in markets_routes._INFLIGHT_TASKS
        assert markets_routes._fx_cache is None

        fx_state["fail"] = False
        recovered_fx = await get_market_fx()
        assert fx_state["calls"] == 2
        assert recovered_fx["source"] == "yfinance"
        assert recovered_fx["rate"] == 7.7985

    async def test_cancelling_one_caller_does_not_cancel_shared_task_for_siblings(
        self, monkeypatch
    ):
        loop = asyncio.get_running_loop()
        call_count = 0
        started = asyncio.Event()
        release = threading.Event()

        def _slow_regime() -> list[dict]:
            nonlocal call_count
            call_count += 1
            loop.call_soon_threadsafe(started.set)
            release.wait(timeout=2.0)
            return self._sample_regime_indices()

        monkeypatch.setattr(markets_routes, "_fetch_regime_indices", _slow_regime)

        t1 = asyncio.create_task(get_market_regime())
        t2 = asyncio.create_task(get_market_regime())
        t3 = asyncio.create_task(get_market_regime())
        try:
            await asyncio.wait_for(started.wait(), timeout=2.0)
            await asyncio.sleep(0)
            shared_task = markets_routes._INFLIGHT_TASKS["regime"]

            t1.cancel()
            with pytest.raises(asyncio.CancelledError):
                await t1

            assert not shared_task.cancelled()
            assert not shared_task.done()
        finally:
            release.set()

        r2, r3 = await asyncio.gather(t2, t3)
        assert call_count == 1
        assert r2 == r3
        assert r2["regime"] == "risk_on"
        assert "regime" not in markets_routes._INFLIGHT_TASKS

    def test_stale_cross_loop_task_is_ignored_safely(self, monkeypatch):
        other_loop = asyncio.new_event_loop()
        stale_task: asyncio.Task[object] | None = None
        try:
            async def _make_stale_task() -> asyncio.Task[object]:
                return asyncio.create_task(asyncio.sleep(10.0))

            stale_task = other_loop.run_until_complete(_make_stale_task())
            markets_routes._INFLIGHT_TASKS["regime"] = stale_task

            calls = 0

            def _fresh_regime() -> list[dict]:
                nonlocal calls
                calls += 1
                return self._sample_regime_indices()

            monkeypatch.setattr(markets_routes, "_fetch_regime_indices", _fresh_regime)

            payload = asyncio.run(get_market_regime())
            assert calls == 1
            assert payload["regime"] == "risk_on"
            assert "regime" not in markets_routes._INFLIGHT_TASKS
        finally:
            if stale_task is not None and not stale_task.done():
                stale_task.cancel()
                other_loop.run_until_complete(
                    asyncio.gather(stale_task, return_exceptions=True)
                )
            other_loop.close()

    async def test_warmup_shutdown_cancellation_cleans_up_orphaned_inflight_tasks(
        self, monkeypatch
    ):
        loop = asyncio.get_running_loop()
        release = threading.Event()
        regime_hit = asyncio.Event()
        fx_hit = asyncio.Event()
        us_hit = asyncio.Event()
        hk_hit = asyncio.Event()
        sectors_us_hit = asyncio.Event()
        sectors_hk_hit = asyncio.Event()

        def _slow_regime() -> list[dict]:
            loop.call_soon_threadsafe(regime_hit.set)
            release.wait(timeout=2.0)
            return self._sample_regime_indices()

        def _slow_fx() -> float | None:
            loop.call_soon_threadsafe(fx_hit.set)
            release.wait(timeout=2.0)
            return 7.79

        def _slow_quotes(tickers: list[str]) -> list[dict]:
            if any(sym.endswith(".HK") for sym in tickers):
                loop.call_soon_threadsafe(hk_hit.set)
            else:
                loop.call_soon_threadsafe(us_hit.set)
            release.wait(timeout=2.0)
            return []

        def _slow_sectors(sector_defs: list[dict]) -> list[dict]:
            if any(s["id"].startswith("hk_") for s in sector_defs):
                loop.call_soon_threadsafe(sectors_hk_hit.set)
            else:
                loop.call_soon_threadsafe(sectors_us_hit.set)
            release.wait(timeout=2.0)
            return []

        def _slow_cal(_sym: str):
            release.wait(timeout=2.0)
            return None

        monkeypatch.setattr(markets_routes, "_fetch_regime_indices", _slow_regime)
        monkeypatch.setattr(markets_routes, "_fetch_usdhkd_rate", _slow_fx)
        monkeypatch.setattr(markets_routes, "get_quote_board", _slow_quotes)
        monkeypatch.setattr(markets_routes, "_fetch_market_sectors", _slow_sectors)
        monkeypatch.setattr(markets_routes, "_load_yfinance_calendar", _slow_cal)

        warmup = asyncio.create_task(
            warm_market_caches_async(tickers=("NVDA",), timeout_seconds=10.0)
        )
        try:
            await asyncio.wait_for(
                asyncio.gather(
                    regime_hit.wait(),
                    fx_hit.wait(),
                    us_hit.wait(),
                    hk_hit.wait(),
                    sectors_us_hit.wait(),
                    sectors_hk_hit.wait(),
                ),
                timeout=2.0,
            )
            await asyncio.sleep(0)
            assert {
                "regime",
                "fx",
                "quotes:us",
                "quotes:hk",
                "sectors:us",
                "sectors:hk",
            }.issubset(markets_routes._INFLIGHT_TASKS.keys())

            warmup.cancel()
            with pytest.raises(asyncio.CancelledError):
                await warmup

            assert markets_routes._INFLIGHT_TASKS == {}
        finally:
            release.set()

    @staticmethod
    def _sample_sector_card(sector: dict) -> dict:
        constituents = sector.get("constituents", [])
        leader_ticker = constituents[0] if constituents else sector["instrument"]
        laggard_ticker = constituents[-1] if constituents else sector["instrument"]
        return {
            "id": sector["id"],
            "name": sector["name"],
            "instrument": {
                "ticker": sector["instrument"],
                "name": sector.get("instrument_name", sector["instrument"]),
                "price": 225.5,
                "change_1w_pct": 2.4,
                "change_1m_pct": 6.1,
            },
            "cap_weighted_change_1w_pct": 2.85,
            "breadth": {
                "advancers": max(len(constituents) - 2, 1),
                "decliners": 2 if len(constituents) > 2 else 0,
                "total": len(constituents),
            },
            "constituent_count": len(constituents),
            "top_movers": [
                {
                    "ticker": leader_ticker,
                    "price": 140.0,
                    "change_1w_pct": 5.2,
                    "market_cap": 3_400_000_000_000,
                }
            ],
            "bottom_movers": [
                {
                    "ticker": laggard_ticker,
                    "price": 24.0,
                    "change_1w_pct": -1.8,
                    "market_cap": 105_000_000_000,
                }
            ],
        }

    async def test_sectors_coalesces_concurrent_cold_calls_and_isolates_mutations(
        self, monkeypatch
    ):
        loop = asyncio.get_running_loop()
        call_count = 0
        started = asyncio.Event()
        release = threading.Event()

        def _fake_fetch_market_sectors(sector_defs: list[dict]) -> list[dict]:
            nonlocal call_count
            call_count += 1
            loop.call_soon_threadsafe(started.set)
            release.wait(timeout=2.0)
            return [self._sample_sector_card(s) for s in sector_defs]

        monkeypatch.setattr(
            markets_routes, "_fetch_market_sectors", _fake_fetch_market_sectors
        )

        tasks = [
            asyncio.create_task(get_market_sectors(market="us")) for _ in range(5)
        ]
        try:
            await asyncio.wait_for(started.wait(), timeout=2.0)
            await asyncio.sleep(0)
            assert "sectors:us" in markets_routes._INFLIGHT_TASKS
            assert call_count == 1
        finally:
            release.set()

        results = await asyncio.gather(*tasks)

        assert call_count == 1
        assert "sectors:us" not in markets_routes._INFLIGHT_TASKS
        assert "us" in markets_routes._SECTOR_CACHE
        assert len(results) == 5
        expected_sector_count = len(markets_routes.MARKETS["us"]["sectors"])
        for payload in results:
            assert payload["market"] == {
                "id": "us",
                "name": "United States",
                "currency": "USD",
            }
            assert len(payload["sectors"]) == expected_sector_count
            assert payload == results[0]

        # Mutating one caller's response (including nested instrument, breadth,
        # top_movers, and bottom_movers) must never leak to siblings or cache.
        original_name = results[1]["sectors"][0]["name"]
        original_top_ticker = results[1]["sectors"][0]["top_movers"][0]["ticker"]
        original_bottom_ticker = results[1]["sectors"][0]["bottom_movers"][0]["ticker"]
        original_advancers = results[1]["sectors"][0]["breadth"]["advancers"]

        results[0]["sectors"][0]["name"] = "MUTATED"
        results[0]["sectors"][0]["instrument"]["price"] = -999.0
        results[0]["sectors"][0]["breadth"]["advancers"] = -1
        results[0]["sectors"][0]["top_movers"][0]["price"] = -1.0
        results[0]["sectors"][0]["top_movers"].append({"ticker": "FAKE"})
        results[0]["sectors"][0]["bottom_movers"][0]["ticker"] = "FAKE"
        results[0]["sectors"].clear()

        assert len(results[1]["sectors"]) == expected_sector_count
        assert results[1]["sectors"][0]["name"] == original_name
        assert results[1]["sectors"][0]["instrument"]["price"] == 225.5
        assert results[1]["sectors"][0]["breadth"]["advancers"] == original_advancers
        assert len(results[1]["sectors"][0]["top_movers"]) == 1
        assert results[1]["sectors"][0]["top_movers"][0]["ticker"] == original_top_ticker
        assert results[1]["sectors"][0]["top_movers"][0]["price"] == 140.0
        assert (
            results[1]["sectors"][0]["bottom_movers"][0]["ticker"]
            == original_bottom_ticker
        )

        cached_sectors = markets_routes._SECTOR_CACHE["us"][1]
        assert len(cached_sectors) == expected_sector_count
        assert cached_sectors[0]["name"] == original_name
        assert cached_sectors[0]["instrument"]["price"] == 225.5
        assert cached_sectors[0]["breadth"]["advancers"] == original_advancers
        assert len(cached_sectors[0]["top_movers"]) == 1
        assert cached_sectors[0]["top_movers"][0]["price"] == 140.0
        assert cached_sectors[0]["bottom_movers"][0]["ticker"] == original_bottom_ticker

        # Subsequent cache hits serve from cache without invoking fetch again,
        # and also return isolated clones.
        warm = await get_market_sectors(market="us")
        assert call_count == 1
        assert warm == results[1]
        warm["sectors"][0]["instrument"]["price"] = -777.0
        warm["sectors"][0]["bottom_movers"].clear()
        assert markets_routes._SECTOR_CACHE["us"][1][0]["instrument"]["price"] == 225.5
        assert len(markets_routes._SECTOR_CACHE["us"][1][0]["bottom_movers"]) == 1

    async def test_sectors_separate_markets_run_concurrently_without_blocking_event_loop(
        self, monkeypatch
    ):
        loop = asyncio.get_running_loop()
        event_loop_thread = threading.current_thread()
        lock = threading.Lock()
        seen_ids: list[str] = []
        worker_threads: set[threading.Thread] = set()
        us_started = asyncio.Event()
        hk_started = asyncio.Event()
        release = threading.Event()

        def _fake_weighted_sector_read(sector: dict) -> dict:
            with lock:
                seen_ids.append(sector["id"])
                worker_threads.add(threading.current_thread())
            if sector["id"].startswith("hk_"):
                loop.call_soon_threadsafe(hk_started.set)
            else:
                loop.call_soon_threadsafe(us_started.set)
            release.wait(timeout=2.0)
            return self._sample_sector_card(sector)

        monkeypatch.setattr(
            markets_routes, "_weighted_sector_read", _fake_weighted_sector_read
        )

        us_task = asyncio.create_task(get_market_sectors(market="us"))
        hk_task = asyncio.create_task(get_market_sectors(market="hk"))
        loop_ticks = 0
        try:
            await asyncio.wait_for(
                asyncio.gather(us_started.wait(), hk_started.wait()),
                timeout=2.0,
            )
            await asyncio.sleep(0)

            assert "sectors:us" in markets_routes._INFLIGHT_TASKS
            assert "sectors:hk" in markets_routes._INFLIGHT_TASKS
            assert (
                markets_routes._INFLIGHT_TASKS["sectors:us"]
                is not markets_routes._INFLIGHT_TASKS["sectors:hk"]
            )

            # Prove the asyncio event loop remains responsive while both
            # sector worker pools are blocked on Yahoo Finance I/O.
            for _ in range(3):
                await asyncio.sleep(0.005)
                loop_ticks += 1
            assert loop_ticks == 3
        finally:
            release.set()

        us_res, hk_res = await asyncio.gather(us_task, hk_task)

        assert event_loop_thread not in worker_threads
        assert len(worker_threads) >= 1
        assert "sectors:us" not in markets_routes._INFLIGHT_TASKS
        assert "sectors:hk" not in markets_routes._INFLIGHT_TASKS
        assert set(markets_routes._SECTOR_CACHE.keys()) == {"us", "hk"}

        expected_us_ids = [s["id"] for s in markets_routes.MARKETS["us"]["sectors"]]
        expected_hk_ids = [s["id"] for s in markets_routes.MARKETS["hk"]["sectors"]]
        assert us_res["market"]["id"] == "us"
        assert hk_res["market"]["id"] == "hk"
        assert [s["id"] for s in us_res["sectors"]] == expected_us_ids
        assert [s["id"] for s in hk_res["sectors"]] == expected_hk_ids
        assert sorted(seen_ids) == sorted(expected_us_ids + expected_hk_ids)

        # Verify clear_sector_cache() clears _SECTOR_CACHE and only sectors:* inflight keys
        dummy_sector_task = asyncio.create_task(asyncio.sleep(10.0))
        dummy_quote_task = asyncio.create_task(asyncio.sleep(10.0))
        try:
            markets_routes._INFLIGHT_TASKS["sectors:us"] = dummy_sector_task
            markets_routes._INFLIGHT_WAITERS[dummy_sector_task] = 1
            markets_routes._INFLIGHT_TASKS["quotes:us"] = dummy_quote_task
            markets_routes._INFLIGHT_WAITERS[dummy_quote_task] = 1

            clear_sector_cache()

            assert markets_routes._SECTOR_CACHE == {}
            assert "sectors:us" not in markets_routes._INFLIGHT_TASKS
            assert dummy_sector_task not in markets_routes._INFLIGHT_WAITERS
            assert markets_routes._INFLIGHT_TASKS.get("quotes:us") is dummy_quote_task
            assert markets_routes._INFLIGHT_WAITERS.get(dummy_quote_task) == 1
        finally:
            dummy_sector_task.cancel()
            dummy_quote_task.cancel()
            await asyncio.gather(
                dummy_sector_task, dummy_quote_task, return_exceptions=True
            )

    async def test_sectors_exception_cleans_up_inflight_key_for_subsequent_retry(
        self, monkeypatch
    ):
        loop = asyncio.get_running_loop()
        state = {"calls": 0, "fail": True}
        started = asyncio.Event()
        release = threading.Event()

        def _flaky_fetch_market_sectors(sector_defs: list[dict]) -> list[dict]:
            state["calls"] += 1
            if state["fail"]:
                loop.call_soon_threadsafe(started.set)
                release.wait(timeout=2.0)
                raise RuntimeError("Yahoo sectors 503")
            return [self._sample_sector_card(s) for s in sector_defs]

        monkeypatch.setattr(
            markets_routes, "_fetch_market_sectors", _flaky_fetch_market_sectors
        )

        tasks = [
            asyncio.create_task(get_market_sectors(market="us")) for _ in range(3)
        ]
        try:
            await asyncio.wait_for(started.wait(), timeout=2.0)
            await asyncio.sleep(0)
            assert "sectors:us" in markets_routes._INFLIGHT_TASKS
        finally:
            release.set()

        outcomes = await asyncio.gather(*tasks, return_exceptions=True)

        assert state["calls"] == 1
        assert all(isinstance(out, RuntimeError) for out in outcomes)
        assert "sectors:us" not in markets_routes._INFLIGHT_TASKS
        assert "us" not in markets_routes._SECTOR_CACHE

        # Subsequent retry must succeed cleanly and populate the cache
        state["fail"] = False
        recovered = await get_market_sectors(market="us")
        assert state["calls"] == 2
        assert recovered["market"]["id"] == "us"
        assert len(recovered["sectors"]) == len(markets_routes.MARKETS["us"]["sectors"])
        assert "us" in markets_routes._SECTOR_CACHE
        assert "sectors:us" not in markets_routes._INFLIGHT_TASKS

        # Follow-up read hits warm cache without calling fetch again
        warm = await get_market_sectors(market="us")
        assert state["calls"] == 2
        assert warm == recovered

    def test_sectors_endpoint_http_cache_hit_and_ttl_expiry(self, client, monkeypatch):
        calls = 0

        def _fake_fetch_market_sectors(sector_defs: list[dict]) -> list[dict]:
            nonlocal calls
            calls += 1
            return [self._sample_sector_card(s) for s in sector_defs]

        monkeypatch.setattr(
            markets_routes, "_fetch_market_sectors", _fake_fetch_market_sectors
        )

        r1 = client.get("/api/v1/markets/sectors?market=us")
        assert r1.status_code == 200
        body1 = r1.json()
        assert body1["market"]["id"] == "us"
        assert len(body1["sectors"]) == len(markets_routes.MARKETS["us"]["sectors"])
        assert calls == 1

        # Warm hit within 5-minute TTL serves from cache with zero extra fetches
        r2 = client.get("/api/v1/markets/sectors?market=us")
        assert r2.status_code == 200
        assert r2.json() == body1
        assert calls == 1

        # Expire cache past _SECTOR_TTL_SECONDS -> triggers fresh fetch
        cached_ts, cached_list = markets_routes._SECTOR_CACHE["us"]
        markets_routes._SECTOR_CACHE["us"] = (
            cached_ts - markets_routes._SECTOR_TTL_SECONDS - 1.0,
            cached_list,
        )
        r3 = client.get("/api/v1/markets/sectors?market=us")
        assert r3.status_code == 200
        assert r3.json() == body1
        assert calls == 2

    @staticmethod
    def _sample_catalyst_item(
        ticker: str,
        *,
        days_to_earnings: int = 14,
        eps_avg: float = 2.85,
        event_risk_level: str = "approaching",
    ) -> dict:
        earnings_date = (
            datetime.now(timezone.utc).date() + timedelta(days=days_to_earnings)
        ).isoformat()
        return {
            "ticker": ticker,
            "earnings_date": earnings_date,
            "days_to_earnings": days_to_earnings,
            "is_earnings_estimate": True,
            "eps_estimate_avg": eps_avg,
            "eps_estimate_low": round(eps_avg - 0.25, 2),
            "eps_estimate_high": round(eps_avg + 0.25, 2),
            "revenue_estimate_avg": 50_000_000_000.0,
            "ex_dividend_date": None,
            "dividend_date": None,
            "days_to_dividend": None,
            "upcoming_dividend_date": None,
            "upcoming_dividend_label": None,
            "event_risk_level": event_risk_level,
        }

    async def test_catalysts_coalesces_concurrent_cold_calls_and_isolates_mutations(
        self, monkeypatch
    ):
        loop = asyncio.get_running_loop()
        lock = threading.Lock()
        call_counts: dict[str, int] = {}
        started = {"NVDA": asyncio.Event(), "0700.HK": asyncio.Event()}
        release = threading.Event()
        fixtures = {
            "NVDA": self._sample_catalyst_item(
                "NVDA", days_to_earnings=5, eps_avg=3.12, event_risk_level="imminent"
            ),
            "0700.HK": self._sample_catalyst_item(
                "0700.HK", days_to_earnings=18, eps_avg=6.42, event_risk_level="approaching"
            ),
        }

        def _fake_fetch_ticker_catalyst(ticker: str) -> dict:
            with lock:
                call_counts[ticker] = call_counts.get(ticker, 0) + 1
            loop.call_soon_threadsafe(started[ticker].set)
            release.wait(timeout=2.0)
            return dict(fixtures[ticker])

        monkeypatch.setattr(
            markets_routes, "_fetch_ticker_catalyst", _fake_fetch_ticker_catalyst
        )

        tasks = [
            asyncio.create_task(get_market_catalysts(tickers="NVDA,0700.HK"))
            for _ in range(5)
        ]
        try:
            await asyncio.wait_for(
                asyncio.gather(started["NVDA"].wait(), started["0700.HK"].wait()),
                timeout=2.0,
            )
            await asyncio.sleep(0)
            assert "catalyst:NVDA" in markets_routes._INFLIGHT_TASKS
            assert "catalyst:0700.HK" in markets_routes._INFLIGHT_TASKS
            assert call_counts == {"NVDA": 1, "0700.HK": 1}
        finally:
            release.set()

        results = await asyncio.gather(*tasks)

        assert call_counts == {"NVDA": 1, "0700.HK": 1}
        assert "catalyst:NVDA" not in markets_routes._INFLIGHT_TASKS
        assert "catalyst:0700.HK" not in markets_routes._INFLIGHT_TASKS
        assert set(markets_routes._catalyst_cache.keys()) == {"NVDA", "0700.HK"}
        assert len(results) == 5

        for payload in results:
            assert [row["ticker"] for row in payload["items"]] == ["NVDA", "0700.HK"]
            for row in payload["items"]:
                assert set(row.keys()) == EXPECTED_ITEM_KEYS
            assert payload["items"] == results[0]["items"]

        # Mutating one caller's response must never leak to siblings or cache.
        results[0]["items"][0]["event_risk_level"] = "mutated"
        results[0]["items"][0]["eps_estimate_avg"] = -999.0
        results[0]["items"][1]["ticker"] = "FAKE"
        results[0]["items"].clear()

        assert [row["ticker"] for row in results[1]["items"]] == ["NVDA", "0700.HK"]
        assert results[1]["items"][0]["event_risk_level"] == "imminent"
        assert results[1]["items"][0]["eps_estimate_avg"] == 3.12
        assert results[1]["items"][1]["eps_estimate_avg"] == 6.42

        assert markets_routes._catalyst_cache["NVDA"][1]["event_risk_level"] == "imminent"
        assert markets_routes._catalyst_cache["NVDA"][1]["eps_estimate_avg"] == 3.12
        assert markets_routes._catalyst_cache["0700.HK"][1]["ticker"] == "0700.HK"

        # Follow-up warm hits serve from cache with zero additional fetches and stay isolated.
        warm = await get_market_catalysts(tickers="NVDA,0700.HK")
        assert call_counts == {"NVDA": 1, "0700.HK": 1}
        assert warm["items"] == results[1]["items"]
        warm["items"][0]["event_risk_level"] = "warm-mutated"
        assert markets_routes._catalyst_cache["NVDA"][1]["event_risk_level"] == "imminent"

    async def test_catalysts_partial_overlap_coalesces_shared_and_fetches_unique_concurrently(
        self, monkeypatch
    ):
        loop = asyncio.get_running_loop()
        event_loop_thread = threading.current_thread()
        lock = threading.Lock()
        call_counts: dict[str, int] = {}
        worker_threads: set[threading.Thread] = set()
        started = {
            "NVDA": asyncio.Event(),
            "MSFT": asyncio.Event(),
            "0700.HK": asyncio.Event(),
        }
        release = threading.Event()

        def _fake_fetch_ticker_catalyst(ticker: str) -> dict:
            with lock:
                call_counts[ticker] = call_counts.get(ticker, 0) + 1
                worker_threads.add(threading.current_thread())
            loop.call_soon_threadsafe(started[ticker].set)
            release.wait(timeout=2.0)
            return self._sample_catalyst_item(ticker)

        monkeypatch.setattr(
            markets_routes, "_fetch_ticker_catalyst", _fake_fetch_ticker_catalyst
        )

        t1 = asyncio.create_task(get_market_catalysts(tickers="NVDA,MSFT"))
        t2 = asyncio.create_task(get_market_catalysts(tickers="NVDA,0700.HK"))
        try:
            # Waiting for all 3 before release proves MSFT & 0700.HK execute concurrently
            # while NVDA is coalesced across both requests.
            await asyncio.wait_for(
                asyncio.gather(
                    started["NVDA"].wait(),
                    started["MSFT"].wait(),
                    started["0700.HK"].wait(),
                ),
                timeout=2.0,
            )
            await asyncio.sleep(0)
            assert {
                "catalyst:NVDA",
                "catalyst:MSFT",
                "catalyst:0700.HK",
            }.issubset(markets_routes._INFLIGHT_TASKS.keys())
            assert call_counts == {"NVDA": 1, "MSFT": 1, "0700.HK": 1}
            assert (
                markets_routes._INFLIGHT_WAITERS.get(
                    markets_routes._INFLIGHT_TASKS["catalyst:NVDA"]
                )
                == 2
            )
            # Event loop remains responsive while worker threads block on I/O.
            await asyncio.sleep(0.005)
        finally:
            release.set()

        r1, r2 = await asyncio.gather(t1, t2)

        assert event_loop_thread not in worker_threads
        assert call_counts == {"NVDA": 1, "MSFT": 1, "0700.HK": 1}
        assert [row["ticker"] for row in r1["items"]] == ["NVDA", "MSFT"]
        assert [row["ticker"] for row in r2["items"]] == ["NVDA", "0700.HK"]
        assert r1["items"][0] == r2["items"][0]
        assert r1["items"][0] is not r2["items"][0]
        assert not any(
            k.startswith("catalyst:") for k in markets_routes._INFLIGHT_TASKS
        )
        assert set(markets_routes._catalyst_cache.keys()) == {"NVDA", "MSFT", "0700.HK"}

        # Verify clear_catalyst_cache() clears _catalyst_cache and only catalyst:* inflight keys.
        dummy_catalyst_task = asyncio.create_task(asyncio.sleep(10.0))
        dummy_quote_task = asyncio.create_task(asyncio.sleep(10.0))
        try:
            markets_routes._INFLIGHT_TASKS["catalyst:NVDA"] = dummy_catalyst_task
            markets_routes._INFLIGHT_WAITERS[dummy_catalyst_task] = 1
            markets_routes._INFLIGHT_TASKS["quotes:us"] = dummy_quote_task
            markets_routes._INFLIGHT_WAITERS[dummy_quote_task] = 1

            clear_catalyst_cache()

            assert markets_routes._catalyst_cache == {}
            assert "catalyst:NVDA" not in markets_routes._INFLIGHT_TASKS
            assert dummy_catalyst_task not in markets_routes._INFLIGHT_WAITERS
            assert markets_routes._INFLIGHT_TASKS.get("quotes:us") is dummy_quote_task
            assert markets_routes._INFLIGHT_WAITERS.get(dummy_quote_task) == 1
        finally:
            dummy_catalyst_task.cancel()
            dummy_quote_task.cancel()
            await asyncio.gather(
                dummy_catalyst_task, dummy_quote_task, return_exceptions=True
            )

    async def test_catalysts_failure_cleans_up_inflight_key_for_subsequent_retry(
        self, monkeypatch
    ):
        loop = asyncio.get_running_loop()
        lock = threading.Lock()
        state: dict[str, object] = {"counts": {}, "fail_boom": True}
        boom_started = asyncio.Event()
        release = threading.Event()

        def _flaky_fetch_ticker_catalyst(ticker: str) -> dict:
            with lock:
                counts = state["counts"]
                assert isinstance(counts, dict)
                counts[ticker] = counts.get(ticker, 0) + 1
            if ticker == "BOOM" and state["fail_boom"]:
                loop.call_soon_threadsafe(boom_started.set)
                release.wait(timeout=2.0)
                raise RuntimeError("Yahoo catalyst 503")
            return self._sample_catalyst_item(
                ticker, days_to_earnings=12, eps_avg=3.25, event_risk_level="approaching"
            )

        monkeypatch.setattr(
            markets_routes, "_fetch_ticker_catalyst", _flaky_fetch_ticker_catalyst
        )

        tasks = [
            asyncio.create_task(get_market_catalysts(tickers="NVDA,BOOM"))
            for _ in range(3)
        ]
        try:
            await asyncio.wait_for(boom_started.wait(), timeout=2.0)
            await asyncio.sleep(0)
            assert "catalyst:BOOM" in markets_routes._INFLIGHT_TASKS
            assert (
                markets_routes._INFLIGHT_WAITERS.get(
                    markets_routes._INFLIGHT_TASKS["catalyst:BOOM"]
                )
                == 3
            )
        finally:
            release.set()

        results = await asyncio.gather(*tasks)

        assert state["counts"] == {"NVDA": 1, "BOOM": 1}
        assert "catalyst:NVDA" not in markets_routes._INFLIGHT_TASKS
        assert "catalyst:BOOM" not in markets_routes._INFLIGHT_TASKS
        assert "NVDA" in markets_routes._catalyst_cache
        assert "BOOM" not in markets_routes._catalyst_cache

        expected_empty_boom = markets_routes._empty_catalyst("BOOM")
        for payload in results:
            assert [row["ticker"] for row in payload["items"]] == ["NVDA", "BOOM"]
            nvda_row, boom_row = payload["items"]
            assert nvda_row["event_risk_level"] == "approaching"
            assert nvda_row["eps_estimate_avg"] == 3.25
            assert boom_row == expected_empty_boom

        # Subsequent retry must invoke BOOM again, succeed cleanly, and cache it
        # while serving NVDA directly from warm cache.
        state["fail_boom"] = False
        recovered = await get_market_catalysts(tickers="NVDA,BOOM")
        assert state["counts"] == {"NVDA": 1, "BOOM": 2}
        assert [row["ticker"] for row in recovered["items"]] == ["NVDA", "BOOM"]
        assert recovered["items"][1]["event_risk_level"] == "approaching"
        assert recovered["items"][1]["eps_estimate_avg"] == 3.25
        assert "BOOM" in markets_routes._catalyst_cache
        assert "catalyst:BOOM" not in markets_routes._INFLIGHT_TASKS

        # Follow-up warm read hits cache for both tickers with zero extra fetches.
        warm = await get_market_catalysts(tickers="NVDA,BOOM")
        assert state["counts"] == {"NVDA": 1, "BOOM": 2}
        assert warm["items"] == recovered["items"]


class TestMarketConfigInstruments:
    """Regression coverage for live market sector instruments and benchmarks."""

    def test_no_dead_hstech_symbol_in_markets_and_catalog(self, client):
        markets_resp = client.get("/api/v1/markets")
        assert markets_resp.status_code == 200
        markets_body = markets_resp.json()

        for market in markets_body:
            for benchmark in market["benchmarks"]:
                assert benchmark["ticker"].upper() != "^HSTECH"

        hk_market = next(m for m in markets_body if m["id"] == "hk")
        assert {"ticker": "3033.HK", "name": "Hang Seng TECH ETF"} in hk_market["benchmarks"]

        catalog_resp = client.get("/api/v1/markets/sector-catalog?market=hk")
        assert catalog_resp.status_code == 200
        hk_sectors = catalog_resp.json()["sectors"]
        assert all(s["instrument"].upper() != "^HSTECH" for s in hk_sectors)

        hk_tech = next(s for s in hk_sectors if s["id"] == "hk_tech")
        assert hk_tech["instrument"] == "3033.HK"
        assert hk_tech["instrument_name"] == "CSOP Hang Seng TECH ETF"

    def test_hk_sectors_endpoint_fetches_3033_hk_instead_of_dead_hstech(
        self, client, monkeypatch
    ):
        fetched_instruments: list[str] = []

        def _fake_stock_snapshot(ticker: str) -> dict:
            fetched_instruments.append(ticker)
            return {
                "ticker": ticker,
                "price": 5.42,
                "change_1w_pct": 2.15,
                "change_1m_pct": 6.8,
            }

        def _fake_sector_prices(constituents: list[str]) -> list[dict]:
            return [
                {
                    "ticker": sym,
                    "price": 100.0,
                    "change_1w_pct": 1.25,
                    "market_cap": 100_000_000_000,
                }
                for sym in constituents
            ]

        monkeypatch.setattr(markets_routes, "get_stock_snapshot", _fake_stock_snapshot)
        monkeypatch.setattr(markets_routes, "get_sector_prices", _fake_sector_prices)

        resp = client.get("/api/v1/markets/sectors?market=hk")
        assert resp.status_code == 200
        body = resp.json()

        assert "^HSTECH" not in [t.upper() for t in fetched_instruments]
        assert "3033.HK" in fetched_instruments

        hk_tech = next(s for s in body["sectors"] if s["id"] == "hk_tech")
        assert hk_tech["instrument"]["ticker"] == "3033.HK"
        assert hk_tech["instrument"]["name"] == "CSOP Hang Seng TECH ETF"
        assert hk_tech["instrument"]["price"] == 5.42
