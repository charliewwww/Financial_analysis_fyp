"""
Cycle 250 — Track 250B: Hardening tests for app.db.repositories.users.

Exactly 5 pytest tests verifying:
  1. `get_or_create()` + `get_by_email()` + `record_login()` normalize mixed-case
     and whitespace-padded emails (`"  Alice@Example.COM "` <-> `"alice@example.com"`)
     onto ONE canonical row without duplicates (including matching legacy mixed-case rows).
  2. `get_or_create()`, `record_login()`, and `_row_to_schema()` strip unsafe
     `javascript:` / `data:` / `vbscript:` / `file:` `picture` URLs to `None`
     while preserving valid `https://lh3.googleusercontent.com/...` avatar URLs.
  3. `set_role()` & `set_status()` accept valid `"admin"`/`"user"` &
     `"active"`/`"suspended"` (normalizing casing) and raise `ValueError` on
     invalid roles/statuses (`"superadmin"`, `"deleted"`), while `get_or_create()`
     coerces unknown role to `"user"` and `record_login()` ignores invalid role.
  4. `update_profile()` on a brand-new user (missing row fallback) creates AND
     persists supplied `username`, `saved_sectors`, and `preferences`.
  5. `record_login()` updates `last_login_at` and safe `picture` without
     overwriting an existing user-set `username`.
"""

from __future__ import annotations

from datetime import datetime, timezone

import pytest
from sqlalchemy import insert, select
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.repositories import users as user_repo
from app.db.tables import user_details


@pytest.mark.asyncio
async def test_email_normalization_deduplicates_across_get_or_create_get_by_email_and_record_login(
    db: AsyncConnection,
) -> None:
    """Test 1: Mixed-case & padded emails map onto one canonical row without duplicates."""
    assert user_repo._normalize_email("  Alice@Example.COM ") == "alice@example.com"
    assert user_repo._normalize_email("ALICE@EXAMPLE.COM") == "alice@example.com"
    assert user_repo._normalize_email("") == ""

    created = await user_repo.get_or_create(
        db, "  Alice@Example.COM ", username="Alice Chen"
    )
    assert created.email == "alice@example.com"
    assert created.username == "Alice Chen"

    again = await user_repo.get_or_create(db, "alice@example.com", username="Other")
    assert again.id == created.id
    assert again.email == "alice@example.com"
    assert again.username == "Alice Chen"

    by_mixed = await user_repo.get_by_email(db, "  ALICE@example.com\t")
    assert by_mixed is not None
    assert by_mixed.id == created.id

    logged = await user_repo.record_login(
        db,
        "  Alice@Example.COM  ",
        picture="https://lh3.googleusercontent.com/a/alice-avatar.png",
    )
    assert logged.id == created.id
    assert logged.email == "alice@example.com"
    assert logged.last_login_at is not None

    # Verify strictly ONE row exists for alice@example.com
    rows = (
        await db.execute(select(user_details.c.id, user_details.c.email))
    ).mappings().all()
    assert len(rows) == 1
    assert rows[0]["email"] == "alice@example.com"

    # Legacy pre-existing mixed-case/padded row also matches cleanly without creating a duplicate
    now = datetime.now(timezone.utc)
    await db.execute(
        insert(user_details).values(
            email="  Legacy@Example.COM ",
            username="Legacy User",
            saved_sectors=[],
            preferences={},
            role="user",
            status="active",
            picture=None,
            created_at=now,
            updated_at=now,
        )
    )
    legacy_found = await user_repo.get_by_email(db, "legacy@example.com")
    assert legacy_found is not None
    assert legacy_found.username == "Legacy User"

    legacy_same = await user_repo.get_or_create(db, "LEGACY@EXAMPLE.COM")
    assert legacy_same.id == legacy_found.id

    all_rows = (await db.execute(select(user_details.c.id))).all()
    assert len(all_rows) == 2


