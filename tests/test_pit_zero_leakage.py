"""
Point-in-time (PIT) zero-leakage canary & regression tests (Track A).

Verifies:
  1. Canary live-fetcher tripwire in fetch_node when state.as_of_date is set.
  2. Hard RuntimeError guard on all 6 live fetchers inside shared_fetch.pit_mode().
  3. shared_fetch.cached_call() cache isolation across as_of_date cutoffs and live mode.
  4. technical_analysis benchmark zero-lookahead canary (SPY/HSI) & cache keying.
  5. evals.point_in_time.news_as_of() future article + same-day timestamp rejection
     and archive-growth starvation resistance.
  6. evals.point_in_time.forward_return() & price_horizon.outcome_from_ohlc() /
     close_at_horizon() next-open execution, HKEX 2800.HK -> ^HSI benchmark fallback,
     strict unfinished-horizon None handling, and NaN/zero guards.
"""

from __future__ import annotations

from unittest.mock import MagicMock, patch

import numpy as np
import pandas as pd
import pytest

from data_sources import shared_fetch, technical_analysis
from data_sources.price_horizon import close_at_horizon, outcome_from_ohlc
from evals.point_in_time import (
    _parse_cutoff_date,
    fetch_point_in_time,
    forward_return,
    news_as_of,
)
from models.state import PipelineState
from workflows import nodes


def _make_state(as_of_date: str = "") -> PipelineState:
    state = PipelineState.from_sector(
        "ai_semiconductors",
        {
            "name": "AI & Semiconductors",
            "description": "GPU and chip designers",
            "tickers": ["NVDA"],
            "keywords": ["NVDA", "AI", "GPU"],
            "supply_chain_map": {"NVDA": {"role": "GPU designer"}},
        },
    )
    state.as_of_date = as_of_date
    return state


def _make_ohlcv(
    start: str,
    periods: int,
    base_close: float = 100.0,
    step: float = 1.0,
    open_offset: float = -0.25,
) -> pd.DataFrame:
    dates = pd.bdate_range(start=start, periods=periods)
    closes = np.array([base_close + i * step for i in range(periods)], dtype=float)
    opens = closes + open_offset
    return pd.DataFrame(
        {
            "Open": opens,
            "High": np.maximum(opens, closes) + 1.0,
            "Low": np.minimum(opens, closes) - 1.0,
            "Close": closes,
            "Volume": np.full(periods, 1_500_000.0),
        },
        index=dates,
    )


# ═══════════════════════════════════════════════════════════════════
# Test 1: Canary Live-Fetcher Tripwire in fetch_node
# ═══════════════════════════════════════════════════════════════════


class TestFetchNodePitTripwire:
    def test_pit_fetch_node_never_calls_live_fetchers(self):
        """Setting state.as_of_date must bypass all 6 live fetchers completely."""
        def _tripwire(*args, **kwargs):
            raise AssertionError("LIVE FETCHER LEAKED")

        pit_payload = {
            "news": [
                {
                    "title": "NVDA archived headline <= cutoff",
                    "source": "ArchiveReuters",
                    "link": "https://example.com/pit-1",
                    "published": "2026-06-10",
                    "summary": "Archived point-in-time news item.",
                    "relevance": "point-in-time",
                    "source_url": "",
                    "aggregator": "",
                }
            ],
            "prices": [{"ticker": "NVDA", "price": 135.5, "error": None}],
            "technicals": [{"ticker": "NVDA", "rsi_14": 58.2, "error": None}],
            "filings": [],
            "macro": {},
            "context": [],
        }

        observed_pit_scope: list[str] = []

        def _fake_pit_fetch(tickers, sector_dict, as_of_date):
            observed_pit_scope.append(shared_fetch.get_pit_as_of_date())
            assert tickers == ["NVDA"]
            assert as_of_date == "2026-06-11"
            return pit_payload

        state = _make_state(as_of_date="2026-06-11")

        with (
            patch.object(nodes, "_fetch_news", side_effect=_tripwire),
            patch.object(nodes, "_fetch_prices", side_effect=_tripwire),
            patch.object(nodes, "_fetch_technicals", side_effect=_tripwire),
            patch.object(nodes, "_fetch_filings", side_effect=_tripwire),
            patch.object(nodes, "_fetch_macro", side_effect=_tripwire),
            patch.object(nodes, "_fetch_market_context", side_effect=_tripwire),
            patch.object(nodes, "fetch_point_in_time", side_effect=_fake_pit_fetch),
            patch.object(nodes, "rag_is_available", return_value=True),
            patch.object(nodes, "rag_ingest_articles", side_effect=_tripwire),
            patch.object(nodes, "rag_ingest_filings", side_effect=_tripwire),
        ):
            out = nodes.fetch_node(state)

        assert observed_pit_scope == ["2026-06-11"]
        # ContextVar must cleanly reset after fetch_node exits
        assert shared_fetch.get_pit_as_of_date() == ""
        assert out.fetch_metadata["point_in_time"] is True
        assert out.fetch_metadata["as_of_date"] == "2026-06-11"
        assert len(out.articles) == 1
        assert out.articles[0].title == "NVDA archived headline <= cutoff"
        assert out.prices == [{"ticker": "NVDA", "price": 135.5, "error": None}]
        assert out.technicals == [{"ticker": "NVDA", "rsi_14": 58.2, "error": None}]
        assert out.filings == []
        assert out.macro_data == {}
        assert out.market_context == []


# ═══════════════════════════════════════════════════════════════════
# Test 2: Live-Fetcher Hard Guard Inside pit_mode
# ═══════════════════════════════════════════════════════════════════


class TestLiveFetcherPitModeGuard:
    def test_all_six_live_fetchers_raise_inside_pit_mode(self):
        """Calling any live fetcher inside pit_mode must fail loudly with RuntimeError."""
        sector_dict = {"name": "AI", "tickers": ["NVDA"], "keywords": ["NVDA"]}

        with shared_fetch.pit_mode("2026-06-11") as active:
            assert active == "2026-06-11"
            assert shared_fetch.get_pit_as_of_date() == "2026-06-11"

            with pytest.raises(RuntimeError, match="news.*2026-06-11"):
                nodes._fetch_news(sector_dict)
            with pytest.raises(RuntimeError, match="prices.*2026-06-11"):
                nodes._fetch_prices(["NVDA"])
            with pytest.raises(RuntimeError, match="technicals.*2026-06-11"):
                nodes._fetch_technicals(["NVDA"])
            with pytest.raises(RuntimeError, match="filings.*2026-06-11"):
                nodes._fetch_filings(["NVDA"])
            with pytest.raises(RuntimeError, match="macro.*2026-06-11"):
                nodes._fetch_macro()
            with pytest.raises(RuntimeError, match="market_context.*2026-06-11"):
                nodes._fetch_market_context(["NVDA"])

        # Nested pit_mode restores outer context cleanly
        assert shared_fetch.get_pit_as_of_date() == ""
        with shared_fetch.pit_mode("2026-06-11"):
            with shared_fetch.pit_mode("2026-06-18"):
                assert shared_fetch.get_pit_as_of_date() == "2026-06-18"
            assert shared_fetch.get_pit_as_of_date() == "2026-06-11"
        assert shared_fetch.get_pit_as_of_date() == ""


# ═══════════════════════════════════════════════════════════════════
# Test 3: shared_fetch Cache Isolation Across Cutoffs & Live Mode
# ═══════════════════════════════════════════════════════════════════


