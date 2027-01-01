"""Cycle 249 Track 249A — Repository-level hardening for app.db.repositories.dossiers
(exact count: 5 pytest tests):
  1. HKEX ticker canonicalization on create_dossier() + get_latest_dossier()
  2. Blank/whitespace ticker early None return without hitting SQLite
  3. _row_to_dossier() finite numeric clamping for conviction & evidence_score_pct
  4. _row_to_dossier() legacy unsafe citation URL sanitization (javascript:/data: -> "")
  5. get_latest_dossier() user-scoping isolation (own + shared NULL, never another user)
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Any

import pytest
import pytest_asyncio
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.repositories.dossiers import (
    _row_to_dossier,
    _safe_conviction,
    _safe_evidence_pct,
    create_dossier,
    get_latest_dossier,
)
from app.db.tables import ticker_dossiers

ALICE_EMAIL = "alice@marketpulse.test"
BOB_EMAIL = "bob@marketpulse.test"


@pytest_asyncio.fixture(autouse=True)
async def _ensure_ticker_dossiers_table(db: AsyncConnection) -> None:
    """Create ticker_dossiers in the in-memory test DB without modifying conftest.py."""
    await db.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS ticker_dossiers (
                id                 INTEGER PRIMARY KEY AUTOINCREMENT,
                ticker             TEXT NOT NULL,
                user_email         TEXT,
                consensus_signal   TEXT NOT NULL,
                conviction         REAL NOT NULL,
                evidence_score_pct INTEGER NOT NULL,
                executive_summary  TEXT NOT NULL,
                full_markdown      TEXT NOT NULL,
                sections           TEXT NOT NULL,
                scenarios          TEXT NOT NULL,
                audit_claims       TEXT NOT NULL,
                evidence_math      TEXT NOT NULL,
                raw_data_locker    TEXT NOT NULL,
                outcome_receipt    TEXT,
                sources            TEXT NOT NULL,
                source_card_ids    TEXT NOT NULL,
                model_used         TEXT NOT NULL,
                generated_at       TEXT NOT NULL
            )
            """
        )
    )


def _sample_dossier_payload(
    *,
    ticker: str,
    user_email: str | None = ALICE_EMAIL,
    executive_summary: str = "Institutional thesis grounded in filings.",
    generated_at: datetime | None = None,
) -> dict[str, Any]:
    return {
        "ticker": ticker,
        "user_email": user_email,
        "consensus_signal": "BULLISH",
        "conviction": 4.25,
        "evidence_score_pct": 88,
        "executive_summary": executive_summary,
        "full_markdown": f"# {ticker} Research Dossier",
        "sections": [],
        "scenarios": [],
        "audit_claims": [],
        "evidence_math": [],
        "raw_data_locker": {},
        "outcome_receipt": None,
        "sources": [
            {
                "id": "src-hkex-1",
                "url": "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/doc.pdf",
                "title": "HKEX Interim Results Filing",
                "domain": "www1.hkexnews.hk",
                "source_type": "hkex_filing",
                "verified": True,
            }
        ],
        "source_card_ids": [101],
        "model_used": "deterministic-stage2-synthesis",
        "generated_at": generated_at or datetime.now(timezone.utc),
    }


def _sample_raw_row(**overrides: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "id": 1,
        "ticker": "NVDA",
        "user_email": ALICE_EMAIL,
        "consensus_signal": "BULLISH",
        "conviction": 4.0,
        "evidence_score_pct": 86,
        "executive_summary": "Data-center backlog expands.",
        "full_markdown": "# NVDA Dossier",
        "sections": "[]",
        "scenarios": "[]",
        "audit_claims": "[]",
        "evidence_math": "[]",
        "raw_data_locker": "{}",
        "outcome_receipt": None,
        "sources": "[]",
        "source_card_ids": "[11, 12]",
        "model_used": "deterministic-stage2-synthesis",
        "generated_at": "2026-12-25T10:00:00Z",
    }
    base.update(overrides)
    return base


