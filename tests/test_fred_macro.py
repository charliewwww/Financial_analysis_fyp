"""
Tests for data_sources/fred_macro.py — with mocked FRED API.

No real API calls — all HTTP responses are mocked.
"""

import pytest
from unittest.mock import patch, MagicMock
from datetime import datetime


class TestGetMacroSnapshot:
    @patch("config.settings.FRED_API_KEY", "")
    def test_no_api_key_returns_unavailable(self):
        """Should return gracefully when FRED_API_KEY is not set."""
        from data_sources.fred_macro import get_macro_snapshot

        result = get_macro_snapshot()
        assert "_meta" in result
        assert result["_meta"]["api_status"] == "unavailable"

    @patch("config.settings.FRED_API_KEY", "test_key_123")
    def test_successful_fetch(self):
        """Should return indicator data when API works."""
        from data_sources.fred_macro import get_macro_snapshot

        # Mock the Fred class from fredapi
        mock_fred = MagicMock()
        # Return a pandas Series with 15 values for each call
        import pandas as pd
        import numpy as np
        dates = pd.date_range(end="2026-02-01", periods=15, freq="ME")
        mock_series = pd.Series(np.linspace(4.0, 5.33, 15), index=dates)
        mock_fred.get_series.return_value = mock_series

        with patch("fredapi.Fred", return_value=mock_fred):
            result = get_macro_snapshot()
            assert "_meta" in result
            indicator_keys = [k for k in result if not k.startswith("_")]
            assert len(indicator_keys) > 0

    @patch("config.settings.FRED_API_KEY", "test_key_123")
    def test_short_cpi_series_never_emits_raw_index_as_yoy_percent(self):
        """Regression: <13 CPI observations must be skipped rather than emitting '334% YoY'."""
        import pandas as pd
        from data_sources.fred_macro import get_macro_snapshot

        mock_fred = MagicMock()
        # Only 11 monthly points — not enough for 12-month YoY change
        dates = pd.date_range(end="2026-06-01", periods=11, freq="ME")
        cpi_raw = pd.Series([320.0 + i * 1.4 for i in range(11)], index=dates)
        rate_series = pd.Series([4.5] * 11, index=dates)

        def _fake_get_series(series_id, observation_start=None):
            return cpi_raw if series_id == "CPIAUCSL" else rate_series

        mock_fred.get_series.side_effect = _fake_get_series

        with patch("fredapi.Fred", return_value=mock_fred):
            result = get_macro_snapshot()
            assert "cpi_yoy" not in result

    @patch("config.settings.FRED_API_KEY", "test_key_123")
    def test_thirteen_cpi_points_computes_yoy_without_bogus_previous_delta(self):
        """Regression: with exactly 13 CPI points, YoY % is computed and previous_value stays None."""
        import pandas as pd
        from data_sources.fred_macro import get_macro_snapshot

        mock_fred = MagicMock()
        dates = pd.date_range(end="2026-06-01", periods=13, freq="ME")
        # 300.0 -> 309.0 over 12 months = +3.0% YoY
        vals = [300.0 + i * 0.75 for i in range(13)]
        cpi_raw = pd.Series(vals, index=dates)
        mock_fred.get_series.return_value = cpi_raw

        with patch("fredapi.Fred", return_value=mock_fred):
            result = get_macro_snapshot()
            assert "cpi_yoy" in result
            assert result["cpi_yoy"]["value"] == pytest.approx(3.0, abs=0.05)
            assert result["cpi_yoy"]["previous_value"] is None
            assert result["cpi_yoy"]["change"] is None

    @patch("config.settings.FRED_API_KEY", "test_key_123")
    def test_api_failure_degrades_gracefully(self):
        """Should not crash if FRED API returns errors."""
        from data_sources.fred_macro import get_macro_snapshot

        mock_fred = MagicMock()
        mock_fred.get_series.side_effect = Exception("FRED API down")

        with patch("fredapi.Fred", return_value=mock_fred):
            result = get_macro_snapshot()
            assert isinstance(result, dict)
            assert "_meta" in result