class TestSharedFetchCacheIsolation:
    def test_cached_call_isolates_cutoffs_and_live_scope(self):
        """Entries for 2026-06-11, 2026-06-18, and live must never collide."""
        shared_fetch.clear_shared_fetch_cache()
        calls: list[str] = []

        def _loader(tag: str):
            def _fn():
                calls.append(tag)
                return [{"ticker": "NVDA", "tag": tag}]
            return _fn

        orig_force = shared_fetch._FORCE
        shared_fetch._FORCE = True
        try:
            # Explicit as_of_date scoping
            r_11_a = shared_fetch.cached_call(
                "prices", ("NVDA",), _loader("2026-06-11"), as_of_date="2026-06-11"
            )
            r_11_b = shared_fetch.cached_call(
                "prices", ("NVDA",), _loader("SHOULD_NOT_RUN"), as_of_date="2026-06-11"
            )
            r_18 = shared_fetch.cached_call(
                "prices", ("NVDA",), _loader("2026-06-18"), as_of_date="2026-06-18"
            )
            r_live = shared_fetch.cached_call(
                "prices", ("NVDA",), _loader("live")
            )

            assert r_11_a == [{"ticker": "NVDA", "tag": "2026-06-11"}]
            assert r_11_b == [{"ticker": "NVDA", "tag": "2026-06-11"}]
            assert r_18 == [{"ticker": "NVDA", "tag": "2026-06-18"}]
            assert r_live == [{"ticker": "NVDA", "tag": "live"}]
            assert calls == ["2026-06-11", "2026-06-18", "live"]

            # Implicit ContextVar pit_mode scoping hits the 2026-06-11 bucket, never live
            with shared_fetch.pit_mode("2026-06-11"):
                r_ctx = shared_fetch.cached_call(
                    "prices", ("NVDA",), _loader("SHOULD_NOT_RUN_CTX")
                )
            assert r_ctx == [{"ticker": "NVDA", "tag": "2026-06-11"}]

            # Different pit_mode date populates its own isolated bucket
            with shared_fetch.pit_mode("2026-06-25"):
                r_25 = shared_fetch.cached_call(
                    "prices", ("NVDA",), _loader("2026-06-25")
                )
            assert r_25 == [{"ticker": "NVDA", "tag": "2026-06-25"}]
            assert ("prices", "2026-06-11", ("NVDA",)) in shared_fetch._entries
            assert ("prices", "2026-06-18", ("NVDA",)) in shared_fetch._entries
            assert ("prices", "2026-06-25", ("NVDA",)) in shared_fetch._entries
            assert ("prices", "live", ("NVDA",)) in shared_fetch._entries
        finally:
            shared_fetch._FORCE = orig_force
            shared_fetch.clear_shared_fetch_cache()


# ═══════════════════════════════════════════════════════════════════
# Test 4: technical_analysis Benchmark Zero-Lookahead Canary
# ═══════════════════════════════════════════════════════════════════


class TestTechnicalAnalysisZeroLookahead:
    def test_benchmark_excess_strictly_pre_cutoff_and_never_calls_live(self):
        """Adding a +50% post-cutoff SPY spike must produce ZERO change in excess returns."""
        technical_analysis._HISTORY_CACHE.clear()
        cutoff = "2026-06-11"

        # 80 business days ending strictly on 2026-06-11
        pre_dates = pd.bdate_range(end=cutoff, periods=80)
        nvda_pre = pd.DataFrame(
            {
                "Open": np.linspace(100.0, 140.0, 80) - 0.5,
                "High": np.linspace(100.0, 140.0, 80) + 1.0,
                "Low": np.linspace(100.0, 140.0, 80) - 1.0,
                "Close": np.linspace(100.0, 140.0, 80),
                "Volume": np.full(80, 2_000_000.0),
            },
            index=pre_dates,
        )
        spy_pre = pd.DataFrame(
            {
                "Open": np.linspace(500.0, 520.0, 80) - 0.5,
                "High": np.linspace(500.0, 520.0, 80) + 1.0,
                "Low": np.linspace(500.0, 520.0, 80) - 1.0,
                "Close": np.linspace(500.0, 520.0, 80),
                "Volume": np.full(80, 5_000_000.0),
            },
            index=pre_dates,
        )

        # Build a poisoned SPY dataframe containing a +50% spike AFTER cutoff
        post_dates = pd.bdate_range(start="2026-06-12", periods=10)
        spy_post = pd.DataFrame(
            {
                "Open": np.full(10, 780.0),
                "High": np.full(10, 790.0),
                "Low": np.full(10, 770.0),
                "Close": np.full(10, 780.0),  # +50% spike after cutoff
                "Volume": np.full(10, 9_000_000.0),
            },
            index=post_dates,
        )
        spy_with_future_spike = pd.concat([spy_pre, spy_post])

        def _live_forbidden(*args, **kwargs):
            raise AssertionError("LIVE SPY LEAKED")

        def _as_of_clean(ticker: str, as_of_date: str, lookback_days: int = 400):
            assert as_of_date == cutoff
            return spy_pre.copy() if ticker.upper() == "SPY" else nvda_pre.copy()

        def _as_of_with_future_leak(ticker: str, as_of_date: str, lookback_days: int = 400):
            assert as_of_date == cutoff
            # Even if upstream returns post-cutoff SPY bars, defensive truncation must strip them
            return spy_with_future_spike.copy() if ticker.upper() == "SPY" else nvda_pre.copy()

        with (
            patch.object(technical_analysis, "get_price_history", side_effect=_live_forbidden),
            patch.object(technical_analysis, "get_price_history_as_of", side_effect=_as_of_clean),
        ):
            clean_res = technical_analysis.compute_technicals("NVDA", as_of_date=cutoff)

        assert clean_res["error"] is None
        assert clean_res["excess_5d_pct"] is not None
        assert clean_res["excess_21d_pct"] is not None
        assert ("SPY", "1y", cutoff) in technical_analysis._HISTORY_CACHE
        assert ("SPY", "1y", "live") not in technical_analysis._HISTORY_CACHE

        # Clear cache and re-run with poisoned post-cutoff SPY spike
        technical_analysis._HISTORY_CACHE.clear()
        with (
            patch.object(technical_analysis, "get_price_history", side_effect=_live_forbidden),
            patch.object(
                technical_analysis,
                "get_price_history_as_of",
                side_effect=_as_of_with_future_leak,
            ),
        ):
            spiked_res = technical_analysis.compute_technicals("NVDA", as_of_date=cutoff)

        assert spiked_res["error"] is None
        assert spiked_res["excess_5d_pct"] == clean_res["excess_5d_pct"]
        assert spiked_res["excess_21d_pct"] == clean_res["excess_21d_pct"]
        assert spiked_res["excess_63d_pct"] == clean_res["excess_63d_pct"]

        # Verify compute_sector_technicals forwards as_of_date cleanly
        technical_analysis._HISTORY_CACHE.clear()
        with (
            patch.object(technical_analysis, "get_price_history", side_effect=_live_forbidden),
            patch.object(technical_analysis, "get_price_history_as_of", side_effect=_as_of_clean),
        ):
            sector_res = technical_analysis.compute_sector_technicals(
                ["NVDA"], as_of_date=cutoff
            )
        assert len(sector_res) == 1
        assert sector_res[0]["excess_5d_pct"] == clean_res["excess_5d_pct"]


# ═══════════════════════════════════════════════════════════════════
# Test 5: news_as_of Future Article & Same-Day Timestamp Rejection
# ═══════════════════════════════════════════════════════════════════