@pytest.mark.asyncio
async def test_create_and_get_latest_dossier_canonicalize_hkex_tickers(
    db: AsyncConnection,
) -> None:
    """Test 1: create_dossier() + get_latest_dossier() canonicalize '700.hk' <-> '0700.HK' and ' 5.HK ' <-> '0005.HK'."""
    tencent_id = await create_dossier(
        db,
        _sample_dossier_payload(
            ticker="700.hk",
            executive_summary="Tencent Video Accounts AI ads lift gross margin.",
        ),
    )
    hsbc_id = await create_dossier(
        db,
        _sample_dossier_payload(
            ticker=" 5.HK ",
            executive_summary="HSBC Asia wealth fees support RoTE.",
        ),
    )

    stored_rows = (
        await db.execute(
            select(ticker_dossiers.c.id, ticker_dossiers.c.ticker).order_by(
                ticker_dossiers.c.id.asc()
            )
        )
    ).all()
    stored_by_id = {int(r[0]): str(r[1]) for r in stored_rows}
    assert stored_by_id[tencent_id] == "0700.HK"
    assert stored_by_id[hsbc_id] == "0005.HK"

    by_padded_tencent = await get_latest_dossier(db, "0700.HK", user_email=ALICE_EMAIL)
    by_short_tencent = await get_latest_dossier(db, "700.hk", user_email=ALICE_EMAIL)
    assert by_padded_tencent is not None
    assert by_short_tencent is not None
    assert by_padded_tencent.id == tencent_id
    assert by_short_tencent.id == tencent_id
    assert by_padded_tencent.ticker == "0700.HK"
    assert by_short_tencent.ticker == "0700.HK"

    by_padded_hsbc = await get_latest_dossier(db, "0005.HK", user_email=ALICE_EMAIL)
    by_spaced_hsbc = await get_latest_dossier(db, " 5.HK ", user_email=ALICE_EMAIL)
    assert by_padded_hsbc is not None
    assert by_spaced_hsbc is not None
    assert by_padded_hsbc.id == hsbc_id
    assert by_spaced_hsbc.id == hsbc_id
    assert by_padded_hsbc.ticker == "0005.HK"
    assert by_spaced_hsbc.ticker == "0005.HK"


@pytest.mark.asyncio
async def test_get_latest_dossier_returns_none_for_blank_tickers_without_hitting_db() -> None:
    """Test 2: get_latest_dossier() short-circuits blank/whitespace tickers without touching SQLite."""

    class _FailOnExecuteDB:
        async def execute(self, *_args: Any, **_kwargs: Any) -> Any:
            raise AssertionError("DB.execute must not be called for blank tickers")

    fail_db: Any = _FailOnExecuteDB()
    for blank in ("", "   ", "\t\r\n  ", None):
        result = await get_latest_dossier(fail_db, blank, user_email=ALICE_EMAIL)
        assert result is None


def test_row_to_dossier_clamps_corrupt_conviction_and_evidence_score_pct() -> None:
    """Test 3: _row_to_dossier() clamps bool/NaN/Inf/out-of-range conviction into [0.0, 5.0] and evidence_score_pct into [0, 100]."""
    conviction_cases: list[tuple[Any, float]] = [
        (True, 0.0),
        (False, 0.0),
        (float("nan"), 0.0),
        (float("inf"), 0.0),
        (float("-inf"), 0.0),
        ("not-a-number", 0.0),
        (None, 0.0),
        (99, 5.0),
        (-5, 0.0),
        (3.75, 3.75),
        ("4.5", 4.5),
    ]
    for raw_val, expected in conviction_cases:
        assert _safe_conviction(raw_val) == pytest.approx(expected)
        dossier = _row_to_dossier(_sample_raw_row(conviction=raw_val))
        assert dossier.conviction == pytest.approx(expected)
        assert 0.0 <= dossier.conviction <= 5.0

    evidence_cases: list[tuple[Any, int]] = [
        (True, 0),
        (False, 0),
        (float("nan"), 0),
        (float("inf"), 0),
        (float("-inf"), 0),
        ("corrupt", 0),
        (None, 0),
        (150, 100),
        (-20, 0),
        (88, 88),
        ("92", 92),
    ]
    for raw_val, expected in evidence_cases:
        assert _safe_evidence_pct(raw_val) == expected
        dossier = _row_to_dossier(_sample_raw_row(evidence_score_pct=raw_val))
        assert dossier.evidence_score_pct == expected
        assert 0 <= dossier.evidence_score_pct <= 100