class TestFormatMacroForPrompt:
    def test_empty_data(self):
        """Should handle empty macro data."""
        from data_sources.fred_macro import format_macro_for_prompt

        result = format_macro_for_prompt({})
        assert isinstance(result, str)

    def test_unavailable_api(self):
        """Should produce a useful message when API is unavailable."""
        from data_sources.fred_macro import format_macro_for_prompt

        data = {"_meta": {"api_status": "unavailable", "reason": "No key"}}
        result = format_macro_for_prompt(data)
        assert isinstance(result, str)

    def test_formats_indicators(self):
        """Should format indicator data into readable text."""
        from data_sources.fred_macro import format_macro_for_prompt

        data = {
            "fed_funds_rate": {
                "value": 5.33,
                "date": "2026-01-01",
                "name": "Federal Funds Rate",
                "unit": "%",
                "trend": "stable",
                "description": "The Fed's target rate.",
                "interpretation": {},
            },
            "_meta": {"api_status": "ok", "source": "FRED", "indicators_fetched": 1, "fetched_at": "2026-01-01T00:00:00"},
        }
        result = format_macro_for_prompt(data)
        assert "Federal Funds Rate" in result
        assert "5.33" in result
        assert "[FRED:" in result or "5.33" in result

    def test_formats_series_id_for_precise_citations(self):
        from data_sources.fred_macro import format_macro_for_prompt

        data = {
            "treasury_10y": {
                "series_id": "DGS10",
                "value": 4.55,
                "date": "2026-06-25",
                "name": "10-Year Treasury Yield",
                "unit": "%",
                "trend": "rising",
                "description": "Benchmark yield.",
                "interpretation": {},
            },
            "_meta": {"api_status": "ok", "source": "FRED", "indicators_fetched": 1, "fetched_at": "2026-06-25T00:00:00"},
        }
        result = format_macro_for_prompt(data)
        assert "[FRED: DGS10]" in result


