"""
Unit tests for data_sources/sec_edgar.py — zero-config compliant User-Agent & mocked fetches.

All network calls are mocked; no live SEC EDGAR requests are made.
"""

from __future__ import annotations

from unittest.mock import MagicMock, patch

from config import settings
from data_sources import sec_edgar


def _mock_json_response(payload: dict) -> MagicMock:
    resp = MagicMock()
    resp.json.return_value = payload
    resp.raise_for_status.return_value = None
    return resp


class TestSecEdgarUserAgentConfig:
    """Verify compliant default User-Agent header and custom email override."""

    def test_settings_defines_default_sec_edgar_email(self):
        assert settings.DEFAULT_SEC_EDGAR_EMAIL == "research@marketpulse.dev"
        assert isinstance(settings.SEC_EDGAR_EMAIL, str)
        assert len(settings.SEC_EDGAR_EMAIL.strip()) > 0

    def test_default_headers_use_marketpulse_research_contact(self, monkeypatch):
        monkeypatch.setattr(sec_edgar, "SEC_EDGAR_EMAIL", settings.DEFAULT_SEC_EDGAR_EMAIL)
        headers = sec_edgar._sec_headers()
        assert headers["User-Agent"] == "MarketPulse-Research/1.0 (research@marketpulse.dev)"
        assert headers["Accept-Encoding"] == "gzip, deflate"

    def test_blank_or_whitespace_email_falls_back_to_default(self, monkeypatch):
        for blank in ("", "   ", None):
            monkeypatch.setattr(sec_edgar, "SEC_EDGAR_EMAIL", blank)
            headers = sec_edgar._sec_headers()
            assert headers["User-Agent"] == "MarketPulse-Research/1.0 (research@marketpulse.dev)"

    def test_custom_sec_edgar_email_override_applies_dynamically(self, monkeypatch):
        monkeypatch.setattr(sec_edgar, "SEC_EDGAR_EMAIL", "  analyst@firm.com  ")
        headers = sec_edgar._sec_headers()
        assert headers["User-Agent"] == "MarketPulse-Research/1.0 (analyst@firm.com)"


class TestSecEdgarMockedFetches:
    """Verify search_filings and get_company_filings_by_ticker without live network."""

    def test_search_filings_uses_default_header_and_returns_clean_shape(self, monkeypatch):
        monkeypatch.setattr(sec_edgar, "SEC_EDGAR_EMAIL", "")
        monkeypatch.setattr(sec_edgar, "_rate_limit", lambda: None)

        fake_payload = {
            "hits": {
                "hits": [
                    {
                        "_source": {
                            "display_names": ["NVIDIA CORP (NVDA)"],
                            "form_type": "10-K",
                            "file_date": "2026-02-26",
                            "display_description": "Annual report [Section 13 and 15(d)]",
                            "entity_id": "0001045810",
                            "file_num": "000-23985",
                        }
                    }
                ]
            }
        }

        with patch("utils.http_retry.resilient_get", return_value=_mock_json_response(fake_payload)) as mock_get:
            results = sec_edgar.search_filings("NVDA", filing_type="10-K", max_results=2)

        assert len(results) == 1
        assert "error" not in results[0]
        assert results[0] == {
            "company": "NVIDIA CORP (NVDA)",
            "type": "10-K",
            "date": "2026-02-26",
            "description": "Annual report [Section 13 and 15(d)]",
            "url": "https://www.sec.gov/Archives/edgar/data/0001045810/000-23985",
        }
        mock_get.assert_called_once()
        sent_headers = mock_get.call_args.kwargs["headers"]
        assert sent_headers["User-Agent"] == "MarketPulse-Research/1.0 (research@marketpulse.dev)"

    def test_search_filings_respects_custom_email_override(self, monkeypatch):
        monkeypatch.setattr(sec_edgar, "SEC_EDGAR_EMAIL", "desk@example.org")
        monkeypatch.setattr(sec_edgar, "_rate_limit", lambda: None)

        fake_payload = {"hits": {"hits": []}}
        with patch("utils.http_retry.resilient_get", return_value=_mock_json_response(fake_payload)) as mock_get:
            results = sec_edgar.search_filings("NVDA")

        assert results == []
        sent_headers = mock_get.call_args.kwargs["headers"]
        assert sent_headers["User-Agent"] == "MarketPulse-Research/1.0 (desk@example.org)"

    def test_get_company_filings_by_ticker_works_out_of_the_box(self, monkeypatch):
        monkeypatch.setattr(sec_edgar, "SEC_EDGAR_EMAIL", "")
        monkeypatch.setattr(sec_edgar, "_cik_cache", {})
        monkeypatch.setattr(sec_edgar, "_rate_limit", lambda: None)

        tickers_payload = {
            "0": {"cik_str": 1045810, "ticker": "NVDA", "title": "NVIDIA CORP"},
        }
        submissions_payload = {
            "filings": {
                "recent": {
                    "form": ["8-K", "10-K"],
                    "filingDate": ["2026-03-01", "2026-02-26"],
                    "accessionNumber": ["0001045810-26-000020", "0001045810-26-000012"],
                    "primaryDocument": ["nvda-8k.htm", "nvda-20260125.htm"],
                    "primaryDocDescription": ["8-K", "10-K"],
                }
            }
        }

        def fake_resilient_get(url, **kwargs):
            assert kwargs["headers"]["User-Agent"] == "MarketPulse-Research/1.0 (research@marketpulse.dev)"
            if "company_tickers.json" in url:
                return _mock_json_response(tickers_payload)
            return _mock_json_response(submissions_payload)

        with patch("utils.http_retry.resilient_get", side_effect=fake_resilient_get) as mock_get:
            filings = sec_edgar.get_company_filings_by_ticker("NVDA", filing_type="10-K", max_results=1)

        assert mock_get.call_count == 2
        assert len(filings) == 1
        filing = filings[0]
        assert "error" not in filing
        assert filing["company"] == "NVIDIA CORP"
        assert filing["ticker"] == "NVDA"
        assert filing["type"] == "10-K"
        assert filing["date"] == "2026-02-26"
        assert filing["cik"] == "1045810"
        assert filing["accession_number"] == "0001045810-26-000012"
        assert filing["url"] == (
            "https://www.sec.gov/Archives/edgar/data/1045810/000104581026000012/nvda-20260125.htm"
        )
