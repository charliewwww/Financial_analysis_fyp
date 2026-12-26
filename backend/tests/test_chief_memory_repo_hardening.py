"""
Cycle 249 — Track 249B: Hardening tests for app.db.repositories.chief_strategist_memory.

Exactly 5 pytest tests verifying:
  1. `upsert_lessons()` + `get_lessons()` normalize mixed-case / whitespace-padded
     emails (`"  Dev@Local "` <-> `"dev@local"`) onto ONE single canonical row
     without duplicating (including canonicalizing pre-existing mixed-case legacy rows).
  2. Blank / whitespace-only `user_email="   "` maps cleanly to the shared `NULL`
     default row, and a user with no personal lessons falls back to the shared row.
  3. `upsert_lessons()` sanitizes `sample_size` (`True`, `-5`, `NaN`, `"bad"` -> `0`)
     and clamps `hit_rate` (`1.5` -> `1.0`, `-0.2` -> `0.0`, `True`/`NaN`/`Inf` -> `None`).
  4. Repeated `upsert_lessons()` updates the existing row in place with trimmed
     `lessons` text without creating duplicate rows.
  5. User with blank personal lessons cleanly falls back to non-empty shared house lessons.
"""

from __future__ import annotations

import math
from datetime import datetime, timezone

import pytest
from sqlalchemy import insert, select

from app.db.repositories import chief_strategist_memory as memory_repo
from app.db.tables import chief_strategist_memory


@pytest.mark.asyncio
async def test_email_normalization_deduplicates_mixed_case_and_padded_rows(db) -> None:
    """Test 1: Mixed-case & whitespace-padded emails map onto one canonical lowercase row."""
    assert memory_repo._normalize_email("  Dev@Local ") == "dev@local"
    assert memory_repo._normalize_email("DEV@LOCAL") == "dev@local"
    assert memory_repo._normalize_email("   ") is None
    assert memory_repo._normalize_email(None) is None

    # Seed a legacy mixed-case row directly to verify in-place canonicalization too
    await db.execute(
        insert(chief_strategist_memory).values(
            user_email="Dev@Local",
            lessons="Legacy mixed-case calibration note.",
            sample_size=8,
            hit_rate=0.5,
            updated_at=datetime.now(timezone.utc),
        )
    )
    assert await memory_repo.get_lessons(db, "  dev@local  ") == (
        "Legacy mixed-case calibration note."
    )

    # Upsert with whitespace-padded mixed-case email -> canonicalizes in place without duplicating
    await memory_repo.upsert_lessons(
        db,
        "  Dev@Local ",
        "  Prefer verified earnings momentum over headlines.  ",
        sample_size=14,
        hit_rate=0.71,
    )
    assert await memory_repo.get_lessons(db, "dev@local") == (
        "Prefer verified earnings momentum over headlines."
    )
    assert await memory_repo.get_lessons(db, "  DEV@LOCAL\t") == (
        "Prefer verified earnings momentum over headlines."
    )

    # Upsert again with lowercase email -> still strictly 1 row
    await memory_repo.upsert_lessons(
        db,
        "dev@local",
        "Trim exposure when conviction splits across desks.",
        sample_size=20,
        hit_rate=0.75,
    )

    rows = (
        await db.execute(
            select(
                chief_strategist_memory.c.user_email,
                chief_strategist_memory.c.lessons,
                chief_strategist_memory.c.sample_size,
                chief_strategist_memory.c.hit_rate,
            )
        )
    ).mappings().all()
    assert len(rows) == 1
    assert rows[0]["user_email"] == "dev@local"
    assert rows[0]["lessons"] == "Trim exposure when conviction splits across desks."
    assert rows[0]["sample_size"] == 20
    assert rows[0]["hit_rate"] == pytest.approx(0.75)


@pytest.mark.asyncio
async def test_whitespace_email_maps_to_shared_null_row_and_fallback(db) -> None:
    """Test 2: Blank/whitespace email maps to shared NULL row and missing users fall back to it."""
    await memory_repo.upsert_lessons(
        db,
        "   ",
        "  Shared house calibration: weight primary filings over media noise.  ",
        sample_size=30,
        hit_rate=0.67,
    )

    rows = (
        await db.execute(
            select(
                chief_strategist_memory.c.user_email,
                chief_strategist_memory.c.lessons,
            )
        )
    ).mappings().all()
    assert len(rows) == 1
    assert rows[0]["user_email"] is None
    assert rows[0]["lessons"] == (
        "Shared house calibration: weight primary filings over media noise."
    )

    # Shared lookups via None, empty string, whitespace, and an unseen user all resolve cleanly
    expected = "Shared house calibration: weight primary filings over media noise."
    assert await memory_repo.get_lessons(db, None) == expected
    assert await memory_repo.get_lessons(db, "") == expected
    assert await memory_repo.get_lessons(db, "   ") == expected
    assert await memory_repo.get_lessons(db, "unseen.analyst@example.com") == expected

    # Updating the shared row via None updates the same NULL row without duplicating
    await memory_repo.upsert_lessons(
        db,
        None,
        "Updated shared house calibration.",
        sample_size=35,
        hit_rate=0.7,
    )
    rows_after = (
        await db.execute(select(chief_strategist_memory.c.user_email))
    ).all()
    assert len(rows_after) == 1
    assert rows_after[0][0] is None
    assert await memory_repo.get_lessons(db, "another.user@example.com") == (
        "Updated shared house calibration."
    )