class TestYfinanceMacroFallback:
    """Offline tests for the zero-API-key Yahoo Finance market-implied macro fallback."""

    _FAKE_SERIES = {
        "^TNX": [("2026-12-17", 4.90), ("2026-12-18", 4.98)],
        "^VIX": [("2026-12-17", 20.40), ("2026-12-18", 17.39)],
        "^GSPC": [("2026-12-17", 7196.60), ("2026-12-18", 7301.33)],
        "^HSI": [("2026-12-17", 21872.67), ("2026-12-18", 22006.64)],
        "DX-Y.NYB": [("2026-12-17", 106.29), ("2026-12-18", 106.29)],
        "CL=F": [("2026-12-17", 71.20), ("2026-12-18", 72.60)],
    }

    _EXPECTED_ORDER = ["DGS10", "VIXCLS", "SP500", "HSI", "DXY", "WTI_OIL"]

    def test_pytest_guard_returns_empty_without_network(self):
        """Under pytest without monkeypatching, fallback stays offline and returns {}."""
        from data_sources.fred_macro import (
            _fetch_yfinance_macro_fallback,
            _load_yfinance_macro_series,
        )

        assert _load_yfinance_macro_series("^TNX") == []
        assert _load_yfinance_macro_series("CL=F") == []
        assert _fetch_yfinance_macro_fallback() == {}

    def test_fetch_yfinance_macro_fallback_all_six_series(self, monkeypatch):
        """All 6 global macro benchmarks should populate in FRED-compatible shape & deterministic order."""
        import data_sources.fred_macro as fm

        monkeypatch.setattr(
            fm,
            "_load_yfinance_macro_series",
            lambda symbol: list(self._FAKE_SERIES.get(symbol, [])),
        )

        result = fm._fetch_yfinance_macro_fallback()

        assert [k for k in result.keys() if k != "_meta"] == self._EXPECTED_ORDER
        assert set(result.keys()) == {*self._EXPECTED_ORDER, "_meta"}
        meta = result["_meta"]
        assert meta["api_status"] == "ok"
        assert meta["source"] == "Yahoo Finance Macro"
        assert meta["indicators_fetched"] == 6
        assert meta["fallback"] is True
        assert meta["errors"] is None

        dgs10 = result["DGS10"]
        assert dgs10["name"] == "10-Year Treasury Yield"
        assert dgs10["value"] == pytest.approx(4.98)
        assert dgs10["previous"] == pytest.approx(4.90)
        assert dgs10["previous_value"] == pytest.approx(4.90)
        assert dgs10["change"] == pytest.approx(0.08)
        assert dgs10["change_pct"] == pytest.approx(1.63, abs=0.01)
        assert dgs10["trend"] == "rising"
        assert dgs10["unit"] == "%"
        assert dgs10["date"] == "2026-12-18"
        assert dgs10["source"] == "Yahoo Finance Macro"
        assert dgs10["symbol"] == "^TNX"

        assert result["VIXCLS"]["trend"] == "falling"
        assert result["VIXCLS"]["unit"] == "index"
        assert result["SP500"]["trend"] == "rising"
        assert result["HSI"]["trend"] == "rising"
        assert result["DXY"]["trend"] == "stable"
        assert result["DXY"]["change"] == pytest.approx(0.0)
        assert result["DXY"]["change_pct"] == pytest.approx(0.0)

        wti = result["WTI_OIL"]
        assert wti["series_id"] == "WTI_OIL"
        assert wti["symbol"] == "CL=F"
        assert wti["name"] == "WTI Crude Oil"
        assert wti["value"] == pytest.approx(72.60)
        assert wti["previous"] == pytest.approx(71.20)
        assert wti["previous_value"] == pytest.approx(71.20)
        assert wti["change"] == pytest.approx(1.40)
        assert wti["change_pct"] == pytest.approx(1.97, abs=0.01)
        assert wti["trend"] == "rising"
        assert wti["unit"] == "USD/bbl"
        assert wti["date"] == "2026-12-18"
        assert wti["source"] == "Yahoo Finance Macro"
        assert wti["url"] == "https://finance.yahoo.com/quote/CL%3DF"
        assert "Asia import-cost barometer" in wti["description"]

        # Verify workflows/nodes.py macro_data scoring reaches 1.0/1.0 with 6/6 indicators
        macro_pts = min(round(meta["indicators_fetched"] / 6 * 1.0, 2), 1.0)
        assert macro_pts == pytest.approx(1.0)

    def test_get_macro_snapshot_falls_back_when_no_api_key(self, monkeypatch):
        """When FRED_API_KEY is empty, get_macro_snapshot() should return Yahoo Finance fallback."""
        import data_sources.fred_macro as fm

        monkeypatch.setattr("config.settings.FRED_API_KEY", "")
        monkeypatch.setattr(
            fm,
            "_load_yfinance_macro_series",
            lambda symbol: list(self._FAKE_SERIES.get(symbol, [])),
        )

        result = fm.get_macro_snapshot()

        assert result["_meta"]["api_status"] == "ok"
        assert result["_meta"]["source"] == "Yahoo Finance Macro"
        assert result["_meta"]["indicators_fetched"] == 6
        for key in self._EXPECTED_ORDER:
            assert key in result
            assert result[key]["source"] == "Yahoo Finance Macro"

    def test_get_macro_snapshot_falls_back_when_fredapi_unavailable(self, monkeypatch):
        """When FRED_API_KEY is set but fredapi is missing, fallback should still populate macro."""
        import sys
        import data_sources.fred_macro as fm

        monkeypatch.setattr("config.settings.FRED_API_KEY", "test_key_123")
        monkeypatch.setitem(sys.modules, "fredapi", None)
        monkeypatch.setattr(
            fm,
            "_load_yfinance_macro_series",
            lambda symbol: list(self._FAKE_SERIES.get(symbol, [])),
        )

        result = fm.get_macro_snapshot()

        assert result["_meta"]["api_status"] == "ok"
        assert result["_meta"]["source"] == "Yahoo Finance Macro"
        assert result["_meta"]["indicators_fetched"] == 6

    def test_partial_failure_resilience(self, monkeypatch):
        """If some Yahoo Finance symbols fail or raise, remaining indicators still succeed."""
        import data_sources.fred_macro as fm

        def _flaky_loader(symbol: str):
            if symbol == "^HSI":
                raise RuntimeError("timeout")
            if symbol == "DX-Y.NYB":
                return []
            if symbol == "^VIX":
                return [("2026-12-18", 27.5)]  # Single observation edge case
            return list(self._FAKE_SERIES[symbol])

        monkeypatch.setattr(fm, "_load_yfinance_macro_series", _flaky_loader)

        result = fm._fetch_yfinance_macro_fallback()

        assert set(result.keys()) == {"DGS10", "VIXCLS", "SP500", "WTI_OIL", "_meta"}
        assert [k for k in result.keys() if k != "_meta"] == ["DGS10", "VIXCLS", "SP500", "WTI_OIL"]
        assert result["_meta"]["api_status"] == "ok"
        assert result["_meta"]["indicators_fetched"] == 4
        assert result["_meta"]["errors"] is not None
        assert len(result["_meta"]["errors"]) == 2
        assert result["VIXCLS"]["value"] == pytest.approx(27.5)
        assert result["VIXCLS"]["previous"] is None
        assert result["VIXCLS"]["change"] is None
        assert result["VIXCLS"]["change_pct"] is None
        assert result["VIXCLS"]["trend"] == "unknown"
        assert result["WTI_OIL"]["value"] == pytest.approx(72.60)

    def test_all_series_fail_returns_empty_and_preserves_unavailable_meta(self, monkeypatch):
        """When every fallback symbol fails, helper returns {} and snapshot degrades gracefully."""
        import data_sources.fred_macro as fm

        def _always_fail(symbol: str):
            raise ConnectionError(f"offline for {symbol}")

        monkeypatch.setattr("config.settings.FRED_API_KEY", "")
        monkeypatch.setattr(fm, "_load_yfinance_macro_series", _always_fail)

        assert fm._fetch_yfinance_macro_fallback() == {}

        snapshot = fm.get_macro_snapshot()
        assert "_meta" in snapshot
        assert snapshot["_meta"]["api_status"] == "unavailable"

    def test_format_macro_for_prompt_yfinance_fallback(self, monkeypatch):
        """Prompt formatter should credit Yahoo Finance and render all 6 series in deterministic order."""
        import data_sources.fred_macro as fm

        monkeypatch.setattr(
            fm,
            "_load_yfinance_macro_series",
            lambda symbol: list(self._FAKE_SERIES.get(symbol, [])),
        )

        macro = fm._fetch_yfinance_macro_fallback()
        # Shuffle dict key order to verify deterministic prompt rendering
        shuffled = {k: macro[k] for k in ["WTI_OIL", "DXY", "HSI", "SP500", "VIXCLS", "DGS10", "_meta"]}
        prompt_text = fm.format_macro_for_prompt(shuffled)

        assert "## MACROECONOMIC CONTEXT" in prompt_text
        assert "Market-Implied Macro Indicators (Yahoo Finance)" in prompt_text
        assert "FRED (Federal Reserve Economic Data)" not in prompt_text
        assert "10-Year Treasury Yield" in prompt_text
        assert "4.98%" in prompt_text
        assert "[Yahoo Finance: ^TNX / DGS10]" in prompt_text
        assert "VIX Volatility Index" in prompt_text
        assert "17.39 index" in prompt_text
        assert "S&P 500 Index" in prompt_text
        assert "Hang Seng Index" in prompt_text
        assert "US Dollar Index (DXY)" in prompt_text
        assert "WTI Crude Oil" in prompt_text
        assert "72.6 USD/bbl" in prompt_text
        assert "[Yahoo Finance: CL=F / WTI_OIL]" in prompt_text
        assert "+1.63%" in prompt_text
        # Level notes for DGS10 (>4.5%), DXY (>105), and WTI_OIL (60 < 72.6 < 90)
        assert "Above 4.5%" in prompt_text
        assert "Above 105" in prompt_text
        assert "benign energy backdrop" in prompt_text
        assert "crude oil prices" in prompt_text

        # Deterministic ordering in formatted prompt
        headings = [
            "### 10-Year Treasury Yield",
            "### VIX Volatility Index",
            "### S&P 500 Index",
            "### Hang Seng Index",
            "### US Dollar Index (DXY)",
            "### WTI Crude Oil",
        ]
        positions = [prompt_text.index(h) for h in headings]
        assert positions == sorted(positions)

    @pytest.mark.parametrize(
        "oil_price,expected_phrase",
        [
            (95.40, "elevated energy inflation pressure"),
            (90.00, "elevated energy inflation pressure"),
            (74.50, "benign energy backdrop"),
            (60.00, "disinflationary tailwind"),
            (54.25, "disinflationary tailwind"),
        ],
    )
    def test_wti_oil_level_thresholds_in_prompt(self, oil_price, expected_phrase, monkeypatch):
        """WTI_OIL level note should cleanly classify >= $90, <= $60, and in-between regimes."""
        import data_sources.fred_macro as fm

        series_override = {
            **self._FAKE_SERIES,
            "CL=F": [("2026-12-17", oil_price - 1.0), ("2026-12-18", oil_price)],
        }
        monkeypatch.setattr(
            fm,
            "_load_yfinance_macro_series",
            lambda symbol: list(series_override.get(symbol, [])),
        )

        macro = fm._fetch_yfinance_macro_fallback()
        prompt_text = fm.format_macro_for_prompt(macro)
        assert expected_phrase in prompt_text

    def test_format_macro_for_prompt_yfinance_without_meta(self):
        """Prompt formatter should still format fallback indicators if _meta is omitted."""
        from data_sources.fred_macro import format_macro_for_prompt

        macro = {
            "DGS10": {
                "series_id": "DGS10",
                "symbol": "^TNX",
                "name": "10-Year Treasury Yield",
                "value": 4.75,
                "previous": 4.70,
                "change": 0.05,
                "change_pct": 1.06,
                "trend": "rising",
                "unit": "%",
                "date": "2026-12-18",
                "source": "Yahoo Finance Macro",
                "interpretation": {},
            }
        }
        prompt_text = format_macro_for_prompt(macro)
        assert "Market-Implied Macro Indicators (Yahoo Finance)" in prompt_text
        assert "10-Year Treasury Yield" in prompt_text
        assert "4.75%" in prompt_text

    def test_load_yfinance_macro_series_parses_history_when_not_in_pytest(self, monkeypatch):
        """Outside pytest guard, _load_yfinance_macro_series parses Close values and drops NaNs."""
        import sys
        import types
        import pandas as pd
        import data_sources.fred_macro as fm

        monkeypatch.delenv("PYTEST_CURRENT_TEST", raising=False)

        dates = pd.to_datetime(["2026-12-16", "2026-12-17", "2026-12-18"])
        fake_df = pd.DataFrame({"Close": [4.89, float("nan"), 4.98]}, index=dates)

        fake_ticker = MagicMock()
        fake_ticker.history.return_value = fake_df
        fake_yf = types.ModuleType("yfinance")
        fake_yf.Ticker = MagicMock(return_value=fake_ticker)
        monkeypatch.setitem(sys.modules, "yfinance", fake_yf)

        points = fm._load_yfinance_macro_series("^TNX")
        assert points == [("2026-12-16", 4.89), ("2026-12-18", 4.98)]
        fake_yf.Ticker.assert_called_once_with("^TNX")
        fake_ticker.history.assert_called_once_with(period="10d", interval="1d")

    def test_citation_grounder_recognizes_fallback_indicators(self, monkeypatch):
        """All 6 Yahoo Finance macro fallback entries should ground as verified macro sources."""
        import data_sources.fred_macro as fm
        from utils.citation_grounder import CitationRegistry

        monkeypatch.setattr(
            fm,
            "_load_yfinance_macro_series",
            lambda symbol: list(self._FAKE_SERIES.get(symbol, [])),
        )

        macro = fm._fetch_yfinance_macro_fallback()
        sources = CitationRegistry._sources_from_macro_data(macro)
        assert len(sources) == 6
        assert all(s.verified for s in sources)
        assert all("finance.yahoo.com/quote/" in s.url for s in sources)
        assert any(s.url == "https://finance.yahoo.com/quote/CL%3DF" for s in sources)