class TestNewsAsOfZeroLeakage:
    def test_rejects_future_canaries_and_same_day_post_cutoff_timestamps(self):
        """Zero future canary articles may pass through news_as_of()."""
        docs = [
            "OLD_PRE_WINDOW\nToo old to include",
            "VALID_PRIOR_DAY\nPublished before cutoff",
            "VALID_SAME_DAY_BEFORE_CUTOFF\nPublished 14:00Z before 16:00Z cutoff",
            "CANARY_SAME_DAY_AFTER_CUTOFF\nPublished 18:30Z AFTER 16:00Z cutoff",
            "CANARY_PLUS_1D\nFuture headline +1 day",
            "CANARY_PLUS_5D\nFuture headline +5 days",
            "CANARY_UNDATED\nMissing published metadata",
        ]
        metas = [
            {"published": "2026-05-01", "source": "Reuters", "link": "https://ex/0"},
            {"published": "2026-06-10T09:00:00Z", "source": "CNBC", "link": "https://ex/1"},
            {"published": "2026-06-11T14:00:00Z", "source": "Bloomberg", "link": "https://ex/2"},
            {"published": "2026-06-11T18:30:00Z", "source": "FT", "link": "https://ex/3"},
            {"published": "2026-06-12", "source": "WSJ", "link": "https://ex/4"},
            {"published": "2026-06-16T10:00:00Z", "source": "WSJ", "link": "https://ex/5"},
            {"published": "unknown", "source": "Unknown", "link": "https://ex/6"},
        ]

        fake_col = MagicMock()
        fake_col.count.return_value = 320
        fake_col.query.return_value = {"documents": [docs], "metadatas": [metas]}

        sector = {"name": "AI", "tickers": ["NVDA"], "keywords": ["GPU"]}

        with patch("vectordb.chroma_store._get_collection", return_value=fake_col):
            # 1) Explicit UTC timestamp cutoff rejects same-day post-cutoff article too
            ts_articles = news_as_of(sector, "2026-06-11T16:00:00Z", lookback_days=14)
            # 2) Date-only cutoff rejects cutoff + 1d, cutoff + 5d, and undated
            date_articles = news_as_of(sector, "2026-06-11", lookback_days=14)

        # Verify generous n_results scaling to prevent archive starvation
        fake_col.query.assert_any_call(
            query_texts=["AI NVDA GPU"],
            n_results=320,
        )

        ts_titles = {a["title"] for a in ts_articles}
        assert ts_titles == {"VALID_PRIOR_DAY", "VALID_SAME_DAY_BEFORE_CUTOFF"}
        assert not any("CANARY" in t for t in ts_titles)

        date_titles = {a["title"] for a in date_articles}
        assert "VALID_PRIOR_DAY" in date_titles
        assert "VALID_SAME_DAY_BEFORE_CUTOFF" in date_titles
        assert "CANARY_PLUS_1D" not in date_titles
        assert "CANARY_PLUS_5D" not in date_titles
        assert "CANARY_UNDATED" not in date_titles
        assert "OLD_PRE_WINDOW" not in date_titles

    def test_fetch_point_in_time_validates_as_of_date_and_returns_all_six_keys(self):
        """Blank or malformed as_of_date must raise ValueError; valid returns 6 keys."""
        sector = {"name": "AI", "tickers": ["NVDA"], "keywords": ["NVDA"]}

        for bad in ("", "   ", "2026/06/11", "not-a-date", "2026-13-40"):
            with pytest.raises(ValueError):
                _parse_cutoff_date(bad)
            with pytest.raises(ValueError):
                fetch_point_in_time(["NVDA"], sector, bad)

        with (
            patch("evals.point_in_time.get_stock_snapshot", return_value={"ticker": "NVDA", "price": 130.0}),
            patch("evals.point_in_time.compute_technicals", return_value={"ticker": "NVDA", "rsi_14": 55.0}),
            patch("evals.point_in_time.news_as_of", return_value=[]),
        ):
            res = fetch_point_in_time(["NVDA"], sector, "2026-06-11")

        assert set(res.keys()) == {"news", "prices", "technicals", "filings", "macro", "context"}
        assert res["filings"] == []
        assert res["macro"] == {}
        assert res["context"] == []


# ═══════════════════════════════════════════════════════════════════
# Test 6: forward_return & outcome_from_ohlc Next-Open + HKEX 2800.HK
# ═══════════════════════════════════════════════════════════════════


