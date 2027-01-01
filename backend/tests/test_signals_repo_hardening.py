"""
Cycle 253 Track 253A — Hardening tests for app.db.repositories.signals.

Exactly 5 pytest tests covering:
  1. `create_run`, `get_run_for_user`, `list_runs`, `count_active_runs`, and
     `count_runs_since`: canonicalize HKEX tickers (`700.hk` -> `0700.HK`),
     match legacy unpadded `"700.HK"` runs, normalize mixed-case `user_email`,
     and clamp `page` / `page_size`.
  2. `fail_stale_runs` with `older_than_minutes=-5` / `0` / `True` clamps to
     `>= 1` minute and never fails a brand-new active run while still failing
     genuine stale runs older than cutoff (and `older_than_minutes=None` still
     reconciles all startup orphans).
  3. `create_signal_card` and `_row_to_signal_card`: canonicalize HKEX ticker,
     clamp `conviction` (`0`/`9`/`True` -> `1..5`), neutralize `NaN`/`Inf`/bool
     `confidence`, and strip unsafe `javascript:`/`data:`/`vbscript:`/`file:`
     URLs from `sources` on both write AND legacy DB reads while preserving
     valid `https://` URLs.
  4. `get_latest_signal` and `list_signal_cards`: resolve seamlessly across
     canonical (`0700.HK`) and legacy unpadded (`700.HK`) rows in both
     directions and honor case/whitespace-insensitive `user_email` scoping.
  5. `_row_to_signal_card` sanitizes malicious `link`/`url` inside legacy
     `raw_pipeline_state.articles` and handles corrupt/malformed JSON
     `raw_pipeline_state` gracefully without crashing.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import insert, select

from app.db.repositories import signals as signal_repo
from app.db.tables import pipeline_runs, signal_cards


async def _fetch_raw_run(db, run_id: str) -> dict:
    row = (
        await db.execute(
            select(pipeline_runs).where(pipeline_runs.c.run_id == run_id)
        )
    ).mappings().one()
    return dict(row)


async def _fetch_raw_card(db, card_id: int) -> dict:
    row = (
        await db.execute(
            select(signal_cards).where(signal_cards.c.id == card_id)
        )
    ).mappings().one()
    return dict(row)


@pytest.mark.asyncio
async def test_runs_canonicalize_hkex_match_legacy_normalize_email_and_clamp_pagination(
    db,
):
    """Test 1: Runs canonicalize HKEX, match legacy unpadded rows, normalize email, and clamp pagination."""
    now = datetime.now(timezone.utc)

    # Canonical write via create_run normalizes ticker & email
    await signal_repo.create_run(
        db,
        "run-hk-canonical",
        " 700.hk ",
        "hk_tech",
        user_email="  Alice@Example.COM  ",
    )
    raw_written = await _fetch_raw_run(db, "run-hk-canonical")
    assert raw_written["ticker"] == "0700.HK"
    assert raw_written["user_email"] == "alice@example.com"

    # Legacy unpadded HKEX run with mixed-case padded email
    await db.execute(
        insert(pipeline_runs).values(
            run_id="run-hk-legacy",
            ticker=" 700.hk ",
            sector_id="hk_tech",
            status="running",
            user_email="  ALICE@Example.com ",
            created_at=now - timedelta(minutes=2),
        )
    )
    # Other user's run (must stay isolated from Alice)
    await db.execute(
        insert(pipeline_runs).values(
            run_id="run-hk-bob",
            ticker="0700.HK",
            sector_id="hk_tech",
            status="pending",
            user_email="bob@example.com",
            created_at=now - timedelta(minutes=1),
        )
    )
    # Shared NULL legacy run (visible to all users)
    await db.execute(
        insert(pipeline_runs).values(
            run_id="run-hk-shared",
            ticker="700.HK",
            sector_id="hk_tech",
            status="completed",
            user_email=None,
            created_at=now - timedelta(minutes=3),
        )
    )

    # get_run_for_user honors case/whitespace email normalization & isolates Bob
    alice_run = await signal_repo.get_run_for_user(
        db, "run-hk-legacy", user_email="  alice@EXAMPLE.com "
    )
    assert alice_run is not None
    assert alice_run.ticker == "0700.HK"
    assert (
        await signal_repo.get_run_for_user(
            db, "run-hk-bob", user_email="alice@example.com"
        )
        is None
    )

    # list_runs matches both canonical and legacy unpadded HKEX rows in both directions
    items_from_padded, total_padded = await signal_repo.list_runs(
        db,
        ticker="0700.HK",
        user_email="  ALICE@EXAMPLE.COM  ",
        page=-5,
        page_size=500,
    )
    assert total_padded == 3
    assert {item.run_id for item in items_from_padded} == {
        "run-hk-canonical",
        "run-hk-legacy",
        "run-hk-shared",
    }
    assert all(item.ticker == "0700.HK" for item in items_from_padded)

    # Clamping page=0 / page_size=-10 safely returns 1 item on page 1
    clamped_items, clamped_total = await signal_repo.list_runs(
        db,
        ticker="700.hk",
        user_email="alice@example.com",
        page=0,
        page_size=-10,
    )
    assert clamped_total == 3
    assert len(clamped_items) == 1
    assert clamped_items[0].ticker == "0700.HK"

    # count_active_runs & count_runs_since honor case/whitespace email and exclude Bob/NULL
    active_alice = await signal_repo.count_active_runs(
        db, user_email="  ALICE@example.com  "
    )
    assert active_alice == 2
    active_bob = await signal_repo.count_active_runs(db, user_email="BOB@EXAMPLE.COM")
    assert active_bob == 1

    since_cutoff = now - timedelta(hours=1)
    assert (
        await signal_repo.count_runs_since(
            db, user_email="  Alice@Example.COM ", since=since_cutoff
        )
        == 2
    )
    assert (
        await signal_repo.count_runs_since(
            db, user_email="BOB@example.com", since=since_cutoff
        )
        == 1
    )


@pytest.mark.asyncio
async def test_fail_stale_runs_clamps_non_positive_minutes_and_preserves_startup_orphan_reconcile(
    db,
):
    """Test 2: Non-positive / invalid older_than_minutes clamps to >= 1 minute; None still clears orphans."""
    now = datetime.now(timezone.utc)

    # Brand-new healthy pending run
    await signal_repo.create_run(
        db, "run-fresh", "NVDA", "ai_semiconductors", user_email="desk@example.com"
    )
    # Genuine stale running run (10 minutes old)
    await db.execute(
        insert(pipeline_runs).values(
            run_id="run-stale",
            ticker="0700.HK",
            sector_id="hk_tech",
            status="running",
            created_at=now - timedelta(minutes=10),
        )
    )
    # Already completed run (20 minutes old) must never be overwritten
    await db.execute(
        insert(pipeline_runs).values(
            run_id="run-done",
            ticker="MSFT",
            sector_id="us_technology",
            status="completed",
            created_at=now - timedelta(minutes=20),
        )
    )

    # Negative cutoff (-5) clamps to >= 1 minute: fails stale run ONLY, spares brand-new run
    reaped_neg = await signal_repo.fail_stale_runs(db, older_than_minutes=-5)
    assert reaped_neg == 1
    assert (await signal_repo.get_run(db, "run-stale")).status == "failed"
    assert (await signal_repo.get_run(db, "run-fresh")).status == "pending"
    assert (await signal_repo.get_run(db, "run-done")).status == "completed"

    # Zero and boolean cutoffs also clamp to >= 1 minute and spare the brand-new healthy run
    assert await signal_repo.fail_stale_runs(db, older_than_minutes=0) == 0
    assert (
        await signal_repo.fail_stale_runs(
            db, older_than_minutes=True  # type: ignore[arg-type]
        )
        == 0
    )
    assert (await signal_repo.get_run(db, "run-fresh")).status == "pending"

    # Startup orphan reconciliation (older_than_minutes=None) still fails all in-flight runs
    reaped_startup = await signal_repo.fail_stale_runs(db, older_than_minutes=None)
    assert reaped_startup == 1
    assert (await signal_repo.get_run(db, "run-fresh")).status == "failed"
    assert (await signal_repo.get_run(db, "run-done")).status == "completed"


@pytest.mark.asyncio
async def test_create_signal_card_and_row_read_canonicalize_clamp_and_sanitize_sources(
    db,
):
    """Test 3: Write + read canonicalize HKEX, clamp conviction/confidence, and strip unsafe source URLs."""
    unsafe_and_valid_sources = [
        {"title": "XSS", "url": "javascript:alert(1)", "domain": "evil.test"},
        {"title": "Data", "url": "data:text/html,<script>x</script>", "domain": "evil.test"},
        {"title": "VBS", "url": "vbscript:msgbox(1)", "domain": "evil.test"},
        {"title": "File", "url": "file:///etc/passwd", "domain": "local"},
        {
            "title": "HKEX Filing",
            "url": "https://www1.hkexnews.hk/listedco/0700.pdf",
            "domain": "www1.hkexnews.hk",
        },
    ]

    low_id = await signal_repo.create_signal_card(
        db,
        ticker=" 700.hk ",
        signal="BULLISH",
        conviction=0,
        one_line="Buyback floor supports margin inflection.",
        confidence=float("nan"),
        sources=unsafe_and_valid_sources,
        user_email="  Alice@Example.COM ",
    )
    high_id = await signal_repo.create_signal_card(
        db,
        ticker="nvda",
        signal="BULLISH",
        conviction=9,
        one_line="Blackwell shipments expand data center margin.",
        confidence=float("inf"),
        user_email="alice@example.com",
    )
    bool_id = await signal_repo.create_signal_card(
        db,
        ticker="msft",
        signal="NEUTRAL",
        conviction=True,  # type: ignore[arg-type]
        one_line="Azure capex intensity weighs near term.",
        confidence=True,  # type: ignore[arg-type]
        user_email="alice@example.com",
    )

    raw_low = await _fetch_raw_card(db, low_id)
    assert raw_low["ticker"] == "0700.HK"
    assert raw_low["user_email"] == "alice@example.com"
    assert raw_low["conviction"] == 1
    assert raw_low["confidence"] == 0.0
    raw_sources = (
        json.loads(raw_low["sources"])
        if isinstance(raw_low["sources"], str)
        else raw_low["sources"]
    )
    assert [s["url"] for s in raw_sources] == [
        "",
        "",
        "",
        "",
        "https://www1.hkexnews.hk/listedco/0700.pdf",
    ]

    card_high = await signal_repo.get_signal_card(db, high_id)
    assert card_high is not None
    assert card_high.ticker == "NVDA"
    assert card_high.conviction == 5
    assert card_high.confidence == 0.0

    card_bool = await signal_repo.get_signal_card(db, bool_id)
    assert card_bool is not None
    assert card_bool.conviction == 3
    assert card_bool.confidence == 0.0

    # Legacy dirty DB row inserted directly is sanitized on read by _row_to_signal_card
    legacy_id = (
        await db.execute(
            insert(signal_cards)
            .values(
                ticker=" 5.hk ",
                signal="BEARISH",
                conviction=42,
                one_line="Legacy unpadded row with malicious source URLs.",
                confidence=float("inf"),
                sources=[
                    {"title": "Bad JS", "url": "JAVASCRIPT:void(0)"},
                    {"title": "Bad Data", "url": "data:text/html,boom"},
                    {"title": "Bad File", "url": "file:///tmp/secret"},
                    {"title": "Valid SEC", "url": "https://www.sec.gov/filing/hsbc"},
                ],
                numerical_claims=[],
                supply_chain_impact=[],
                created_at=datetime.now(timezone.utc),
                status="active",
            )
            .returning(signal_cards.c.id)
        )
    ).scalar_one()

    legacy_card = await signal_repo.get_signal_card(db, legacy_id)
    assert legacy_card is not None
    assert legacy_card.ticker == "0005.HK"
    assert legacy_card.conviction == 5
    assert legacy_card.confidence == 0.0
    assert [s.url for s in legacy_card.sources] == [
        "",
        "",
        "",
        "https://www.sec.gov/filing/hsbc",
    ]


@pytest.mark.asyncio
async def test_get_latest_signal_and_list_signal_cards_resolve_hkex_and_scope_email(db):
    """Test 4: Bidirectional HKEX canonical/legacy resolution and case/trim email scoping."""
    base_time = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)

    # Older canonical 0700.HK row for Alice
    await db.execute(
        insert(signal_cards).values(
            ticker="0700.HK",
            signal="NEUTRAL",
            conviction=3,
            one_line="Older canonical Tencent thesis.",
            confidence=0.72,
            numerical_claims=[],
            sources=[],
            supply_chain_impact=[],
            user_email="alice@example.com",
            created_at=base_time,
            status="active",
        )
    )
    # Newer legacy unpadded 700.hk row with mixed-case padded email for Alice
    await db.execute(
        insert(signal_cards).values(
            ticker=" 700.hk ",
            signal="BULLISH",
            conviction=4,
            one_line="Newer legacy unpadded Tencent thesis.",
            confidence=0.88,
            numerical_claims=[],
            sources=[],
            supply_chain_impact=[],
            user_email="  ALICE@Example.COM  ",
            created_at=base_time + timedelta(hours=2),
            status="active",
        )
    )
    # Shared NULL legacy 5.HK card
    await db.execute(
        insert(signal_cards).values(
            ticker="5.HK",
            signal="BULLISH",
            conviction=4,
            one_line="Shared legacy HSBC card.",
            confidence=0.81,
            numerical_claims=[],
            sources=[],
            supply_chain_impact=[],
            user_email=None,
            created_at=base_time + timedelta(hours=1),
            status="active",
        )
    )
    # Bob's private 0700.HK card (must stay isolated from Alice)
    bob_card_id = await signal_repo.create_signal_card(
        db,
        ticker="0700.HK",
        signal="BEARISH",
        conviction=2,
        one_line="Bob private Tencent view.",
        confidence=0.65,
        user_email="  BOB@example.com ",
    )

    # Querying canonical 0700.HK resolves the newer legacy 700.hk card
    latest_from_padded = await signal_repo.get_latest_signal(
        db, "0700.HK", user_email="  alice@EXAMPLE.com "
    )
    assert latest_from_padded is not None
    assert latest_from_padded.ticker == "0700.HK"
    assert latest_from_padded.one_line == "Newer legacy unpadded Tencent thesis."

    # Querying short 700.hk resolves cleanly in reverse direction too
    latest_from_short = await signal_repo.get_latest_signal(
        db, "700.hk", user_email="ALICE@example.com"
    )
    assert latest_from_short is not None
    assert latest_from_short.ticker == "0700.HK"
    assert latest_from_short.one_line == "Newer legacy unpadded Tencent thesis."

    # Shared NULL 5.HK resolves via 0005.HK or 5.hk
    latest_hsbc = await signal_repo.get_latest_signal(
        db, "0005.HK", user_email="alice@example.com"
    )
    assert latest_hsbc is not None
    assert latest_hsbc.ticker == "0005.HK"

    # list_signal_cards matches both canonical & legacy rows, isolates Bob, and clamps paging
    alice_tencent, total_alice = await signal_repo.list_signal_cards(
        db,
        ticker="700.hk",
        user_email="  ALICE@example.com ",
        page=-3,
        page_size=500,
    )
    assert total_alice == 2
    assert len(alice_tencent) == 2
    assert all(card.ticker == "0700.HK" for card in alice_tencent)

    # market="hk" matches legacy lowercase " 700.hk " + canonical + shared "5.HK"
    hk_cards, hk_total = await signal_repo.list_signal_cards(
        db, market="hk", user_email="alice@example.com", page=1, page_size=0
    )
    assert hk_total == 3
    assert len(hk_cards) == 1

    # Cross-user isolation on get_signal_card & list_signal_cards
    assert (
        await signal_repo.get_signal_card(
            db, bob_card_id, user_email="alice@example.com"
        )
        is None
    )
    bob_cards, bob_total = await signal_repo.list_signal_cards(
        db, ticker="0700.HK", user_email="bob@EXAMPLE.com"
    )
    assert bob_total == 1
    assert bob_cards[0].one_line == "Bob private Tencent view."


@pytest.mark.asyncio
async def test_row_to_signal_card_sanitizes_article_links_and_handles_corrupt_raw_state(
    db,
):
    """Test 5: Legacy raw_pipeline_state articles have unsafe links stripped; corrupt JSON never crashes."""
    now = datetime.now(timezone.utc)

    # Row with malicious article links/urls plus one valid https article and one non-dict garbage entry
    articles_card_id = (
        await db.execute(
            insert(signal_cards)
            .values(
                ticker="NVDA",
                signal="BULLISH",
                conviction=4,
                one_line="Article link sanitization test.",
                confidence=0.85,
                numerical_claims=[],
                sources=[],
                supply_chain_impact=[],
                raw_pipeline_state={
                    "analysis_text": "Grounded memo.",
                    "articles": [
                        {
                            "title": "Malicious JS",
                            "link": "javascript:alert(1)",
                            "url": "data:text/html,<svg onload=alert(1)>",
                        },
                        {
                            "title": "Malicious VBS & File",
                            "link": "vbscript:msgbox(1)",
                            "url": "file:///etc/hosts",
                        },
                        {
                            "title": "Valid Reuters",
                            "link": "https://www.reuters.com/tech/nvda-cowos",
                            "url": "https://www.sec.gov/nvda-10q",
                        },
                        "corrupt-non-dict-article",
                    ],
                },
                created_at=now,
                status="active",
            )
            .returning(signal_cards.c.id)
        )
    ).scalar_one()

    loaded = await signal_repo.get_signal_card(db, articles_card_id)
    assert loaded is not None
    assert len(loaded.article_evidence) == 3
    assert loaded.article_evidence[0]["link"] == ""
    assert loaded.article_evidence[0]["url"] == ""
    assert loaded.article_evidence[1]["link"] == ""
    assert loaded.article_evidence[1]["url"] == ""
    assert (
        loaded.article_evidence[2]["link"]
        == "https://www.reuters.com/tech/nvda-cowos"
    )
    assert loaded.article_evidence[2]["url"] == "https://www.sec.gov/nvda-10q"

    # Row with malformed JSON string in raw_pipeline_state
    malformed_json_id = (
        await db.execute(
            insert(signal_cards)
            .values(
                ticker="0700.HK",
                signal="NEUTRAL",
                conviction=3,
                one_line="Malformed JSON raw state.",
                confidence=0.5,
                numerical_claims=[],
                sources=[],
                supply_chain_impact=[],
                raw_pipeline_state="{not-valid-json!!!",
                created_at=now,
                status="active",
            )
            .returning(signal_cards.c.id)
        )
    ).scalar_one()

    malformed_card = await signal_repo.get_signal_card(db, malformed_json_id)
    assert malformed_card is not None
    assert malformed_card.ticker == "0700.HK"
    assert malformed_card.article_evidence == []
    assert malformed_card.horizons == {}
    assert malformed_card.llm_prompt_tokens == 0
    assert malformed_card.llm_completion_tokens == 0

    # Row with wrong JSON field types inside raw_pipeline_state
    wrong_types_id = (
        await db.execute(
            insert(signal_cards)
            .values(
                ticker="MSFT",
                signal="BULLISH",
                conviction=4,
                one_line="Wrong nested types in raw state.",
                confidence=0.8,
                numerical_claims=[],
                sources=[],
                supply_chain_impact=[],
                raw_pipeline_state={
                    "articles": "not-a-list",
                    "anomaly_alerts": 123,
                    "prices": "bad",
                    "technicals": None,
                    "reasoning_scores": ["not-a-dict"],
                    "confidence_breakdown": "bad",
                    "rag_metadata": 42,
                    "horizons": ["not-a-dict"],
                    "total_llm_prompt_tokens": True,
                    "total_llm_completion_tokens": "not-a-number",
                },
                created_at=now,
                status="active",
            )
            .returning(signal_cards.c.id)
        )
    ).scalar_one()

    wrong_types_card = await signal_repo.get_signal_card(db, wrong_types_id)
    assert wrong_types_card is not None
    assert wrong_types_card.article_evidence == []
    assert wrong_types_card.anomaly_alerts == []
    assert wrong_types_card.price_snapshot == []
    assert wrong_types_card.technical_snapshot == []
    assert wrong_types_card.reasoning_scores == {}
    assert wrong_types_card.confidence_breakdown == {}
    assert wrong_types_card.rag_metadata == {}
    assert wrong_types_card.horizons == {}
    assert wrong_types_card.llm_prompt_tokens == 0
    assert wrong_types_card.llm_completion_tokens == 0
