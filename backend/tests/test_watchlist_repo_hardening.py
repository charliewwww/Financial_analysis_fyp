"""
Cycle 250 — Track 250A (EXACTLY 5 pytest tests):
Repository-level hardening for ``app.db.repositories.watchlist``:
  1. ``add()`` + ``list_for_user()`` normalize mixed-case/whitespace email
     (``"  Dev@Local "`` <-> ``"dev@local"``) and canonicalize HKEX
     ``"700.hk"`` -> ``"0700.HK"`` without creating duplicate rows.
  2. ``add()`` idempotently upgrades a pre-existing legacy unpadded ``"700.HK"``
     row in place to ``"0700.HK"`` with updated notes/sector.
  3. ``remove()`` deletes canonical ``"0700.HK"`` when called with unpadded
     ``"700.hk"`` and mixed-case email, returning ``True`` then ``False``.
  4. ``remove()`` cleans up legacy unpadded ``"5.HK"`` rows when called with
     canonical ``"0005.HK"``.
  5. ``list_for_user()`` isolates users strictly (never leaks another user's
     watchlist items).
"""

from __future__ import annotations

from datetime import datetime, timezone

import pytest
from sqlalchemy import insert, select
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.repositories import watchlist as watchlist_repo
from app.db.tables import watchlist


@pytest.mark.asyncio
async def test_add_and_list_normalize_email_and_canonicalize_hkex_without_duplicates(
    db: AsyncConnection,
) -> None:
    """Test 1: Mixed-case/padded emails and HKEX aliases map to one canonical row."""
    assert watchlist_repo._normalize_email("  Dev@Local ") == "dev@local"
    assert watchlist_repo._normalize_email("DEV@LOCAL") == "dev@local"
    assert watchlist_repo._normalize_email("   ") == ""
    assert watchlist_repo._legacy_hkex_alias("0700.HK") == "700.HK"
    assert watchlist_repo._legacy_hkex_alias("0005.HK") == "5.HK"
    assert watchlist_repo._legacy_hkex_alias("9988.HK") is None
    assert watchlist_repo._legacy_hkex_alias("NVDA") is None

    first = await watchlist_repo.add(
        db,
        "  Dev@Local ",
        " 700.hk ",
        notes="Initial Tencent thesis",
        sector_id="hk_tech",
    )
    assert first.ticker == "0700.HK"
    assert first.notes == "Initial Tencent thesis"
    assert first.sector_id == "hk_tech"

    second = await watchlist_repo.add(
        db,
        "dev@local",
        "0700.HK",
        notes="Refined Tencent thesis",
        sector_id="hk_tech",
    )
    assert second.id == first.id
    assert second.ticker == "0700.HK"
    assert second.notes == "Refined Tencent thesis"

    listed_padded = await watchlist_repo.list_for_user(db, "  DEV@LOCAL\t")
    listed_lower = await watchlist_repo.list_for_user(db, "dev@local")
    assert [item.ticker for item in listed_padded] == ["0700.HK"]
    assert [item.ticker for item in listed_lower] == ["0700.HK"]
    assert listed_lower[0].id == first.id
    assert listed_lower[0].notes == "Refined Tencent thesis"

    raw_rows = (
        await db.execute(
            select(
                watchlist.c.id,
                watchlist.c.user_email,
                watchlist.c.ticker,
                watchlist.c.notes,
            )
        )
    ).mappings().all()
    assert len(raw_rows) == 1
    assert raw_rows[0]["user_email"] == "dev@local"
    assert raw_rows[0]["ticker"] == "0700.HK"
    assert raw_rows[0]["notes"] == "Refined Tencent thesis"