class TestForwardReturnAndPriceHorizonNextOpen:
    def test_outcome_from_ohlc_next_open_eliminates_t_close_lookahead(self):
        """next_open must enter at opens[entry_index + 1] and exit at opens[entry_index + 1 + N]."""
        # Decision bar is index 1 (T_close = 999.0 should be completely ignored in next_open)
        opens = [95.0, 98.0, 100.0, 102.0, 104.0, 106.0, 108.0, 115.0]
        closes = [96.0, 999.0, 101.0, 103.0, 105.0, 107.0, 110.0, 120.0]
        b_opens = [500.0, 502.0, 500.0, 501.0, 502.0, 503.0, 504.0, 525.0]
        b_closes = [501.0, 505.0, 501.0, 502.0, 503.0, 504.0, 510.0, 530.0]

        res = outcome_from_ohlc(
            opens,
            closes,
            entry_index=1,
            trading_days=5,
            execution="next_open",
            benchmark_opens=b_opens,
            benchmark_closes=b_closes,
        )
        assert res is not None
        assert res["execution_mode"] == "next_open"
        assert res["entry_index_used"] == 2
        assert res["target_index"] == 7
        assert res["price_at"] == 100.0   # opens[2], NOT closes[1] == 999.0
        assert res["price"] == 115.0      # opens[7]
        assert res["change_pct"] == 15.0
        assert res["benchmark_return_pct"] == 5.0  # (525 - 500) / 500 * 100
        assert res["excess_return_pct"] == 10.0

        # Unfinished window returns None instead of truncating
        assert (
            outcome_from_ohlc(
                opens[:7], closes[:7], entry_index=1, trading_days=5, execution="next_open"
            )
            is None
        )

    def test_forward_return_next_open_spy_and_unfinished_returns_none(self):
        """forward_return defaults to next_open, uses auto_adjust=True, and returns None when unfinished."""
        # Cutoff = 2026-06-12 (Friday).
        # Build 25 pre-cutoff bars + 6 post-cutoff bars (indices 0..5 after cutoff).
        pre_dates = pd.bdate_range(end="2026-06-12", periods=25)
        post_dates = pd.bdate_range(start="2026-06-15", periods=6)
        all_dates = pre_dates.append(post_dates)

        # Make T_close on 2026-06-12 wildly different (999.0) to prove next_open ignores it
        stock_opens = np.full(len(all_dates), 100.0)
        stock_closes = np.linspace(90.0, 100.0, len(all_dates))
        stock_closes[24] = 999.0  # T_close on cutoff date
        stock_opens[25] = 100.0   # T+1 Open (2026-06-15 Monday)
        stock_opens[30] = 112.0   # T+1+5 Open (2026-06-22 Monday) -> +12.0%

        stock_df = pd.DataFrame(
            {
                "Open": stock_opens,
                "High": np.maximum(stock_opens, stock_closes) + 1.0,
                "Low": np.minimum(stock_opens, stock_closes) - 1.0,
                "Close": stock_closes,
                "Volume": np.full(len(all_dates), 1_000_000.0),
            },
            index=all_dates,
        )

        spy_opens = np.full(len(all_dates), 500.0)
        spy_opens[25] = 500.0
        spy_opens[30] = 510.0  # +2.0% on exact same entry/exit dates
        spy_df = pd.DataFrame(
            {
                "Open": spy_opens,
                "High": spy_opens + 1.0,
                "Low": spy_opens - 1.0,
                "Close": spy_opens,
                "Volume": np.full(len(all_dates), 4_000_000.0),
            },
            index=all_dates,
        )

        history_kwargs: list[dict] = []

        def _fake_ticker(symbol: str):
            m = MagicMock()

            def _hist(**kwargs):
                history_kwargs.append({"symbol": symbol, **kwargs})
                return spy_df.copy() if symbol == "SPY" else stock_df.copy()

            m.history.side_effect = _hist
            return m

        with patch("yfinance.Ticker", side_effect=_fake_ticker):
            res = forward_return("NVDA", "2026-06-12", trading_days=5)

        assert res is not None
        assert all(call.get("auto_adjust") is True for call in history_kwargs)
        assert res["execution_mode"] == "next_open"
        assert res["entry_date"] == "2026-06-15"
        assert res["settled_on"] == "2026-06-22"
        assert res["price_at"] == 100.0
        assert res["price_after"] == 112.0
        assert res["change_pct"] == 12.0
        assert res["benchmark_ticker"] == "SPY"
        assert res["benchmark_return_pct"] == 2.0
        assert res["excess_return_pct"] == 10.0
        assert res["actual_direction"] == "BULLISH"
        assert res["horizon_days"] == 5

        # Unfinished horizon: only 5 post-cutoff sessions (< trading_days + 1 == 6) -> None
        unfinished_df = stock_df.iloc[:-1].copy()

        def _fake_ticker_unfinished(symbol: str):
            m = MagicMock()
            m.history.return_value = spy_df.iloc[:-1].copy() if symbol == "SPY" else unfinished_df
            return m

        with patch("yfinance.Ticker", side_effect=_fake_ticker_unfinished):
            assert forward_return("NVDA", "2026-06-12", trading_days=5) is None

    def test_hkex_uses_2800hk_total_return_with_hsi_fallback(self):
        """HKEX tickers prefer 2800.HK total-return benchmark and cleanly fall back to ^HSI."""
        pre_dates = pd.bdate_range(end="2026-06-12", periods=25)
        post_dates = pd.bdate_range(start="2026-06-15", periods=6)
        all_dates = pre_dates.append(post_dates)

        hk_opens = np.full(len(all_dates), 400.0)
        hk_opens[25] = 400.0
        hk_opens[30] = 420.0  # +5.0%
        hk_df = pd.DataFrame(
            {"Open": hk_opens, "Close": hk_opens, "High": hk_opens + 1, "Low": hk_opens - 1},
            index=all_dates,
        )

        tr_opens = np.full(len(all_dates), 20.0)
        tr_opens[25] = 20.0
        tr_opens[30] = 20.4  # +2.0%
        tr_df = pd.DataFrame(
            {"Open": tr_opens, "Close": tr_opens, "High": tr_opens + 0.5, "Low": tr_opens - 0.5},
            index=all_dates,
        )

        hsi_opens = np.full(len(all_dates), 18000.0)
        hsi_opens[25] = 18000.0
        hsi_opens[30] = 18180.0  # +1.0%
        hsi_df = pd.DataFrame(
            {"Open": hsi_opens, "Close": hsi_opens, "High": hsi_opens + 50, "Low": hsi_opens - 50},
            index=all_dates,
        )

        # Case A: 2800.HK available -> uses 2800.HK
        def _ticker_with_2800(symbol: str):
            m = MagicMock()
            if symbol == "0700.HK":
                m.history.return_value = hk_df.copy()
            elif symbol == "2800.HK":
                m.history.return_value = tr_df.copy()
            else:
                m.history.return_value = hsi_df.copy()
            return m

        with patch("yfinance.Ticker", side_effect=_ticker_with_2800):
            res_tr = forward_return("0700.HK", "2026-06-12", trading_days=5)
            horizon_tr = close_at_horizon(
                "0700.HK",
                "2026-06-12",
                trading_days=5,
                execution="next_open",
                use_hk_total_return_bench=True,
            )

        assert res_tr is not None
        assert res_tr["benchmark_ticker"] == "2800.HK"
        assert res_tr["benchmark_return_pct"] == 2.0
        assert res_tr["excess_return_pct"] == 3.0

        assert horizon_tr is not None
        assert horizon_tr["benchmark_ticker"] == "2800.HK"
        assert horizon_tr["execution_mode"] == "next_open"
        assert horizon_tr["benchmark_return_pct"] == 2.0
        assert horizon_tr["excess_return_pct"] == 3.0

        # Case B: 2800.HK empty -> falls back to ^HSI
        def _ticker_fallback_hsi(symbol: str):
            m = MagicMock()
            if symbol == "0700.HK":
                m.history.return_value = hk_df.copy()
            elif symbol == "2800.HK":
                m.history.return_value = pd.DataFrame()
            else:
                m.history.return_value = hsi_df.copy()
            return m

        with patch("yfinance.Ticker", side_effect=_ticker_fallback_hsi):
            res_hsi = forward_return("0700.HK", "2026-06-12", trading_days=5)
            horizon_hsi = close_at_horizon(
                "0700.HK",
                "2026-06-12",
                trading_days=5,
                execution="next_open",
                use_hk_total_return_bench=True,
            )

        assert res_hsi is not None
        assert res_hsi["benchmark_ticker"] == "^HSI"
        assert res_hsi["benchmark_return_pct"] == 1.0
        assert res_hsi["excess_return_pct"] == 4.0

        assert horizon_hsi is not None
        assert horizon_hsi["benchmark_ticker"] == "^HSI"
        assert horizon_hsi["benchmark_return_pct"] == 1.0
        assert horizon_hsi["excess_return_pct"] == 4.0

    def test_forward_return_close_mode_and_nan_zero_guards(self):
        """close mode never falls back to a shorter window; NaN/non-positive prices return None."""
        pre_dates = pd.bdate_range(end="2026-06-12", periods=25)
        post_dates = pd.bdate_range(start="2026-06-15", periods=5)
        all_dates = pre_dates.append(post_dates)

        closes = np.full(len(all_dates), 100.0)
        closes[24] = 100.0  # cutoff close
        closes[29] = 108.0  # 5th post-cutoff close -> +8.0%
        stock_df = pd.DataFrame(
            {"Open": closes, "Close": closes, "High": closes + 1, "Low": closes - 1},
            index=all_dates,
        )
        spy_closes = np.full(len(all_dates), 500.0)
        spy_closes[29] = 515.0  # +3.0%
        spy_df = pd.DataFrame(
            {"Open": spy_closes, "Close": spy_closes, "High": spy_closes + 1, "Low": spy_closes - 1},
            index=all_dates,
        )

        def _ticker_full(symbol: str):
            m = MagicMock()
            m.history.return_value = spy_df.copy() if symbol == "SPY" else stock_df.copy()
            return m

        with patch("yfinance.Ticker", side_effect=_ticker_full):
            res = forward_return("NVDA", "2026-06-12", trading_days=5, execution="close")

        assert res is not None
        assert res["execution_mode"] == "close"
        assert res["entry_date"] == "2026-06-12"
        assert res["settled_on"] == "2026-06-19"
        assert res["change_pct"] == 8.0
        assert res["benchmark_return_pct"] == 3.0
        assert res["excess_return_pct"] == 5.0

        # Only 4 post-cutoff bars in close mode -> must return None (never truncate)
        short_df = stock_df.iloc[:-1].copy()
        with patch("yfinance.Ticker", side_effect=lambda s: MagicMock(history=MagicMock(return_value=short_df))):
            assert forward_return("NVDA", "2026-06-12", trading_days=5, execution="close") is None

        # Zero / NaN open in next_open mode -> returns None
        bad_df = stock_df.copy()
        extra = pd.bdate_range(start="2026-06-22", periods=1)
        bad_df = pd.concat([bad_df, pd.DataFrame({"Open": [float("nan")], "Close": [110.0], "High": [111.0], "Low": [109.0]}, index=extra)])
        with patch("yfinance.Ticker", side_effect=lambda s: MagicMock(history=MagicMock(return_value=bad_df))):
            assert forward_return("NVDA", "2026-06-12", trading_days=5, execution="next_open") is None

    def test_news_as_of_large_archive_where_fallback(self):
        """When archive > 500 and Chroma where fails, falls back cleanly to n_results=500 + Python filter."""
        fake_col = MagicMock()
        fake_col.count.return_value = 2500

        def _query(**kwargs):
            if "where" in kwargs:
                raise RuntimeError("Chroma where unsupported on string metadata")
            assert kwargs["n_results"] == 500
            return {
                "documents": [["VALID_HIT\nPre-cutoff news", "FUTURE_LEAK\nPost-cutoff"]],
                "metadatas": [[{"published": "2026-06-10"}, {"published": "2026-06-15"}]],
            }

        fake_col.query.side_effect = _query
        sector = {"name": "AI", "tickers": ["NVDA"], "keywords": ["AI"]}

        with patch("vectordb.chroma_store._get_collection", return_value=fake_col):
            articles = news_as_of(sector, "2026-06-11", lookback_days=14)

        assert [a["title"] for a in articles] == ["VALID_HIT"]


