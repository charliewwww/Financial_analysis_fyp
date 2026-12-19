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
