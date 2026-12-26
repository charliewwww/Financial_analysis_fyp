"""
Cycle 251 — Track 251B (EXACTLY 5 pytest tests):
Backend Auth Repository Hardening (`backend/app/db/repositories/auth.py`):
  1. Session hardening: rejects blank `token_hash`/`user_email`, normalizes
     naive `expires_at` to UTC, truncates >512-char `user_agent`, and
     `delete_user_sessions` revokes legacy mixed-case/padded `"  Dev@Local "` rows.
  2. Allowlist hardening: validates/normalizes `role` (`" ADMIN "` -> `"admin"`,
     rejects `"superadmin"` with `ValueError`), upgrades legacy mixed-case rows
     in place, and `remove_from_allowlist` revokes legacy mixed-case invites.
  3. Waitlist hardening: `upsert_access_request` / `set_request_status` rejects
     blank email & invalid status (`"hacked"` -> `ValueError`), normalizes
     `" APPROVED "` + `decided_by`, and updates legacy mixed-case rows.
  4. `list_access_requests` status filter normalization/unknown-status safety +
     `purge_expired_sessions` count accuracy preserving active sessions.
  5. Defensive blank-input no-op safety across `get_valid_session("")`,
     `is_allowed("   ")`, `remove_from_allowlist("")`, `delete_user_sessions("")`
     without crashing or altering valid rows.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import insert, select
from sqlalchemy.ext.asyncio import AsyncConnection

from app.core.auth import hash_token
from app.db.repositories import auth as auth_repo
from app.db.tables import access_requests, auth_allowlist, user_sessions


def _utc_future(hours: int = 24) -> datetime:
    return datetime.now(timezone.utc) + timedelta(hours=hours)


def _utc_past(minutes: int = 10) -> datetime:
    return datetime.now(timezone.utc) - timedelta(minutes=minutes)


@pytest.mark.asyncio
async def test_session_hardening_validation_utc_user_agent_and_legacy_revoke(
    db: AsyncConnection,
) -> None:
    # 1. Reject blank token_hash and blank user_email
    for bad_hash in ("", "   \t  "):
        with pytest.raises(ValueError, match="token_hash"):
            await auth_repo.create_session(
                db,
                token_hash=bad_hash,
                user_email="alice@example.com",
                expires_at=_utc_future(),
            )

    for bad_email in ("", "   \n  "):
        with pytest.raises(ValueError, match="user_email"):
            await auth_repo.create_session(
                db,
                token_hash=hash_token("tok-blank-email"),
                user_email=bad_email,
                expires_at=_utc_future(),
            )

    # 2. Naive expires_at normalized to UTC + >512-char user_agent truncated + blank UA -> None
    naive_future = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(hours=12)
    long_ua = "  " + ("M" * 640) + "  "
    tok_long = hash_token("tok-long-ua")
    await auth_repo.create_session(
        db,
        token_hash=f"  {tok_long}  ",
        user_email="  Alice@Example.COM  ",
        expires_at=naive_future,
        user_agent=long_ua,
    )
    session_long = await auth_repo.get_valid_session(db, tok_long)
    assert session_long is not None
    assert session_long["user_email"] == "alice@example.com"
    assert session_long["user_agent"] == "M" * auth_repo._MAX_USER_AGENT_LEN
    assert len(session_long["user_agent"]) == 512
    parsed_exp = auth_repo._parse_dt(session_long["expires_at"])
    assert parsed_exp is not None and parsed_exp.tzinfo == timezone.utc

    tok_blank_ua = hash_token("tok-blank-ua")
    await auth_repo.create_session(
        db,
        token_hash=tok_blank_ua,
        user_email="bob@example.com",
        expires_at=_utc_future(),
        user_agent="   \t  ",
    )
    session_blank_ua = await auth_repo.get_valid_session(db, tok_blank_ua)
    assert session_blank_ua is not None
    assert session_blank_ua["user_agent"] is None

    # 3. delete_user_sessions revokes legacy mixed-case/padded "  Dev@Local " rows
    legacy_hash = hash_token("tok-legacy-dev")
    now = datetime.now(timezone.utc)
    await db.execute(
        insert(user_sessions).values(
            token_hash=legacy_hash,
            user_email="  Dev@Local ",
            created_at=now,
            expires_at=_utc_future(),
            last_seen_at=now,
            user_agent="LegacyBrowser/1.0",
        )
    )
    assert await auth_repo.get_valid_session(db, legacy_hash) is not None

    await auth_repo.delete_user_sessions(db, "dev@local")
    assert await auth_repo.get_valid_session(db, legacy_hash) is None
    # Unrelated user sessions remain intact
    assert await auth_repo.get_valid_session(db, tok_long) is not None
    assert await auth_repo.get_valid_session(db, tok_blank_ua) is not None


@pytest.mark.asyncio
async def test_allowlist_hardening_role_validation_legacy_upgrade_and_revoke(
    db: AsyncConnection,
) -> None:
    # 1. Reject blank email and invalid role
    with pytest.raises(ValueError, match="email"):
        await auth_repo.add_to_allowlist(db, email="   ", role="user")

    for bad_role in ("superadmin", "owner", "", "   "):
        with pytest.raises(ValueError, match="Invalid allowlist role"):
            await auth_repo.add_to_allowlist(
                db, email="badrole@example.com", role=bad_role
            )

    # 2. Normalize role (" ADMIN " -> "admin"), invited_by, and blank note
    await auth_repo.add_to_allowlist(
        db,
        email="  Lead.Ops@Desk.IO  ",
        role=" ADMIN ",
        note="   ",
        invited_by="  Founder@Desk.IO ",
    )
    lead_entry = await auth_repo.get_allow_entry(db, "lead.ops@desk.io")
    assert lead_entry is not None
    assert lead_entry["email"] == "lead.ops@desk.io"
    assert lead_entry["role"] == "admin"
    assert lead_entry["note"] is None
    assert lead_entry["invited_by"] == "founder@desk.io"

    # 3. Upgrade legacy mixed-case/padded allowlist row in place
    await db.execute(
        insert(auth_allowlist).values(
            email="  Legacy.User@Desk.IO ",
            role="user",
            note="old",
            invited_by="OLD@DESK.IO",
            created_at=datetime.now(timezone.utc),
        )
    )
    assert await auth_repo.is_allowed(db, "legacy.user@desk.io") is True
    await auth_repo.add_to_allowlist(
        db,
        email="LEGACY.USER@DESK.IO",
        role=" ADMIN ",
        note="  Promoted to operator  ",
        invited_by="  Lead.Ops@Desk.IO ",
    )
    upgraded_rows = (
        await db.execute(select(auth_allowlist))
    ).mappings().all()
    matching = [
        dict(r)
        for r in upgraded_rows
        if r["email"].strip().lower() == "legacy.user@desk.io"
    ]
    assert len(matching) == 1
    assert matching[0]["email"] == "legacy.user@desk.io"
    assert matching[0]["role"] == "admin"
    assert matching[0]["note"] == "Promoted to operator"
    assert matching[0]["invited_by"] == "lead.ops@desk.io"

    # 4. remove_from_allowlist revokes legacy mixed-case/padded invite
    await db.execute(
        insert(auth_allowlist).values(
            email="  Revoke.Legacy@Desk.IO ",
            role="user",
            note=None,
            invited_by=None,
            created_at=datetime.now(timezone.utc),
        )
    )
    assert await auth_repo.is_allowed(db, "revoke.legacy@desk.io") is True
    await auth_repo.remove_from_allowlist(db, "REVOKE.LEGACY@DESK.IO")
    assert await auth_repo.is_allowed(db, "revoke.legacy@desk.io") is False


@pytest.mark.asyncio
async def test_waitlist_hardening_validation_normalization_and_legacy_rows(
    db: AsyncConnection,
) -> None:
    # 1. Reject blank email and invalid statuses
    with pytest.raises(ValueError, match="email"):
        await auth_repo.upsert_access_request(db, email="   ", name="Blank")

    with pytest.raises(ValueError, match="email"):
        await auth_repo.set_request_status(db, "  ", status="approved")

    for bad_status in ("hacked", "all", "", "   "):
        with pytest.raises(ValueError, match="Invalid access request status"):
            await auth_repo.set_request_status(
                db, "user@example.com", status=bad_status
            )

    # 2. Legacy mixed-case/padded waitlist row upgraded cleanly on upsert
    await db.execute(
        insert(access_requests).values(
            email="  Wait.Legacy@Fund.HK ",
            name="  Old Name  ",
            status="denied",
            requested_at=datetime.now(timezone.utc),
        )
    )
    await auth_repo.upsert_access_request(
        db,
        email="wait.legacy@fund.hk",
        name="  Alice Chan  ",
    )
    all_rows = await auth_repo.list_access_requests(db)
    upgraded = [r for r in all_rows if r["email"] == "wait.legacy@fund.hk"]
    assert len(upgraded) == 1
    assert upgraded[0]["name"] == "Alice Chan"
    assert upgraded[0]["status"] == "pending"

    # 3. set_request_status normalizes " APPROVED " & decided_by and upgrades legacy row
    await db.execute(
        insert(access_requests).values(
            email="  Decide.Legacy@Capital.US ",
            name="Bob Lee",
            status="pending",
            requested_at=datetime.now(timezone.utc),
        )
    )
    await auth_repo.set_request_status(
        db,
        "DECIDE.LEGACY@CAPITAL.US",
        status=" APPROVED ",
        decided_by="  Admin.Ops@Desk.IO ",
    )
    approved = await auth_repo.list_access_requests(db, status="approved")
    assert len(approved) == 1
    assert approved[0]["email"] == "decide.legacy@capital.us"
    assert approved[0]["status"] == "approved"
    assert approved[0]["decided_by"] == "admin.ops@desk.io"
    assert approved[0]["decided_at"] is not None


@pytest.mark.asyncio
async def test_list_access_requests_status_filter_and_purge_expired_sessions(
    db: AsyncConnection,
) -> None:
    # Seed normal + legacy padded status rows
    now = datetime.now(timezone.utc)
    await auth_repo.upsert_access_request(db, email="p1@example.com", name="P1")
    await db.execute(
        insert(access_requests).values(
            email="p2@example.com",
            name="P2 Legacy",
            status="  PENDING ",
            requested_at=now - timedelta(minutes=1),
        )
    )
    await auth_repo.upsert_access_request(db, email="a1@example.com", name="A1")
    await auth_repo.set_request_status(db, "a1@example.com", status="approved")
    await auth_repo.upsert_access_request(db, email="d1@example.com", name="D1")
    await auth_repo.set_request_status(db, "d1@example.com", status="denied")

    assert len(await auth_repo.list_access_requests(db)) == 4
    pending = await auth_repo.list_access_requests(db, status="  PeNdInG  ")
    assert {r["email"] for r in pending} == {"p1@example.com", "p2@example.com"}
    assert [r["email"] for r in await auth_repo.list_access_requests(db, status="APPROVED")] == [
        "a1@example.com"
    ]
    assert [r["email"] for r in await auth_repo.list_access_requests(db, status=" denied ")] == [
        "d1@example.com"
    ]
    # Unknown / blank statuses safely return []
    for unknown in ("unknown", "all", "", "   "):
        assert await auth_repo.list_access_requests(db, status=unknown) == []

    # purge_expired_sessions removes exact expired count while preserving active sessions
    exp_1 = hash_token("expired-1")
    exp_2 = hash_token("expired-2")
    active = hash_token("active-1")
    await auth_repo.create_session(
        db, token_hash=exp_1, user_email="u1@example.com", expires_at=_utc_past(15)
    )
    await auth_repo.create_session(
        db, token_hash=exp_2, user_email="u2@example.com", expires_at=_utc_past(2)
    )
    await auth_repo.create_session(
        db, token_hash=active, user_email="u3@example.com", expires_at=_utc_future(12)
    )

    removed = await auth_repo.purge_expired_sessions(db)
    assert removed == 2
    assert await auth_repo.purge_expired_sessions(db) == 0
    assert await auth_repo.get_valid_session(db, active) is not None
    remaining_hashes = [
        r["token_hash"]
        for r in (await db.execute(select(user_sessions.c.token_hash))).mappings().all()
    ]
    assert remaining_hashes == [active]


@pytest.mark.asyncio
async def test_defensive_blank_input_noop_safety(db: AsyncConnection) -> None:
    valid_hash = hash_token("valid-session-tok")
    await auth_repo.create_session(
        db,
        token_hash=valid_hash,
        user_email="valid@example.com",
        expires_at=_utc_future(),
    )
    await auth_repo.add_to_allowlist(
        db, email="valid@example.com", role="user", note="Keep me"
    )
    await auth_repo.upsert_access_request(
        db, email="waiter@example.com", name="Keep Waiter"
    )

    # Blank inputs must safely no-op without raising or mutating valid rows
    assert await auth_repo.get_valid_session(db, "") is None
    assert await auth_repo.get_valid_session(db, "   \t  ") is None
    await auth_repo.touch_session(db, "")
    await auth_repo.touch_session(db, "   ")
    await auth_repo.delete_session(db, "")
    await auth_repo.delete_session(db, "   ")
    await auth_repo.delete_user_sessions(db, "")
    await auth_repo.delete_user_sessions(db, "   ")
    assert await auth_repo.get_allow_entry(db, "") is None
    assert await auth_repo.get_allow_entry(db, "   ") is None
    assert await auth_repo.is_allowed(db, "") is False
    assert await auth_repo.is_allowed(db, "   ") is False
    await auth_repo.remove_from_allowlist(db, "")
    await auth_repo.remove_from_allowlist(db, "   ")

    # Verify all valid rows remain completely intact
    session = await auth_repo.get_valid_session(db, valid_hash)
    assert session is not None and session["user_email"] == "valid@example.com"
    assert await auth_repo.is_allowed(db, "valid@example.com") is True
    assert len(await auth_repo.list_access_requests(db, status="pending")) == 1