# ═══════════════════════════════════════════════════════════════════
# Test 7: Track R1 Remediation Verification (P0-1..P0-6, P1-2..P1-4)
# ═══════════════════════════════════════════════════════════════════


class TestTrackR1TemperatureOverrideAndPropagation:
    def test_temperature_override_enforces_zero_on_call_llm_and_fast_and_threads(self):
        """temperature_override(0.0) forces temperature=0.0 across call_llm, call_llm_fast, and worker threads."""
        import contextvars
        from concurrent.futures import ThreadPoolExecutor

        from agents import llm_client

        recorded_temps: list[float] = []
        mock_choice = MagicMock()
        mock_choice.message.content = "ok"
        mock_choice.finish_reason = "stop"
        mock_resp = MagicMock()
        mock_resp.choices = [mock_choice]
        mock_resp.usage.prompt_tokens = 10
        mock_resp.usage.completion_tokens = 5
        mock_resp.usage.completion_tokens_details = None

        def _fake_create(**kwargs):
            recorded_temps.append(kwargs["temperature"])
            return mock_resp

        mock_client = MagicMock()
        mock_client.chat.completions.create.side_effect = _fake_create

        assert llm_client.get_temperature_override() is None
        with (
            llm_client.llm_credentials_override(
                api_key="ollama",
                base_url="http://127.0.0.1:11434/v1",
                model="qwen3.5:9b",
            ),
            patch.object(llm_client, "_active_client", return_value=mock_client),
        ):
            with llm_client.temperature_override(0.0) as active_temp:
                assert active_temp == 0.0
                assert llm_client.get_temperature_override() == 0.0
                llm_client.call_llm("p1", temperature=0.7)
                llm_client.call_llm_fast("p2", temperature=0.4)
                llm_client.call_llm_with_metadata("p3", temperature=0.9)

                # Propagates into ThreadPoolExecutor via contextvars.copy_context().run
                with ThreadPoolExecutor(max_workers=2) as pool:
                    fut = pool.submit(
                        contextvars.copy_context().run,
                        lambda: (
                            llm_client.get_temperature_override(),
                            llm_client.call_llm("p4", temperature=0.6),
                        ),
                    )
                    worker_override, worker_resp = fut.result(timeout=10)
                    assert worker_override == 0.0
                    assert worker_resp == "ok"

        assert llm_client.get_temperature_override() is None
        assert recorded_temps == [0.0, 0.0, 0.0, 0.0]


class TestTrackR1PitModeAndThreadPropagation:
    def test_fetch_node_with_blank_state_as_of_inside_pit_mode_routes_to_pit(self):
        """fetch_node with state.as_of_date=='' inside pit_mode('2026-06-11') must make 0 live calls."""
        def _tripwire(*args, **kwargs):
            raise AssertionError("LIVE FETCHER LEAKED")

        pit_payload = {
            "news": [],
            "prices": [{"ticker": "NVDA", "price": 135.0, "error": None}],
            "technicals": [{"ticker": "NVDA", "rsi_14": 52.0, "error": None}],
            "filings": [],
            "macro": {},
            "context": [],
        }

        state = _make_state(as_of_date="")
        with (
            patch.object(nodes, "_fetch_news", side_effect=_tripwire),
            patch.object(nodes, "_fetch_prices", side_effect=_tripwire),
            patch.object(nodes, "_fetch_technicals", side_effect=_tripwire),
            patch.object(nodes, "_fetch_filings", side_effect=_tripwire),
            patch.object(nodes, "_fetch_macro", side_effect=_tripwire),
            patch.object(nodes, "_fetch_market_context", side_effect=_tripwire),
            patch.object(nodes, "fetch_point_in_time", return_value=pit_payload) as mock_pit,
            patch.object(nodes, "rag_is_available", return_value=True),
            patch.object(nodes, "rag_ingest_articles", side_effect=_tripwire),
            patch.object(nodes, "rag_ingest_filings", side_effect=_tripwire),
            shared_fetch.pit_mode("2026-06-11"),
        ):
            out = nodes.fetch_node(state)

        mock_pit.assert_called_once()
        assert mock_pit.call_args[0][2] == "2026-06-11"
        assert out.fetch_metadata["point_in_time"] is True
        assert out.fetch_metadata["as_of_date"] == "2026-06-11"

    def test_thread_pools_propagate_contextvars_in_fetch_prices_and_technicals(self):
        """fetch_node, get_sector_prices, and compute_sector_technicals propagate ContextVars into worker threads."""
        from agents import llm_client
        from data_sources import yahoo_finance

        # 1) fetch_node live pool propagates temperature_override into worker threads
        seen_fetch_temps: list[float | None] = []

        def _capture_temp(*args, **kwargs):
            seen_fetch_temps.append(llm_client.get_temperature_override())
            return []

        state = _make_state(as_of_date="")
        with (
            patch.object(nodes, "_fetch_news", side_effect=_capture_temp),
            patch.object(nodes, "_fetch_prices", side_effect=_capture_temp),
            patch.object(nodes, "_fetch_technicals", side_effect=_capture_temp),
            patch.object(nodes, "_fetch_filings", side_effect=_capture_temp),
            patch.object(nodes, "_fetch_macro", side_effect=lambda: (seen_fetch_temps.append(llm_client.get_temperature_override()) or {})),
            patch.object(nodes, "_fetch_market_context", side_effect=_capture_temp),
            patch.object(nodes, "rag_is_available", return_value=False),
            llm_client.temperature_override(0.0),
        ):
            nodes.fetch_node(state)
        assert seen_fetch_temps == [0.0] * 6

        # 2) get_sector_prices propagates pit_mode into worker threads
        seen_price_pit: list[str] = []

        def _fake_snapshot(ticker: str):
            seen_price_pit.append(shared_fetch.get_pit_as_of_date())
            return {"ticker": ticker, "price": 100.0, "error": None}

        with (
            patch.object(yahoo_finance, "get_stock_snapshot", side_effect=_fake_snapshot),
            shared_fetch.pit_mode("2026-06-11"),
        ):
            yahoo_finance.get_sector_prices(["NVDA", "AMD"])
        assert seen_price_pit == ["2026-06-11", "2026-06-11"]

        # 3) compute_sector_technicals propagates pit_mode into worker threads
        seen_ta_pit: list[str] = []

        def _fake_ta(ticker: str, as_of_date: str | None = None):
            seen_ta_pit.append(shared_fetch.get_pit_as_of_date())
            return {"ticker": ticker, "rsi_14": 50.0, "error": None}

        with (
            patch.object(technical_analysis, "compute_technicals", side_effect=_fake_ta),
            shared_fetch.pit_mode("2026-06-11"),
        ):
            technical_analysis.compute_sector_technicals(["NVDA", "AMD"])
        assert seen_ta_pit == ["2026-06-11", "2026-06-11"]

    def test_yahoo_get_price_history_routes_to_as_of_inside_pit_mode_and_preserves_zero_pct(self):
        """get_price_history routes to get_price_history_as_of in pit_mode; snapshot preserves exact 0.0% change."""
        from data_sources import yahoo_finance

        expected_df = _make_ohlcv("2026-05-01", 25, base_close=120.0, step=0.0)

        with (
            patch.object(
                yahoo_finance, "get_price_history_as_of", return_value=expected_df
            ) as mock_as_of,
            patch.object(yahoo_finance.yf, "Ticker", side_effect=AssertionError("LIVE yf.Ticker CALLED")),
            shared_fetch.pit_mode("2026-06-11"),
        ):
            df = yahoo_finance.get_price_history("NVDA", period="6mo")

        mock_as_of.assert_called_once_with("NVDA", "2026-06-11", lookback_days=400)
        assert len(df) == 25

        # Flat closes -> exact 0.0% change_1w_pct and change_1m_pct must NOT become None;
        # and pit_mode must enforce auto_adjust=True and skip stock.info.
        flat_df = _make_ohlcv("2026-04-20", 30, base_close=100.0, step=0.0)
        hist_calls: list[dict] = []

        class _NoInfoTicker:
            @property
            def info(self):
                raise AssertionError("stock.info MUST NOT BE ACCESSED IN PIT MODE")

            def history(self, **kwargs):
                hist_calls.append(kwargs)
                return flat_df

        with (
            patch.object(yahoo_finance.yf, "Ticker", return_value=_NoInfoTicker()),
            shared_fetch.pit_mode("2026-06-11"),
        ):
            snap = yahoo_finance.get_stock_snapshot("NVDA")

        assert snap["error"] is None
        assert snap["price"] == 100.0
        assert snap["change_1w_pct"] == 0.0
        assert snap["change_1m_pct"] == 0.0
        assert hist_calls and hist_calls[0].get("auto_adjust") is True