@pytest.mark.asyncio
async def test_upsert_lessons_sanitizes_sample_size_and_clamps_hit_rate(db) -> None:
    """Test 3: sample_size rejects bool/negative/NaN/bad strings and hit_rate clamps to [0, 1] or None."""
    # Direct helper checks
    for bad_int in (True, False, None, -5, -1, float("nan"), float("inf"), float("-inf"), "bad", "nan", "", {}, []):
        coerced = memory_repo._safe_nonneg_int(bad_int)
        assert coerced == 0
        assert type(coerced) is int

    assert memory_repo._safe_nonneg_int(0) == 0
    assert memory_repo._safe_nonneg_int(18) == 18
    assert memory_repo._safe_nonneg_int("24") == 24

    for bad_rate in (True, False, None, float("nan"), float("inf"), float("-inf"), "bad", "nan", "inf", "", {}, []):
        assert memory_repo._safe_unit_float(bad_rate) is None

    assert memory_repo._safe_unit_float(1.5) == 1.0
    assert memory_repo._safe_unit_float(-0.2) == 0.0
    neg_zero = memory_repo._safe_unit_float(-0.0)
    assert neg_zero == 0.0 and math.copysign(1.0, neg_zero) == 1.0
    assert memory_repo._safe_unit_float(0.625) == pytest.approx(0.625)

    # Persisted DB checks across every required corrupt combination
    cases = [
        ("case1@example.com", True, 1.5, 0, 1.0),
        ("case2@example.com", -5, -0.2, 0, 0.0),
        ("case3@example.com", float("nan"), True, 0, None),
        ("case4@example.com", "bad", float("nan"), 0, None),
        ("case5@example.com", float("inf"), float("inf"), 0, None),
        ("case6@example.com", 12, 0.64, 12, 0.64),
    ]
    for email, raw_n, raw_rate, expected_n, expected_rate in cases:
        await memory_repo.upsert_lessons(
            db,
            email,
            f"Lesson for {email}",
            sample_size=raw_n,  # type: ignore[arg-type]
            hit_rate=raw_rate,  # type: ignore[arg-type]
        )

    rows = (
        await db.execute(
            select(
                chief_strategist_memory.c.user_email,
                chief_strategist_memory.c.sample_size,
                chief_strategist_memory.c.hit_rate,
            )
        )
    ).mappings().all()
    by_email = {row["user_email"]: row for row in rows}
    assert len(by_email) == len(cases)

    for email, _raw_n, _raw_rate, expected_n, expected_rate in cases:
        row = by_email[email]
        assert row["sample_size"] == expected_n
        if expected_rate is None:
            assert row["hit_rate"] is None
        else:
            assert row["hit_rate"] == pytest.approx(expected_rate)


@pytest.mark.asyncio
async def test_repeated_upsert_updates_in_place_with_trimmed_lessons_and_no_duplicates(db) -> None:
    """Test 4: Repeated upserts update the existing row id in place with trimmed lessons text."""
    await memory_repo.upsert_lessons(
        db,
        "desk@example.com",
        "   First note: check 50d SMA support before sizing up.   ",
        sample_size=11,
        hit_rate=0.55,
    )
    first_row = (
        await db.execute(
            select(
                chief_strategist_memory.c.id,
                chief_strategist_memory.c.user_email,
                chief_strategist_memory.c.lessons,
                chief_strategist_memory.c.sample_size,
                chief_strategist_memory.c.hit_rate,
            )
        )
    ).mappings().one()
    assert first_row["lessons"] == "First note: check 50d SMA support before sizing up."
    first_id = first_row["id"]

    await memory_repo.upsert_lessons(
        db,
        "  DESK@EXAMPLE.COM  ",
        "\n\t  Second note: discount split-bench rallies on low volume. \n",
        sample_size=28,
        hit_rate=0.79,
    )
    all_rows = (
        await db.execute(
            select(
                chief_strategist_memory.c.id,
                chief_strategist_memory.c.user_email,
                chief_strategist_memory.c.lessons,
                chief_strategist_memory.c.sample_size,
                chief_strategist_memory.c.hit_rate,
            )
        )
    ).mappings().all()

    assert len(all_rows) == 1
    assert all_rows[0]["id"] == first_id
    assert all_rows[0]["user_email"] == "desk@example.com"
    assert all_rows[0]["lessons"] == (
        "Second note: discount split-bench rallies on low volume."
    )
    assert all_rows[0]["sample_size"] == 28
    assert all_rows[0]["hit_rate"] == pytest.approx(0.79)
    assert await memory_repo.get_lessons(db, "desk@example.com") == (
        "Second note: discount split-bench rallies on low volume."
    )


@pytest.mark.asyncio
async def test_blank_personal_lessons_fall_back_to_shared_house_lessons(db) -> None:
    """Test 5: A user row with blank/whitespace personal lessons cleanly falls back to shared house lessons."""
    await memory_repo.upsert_lessons(
        db,
        None,
        "House default: require primary filing confirmation on high-conviction calls.",
        sample_size=40,
        hit_rate=0.72,
    )
    await memory_repo.upsert_lessons(
        db,
        "  Trader@Example.com ",
        "   \n\t   ",
        sample_size=0,
        hit_rate=None,
    )

    rows = (
        await db.execute(
            select(
                chief_strategist_memory.c.user_email,
                chief_strategist_memory.c.lessons,
            ).order_by(chief_strategist_memory.c.id.asc())
        )
    ).mappings().all()
    assert len(rows) == 2
    assert rows[0]["user_email"] is None
    assert rows[1]["user_email"] == "trader@example.com"
    assert rows[1]["lessons"] == ""

    expected_shared = (
        "House default: require primary filing confirmation on high-conviction calls."
    )
    assert await memory_repo.get_lessons(db, "trader@example.com") == expected_shared
    assert await memory_repo.get_lessons(db, "  TRADER@EXAMPLE.COM ") == expected_shared