@pytest.mark.asyncio
async def test_add_idempotently_upgrades_legacy_unpadded_hkex_row_in_place(
    db: AsyncConnection,
) -> None:
    """Test 2: Pre-existing legacy unpadded '700.HK' row upgrades in place to '0700.HK'."""
    inserted = (
        await db.execute(
            insert(watchlist)
            .values(
                user_email="  Alice@Example.com ",
                ticker="700.HK",
                added_at=datetime.now(timezone.utc),
                notes="Legacy unpadded note",
                sector_id="legacy_hk",
            )
            .returning(watchlist.c.id)
        )
    ).scalar_one()
    legacy_id = int(inserted)

    # Reading before upgrade already returns canonicalized ticker
    before_list = await watchlist_repo.list_for_user(db, "alice@example.com")
    assert len(before_list) == 1
    assert before_list[0].id == legacy_id
    assert before_list[0].ticker == "0700.HK"

    upgraded = await watchlist_repo.add(
        db,
        "alice@example.com",
        "0700.HK",
        notes="Upgraded Tencent video-ads thesis",
        sector_id="hk_tech",
    )
    assert upgraded.id == legacy_id
    assert upgraded.ticker == "0700.HK"
    assert upgraded.notes == "Upgraded Tencent video-ads thesis"
    assert upgraded.sector_id == "hk_tech"

    raw_rows = (
        await db.execute(
            select(
                watchlist.c.id,
                watchlist.c.user_email,
                watchlist.c.ticker,
                watchlist.c.notes,
                watchlist.c.sector_id,
            )
        )
    ).mappings().all()
    assert len(raw_rows) == 1
    assert raw_rows[0]["id"] == legacy_id
    assert raw_rows[0]["user_email"] == "alice@example.com"
    assert raw_rows[0]["ticker"] == "0700.HK"
    assert raw_rows[0]["notes"] == "Upgraded Tencent video-ads thesis"
    assert raw_rows[0]["sector_id"] == "hk_tech"


@pytest.mark.asyncio
async def test_remove_deletes_canonical_hkex_via_unpadded_ticker_and_mixed_case_email(
    db: AsyncConnection,
) -> None:
    """Test 3: remove() deletes canonical '0700.HK' when called with '700.hk' and mixed-case email."""
    await watchlist_repo.add(db, "dev@local", "0700.HK", notes="Tencent anchor")
    assert len(await watchlist_repo.list_for_user(db, "dev@local")) == 1

    first_delete = await watchlist_repo.remove(db, "  Dev@Local ", "700.hk")
    assert first_delete is True
    assert await watchlist_repo.list_for_user(db, "dev@local") == []

    second_delete = await watchlist_repo.remove(db, "  Dev@Local ", "700.hk")
    assert second_delete is False


@pytest.mark.asyncio
async def test_remove_cleans_up_legacy_unpadded_row_when_called_with_canonical_ticker(
    db: AsyncConnection,
) -> None:
    """Test 4: remove() deletes legacy unpadded '5.HK' row when invoked with canonical '0005.HK'."""
    await db.execute(
        insert(watchlist).values(
            user_email="Alice@Example.com",
            ticker="5.HK",
            added_at=datetime.now(timezone.utc),
            notes="Legacy HSBC dividend row",
            sector_id="hk_financials",
        )
    )

    removed = await watchlist_repo.remove(db, "  alice@example.com ", "0005.HK")
    assert removed is True

    remaining = (await db.execute(select(watchlist.c.id))).all()
    assert remaining == []
    assert await watchlist_repo.remove(db, "alice@example.com", "0005.HK") is False


@pytest.mark.asyncio
async def test_list_for_user_isolates_users_strictly(db: AsyncConnection) -> None:
    """Test 5: list_for_user() returns only the requested user's items and never leaks others."""
    await watchlist_repo.add(db, "  Alice@Example.com ", "700.hk", notes="Alice HK")
    await watchlist_repo.add(db, "alice@example.com", "nvda", notes="Alice US")
    await watchlist_repo.add(db, "Bob@Example.com", "5.hk", notes="Bob HK")
    await watchlist_repo.add(db, "bob@example.com", "msft", notes="Bob US")

    alice_items = await watchlist_repo.list_for_user(db, "  ALICE@EXAMPLE.COM ")
    bob_items = await watchlist_repo.list_for_user(db, "bob@example.com")
    carol_items = await watchlist_repo.list_for_user(db, "carol@example.com")
    blank_items = await watchlist_repo.list_for_user(db, "   ")

    assert {item.ticker for item in alice_items} == {"0700.HK", "NVDA"}
    assert {item.ticker for item in bob_items} == {"0005.HK", "MSFT"}
    assert carol_items == []
    assert blank_items == []

    # Cross-user remove must not affect Alice's canonical row
    assert await watchlist_repo.remove(db, "bob@example.com", "0700.HK") is False
    assert {item.ticker for item in await watchlist_repo.list_for_user(db, "alice@example.com")} == {
        "0700.HK",
        "NVDA",
    }
