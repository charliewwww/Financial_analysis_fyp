"""Cycle 246 Track 246B — Security, HKEX canonicalization & finite numeric guards
for app.pipeline.signal_extractor (exact count: 5 pytest tests).
"""

from __future__ import annotations

import math
from types import SimpleNamespace

from app.pipeline.signal_extractor import (
    _safe_confidence,
    _safe_http_url,
    build_enriched_sources,
    build_sources,
    extract_conviction,
    extract_signal,
    from_pipeline_state,
)


def test_safe_http_url_allows_valid_http_https_and_rejects_unsafe_schemes() -> None:
    assert _safe_http_url("https://www.sec.gov/nvda-10q") == "https://www.sec.gov/nvda-10q"
    assert (
        _safe_http_url("  http://finance.yahoo.com/quote/0700.HK?p=0700.HK  ")
        == "http://finance.yahoo.com/quote/0700.HK?p=0700.HK"
    )
    assert _safe_http_url("HTTPS://reuters.com/markets#top") == "HTTPS://reuters.com/markets#top"

    unsafe_inputs = [
        "javascript:alert(1)",
        "  JAVASCRIPT:alert(document.cookie) ",
        "data:text/html,<script>alert(1)</script>",
        "vbscript:msgbox(1)",
        "file:///etc/passwd",
        "//evil.example/payload",
        "example.com/missing-scheme",
        "https://",
        "http:///no-hostname",
        "https://example.com\njavascript:alert(1)",
        "http://example.com:99999/bad-port",
        "",
        "   ",
        None,
        42,
    ]
    for raw in unsafe_inputs:
        assert _safe_http_url(raw) == "", f"Expected unsafe URL to be rejected: {raw!r}"


def test_build_enriched_sources_strips_unsafe_urls_preserving_titles_and_https() -> None:
    state = SimpleNamespace(
        prices=[{"ticker": "NVDA", "price": 196.4, "currency": "USD"}],
        citation_audit={
            "referenced_sources": [
                {
                    "id": "1",
                    "url": "https://www.sec.gov/Archives/edgar/nvda-10q.htm",
                    "title": "NVIDIA Q1 Form 10-Q",
                    "domain": "www.sec.gov",
                    "summary": "Data center revenue grew 42% YoY.",
                    "verified": True,
                },
                {
                    "id": "2",
                    "url": "javascript:alert(1)",
                    "title": "Injected Script Citation",
                    "domain": "javascript:alert(1)",
                    "summary": "Should drop unsafe scheme only.",
                    "verified": True,
                },
                {
                    "id": "3",
                    "url": "data:text/html,<script>alert(1)</script>",
                    "title": "Inline Data Citation",
                    "domain": "",
                    "summary": "Should drop data URI.",
                    "verified": True,
                },
            ]
        },
        articles=[
            SimpleNamespace(
                link="vbscript:msgbox(1)",
                title="VBScript Article Title",
                source="Feed",
                condensed_summary="Fallback article summary.",
            ),
            SimpleNamespace(
                link="file:///etc/passwd",
                url="https://www.reuters.com/technology/nvda-update",
                title="Reuters Clean Fallback",
                source="Reuters",
                condensed_summary="Clean https fallback URL preserved.",
            ),
        ],
    )

    enriched = build_enriched_sources(state, ticker="NVDA")
    assert len(enriched) == 5

    by_title = {item["title"]: item for item in enriched}
    assert by_title["NVIDIA Q1 Form 10-Q"]["url"] == "https://www.sec.gov/Archives/edgar/nvda-10q.htm"
    assert by_title["NVIDIA Q1 Form 10-Q"]["domain"] == "sec.gov"

    assert by_title["Injected Script Citation"]["url"] == ""
    assert by_title["Injected Script Citation"]["domain"] == ""

    assert by_title["Inline Data Citation"]["url"] == ""
    assert by_title["VBScript Article Title"]["url"] == ""
    assert by_title["VBScript Article Title"]["domain"] == ""

    assert by_title["Reuters Clean Fallback"]["url"] == "https://www.reuters.com/technology/nvda-update"
    assert by_title["Reuters Clean Fallback"]["domain"] == "reuters.com"

    direct = build_sources([
        SimpleNamespace(link="javascript:alert(1)", title="Unsafe Link"),
        SimpleNamespace(link="https://www.bloomberg.com/news/nvda", title="Bloomberg"),
    ])
    assert direct[0]["url"] == ""
    assert direct[0]["title"] == "Unsafe Link"
    assert direct[1]["url"] == "https://www.bloomberg.com/news/nvda"
    assert direct[1]["domain"] == "bloomberg.com"


