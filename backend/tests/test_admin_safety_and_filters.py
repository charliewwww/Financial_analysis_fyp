"""
Cycle 234 — Track 234A (EXACTLY 5 pytest tests -> 558 / 558):
Backend Admin Self-Lockout Safety & Filter Normalization:
  1. Operator cannot suspend their own account (`POST /api/v1/admin/users/dev@local/suspend`
     -> HTTP 400, account remains active and active sessions remain intact).
  2. Operator cannot demote their own role (`POST /api/v1/admin/users/dev@local/role`
     with `{"role": "user"}` -> HTTP 400, role stays `"admin"`).
  3. Operator cannot revoke their own allowlist invite (`DELETE /api/v1/admin/allowlist/dev@local`
     -> HTTP 400, invite and active sessions stay intact).
  4. `GET /api/v1/admin/access-requests?status=ALL` & `?status=%20pending%20` normalize
     cleanly and return the expected records.
  5. `POST /api/v1/admin/allowlist` normalizes mixed-case/padded email
     (`"  Trader@Example.COM  "`) and trims blank-only note to `None`, while suspending
     a different user still succeeds cleanly.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import httpx
import pytest
from sqlalchemy.ext.asyncio import AsyncConnection

from app.core.auth import hash_token, require_admin
from app.db.engine import get_db
from app.db.repositories import auth as auth_repo
from app.db.repositories import users as user_repo

ADMIN_EMAIL = "dev@local"


def _make_admin_client(
    db: AsyncConnection,
    *,
    admin_email: str = ADMIN_EMAIL,
) -> httpx.AsyncClient:
    from app.main import app

    async def _override_db():
        yield db

    async def _override_admin():
        return admin_email

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[require_admin] = _override_admin
    transport = httpx.ASGITransport(app=app)
    return httpx.AsyncClient(transport=transport, base_url="http://test")


def _future() -> datetime:
    return datetime.now(timezone.utc) + timedelta(days=1)


@pytest.mark.asyncio
async def test_operator_cannot_suspend_own_account(db: AsyncConnection) -> None:
    from app.main import app

    await user_repo.record_login(db, ADMIN_EMAIL, role="admin")
    token_hash = hash_token("admin-live-session-suspend")
    await auth_repo.create_session(
        db,
        token_hash=token_hash,
        user_email=ADMIN_EMAIL,
        expires_at=_future(),
    )

    try:
        async with _make_admin_client(db) as client:
            resp = await client.post("/api/v1/admin/users/dev@local/suspend")
            upper_resp = await client.post("/api/v1/admin/users/DEV@LOCAL/suspend")
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 400
    assert resp.json()["detail"] == "Cannot suspend your own operator account."
    assert upper_resp.status_code == 400
    assert upper_resp.json()["detail"] == "Cannot suspend your own operator account."

    profile = await user_repo.get_by_email(db, ADMIN_EMAIL)
    assert profile is not None
    assert profile.status == "active"
    assert await auth_repo.get_valid_session(db, token_hash) is not None


@pytest.mark.asyncio
async def test_operator_cannot_demote_own_role(db: AsyncConnection) -> None:
    from app.main import app

    await user_repo.record_login(db, ADMIN_EMAIL, role="admin")

    try:
        async with _make_admin_client(db) as client:
            demote_resp = await client.post(
                "/api/v1/admin/users/dev@local/role",
                json={"role": "user"},
            )
            keep_admin_resp = await client.post(
                "/api/v1/admin/users/dev@local/role",
                json={"role": "admin"},
            )
    finally:
        app.dependency_overrides.clear()

    assert demote_resp.status_code == 400
    assert demote_resp.json()["detail"] == "Cannot demote your own operator role."
    assert keep_admin_resp.status_code == 200
    assert keep_admin_resp.json()["role"] == "admin"

    profile = await user_repo.get_by_email(db, ADMIN_EMAIL)
    assert profile is not None
    assert profile.role == "admin"


@pytest.mark.asyncio
async def test_operator_cannot_revoke_own_allowlist_invite(
    db: AsyncConnection,
) -> None:
    from app.main import app

    await user_repo.record_login(db, ADMIN_EMAIL, role="admin")
    await auth_repo.add_to_allowlist(
        db, email=ADMIN_EMAIL, role="admin", invited_by="bootstrap"
    )
    token_hash = hash_token("admin-live-session-allowlist")
    await auth_repo.create_session(
        db,
        token_hash=token_hash,
        user_email=ADMIN_EMAIL,
        expires_at=_future(),
    )

    try:
        async with _make_admin_client(db) as client:
            resp = await client.delete("/api/v1/admin/allowlist/dev@local")
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 400
    assert resp.json()["detail"] == "Cannot revoke your own operator invite."
    assert await auth_repo.is_allowed(db, ADMIN_EMAIL) is True
    assert await auth_repo.get_valid_session(db, token_hash) is not None


@pytest.mark.asyncio
async def test_access_requests_status_filter_normalizes_all_blank_and_padded_status(
    db: AsyncConnection,
) -> None:
    from app.main import app

    await auth_repo.upsert_access_request(
        db, email="pending@example.com", name="Pending Trader"
    )
    await auth_repo.upsert_access_request(
        db, email="approved@example.com", name="Approved Trader"
    )
    await auth_repo.set_request_status(
        db, "approved@example.com", status="approved", decided_by=ADMIN_EMAIL
    )
    await auth_repo.upsert_access_request(
        db, email="denied@example.com", name="Denied Trader"
    )
    await auth_repo.set_request_status(
        db, "denied@example.com", status="denied", decided_by=ADMIN_EMAIL
    )

    try:
        async with _make_admin_client(db) as client:
            all_upper_resp = await client.get(
                "/api/v1/admin/access-requests?status=ALL"
            )
            blank_resp = await client.get("/api/v1/admin/access-requests?status=")
            pending_padded_resp = await client.get(
                "/api/v1/admin/access-requests?status=%20pending%20"
            )
            approved_mixed_resp = await client.get(
                "/api/v1/admin/access-requests?status=%20ApPrOvEd%20"
            )
    finally:
        app.dependency_overrides.clear()

    assert all_upper_resp.status_code == 200
    assert {r["email"] for r in all_upper_resp.json()} == {
        "pending@example.com",
        "approved@example.com",
        "denied@example.com",
    }

    assert blank_resp.status_code == 200
    assert len(blank_resp.json()) == 3

    assert pending_padded_resp.status_code == 200
    assert [r["email"] for r in pending_padded_resp.json()] == ["pending@example.com"]

    assert approved_mixed_resp.status_code == 200
    assert [r["email"] for r in approved_mixed_resp.json()] == ["approved@example.com"]


@pytest.mark.asyncio
async def test_allowlist_normalizes_email_and_note_and_suspending_other_user_succeeds(
    db: AsyncConnection,
) -> None:
    from app.main import app

    other_email = "trader@example.com"
    await user_repo.record_login(db, ADMIN_EMAIL, role="admin")
    await user_repo.record_login(db, other_email, role="user")
    other_token_hash = hash_token("other-user-live-session")
    await auth_repo.create_session(
        db,
        token_hash=other_token_hash,
        user_email=other_email,
        expires_at=_future(),
    )

    try:
        async with _make_admin_client(db) as client:
            add_resp = await client.post(
                "/api/v1/admin/allowlist",
                json={
                    "email": "  Trader@Example.COM  ",
                    "role": "user",
                    "note": "   \t  ",
                },
            )
            suspend_resp = await client.post(
                "/api/v1/admin/users/Trader@Example.COM/suspend"
            )
    finally:
        app.dependency_overrides.clear()

    assert add_resp.status_code == 201
    added = add_resp.json()
    assert added["email"] == other_email
    assert added["role"] == "user"
    assert added["note"] is None

    stored_allow = await auth_repo.get_allow_entry(db, other_email)
    assert stored_allow is not None
    assert stored_allow["email"] == other_email
    assert stored_allow["note"] is None

    assert suspend_resp.status_code == 200
    suspended = suspend_resp.json()
    assert suspended["email"] == other_email
    assert suspended["status"] == "suspended"
    assert await auth_repo.get_valid_session(db, other_token_hash) is None