class TestTrackR1MemoryIsolationAndFailClosed:
    def test_memory_store_is_after_cutoff_fails_closed_and_holiday_buffer(self):
        """Blank/unparseable timestamps fail closed under PIT; holiday-safe 11d buffer & settled_at respected."""
        from datetime import date
        from vectordb.memory_store import AgentMemoryStore, EpisodicMemory, SemanticFact

        store = AgentMemoryStore()
        cutoff = date(2026, 6, 11)

        # Fail-closed on blank, whitespace, and unparseable timestamps
        assert store._is_after_cutoff("", cutoff, "2026-06-11") is True
        assert store._is_after_cutoff("   ", cutoff, "2026-06-11") is True
        assert store._is_after_cutoff("not-a-date", cutoff, "2026-06-11") is True
        assert store._is_after_cutoff("2026-06-11", cutoff, "2026-06-11") is False
        assert store._is_after_cutoff("2026-06-12", cutoff, "2026-06-11") is True
        # Live mode (no cutoff) does not reject
        assert store._is_after_cutoff("", None, "") is False

        # Episode 8 calendar days before cutoff (could straddle holiday weekend) -> MUST mask outcome
        store.add_episode(EpisodicMemory(
            memory_id="ep-holiday-8d",
            ticker="NVDA",
            agent_name="Analyst",
            created_at="2026-06-03",
            signal="BULLISH",
            conviction=4,
            thesis="Eight days before cutoff.",
            catalyst="Earnings",
            invalidation="Stop",
            outcome_change_pct=6.5,
            outcome_correct=True,
            lesson="SHOULD BE MASKED WITHIN 11D BUFFER",
        ))
        # Episode with explicit settled_at <= cutoff -> unmasked
        store.add_episode(EpisodicMemory(
            memory_id="ep-explicit-settled",
            ticker="NVDA",
            agent_name="Analyst",
            created_at="2026-06-03",
            signal="BULLISH",
            conviction=4,
            thesis="Explicitly settled on June 10.",
            catalyst="Earnings",
            invalidation="Stop",
            outcome_change_pct=4.2,
            outcome_correct=True,
            lesson="KNOWN SETTLED LESSON",
            settled_at="2026-06-10",
        ))
        # Undated episode and undated semantic fact -> excluded completely under PIT
        store.add_episode(EpisodicMemory(
            memory_id="ep-undated",
            ticker="NVDA",
            agent_name="Analyst",
            created_at="",
            signal="BEARISH",
            conviction=5,
            thesis="Undated leak",
            catalyst="",
            invalidation="",
        ))
        store.upsert_fact(SemanticFact(
            fact_id="sf-undated",
            ticker="NVDA",
            category="risk",
            fact="Undated semantic fact leak",
            source="Unknown",
            created_at="",
            updated_at="",
        ))

        recalled_eps = {e.memory_id: e for e in store.recall_episodic("NVDA", as_of_date="2026-06-11", limit=10)}
        assert "ep-undated" not in recalled_eps
        assert recalled_eps["ep-holiday-8d"].outcome_change_pct is None
        assert recalled_eps["ep-holiday-8d"].outcome_correct is None
        assert recalled_eps["ep-holiday-8d"].lesson == ""
        assert recalled_eps["ep-explicit-settled"].outcome_change_pct == 4.2
        assert recalled_eps["ep-explicit-settled"].lesson == "KNOWN SETTLED LESSON"

        recalled_facts = store.recall_semantic("NVDA", as_of_date="2026-06-11", limit=10)
        assert recalled_facts == []

    def test_analyze_node_skips_live_memory_store_in_pit_mode(self):
        """analyze_node must NOT call _get_memory_store() when as_of_date is set."""
        state = _make_state(as_of_date="2026-06-11")
        state.prices = [{"ticker": "NVDA", "price": 135.0, "error": None}]
        state.technicals = [{"ticker": "NVDA", "rsi_14": 55.0, "error": None}]

        def _tripwire_memory():
            raise AssertionError("LIVE AgentMemoryStore LOADED IN PIT MODE")

        with (
            patch.object(nodes, "_get_memory_store", side_effect=_tripwire_memory),
            patch.object(nodes, "_sample_analysis", return_value="## Analysis\n```json\n{\"signal\": \"NO_EDGE\"}\n```"),
        ):
            out = nodes.analyze_node(state)

        assert out.analysis_text
        assert out.ai_predictions == [
            {
                "ticker": "NVDA",
                "direction": "NO_EDGE",
                "predicted_change": "",
                "reasoning": "",
                "key_risk": "",
                "probability_up": None,
                "expected_move_pct": None,
                "horizon_days": 5,
                "invalidation_price": None,
            }
        ]