@pytest.mark.asyncio
async def test_picture_sanitization_strips_unsafe_schemes_on_write_and_read(
    db: AsyncConnection,
) -> None:
    """Test 2: Unsafe picture URI schemes are stripped to None on write and read; valid HTTPS survives."""
    valid_avatar = "https://lh3.googleusercontent.com/a/ACg8ocK-safe-avatar=s96-c"

    assert user_repo._sanitize_picture(f"  {valid_avatar}  ") == valid_avatar
    assert user_repo._sanitize_picture("http://avatars.example.com/u1.png") == (
        "http://avatars.example.com/u1.png"
    )
    for bad in (
        None,
        "",
        "   ",
        "javascript:alert(1)",
        "JAVASCRIPT:alert(1)",
        "data:image/svg+xml,<svg onload=alert(1)/>",
        "vbscript:msgbox('xss')",
        "file:///etc/passwd",
        "https://lh3.googleusercontent.com/bad path/avatar.png",
        "/relative/avatar.png",
    ):
        assert user_repo._sanitize_picture(bad) is None, f"expected None for {bad!r}"

    # get_or_create strips unsafe picture on write
    u_js = await user_repo.get_or_create(
        db, "js-user@example.com", picture="javascript:alert(1)"
    )
    assert u_js.picture is None
    raw_js_pic = (
        await db.execute(
            select(user_details.c.picture).where(
                user_details.c.email == "js-user@example.com"
            )
        )
    ).scalar_one()
    assert raw_js_pic is None

    # record_login strips data:/vbscript: and preserves trimmed valid HTTPS avatar
    u_valid = await user_repo.record_login(
        db, "avatar-user@example.com", picture=f"  {valid_avatar}  "
    )
    assert u_valid.picture == valid_avatar

    u_data = await user_repo.record_login(
        db,
        "avatar-user@example.com",
        picture="data:image/svg+xml,<svg onload=alert(1)/>",
    )
    assert u_data.picture is None

    u_vbs = await user_repo.record_login(
        db, "avatar-user@example.com", picture="vbscript:msgbox(1)"
    )
    assert u_vbs.picture is None

    u_restored = await user_repo.record_login(
        db, "avatar-user@example.com", picture=valid_avatar
    )
    assert u_restored.picture == valid_avatar

    # _row_to_schema neutralizes legacy unsafe picture URLs already stored in the DB
    now = datetime.now(timezone.utc)
    await db.execute(
        insert(user_details).values(
            email="legacy-xss@example.com",
            username="Legacy XSS",
            saved_sectors=[],
            preferences={},
            role="user",
            status="active",
            picture="javascript:alert('stored')",
            created_at=now,
            updated_at=now,
        )
    )
    read_legacy = await user_repo.get_by_email(db, "legacy-xss@example.com")
    assert read_legacy is not None
    assert read_legacy.picture is None

    listed = await user_repo.list_users(db)
    by_email = {u.email: u for u in listed}
    assert by_email["legacy-xss@example.com"].picture is None
    assert by_email["avatar-user@example.com"].picture == valid_avatar


@pytest.mark.asyncio
async def test_role_and_status_validation_normalizes_valid_and_rejects_invalid(
    db: AsyncConnection,
) -> None:
    """Test 3: set_role/set_status validate & normalize casing, raising ValueError on invalid inputs."""
    # get_or_create coerces unknown role to "user"
    u = await user_repo.get_or_create(
        db, "role-check@example.com", role="superadmin"
    )
    assert u.role == "user"
    assert u.status == "active"

    # set_role accepts valid roles with mixed case/whitespace
    await user_repo.set_role(db, "  ROLE-CHECK@example.com ", "  ADMIN  ")
    after_admin = await user_repo.get_by_email(db, "role-check@example.com")
    assert after_admin is not None
    assert after_admin.role == "admin"

    # record_login ignores invalid role without overwriting existing admin role
    after_bad_login_role = await user_repo.record_login(
        db, "role-check@example.com", role="superadmin"
    )
    assert after_bad_login_role.role == "admin"

    await user_repo.set_role(db, "role-check@example.com", " User ")
    after_user = await user_repo.get_by_email(db, "role-check@example.com")
    assert after_user is not None
    assert after_user.role == "user"

    # set_status accepts valid statuses with mixed case/whitespace
    await user_repo.set_status(db, "  Role-Check@Example.COM ", "  SUSPENDED ")
    after_suspended = await user_repo.get_by_email(db, "role-check@example.com")
    assert after_suspended is not None
    assert after_suspended.status == "suspended"

    await user_repo.set_status(db, "role-check@example.com", " Active ")
    after_active = await user_repo.get_by_email(db, "role-check@example.com")
    assert after_active is not None
    assert after_active.status == "active"

    # Invalid roles and statuses raise ValueError and leave stored values untouched
    for bad_role in ("superadmin", "owner", "", "   "):
        with pytest.raises(ValueError):
            await user_repo.set_role(db, "role-check@example.com", bad_role)

    for bad_status in ("deleted", "banned", "", "   "):
        with pytest.raises(ValueError):
            await user_repo.set_status(db, "role-check@example.com", bad_status)

    unchanged = await user_repo.get_by_email(db, "role-check@example.com")
    assert unchanged is not None
    assert unchanged.role == "user"
    assert unchanged.status == "active"


