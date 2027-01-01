"""
Cycle 253 — Track 253B (EXACTLY 5 pytest tests):
Repository-level hardening for ``app.db.repositories.reports``:
  1. ``list_reports``: normalizes mixed-case ``user_email``, ``sector_id``, and
     ``market`` (``" HK "`` / ``" US "`` matching even uppercase ``"HK_TECH"``
     legacy rows), and clamps invalid ``page``/``page_size`` (``0``, ``-3``,
     ``9999``).
  2. ``get_report``: sanitizes malicious ``javascript:``/``data:``/``vbscript:``/
     ``file:`` URLs inside legacy DB ``news_snapshot`` & ``filings_snapshot``
     JSON blobs on read while preserving valid ``https://`` links, canonicalizes
     HKEX ``predictions`` tickers (``700.hk`` -> ``0700.HK``), and normalizes
     empty ``checked_at`` to ``None``.
  3. ``get_report``: enforces case/whitespace-insensitive ``user_email`` scoping
     (returns caller's own & shared ``NULL`` rows, hides other users' private
     reports).
  4. ``create_report_from_state``: sanitizes unsafe ``article.link`` &
     ``filing.url``, canonicalizes HKEX tickers in inserted predictions
     (``700.hk`` -> ``0700.HK``), normalizes ``user_email``, and guards
     ``NaN``/``Inf``/``bool`` ``confidence_score`` & ``price``.
  5. ``_coerce_jsonb`` & ``get_report`` resilience: gracefully handles
     corrupted/non-JSON legacy TEXT snapshot columns without raising unhandled
     ``JSONDecodeError``.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from sqlalchemy import insert, select
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.repositories import reports as report_repo
from app.db.tables import predictions, reports


@pytest.mark.asyncio
async def test_list_reports_normalizes_filters_and_clamps_pagination(
    db: AsyncConnection,
) -> None:
    """Test 1: list_reports normalizes email/sector_id/market (incl. uppercase HK_TECH) and clamps page/page_size."""
    assert report_repo._clamp_page(0) == 1
    assert report_repo._clamp_page(-3) == 1
    assert report_repo._clamp_page(True) == 1
    assert report_repo._clamp_page(float("nan")) == 1
    assert report_repo._clamp_page(float("inf")) == 1
    assert report_repo._clamp_page("3") == 3

    assert report_repo._clamp_page_size(0) == 1
    assert report_repo._clamp_page_size(-3) == 1
    assert report_repo._clamp_page_size(9999) == 200
    assert report_repo._clamp_page_size(True) == 20
    assert report_repo._clamp_page_size(float("nan")) == 20
    assert report_repo._clamp_page_size(float("inf")) == 20
    assert report_repo._clamp_page_size("15") == 15

    now = datetime.now(timezone.utc)

    # Legacy uppercase HK_TECH row owned by padded mixed-case Alice
    await db.execute(
        insert(reports).values(
            sector_id="  HK_TECH ",
            sector_name="Hang Seng TECH Legacy",
            created_at=now - timedelta(hours=3),
            status="active",
            analysis="HK tech sector analysis.",
            news_used=12,
            user_email="  Alice@Example.com ",
        )
    )
    # Shared legacy US row (user_email=NULL)
    await db.execute(
        insert(reports).values(
            sector_id="  AI_Semiconductors ",
            sector_name="AI & Semiconductors",
            created_at=now - timedelta(hours=2),
            status="active",
            analysis="US semiconductor analysis.",
            news_used=18,
            user_email=None,
        )
    )
    # Second Alice US row
    await db.execute(
        insert(reports).values(
            sector_id="us_energy",
            sector_name="US Energy",
            created_at=now - timedelta(hours=1),
            status="active",
            analysis="US energy analysis.",
            news_used=9,
            user_email="alice@example.com",
        )
    )
    # Bob's private HK row (must never leak to Alice)
    await db.execute(
        insert(reports).values(
            sector_id="hk_financials",
            sector_name="HK Financials (Private)",
            created_at=now,
            status="active",
            analysis="Bob private HK analysis.",
            news_used=5,
            user_email="bob@example.com",
        )
    )

    # Market " HK " matches legacy padded uppercase "  HK_TECH " and hides Bob's private row
    hk_items, hk_total = await report_repo.list_reports(
        db, market=" HK ", user_email="  ALICE@EXAMPLE.COM "
    )
    assert hk_total == 1
    assert len(hk_items) == 1
    assert hk_items[0].sector_name == "Hang Seng TECH Legacy"

    # Market " US " excludes legacy uppercase "  HK_TECH " and returns Alice's own + shared NULL US rows
    us_items, us_total = await report_repo.list_reports(
        db, market=" US ", user_email="ALICE@example.com"
    )
    assert us_total == 2
    assert {r.sector_name for r in us_items} == {"AI & Semiconductors", "US Energy"}

    # Normalized sector_id matches padded mixed-case legacy rows
    semi_items, semi_total = await report_repo.list_reports(
        db, sector_id="  AI_SEMICONDUCTORS ", user_email="alice@example.com"
    )
    assert semi_total == 1
    assert semi_items[0].sector_name == "AI & Semiconductors"

    # Invalid pagination values (0, -3, 9999) clamp cleanly without SQL errors
    p_zero, total_zero = await report_repo.list_reports(
        db, user_email="alice@example.com", page=0, page_size=0
    )
    assert total_zero == 3
    assert len(p_zero) == 1

    p_neg, total_neg = await report_repo.list_reports(
        db, user_email="alice@example.com", page=-3, page_size=-3
    )
    assert total_neg == 3
    assert len(p_neg) == 1

    p_huge, total_huge = await report_repo.list_reports(
        db, user_email="alice@example.com", page=1, page_size=9999
    )
    assert total_huge == 3
    assert len(p_huge) == 3


@pytest.mark.asyncio
async def test_get_report_sanitizes_snapshot_urls_and_canonicalizes_predictions(
    db: AsyncConnection,
) -> None:
    """Test 2: get_report strips unsafe schemes from snapshots on read, keeps https, and canonicalizes HKEX tickers."""
    now = datetime.now(timezone.utc)
    legacy_news = [
        {
            "title": "Valid Reuters Story",
            "source": "Reuters",
            "link": "https://reuters.com/markets/hkex-tech",
            "url": "https://reuters.com/markets/hkex-tech-alt",
        },
        {
            "title": "JS Injection Attempt",
            "source": "Untrusted",
            "link": "javascript:alert(1)",
            "url": "data:text/html,<script>alert(2)</script>",
        },
        {
            "title": "VBScript & File Attempt",
            "source": "Untrusted",
            "link": "vbscript:msgbox(1)",
            "url": "file:///etc/passwd",
        },
    ]
    legacy_filings = [
        {
            "form": "10-K",
            "title": "Valid SEC Filing",
            "url": "https://www.sec.gov/Archives/edgar/data/1045810/filing.htm",
        },
        {
            "form": "8-K",
            "title": "Malicious Filing Link",
            "url": "javascript:void(0)",
            "link": "data:application/javascript,alert(1)",
        },
        {
            "form": "20-F",
            "title": "VBScript Filing",
            "url": "vbscript:execute(1)",
            "link": "file:///tmp/secret.txt",
        },
    ]

    result = await db.execute(
        insert(reports)
        .values(
            sector_id="hk_tech",
            sector_name="Hang Seng TECH",
            created_at=now,
            status="active",
            analysis="Full HKEX sector memo.",
            news_used=3,
            news_snapshot=json.dumps(legacy_news),
            filings_snapshot=json.dumps(legacy_filings),
            user_email="analyst@example.com",
        )
        .returning(reports.c.id)
    )
    report_id: int = result.scalar_one()

    # Insert legacy unpadded HKEX prediction (unchecked -> checked_at=None) and checked US prediction
    await db.execute(
        insert(predictions).values(
            report_id=report_id,
            ticker=" 700.hk ",
            price_at_report=412.0,
            ai_direction="BULLISH",
            checked_at=None,
            user_email="analyst@example.com",
        )
    )
    await db.execute(
        insert(predictions).values(
            report_id=report_id,
            ticker="5.hk",
            price_at_report=68.5,
            ai_direction="HOLD",
            checked_at=None,
            user_email="analyst@example.com",
        )
    )
    checked_ts = now - timedelta(hours=1)
    await db.execute(
        insert(predictions).values(
            report_id=report_id,
            ticker="nvda",
            price_at_report=185.0,
            ai_direction="BULLISH",
            checked_at=checked_ts,
            user_email="analyst@example.com",
        )
    )

    detail = await report_repo.get_report(db, report_id, user_email="analyst@example.com")
    assert detail is not None

    # News snapshot URL sanitization preserves valid https links and strips unsafe schemes
    assert len(detail.news_snapshot) == 3
    assert detail.news_snapshot[0]["link"] == "https://reuters.com/markets/hkex-tech"
    assert detail.news_snapshot[0]["url"] == "https://reuters.com/markets/hkex-tech-alt"
    assert detail.news_snapshot[0]["title"] == "Valid Reuters Story"
    assert detail.news_snapshot[1]["link"] == ""
    assert detail.news_snapshot[1]["url"] == ""
    assert detail.news_snapshot[1]["source"] == "Untrusted"
    assert detail.news_snapshot[2]["link"] == ""
    assert detail.news_snapshot[2]["url"] == ""

    # Filings snapshot URL sanitization preserves valid https and strips unsafe schemes
    assert len(detail.filings_snapshot) == 3
    assert (
        detail.filings_snapshot[0]["url"]
        == "https://www.sec.gov/Archives/edgar/data/1045810/filing.htm"
    )
    assert detail.filings_snapshot[0]["form"] == "10-K"
    assert detail.filings_snapshot[1]["url"] == ""
    assert detail.filings_snapshot[1]["link"] == ""
    assert detail.filings_snapshot[2]["url"] == ""
    assert detail.filings_snapshot[2]["link"] == ""

    # Predictions tickers canonicalized and empty checked_at sanitized to None
    preds_by_ticker = {p.ticker: p for p in detail.predictions}
    assert set(preds_by_ticker.keys()) == {"0700.HK", "0005.HK", "NVDA"}
    assert preds_by_ticker["0700.HK"].checked_at is None
    assert preds_by_ticker["0005.HK"].checked_at is None
    assert preds_by_ticker["NVDA"].checked_at is not None
    assert preds_by_ticker["NVDA"].checked_at != ""


@pytest.mark.asyncio
async def test_get_report_enforces_case_and_whitespace_insensitive_user_scoping(
    db: AsyncConnection,
) -> None:
    """Test 3: get_report honors case/whitespace-insensitive user_email, allows shared NULL rows, hides others."""
    now = datetime.now(timezone.utc)

    own_id: int = (
        await db.execute(
            insert(reports)
            .values(
                sector_id="ai_semiconductors",
                sector_name="Alice Private Report",
                created_at=now,
                status="active",
                analysis="Private memo for Alice.",
                news_used=4,
                user_email="  Alice@Example.com ",
            )
            .returning(reports.c.id)
        )
    ).scalar_one()

    shared_id: int = (
        await db.execute(
            insert(reports)
            .values(
                sector_id="hk_tech",
                sector_name="Shared Legacy Report",
                created_at=now,
                status="active",
                analysis="Legacy shared memo.",
                news_used=6,
                user_email=None,
            )
            .returning(reports.c.id)
        )
    ).scalar_one()

    other_id: int = (
        await db.execute(
            insert(reports)
            .values(
                sector_id="us_energy",
                sector_name="Bob Private Report",
                created_at=now,
                status="active",
                analysis="Private memo for Bob.",
                news_used=3,
                user_email="  Bob@Example.com ",
            )
            .returning(reports.c.id)
        )
    ).scalar_one()

    # Caller with uppercase & padded email accesses own row & shared NULL row
    own_detail = await report_repo.get_report(
        db, own_id, user_email="  ALICE@EXAMPLE.COM  "
    )
    assert own_detail is not None
    assert own_detail.sector_name == "Alice Private Report"

    shared_detail = await report_repo.get_report(
        db, shared_id, user_email="ALICE@example.com"
    )
    assert shared_detail is not None
    assert shared_detail.sector_name == "Shared Legacy Report"

    # Other user's private report is strictly hidden regardless of casing/whitespace
    assert (
        await report_repo.get_report(db, other_id, user_email="alice@example.com")
        is None
    )
    assert (
        await report_repo.get_report(db, own_id, user_email="  BOB@EXAMPLE.COM ")
        is None
    )

    # Bob accesses his own row with different casing/whitespace
    bob_detail = await report_repo.get_report(db, other_id, user_email="bob@example.com")
    assert bob_detail is not None
    assert bob_detail.sector_name == "Bob Private Report"


@pytest.mark.asyncio
async def test_create_report_from_state_sanitizes_urls_canonicalizes_tickers_and_guards_numerics(
    db: AsyncConnection,
) -> None:
    """Test 4: create_report_from_state sanitizes URLs, canonicalizes HKEX tickers, normalizes email/direction, guards NaN/Inf/bool."""
    articles = [
        SimpleNamespace(
            title="Tencent Cloud Surge",
            source="Reuters",
            link="https://reuters.com/tech/tencent-cloud",
            published="2026-12-25T08:00:00Z",
            raw_summary="Raw summary",
            condensed_summary="Condensed summary",
            relevance_tag="high",
            used_in_analysis=True,
        ),
        SimpleNamespace(
            title="Malicious JS Article",
            source="BadFeed",
            link="javascript:alert(1)",
            published="2026-12-25T08:05:00Z",
            raw_summary="Raw bad",
            condensed_summary="Condensed bad",
            relevance_tag="low",
            used_in_analysis=False,
        ),
        SimpleNamespace(
            title="Malicious Data Article",
            source="BadFeed",
            link="data:text/html,<b>x</b>",
            published="2026-12-25T08:10:00Z",
            raw_summary="Raw data",
            condensed_summary="Condensed data",
            relevance_tag="low",
            used_in_analysis=False,
        ),
    ]
    filings = [
        {"form": "10-Q", "url": "https://www.sec.gov/Archives/edgar/10q.htm"},
        {"form": "8-K", "url": "vbscript:msgbox(1)", "link": "file:///etc/hosts"},
    ]
    prices = [
        {"ticker": " 700.hk ", "price": 428.5, "change_1w_pct": 3.4},
        {"ticker": "nvda", "price": 192.0, "change_1w_pct": float("nan")},
        {"ticker": "BAD_BOOL", "price": True, "change_1w_pct": 1.0},
        {"ticker": "BAD_NAN", "price": float("nan"), "change_1w_pct": 1.0},
        {"ticker": "BAD_INF", "price": float("inf"), "change_1w_pct": 1.0},
        {"ticker": "BAD_NEG", "price": -15.0, "change_1w_pct": 1.0},
        {"ticker": "BAD_ERR", "price": 100.0, "error": "timeout"},
    ]
    ai_predictions = [
        {
            "ticker": "0700.HK",
            "direction": "  bullish ",
            "predicted_change": "+5%",
            "reasoning": "AI ad lift.",
            "key_risk": "Macro slowdown",
        },
        {
            "ticker": "NVDA",
            "direction": "  bearish ",
            "predicted_change": "-2%",
            "reasoning": "Multiple compression.",
            "key_risk": "Upside squeeze",
        },
    ]

    state_nan_conf = SimpleNamespace(
        sector_id="hk_tech",
        sector_name="Hang Seng TECH",
        analysis_text="Deep HKEX & US AI analysis.",
        validation_text="Validated.",
        confidence_score=float("nan"),
        prices=prices,
        technicals=[],
        articles=articles,
        filings=filings,
        total_duration_seconds=4.2,
        node_executions=[SimpleNamespace(node_name="analyze", duration_seconds=2.5)],
        news_summary="Summary text",
        data_sufficiency="sufficient",
        validation_status="passed",
        ai_predictions=ai_predictions,
        to_dict=lambda: {"sector_id": "hk_tech"},
    )

    rid_nan = await report_repo.create_report_from_state(
        db, state_nan_conf, user_email="  Dev@Example.com "
    )

    raw_report = (
        await db.execute(select(reports).where(reports.c.id == rid_nan))
    ).mappings().one()
    assert raw_report["user_email"] == "dev@example.com"
    assert raw_report["confidence_score"] is None

    # Verify stored news_snapshot & filings_snapshot were sanitized on write
    stored_news = report_repo._coerce_jsonb(raw_report["news_snapshot"], [])
    assert stored_news[0]["link"] == "https://reuters.com/tech/tencent-cloud"
    assert stored_news[1]["link"] == ""
    assert stored_news[2]["link"] == ""

    stored_filings = report_repo._coerce_jsonb(raw_report["filings_snapshot"], [])
    assert stored_filings[0]["url"] == "https://www.sec.gov/Archives/edgar/10q.htm"
    assert stored_filings[1]["url"] == ""
    assert stored_filings[1]["link"] == ""
    # Original state.filings dicts were not mutated in place
    assert filings[1]["url"] == "vbscript:msgbox(1)"

    # Verify only valid positive-price predictions were inserted with canonical tickers & normalized fields
    pred_rows = (
        await db.execute(
            select(predictions)
            .where(predictions.c.report_id == rid_nan)
            .order_by(predictions.c.ticker)
        )
    ).mappings().all()
    assert len(pred_rows) == 2
    by_ticker = {r["ticker"]: r for r in pred_rows}
    assert set(by_ticker.keys()) == {"0700.HK", "NVDA"}

    assert by_ticker["0700.HK"]["price_at_report"] == pytest.approx(428.5)
    assert by_ticker["0700.HK"]["change_1w_at_report"] == pytest.approx(3.4)
    assert by_ticker["0700.HK"]["ai_direction"] == "BULLISH"
    assert by_ticker["0700.HK"]["user_email"] == "dev@example.com"

    assert by_ticker["NVDA"]["price_at_report"] == pytest.approx(192.0)
    assert by_ticker["NVDA"]["change_1w_at_report"] is None
    assert by_ticker["NVDA"]["ai_direction"] == "BEARISH"
    assert by_ticker["NVDA"]["user_email"] == "dev@example.com"

    # Also verify bool & Inf confidence_score are stripped to None while finite float persists
    for bad_conf in (True, False, float("inf"), float("-inf")):
        state_bad = SimpleNamespace(
            **{
                **state_nan_conf.__dict__,
                "confidence_score": bad_conf,
                "prices": [],
                "articles": [],
                "filings": [],
            }
        )
        rid_bad = await report_repo.create_report_from_state(
            db, state_bad, user_email="   "
        )
        bad_row = (
            await db.execute(select(reports).where(reports.c.id == rid_bad))
        ).mappings().one()
        assert bad_row["confidence_score"] is None
        assert bad_row["user_email"] is None


@pytest.mark.asyncio
async def test_coerce_jsonb_and_get_report_resilience_against_corrupted_legacy_snapshots(
    db: AsyncConnection,
) -> None:
    """Test 5: _coerce_jsonb and get_report survive corrupted/non-JSON and wrong-type legacy TEXT snapshots."""
    # Direct _coerce_jsonb resilience checks
    assert report_repo._coerce_jsonb("{corrupted json", []) == []
    assert report_repo._coerce_jsonb("<<<not-json>>>", {}) == {}
    assert report_repo._coerce_jsonb("", []) == []
    assert report_repo._coerce_jsonb("   ", {}) == {}
    assert report_repo._coerce_jsonb("null", []) == []
    assert report_repo._coerce_jsonb("null", {}) == {}
    assert report_repo._coerce_jsonb('{"wrong": "shape"}', []) == []
    assert report_repo._coerce_jsonb('[1, 2, 3]', {}) == {}
    assert report_repo._coerce_jsonb(12345, []) == []
    assert report_repo._coerce_jsonb('[{"ok": true}]', []) == [{"ok": True}]
    assert report_repo._coerce_jsonb('{"total_seconds": 3.5}', {}) == {
        "total_seconds": 3.5
    }

    now = datetime.now(timezone.utc)
    corrupted_id: int = (
        await db.execute(
            insert(reports)
            .values(
                sector_id="ai_semiconductors",
                sector_name="Corrupted Legacy Snapshots",
                created_at=now,
                status="active",
                analysis="Legacy report with damaged TEXT JSON columns.",
                news_used=0,
                prices_snapshot="{broken-json-array",
                technicals_snapshot="not-valid-json-at-all",
                news_snapshot='{"unexpected": "dict-instead-of-list"}',
                filings_snapshot='["not-a-dict", {"form": "10-K", "url": "https://sec.gov/ok"}]',
                timing_snapshot="[1, 2, 3]",
                user_email="analyst@example.com",
            )
            .returning(reports.c.id)
        )
    ).scalar_one()

    detail = await report_repo.get_report(
        db, corrupted_id, user_email="analyst@example.com"
    )
    assert detail is not None
    assert detail.sector_name == "Corrupted Legacy Snapshots"
    assert detail.prices_snapshot == []
    assert detail.technicals_snapshot == []
    assert detail.news_snapshot == []
    assert detail.filings_snapshot == [{"form": "10-K", "url": "https://sec.gov/ok"}]
    assert detail.timing_snapshot == {}
    assert detail.predictions == []