def test_row_to_dossier_sanitizes_unsafe_legacy_source_urls_and_preserves_https() -> None:
    """Test 4: _row_to_dossier() neutralizes javascript:/data:/vbscript:/file: URLs to '' while keeping valid https:// URLs."""
    legacy_sources = [
        {
            "id": "src-sec",
            "url": "  https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm  ",
            "title": "NVDA Form 10-Q",
            "domain": "sec.gov",
            "source_type": "sec_filing",
            "verified": True,
        },
        {
            "id": "src-hkex",
            "url": "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/0700.pdf",
            "title": "Tencent 0700.HK Filing",
            "domain": "www1.hkexnews.hk",
            "source_type": "hkex_filing",
            "verified": True,
        },
        {
            "id": "src-js",
            "url": "javascript:alert(1)",
            "title": "Legacy JavaScript Row",
            "domain": "bad.example",
            "source_type": "web_news",
        },
        {
            "id": "src-data",
            "url": "data:text/html,<script>alert(1)</script>",
            "title": "Legacy Data URI Row",
            "domain": "bad.example",
            "source_type": "web_news",
        },
        {
            "id": "src-vbs",
            "url": "vbscript:msgbox(1)",
            "title": "Legacy VBScript Row",
            "domain": "bad.example",
            "source_type": "web_news",
        },
        {
            "id": "src-file",
            "url": "file:///etc/passwd",
            "title": "Legacy File URI Row",
            "domain": "bad.example",
            "source_type": "web_news",
        },
    ]

    dossier = _row_to_dossier(
        _sample_raw_row(
            ticker=" 700.hk ",
            sources=json.dumps(legacy_sources),
        )
    )
    assert dossier.ticker == "0700.HK"

    by_id = {src.id: src for src in dossier.sources}
    assert by_id["src-sec"].url == "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm"
    assert by_id["src-hkex"].url == "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/0700.pdf"
    assert by_id["src-js"].url == ""
    assert by_id["src-data"].url == ""
    assert by_id["src-vbs"].url == ""
    assert by_id["src-file"].url == ""


@pytest.mark.asyncio
async def test_get_latest_dossier_respects_user_scoping(
    db: AsyncConnection,
) -> None:
    """Test 5: get_latest_dossier() returns user's own or shared NULL dossier, never another user's private dossier."""
    t0 = datetime(2026, 12, 24, 10, 0, tzinfo=timezone.utc)
    t1 = t0 + timedelta(hours=2)

    alice_private_id = await create_dossier(
        db,
        _sample_dossier_payload(
            ticker="700.hk",
            user_email=ALICE_EMAIL,
            executive_summary="Alice private Tencent dossier.",
            generated_at=t0,
        ),
    )
    shared_hsbc_id = await create_dossier(
        db,
        _sample_dossier_payload(
            ticker=" 5.HK ",
            user_email=None,
            executive_summary="Shared institutional HSBC dossier.",
            generated_at=t0,
        ),
    )
    bob_private_hsbc_id = await create_dossier(
        db,
        _sample_dossier_payload(
            ticker="0005.HK",
            user_email=BOB_EMAIL,
            executive_summary="Bob private newer HSBC dossier.",
            generated_at=t1,
        ),
    )

    alice_tencent = await get_latest_dossier(db, "0700.HK", user_email=ALICE_EMAIL)
    assert alice_tencent is not None
    assert alice_tencent.id == alice_private_id
    assert alice_tencent.executive_summary == "Alice private Tencent dossier."

    # Bob must NEVER see Alice's private dossier
    bob_tencent = await get_latest_dossier(db, "0700.HK", user_email=BOB_EMAIL)
    assert bob_tencent is None

    # Alice sees shared NULL HSBC dossier and NEVER Bob's newer private dossier
    alice_hsbc = await get_latest_dossier(db, "5.hk", user_email=ALICE_EMAIL)
    assert alice_hsbc is not None
    assert alice_hsbc.id == shared_hsbc_id
    assert alice_hsbc.executive_summary == "Shared institutional HSBC dossier."

    # Bob sees his own newer private HSBC dossier over the older shared NULL dossier
    bob_hsbc = await get_latest_dossier(db, "0005.HK", user_email=BOB_EMAIL)
    assert bob_hsbc is not None
    assert bob_hsbc.id == bob_private_hsbc_id
    assert bob_hsbc.executive_summary == "Bob private newer HSBC dossier."
