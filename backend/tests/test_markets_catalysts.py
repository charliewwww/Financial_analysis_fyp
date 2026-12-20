"""Tests for GET /api/v1/markets/catalysts and its pure normalization helpers."""

from __future__ import annotations

import sys
import types
from datetime import date, datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.api.routes import markets as markets_routes
from app.api.routes.markets import (
    _load_yfinance_calendar,
    _normalize_calendar_payload,
    clear_catalyst_cache,
)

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