@pytest.mark.asyncio
async def test_update_profile_fallback_creates_and_persists_fields_on_fresh_user(
    db: AsyncConnection,
) -> None:
    """Test 4: update_profile() on a brand-new user creates the row and persists all supplied fields."""
    assert await user_repo.get_by_email(db, "fresh@example.com") is None

    updated = await user_repo.update_profile(
        db,
        "  Fresh@Example.COM  ",
        username="Fresh Desk Lead",
        saved_sectors=["semiconductors", "hk_tech"],
        preferences={"theme": "dark", "digest": True},
    )
    assert updated.email == "fresh@example.com"
    assert updated.username == "Fresh Desk Lead"
    assert updated.saved_sectors == ["semiconductors", "hk_tech"]
    assert updated.preferences == {"theme": "dark", "digest": True}

    persisted = await user_repo.get_by_email(db, "fresh@example.com")
    assert persisted is not None
    assert persisted.id == updated.id
    assert persisted.username == "Fresh Desk Lead"
    assert persisted.saved_sectors == ["semiconductors", "hk_tech"]
    assert persisted.preferences == {"theme": "dark", "digest": True}

    # Partial update on existing row updates only supplied fields
    partial = await user_repo.update_profile(
        db,
        "FRESH@EXAMPLE.COM",
        saved_sectors=["semiconductors", "ai_infra"],
    )
    assert partial.id == updated.id
    assert partial.username == "Fresh Desk Lead"
    assert partial.saved_sectors == ["semiconductors", "ai_infra"]
    assert partial.preferences == {"theme": "dark", "digest": True}


@pytest.mark.asyncio
async def test_record_login_updates_last_login_and_safe_picture_without_overwriting_username(
    db: AsyncConnection,
) -> None:
    """Test 5: record_login() refreshes last_login_at and safe picture without overwriting user-set username."""
    initial = await user_repo.get_or_create(
        db,
        "desk-lead@example.com",
        username="Provider Initial Name",
        picture="https://lh3.googleusercontent.com/a/old-avatar.png",
    )
    assert initial.last_login_at is None

    # User customizes their display username via Profile
    renamed = await user_repo.update_profile(
        db, "desk-lead@example.com", username="Custom Desk Handle"
    )
    assert renamed.username == "Custom Desk Handle"

    new_avatar = "https://lh3.googleusercontent.com/a/new-avatar.png"
    signed_in = await user_repo.record_login(
        db,
        "  Desk-Lead@Example.COM ",
        username="Provider Overwrite Attempt",
        picture=new_avatar,
    )
    assert signed_in.id == initial.id
    assert signed_in.email == "desk-lead@example.com"
    assert signed_in.username == "Custom Desk Handle"
    assert signed_in.picture == new_avatar
    assert signed_in.last_login_at is not None

    reloaded = await user_repo.get_by_email(db, "desk-lead@example.com")
    assert reloaded is not None
    assert reloaded.username == "Custom Desk Handle"
    assert reloaded.picture == new_avatar
    assert reloaded.last_login_at == signed_in.last_login_at