def test_from_pipeline_state_canonicalizes_hkex_and_us_tickers() -> None:
    def _make_state(summary: str) -> SimpleNamespace:
        return SimpleNamespace(
            analysis_text=(
                "## SIGNAL CARD\n"
                "Signal: BULLISH\n"
                "Conviction: 4/5\n"
                "One-line thesis: Core revenue growth remains resilient.\n"
                "Key catalyst: Cloud demand expands into Q3.\n"
                "Invalidation risk: Margin compression below guidance.\n"
            ),
            confidence_score=8,
            validation_status="PASSED",
            articles=[SimpleNamespace(link="https://www.reuters.com/news/item", title="Reuters")],
            citation_audit={
                "referenced_sources": [
                    {
                        "id": "1",
                        "url": "https://finance.yahoo.com/quote/0700.HK",
                        "title": "Yahoo Finance OHLCV/Technicals (0700.HK)",
                        "domain": "finance.yahoo.com",
                        "summary": summary,
                        "source_type": "market_data",
                        "verified": True,
                    }
                ]
            },
            validation_issues=[],
        )

    hk_tencent = from_pipeline_state(
        state=_make_state("0700.HK: $341.00, 1W +2.0%"),
        run_id="r-hk-700",
        ticker="700.hk",
        user_email="dev@local",
        agent_id=1,
    )
    assert hk_tencent.ticker == "0700.HK"
    assert "HK$341.00" in hk_tencent.sources[0]["summary"]

    hk_hsbc = from_pipeline_state(
        state=_make_state("0005.HK: $84.50, 1W +1.1%"),
        run_id="r-hk-5",
        ticker=" 5.HK ",
        user_email="dev@local",
        agent_id=1,
    )
    assert hk_hsbc.ticker == "0005.HK"

    hk_lower = from_pipeline_state(
        state=_make_state("0005.HK: $84.50"),
        run_id="r-hk-5-lower",
        ticker="5.hk",
        user_email="dev@local",
    )
    assert hk_lower.ticker == "0005.HK"

    us_nvda = from_pipeline_state(
        state=SimpleNamespace(
            analysis_text=(
                "## SIGNAL CARD\n"
                "Signal: BULLISH\n"
                "Conviction: 4/5\n"
                "One-line thesis: Blackwell demand stays strong.\n"
                "Key catalyst: Hyperscaler orders expand.\n"
                "Invalidation risk: Export restrictions tighten.\n"
            ),
            confidence_score=8,
            validation_status="PASSED",
            articles=[SimpleNamespace(link="https://sec.gov/nvda-10q", title="NVDA 10-Q")],
            validation_issues=[],
        ),
        run_id="r-us-nvda",
        ticker=" nvda ",
        user_email="dev@local",
    )
    assert us_nvda.ticker == "NVDA"


def test_from_pipeline_state_sanitizes_bool_non_finite_and_out_of_range_confidence() -> None:
    assert _safe_confidence(True) == 0.0
    assert _safe_confidence(False) == 0.0
    assert _safe_confidence(float("nan")) == 0.0
    assert _safe_confidence(float("inf")) == 0.0
    assert _safe_confidence(float("-inf")) == 0.0
    assert _safe_confidence("not-a-float") == 0.0
    assert _safe_confidence(1.8) == 1.0
    assert _safe_confidence(-0.4) == 0.0
    assert _safe_confidence(8, scale=10.0) == 0.8

    base_text = (
        "## SIGNAL CARD\n"
        "Signal: BULLISH\n"
        "Conviction: 4/5\n"
        "One-line thesis: Demand outlook remains intact.\n"
        "Key catalyst: Earnings guidance beats consensus.\n"
        "Invalidation risk: Demand slows unexpectedly.\n"
    )
    base_articles = [SimpleNamespace(link="https://www.reuters.com/nvda", title="Reuters")]

    cases: list[tuple[object, float]] = [
        (True, 0.0),
        (False, 0.0),
        (float("nan"), 0.0),
        (float("inf"), 0.0),
        (float("-inf"), 0.0),
        ("invalid", 0.0),
        (-5, 0.0),
        (25, 1.0),
    ]
    for idx, (bad_score, expected_conf) in enumerate(cases):
        state = SimpleNamespace(
            analysis_text=base_text,
            confidence_score=bad_score,
            validation_status="PASSED",
            articles=base_articles,
            validation_issues=[],
        )
        draft = from_pipeline_state(
            state=state,
            run_id=f"r-conf-{idx}",
            ticker="NVDA",
            user_email="dev@local",
        )
        assert math.isfinite(draft.confidence)
        assert 0.0 <= draft.confidence <= 1.0
        assert draft.confidence == expected_conf
        raw_conf = draft.raw_pipeline_state["confidence_score"]
        assert not isinstance(raw_conf, bool)
        assert math.isfinite(float(raw_conf))


def test_extract_signal_and_extract_conviction_clamp_and_fallback_cleanly() -> None:
    assert extract_signal("") == "NEUTRAL"
    assert extract_signal("   ") == "NEUTRAL"
    assert extract_signal("unstructured commentary with no stance") == "NEUTRAL"
    assert extract_signal(None) == "NEUTRAL"  # type: ignore[arg-type]
    assert extract_signal("## Signal\nBEARISH pressure intensifies.") == "BEARISH"

    assert extract_conviction("conviction: 9/5") == 5
    assert extract_conviction("conviction: 12/5") == 5
    assert extract_conviction("conviction: 0/5") == 1
    assert extract_conviction("conviction: -3/5") == 1
    assert extract_conviction("") == 3
    assert extract_conviction("no conviction score mentioned") == 3
    assert extract_conviction(None) == 3  # type: ignore[arg-type]

    empty_state = SimpleNamespace(
        analysis_text="",
        confidence_score=None,
        validation_status="",
        articles=[],
        validation_issues=[],
    )
    draft = from_pipeline_state(
        state=empty_state,
        run_id="r-empty",
        ticker="700.hk",
        user_email="dev@local",
    )
    assert draft.ticker == "0700.HK"
    assert draft.signal == "NEUTRAL"
    assert draft.conviction == 3
    assert draft.confidence == 0.0