class TestTrackR1GraphJudgeSkipAndParsers:
    def test_run_sector_graph_skips_llm_judge_and_enforces_temperature_in_pit(self):
        """_run_sector_graph(..., as_of_date=...) skips run_llm_judge and enforces temperature_override."""
        from agents import llm_client
        from workflows import weekly_analysis

        observed_temps: list[float | None] = []

        def _fake_llm_fast(prompt, system_prompt="", **kwargs):
            observed_temps.append(llm_client.get_temperature_override())
            if "DATA INVENTORY" in prompt:
                return "VERDICT: SUFFICIENT\nGAPS: None\nREASONING: OK"
            return "- Summary bullet [SOURCE: Archive]"

        def _fake_llm(prompt, system_prompt="", **kwargs):
            observed_temps.append(llm_client.get_temperature_override())
            if "PROGRAMMATIC VALIDATION" in prompt:
                return "STATUS: PASSED\nWell reasoned."
            return (
                "## Analysis\nNVDA trades at $135.00.\n\n"
                "## PRICE PREDICTIONS\n"
                "**NVDA**: BULLISH | Expected move: +3%\n"
                "- Reasoning: Momentum\n- Key risk: Macro\n"
            )

        pit_payload = {
            "news": [
                {
                    "title": "NVDA archive headline",
                    "source": "Archive",
                    "link": "https://example.com/1",
                    "published": "2026-06-10",
                    "summary": "Archived summary text.",
                    "relevance": "point-in-time",
                }
            ],
            "prices": [{"ticker": "NVDA", "price": 135.0, "market_cap": 3e12, "error": None}],
            "technicals": [{"ticker": "NVDA", "rsi_14": 55.0, "error": None}],
            "filings": [],
            "macro": {},
            "context": [],
        }

        sector = {
            "name": "AI & Semiconductors",
            "description": "Chips",
            "tickers": ["NVDA"],
            "keywords": ["NVDA"],
            "supply_chain_map": {},
        }

        with (
            patch("workflows.weekly_analysis._compiled_graph", None),
            patch("workflows.weekly_analysis.LANGFUSE_ENABLED", False),
            patch.object(nodes, "fetch_point_in_time", return_value=pit_payload),
            patch.object(nodes, "call_llm_fast", side_effect=_fake_llm_fast),
            patch.object(nodes, "call_llm", side_effect=_fake_llm),
            patch("evals.llm_judge.run_llm_judge", side_effect=AssertionError("LLM JUDGE MUST BE SKIPPED")),
            patch("evals.scoring.push_scores_to_langfuse", side_effect=AssertionError("LANGFUSE SCORE PUSH MUST BE SKIPPED")),
        ):
            state = weekly_analysis._run_sector_graph(
                "ai_semiconductors",
                sector,
                as_of_date="2026-06-11",
                temperature=0.0,
                use_lessons=False,
                run_evals=True,  # even with run_evals=True, as_of_date MUST skip judge!
                max_fetch_retries=0,
                max_validation_retries=0,
            )

        assert state.pipeline_status == "completed"
        assert state.report_id is None
        assert observed_temps and all(t == 0.0 for t in observed_temps)
        assert llm_client.get_temperature_override() is None

    def test_structured_call_parses_no_edge_and_aliases(self):
        """extract_structured_call must preserve NO_EDGE and map ABSTAIN/INSUFFICIENT/NO EDGE."""
        from utils.structured_call import extract_structured_call

        for raw_sig in ("NO_EDGE", "ABSTAIN", "INSUFFICIENT", "NO EDGE", "no-edge"):
            text = f"Analysis prose.\n```json\n{{\"signal\": \"{raw_sig}\", \"conviction\": 2}}\n```"
            parsed = extract_structured_call(text)
            assert parsed["signal"] == "NO_EDGE", f"Failed for {raw_sig!r}: {parsed}"
            assert parsed["conviction"] == 2

    def test_parse_predictions_supports_anonymized_asset_aliases(self):
        """_parse_predictions must capture ASSET_01 / ASSET_02 aliases for --anonymize mode."""
        text = (
            "## PRICE PREDICTIONS\n"
            "**ASSET_01**: BULLISH | Expected move: +2% to +5%\n"
            "- Reasoning: Strong volume and breakout\n"
            "- Key risk: Macro reversal\n"
            "- **[ASSET_02]**: **NO_EDGE** | Expected move: 0%\n"
            "- Reasoning: Mixed signals\n"
            "- Key risk: Volatility spike\n"
        )
        preds = nodes._parse_predictions(text, ["ASSET_01", "ASSET_02"])
        assert [p["ticker"] for p in preds] == ["ASSET_01", "ASSET_02"]
        assert [p["direction"] for p in preds] == ["BULLISH", "NO_EDGE"]
        assert "breakout" in preds[0]["reasoning"].lower()

        # Colon-inside-bold, numbered list, and NO EDGE / ABSTAIN aliases
        variants_text = (
            "## PRICE PREDICTIONS\n"
            "1. **ASSET_01:** BULLISH | Expected move: +3%\n"
            "- Reasoning: Strong breadth\n"
            "2) **ASSET_02:** **NO EDGE** | Expected move: 0%\n"
            "3. **0700.HK**: ABSTAIN | Expected move: 0%\n"
        )
        preds_v = nodes._parse_predictions(variants_text, ["ASSET_01", "ASSET_02", "0700.HK"])
        assert [p["ticker"] for p in preds_v] == ["ASSET_01", "ASSET_02", "0700.HK"]
        assert [p["direction"] for p in preds_v] == ["BULLISH", "NO_EDGE", "NO_EDGE"]


class TestTrackR1PriceHorizonBenchmarkAndChromaTs:
    def test_close_at_horizon_falls_back_from_2800hk_on_zero_or_nan_open(self):
        """2800.HK with 0.0 or NaN open at entry_bar/exit_bar must fall back cleanly to ^HSI."""
        pre_dates = pd.bdate_range(end="2026-06-12", periods=25)
        post_dates = pd.bdate_range(start="2026-06-15", periods=6)
        all_dates = pre_dates.append(post_dates)

        hk_opens = np.full(len(all_dates), 400.0)
        hk_opens[25] = 400.0
        hk_opens[30] = 420.0  # +5.0%
        hk_df = pd.DataFrame(
            {"Open": hk_opens, "Close": hk_opens, "High": hk_opens + 1, "Low": hk_opens - 1},
            index=all_dates,
        )

        hsi_opens = np.full(len(all_dates), 18000.0)
        hsi_opens[25] = 18000.0
        hsi_opens[30] = 18180.0  # +1.0%
        hsi_df = pd.DataFrame(
            {"Open": hsi_opens, "Close": hsi_opens, "High": hsi_opens + 50, "Low": hsi_opens - 50},
            index=all_dates,
        )

        for bad_idx, bad_val in ((25, 0.0), (30, 0.0), (25, float("nan")), (30, float("nan"))):
            tr_opens = np.full(len(all_dates), 20.0)
            tr_opens[bad_idx] = bad_val
            tr_df = pd.DataFrame(
                {"Open": tr_opens, "Close": np.full(len(all_dates), 20.0), "High": 21.0, "Low": 19.0},
                index=all_dates,
            )

            def _fake_ticker(symbol: str, _tr_df=tr_df):
                m = MagicMock()
                if symbol == "0700.HK":
                    m.history.return_value = hk_df.copy()
                elif symbol == "2800.HK":
                    m.history.return_value = _tr_df.copy()
                else:
                    m.history.return_value = hsi_df.copy()
                return m

            with patch("yfinance.Ticker", side_effect=_fake_ticker):
                res = close_at_horizon(
                    "0700.HK",
                    "2026-06-12",
                    trading_days=5,
                    execution="next_open",
                    use_hk_total_return_bench=True,
                )

            assert res is not None
            assert res["benchmark_ticker"] == "^HSI", f"Expected ^HSI fallback for bad_idx={bad_idx}, bad_val={bad_val}"
            assert res["benchmark_return_pct"] == 1.0
            assert res["excess_return_pct"] == 4.0

        # Also test missing exit date in 2800.HK (must NOT stale forward-fill; must fall back to ^HSI)
        tr_missing_exit = pd.DataFrame(
            {"Open": np.full(len(all_dates) - 1, 20.0), "Close": np.full(len(all_dates) - 1, 20.0)},
            index=all_dates[:-1],
        )

        def _fake_ticker_missing_exit(symbol: str):
            m = MagicMock()
            if symbol == "0700.HK":
                m.history.return_value = hk_df.copy()
            elif symbol == "2800.HK":
                m.history.return_value = tr_missing_exit.copy()
            else:
                m.history.return_value = hsi_df.copy()
            return m

        with patch("yfinance.Ticker", side_effect=_fake_ticker_missing_exit):
            res_missing = close_at_horizon(
                "0700.HK",
                "2026-06-12",
                trading_days=5,
                execution="next_open",
                use_hk_total_return_bench=True,
            )
            # Round 2 P1-2: execution="close" MUST ALSO fall back from 2800.HK to ^HSI
            # on missing exit bar instead of stale-forward-filling a 0.0% return!
            res_missing_close = close_at_horizon(
                "0700.HK",
                "2026-06-12",
                trading_days=5,
                execution="close",
                use_hk_total_return_bench=True,
            )
        assert res_missing is not None
        assert res_missing["benchmark_ticker"] == "^HSI"
        assert res_missing["benchmark_return_pct"] == 1.0

        # In close mode, 2800.HK is missing the 5th post-cutoff session (index 29) -> must fall back to ^HSI
        hk_close_vals = np.full(len(all_dates), 400.0)
        hk_close_vals[24] = 400.0
        hk_close_vals[29] = 420.0  # +5.0%
        hk_close_df = pd.DataFrame(
            {"Open": hk_close_vals, "Close": hk_close_vals, "High": hk_close_vals + 1, "Low": hk_close_vals - 1},
            index=all_dates,
        )
        hsi_close_vals = np.full(len(all_dates), 18000.0)
        hsi_close_vals[24] = 18000.0
        hsi_close_vals[29] = 18360.0  # +2.0%
        hsi_close_df = pd.DataFrame(
            {"Open": hsi_close_vals, "Close": hsi_close_vals, "High": hsi_close_vals + 50, "Low": hsi_close_vals - 50},
            index=all_dates,
        )
        tr_short_close = pd.DataFrame(
            {"Open": np.full(28, 20.0), "Close": np.full(28, 20.0)},
            index=all_dates[:28],  # stops 2 bars before index 29!
        )

        def _fake_ticker_short_close(symbol: str):
            m = MagicMock()
            if symbol == "0700.HK":
                m.history.return_value = hk_close_df.copy()
            elif symbol == "2800.HK":
                m.history.return_value = tr_short_close.copy()
            else:
                m.history.return_value = hsi_close_df.copy()
            return m

        with patch("yfinance.Ticker", side_effect=_fake_ticker_short_close):
            res_short_close = close_at_horizon(
                "0700.HK",
                "2026-06-12",
                trading_days=5,
                execution="close",
                use_hk_total_return_bench=True,
            )
        assert res_missing_close is not None
        assert res_short_close is not None
        assert res_short_close["benchmark_ticker"] == "^HSI"
        assert res_short_close["benchmark_return_pct"] == 2.0
        assert res_short_close["excess_return_pct"] == 3.0

        # Round 2 P2-1: forward_return benchmark with object-dtype None falls back cleanly to ^HSI
        tr_obj_none = pd.DataFrame(
            {"Open": [20.0] * 25 + [None] * 6, "Close": [20.0] * len(all_dates)},
            index=all_dates,
            dtype=object,
        )

        def _fake_ticker_obj_none(symbol: str):
            m = MagicMock()
            if symbol == "0700.HK":
                m.history.return_value = hk_df.copy()
            elif symbol == "2800.HK":
                m.history.return_value = tr_obj_none.copy()
            else:
                m.history.return_value = hsi_df.copy()
            return m

        with patch("yfinance.Ticker", side_effect=_fake_ticker_obj_none):
            fwd_fallback = forward_return("0700.HK", "2026-06-12", trading_days=5)
        assert fwd_fallback is not None
        assert fwd_fallback["benchmark_ticker"] == "^HSI"
        assert fwd_fallback["benchmark_return_pct"] == 1.0

    def test_close_at_horizon_falls_back_to_hsi_when_2800hk_raises_exception(self):
        """Round 3 P2-B: exception fetching 2800.HK must fall back cleanly to ^HSI (matching forward_return)."""
        pre_dates = pd.bdate_range(end="2026-06-12", periods=25)
        post_dates = pd.bdate_range(start="2026-06-15", periods=6)
        all_dates = pre_dates.append(post_dates)

        hk_vals = np.full(len(all_dates), 400.0)
        hk_vals[24] = 400.0
        hk_vals[25] = 400.0
        hk_vals[29] = 420.0  # +5.0% in close mode
        hk_vals[30] = 420.0  # +5.0% in next_open mode
        hk_df = pd.DataFrame(
            {"Open": hk_vals, "Close": hk_vals, "High": hk_vals + 1, "Low": hk_vals - 1},
            index=all_dates,
        )

        hsi_vals = np.full(len(all_dates), 18000.0)
        hsi_vals[24] = 18000.0
        hsi_vals[25] = 18000.0
        hsi_vals[29] = 18180.0  # +1.0% in close mode
        hsi_vals[30] = 18180.0  # +1.0% in next_open mode
        hsi_df = pd.DataFrame(
            {"Open": hsi_vals, "Close": hsi_vals, "High": hsi_vals + 50, "Low": hsi_vals - 50},
            index=all_dates,
        )

        def _ticker_2800_raises(symbol: str):
            m = MagicMock()
            if symbol == "0700.HK":
                m.history.return_value = hk_df.copy()
            elif symbol == "2800.HK":
                m.history.side_effect = RuntimeError("Yahoo 2800.HK fetch failure")
            else:
                m.history.return_value = hsi_df.copy()
            return m

        with patch("yfinance.Ticker", side_effect=_ticker_2800_raises):
            res_next_open = close_at_horizon(
                "0700.HK",
                "2026-06-12",
                trading_days=5,
                execution="next_open",
                use_hk_total_return_bench=True,
            )
            res_close = close_at_horizon(
                "0700.HK",
                "2026-06-12",
                trading_days=5,
                execution="close",
                use_hk_total_return_bench=True,
            )
            fwd_ref = forward_return("0700.HK", "2026-06-12", trading_days=5)

        for res in (res_next_open, res_close, fwd_ref):
            assert res is not None
            assert res["benchmark_ticker"] == "^HSI"
            assert res["change_pct"] == 5.0
            assert res["benchmark_return_pct"] == 1.0
            assert res["excess_return_pct"] == 4.0

        # If ALL benchmark candidates raise, stock outcome still resolves with None benchmark/excess
        def _ticker_all_benches_raise(symbol: str):
            m = MagicMock()
            if symbol == "0700.HK":
                m.history.return_value = hk_df.copy()
            else:
                m.history.side_effect = RuntimeError(f"Yahoo {symbol} unavailable")
            return m

        with patch("yfinance.Ticker", side_effect=_ticker_all_benches_raise):
            res_no_bench = close_at_horizon(
                "0700.HK",
                "2026-06-12",
                trading_days=5,
                execution="next_open",
                use_hk_total_return_bench=True,
            )
        assert res_no_bench is not None
        assert res_no_bench["change_pct"] == 5.0
        assert res_no_bench["benchmark_return_pct"] is None
        assert res_no_bench["excess_return_pct"] is None

    def test_chroma_ingest_articles_preserves_full_iso_and_stores_integer_published_ts(self):
        """ingest_articles must preserve >20-char ISO timestamps and store integer published_ts."""
        from datetime import datetime, timezone
        from vectordb import chroma_store

        fake_col = MagicMock()
        iso_full = "2026-06-11T14:00:00+00:00"
        expected_ts = int(datetime(2026, 6, 11, 14, 0, 0, tzinfo=timezone.utc).timestamp())
        articles = [
            {
                "title": "NVDA full ISO UTC timestamp test headline",
                "summary": "Detailed body text that is comfortably longer than twenty characters.",
                "source": "Reuters",
                "published": iso_full,
                "link": "https://example.com/iso",
                "relevance": "ticker:NVDA",
            },
            {
                "title": "Undated article headline with enough body content",
                "summary": "Detailed body text that is comfortably longer than twenty characters.",
                "source": "Archive",
                "published": "unknown",
                "link": "https://example.com/unknown",
                "relevance": "ticker:NVDA",
            },
        ]

        with patch.object(chroma_store, "_get_collection", return_value=fake_col):
            count = chroma_store.ingest_articles(articles, "ai_semiconductors", "run-123")

        assert count == 2
        fake_col.upsert.assert_called_once()
        metas = fake_col.upsert.call_args.kwargs["metadatas"]
        assert metas[0]["published"] == iso_full
        assert len(metas[0]["published"]) > 20
        assert isinstance(metas[0]["published_ts"], int)
        assert metas[0]["published_ts"] == expected_ts
        # Unparseable date omits published_ts (Chroma does not accept None metadata values)
        assert "published_ts" not in metas[1]


