"""
Cycle 254 — Track 254B (EXACTLY 5 pytest tests -> 723 API):
Backend hardening for `backend/app/api/routes/auth.py` and
`backend/app/api/routes/users.py`:
  1. `auth_callback` rejects non-boolean truthy strings (`"false"`, `"true"`) for
     `email_verified` (`is True` strict boolean check) with `error=email_unverified`,
     and calls `ensure_google_registered()` on both `/login` and `/callback`.
  2. `auth_callback` blocks a pre-existing `suspended` account BEFORE calling
     `user_repo.record_login` (never mutating `last_login_at`/`picture` and
     setting no session cookie).
  3. `auth_logout` skips DB `auth_repo.delete_session` on oversized (>512-char)
     cookie tokens while still returning `{"ok": true}` with
     `Cache-Control: no-store` and clearing/setting cookies cleanly.
  4. `GET /api/v1/users/me` sets `Cache-Control: no-store`, promotes active
     bootstrap admins case-insensitively, and NEVER promotes a `suspended`
     bootstrap admin.
  5. `PATCH /api/v1/users/me` sets `Cache-Control: no-store`, trims `username`,
     and deduplicates/strips `saved_sectors` (both via HTTP and direct route call).
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
from fastapi import Response
from fastapi.responses import RedirectResponse
from sqlalchemy.ext.asyncio import AsyncConnection

from app.api.routes import auth as auth_routes
from app.api.routes import users as users_routes
from app.core.auth import (
    MAX_SESSION_TOKEN_LEN,
    SIGNED_OUT_COOKIE,
    get_current_user,
    hash_token,
)
from app.db.engine import get_db
from app.db.repositories import auth as auth_repo
from app.db.repositories import users as user_repo
from app.schemas.users import UserUpdateRequest


def _make_client(
    db: AsyncConnection,
    *,
    current_user: str | None = None,
) -> httpx.AsyncClient:
    from app.main import app

    async def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db
    if current_user is not None:

        async def _override_user() -> str:
            return current_user

        app.dependency_overrides[get_current_user] = _override_user

    transport = httpx.ASGITransport(app=app)
    return httpx.AsyncClient(
        transport=transport,
        base_url="http://test",
        follow_redirects=False,
    )


@pytest.mark.asyncio
async def test_auth_callback_strict_email_verified_rejects_string_values_and_ensures_registration(
    db: AsyncConnection,
) -> None:
    from app.main import app

    frontend_base = auth_routes.settings.frontend_base_url.rstrip("/")
    ensure_mock = MagicMock(return_value=True)
    record_login_spy = AsyncMock(wraps=user_repo.record_login)
    create_session_spy = AsyncMock(wraps=auth_repo.create_session)

    fake_google = SimpleNamespace(
        authorize_redirect=AsyncMock(
            return_value=RedirectResponse("https://accounts.google.com/o/oauth2/auth")
        ),
        authorize_access_token=AsyncMock(),
    )
    fake_oauth = SimpleNamespace(google=fake_google)

    try:
        async with _make_client(db) as client:
            with (
                patch.object(auth_routes, "google_configured", return_value=True),
                patch.object(auth_routes, "ensure_google_registered", ensure_mock),
                patch.object(auth_routes, "oauth", fake_oauth),
                patch.object(auth_routes.user_repo, "record_login", record_login_spy),
                patch.object(
                    auth_routes.auth_repo, "create_session", create_session_spy
                ),
            ):
                login_resp = await client.get("/api/v1/auth/login")
                assert login_resp.status_code == 307
                assert login_resp.headers.get("cache-control") == "no-store"
                assert ensure_mock.call_count == 1

                for non_bool_verified in ("false", "true", 1, None, False):
                    fake_google.authorize_access_token.return_value = {
                        "userinfo": {
                            "email": "spoof@example.com",
                            "email_verified": non_bool_verified,
                            "name": "Spoof User",
                        }
                    }
                    cb_resp = await client.get("/api/v1/auth/callback")
                    assert cb_resp.status_code == 307
                    assert (
                        cb_resp.headers.get("location")
                        == f"{frontend_base}/login?error=email_unverified"
                    )
                    assert cb_resp.headers.get("cache-control") == "no-store"
                    assert cb_resp.headers.get_list("set-cookie") == []
    finally:
        app.dependency_overrides.clear()

    assert ensure_mock.call_count == 6
    record_login_spy.assert_not_called()
    create_session_spy.assert_not_called()
    assert await user_repo.get_by_email(db, "spoof@example.com") is None


@pytest.mark.asyncio
async def test_auth_callback_blocks_suspended_user_before_record_login(
    db: AsyncConnection,
) -> None:
    from app.main import app

    email = "suspended.trader@example.com"
    original_picture = "https://cdn.example.com/original-avatar.png"
    await user_repo.get_or_create(
        db,
        email,
        role="user",
        username="Suspended Trader",
        picture=original_picture,
    )
    await user_repo.set_status(db, email, "suspended")
    before = await user_repo.get_by_email(db, email)
    assert before is not None
    assert before.status == "suspended"
    assert before.last_login_at is None

    frontend_base = auth_routes.settings.frontend_base_url.rstrip("/")
    record_login_spy = AsyncMock(wraps=user_repo.record_login)
    create_session_spy = AsyncMock(wraps=auth_repo.create_session)
    ensure_mock = MagicMock(return_value=True)
    fake_google = SimpleNamespace(
        authorize_access_token=AsyncMock(
            return_value={
                "userinfo": {
                    "email": "  SUSPENDED.TRADER@Example.com ",
                    "email_verified": True,
                    "name": "Attacker Overwrite",
                    "picture": "https://cdn.example.com/new-avatar.png",
                }
            }
        )
    )
    fake_oauth = SimpleNamespace(google=fake_google)

    try:
        async with _make_client(db) as client:
            with (
                patch.object(auth_routes, "google_configured", return_value=True),
                patch.object(auth_routes, "ensure_google_registered", ensure_mock),
                patch.object(auth_routes, "oauth", fake_oauth),
                patch.object(auth_routes.user_repo, "record_login", record_login_spy),
                patch.object(
                    auth_routes.auth_repo, "create_session", create_session_spy
                ),
            ):
                resp = await client.get("/api/v1/auth/callback")
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 307
    assert resp.headers.get("location") == f"{frontend_base}/login?error=suspended"
    assert resp.headers.get("cache-control") == "no-store"
    assert resp.headers.get_list("set-cookie") == []

    ensure_mock.assert_called_once()
    record_login_spy.assert_not_called()
    create_session_spy.assert_not_called()

    after = await user_repo.get_by_email(db, email)
    assert after is not None
    assert after.status == "suspended"
    assert after.last_login_at is None
    assert after.picture == original_picture


@pytest.mark.asyncio
async def test_auth_logout_skips_delete_session_on_oversized_cookie_tokens(
    db: AsyncConnection,
) -> None:
    from app.main import app

    await user_repo.get_or_create(db, "logout.guard@example.com")
    valid_token = "valid-session-token-254b"
    valid_hash = hash_token(valid_token)
    await auth_repo.create_session(
        db,
        token_hash=valid_hash,
        user_email="logout.guard@example.com",
        expires_at=datetime.now(timezone.utc) + timedelta(days=1),
    )

    oversized_token = "x" * (MAX_SESSION_TOKEN_LEN + 1)
    delete_spy = AsyncMock(wraps=auth_repo.delete_session)
    hash_spy = MagicMock(wraps=hash_token)

    try:
        async with _make_client(db) as client:
            with (
                patch.object(auth_routes.auth_repo, "delete_session", delete_spy),
                patch.object(auth_routes, "hash_token", hash_spy),
            ):
                client.cookies.set(
                    auth_routes.settings.session_cookie_name, oversized_token
                )
                oversized_resp = await client.post("/api/v1/auth/logout")

                assert oversized_resp.status_code == 200
                assert oversized_resp.json() == {"ok": True}
                assert oversized_resp.headers.get("cache-control") == "no-store"
                set_cookies = oversized_resp.headers.get_list("set-cookie")
                assert any(
                    hdr.startswith(f"{auth_routes.settings.session_cookie_name}=")
                    for hdr in set_cookies
                )
                assert any(
                    hdr.startswith(f"{SIGNED_OUT_COOKIE}=1")
                    for hdr in set_cookies
                )
                delete_spy.assert_not_called()
                hash_spy.assert_not_called()
                assert await auth_repo.get_valid_session(db, valid_hash) is not None

                # Valid <=512-char token is still revoked cleanly
                client.cookies.set(
                    auth_routes.settings.session_cookie_name, valid_token
                )
                valid_resp = await client.post("/api/v1/auth/logout")
                assert valid_resp.status_code == 200
                assert valid_resp.json() == {"ok": True}
                assert valid_resp.headers.get("cache-control") == "no-store"
    finally:
        app.dependency_overrides.clear()

    delete_spy.assert_awaited_once_with(db, valid_hash)
    assert await auth_repo.get_valid_session(db, valid_hash) is None


@pytest.mark.asyncio
async def test_users_me_get_sets_no_store_promotes_active_bootstrap_admin_and_blocks_suspended_promotion(
    db: AsyncConnection,
) -> None:
    from app.main import app

    active_email = "founder@example.com"
    suspended_email = "revoked.founder@example.com"
    await user_repo.get_or_create(db, suspended_email, role="user")
    await user_repo.set_status(db, suspended_email, "suspended")

    try:
        with patch.object(
            users_routes.settings,
            "auth_bootstrap_admin_emails",
            f"{active_email}, {suspended_email}",
        ):
            # Mixed-case / padded active bootstrap admin is promoted to admin
            async with _make_client(
                db, current_user="  Founder@Example.COM  "
            ) as active_client:
                active_resp = await active_client.get("/api/v1/users/me")

            assert active_resp.status_code == 200
            assert active_resp.headers.get("cache-control") == "no-store"
            active_body = active_resp.json()
            assert active_body["email"] == active_email
            assert active_body["status"] == "active"
            assert active_body["role"] == "admin"

            # Suspended bootstrap admin MUST NOT be promoted to admin
            async with _make_client(
                db, current_user="  Revoked.Founder@Example.COM "
            ) as suspended_client:
                suspended_resp = await suspended_client.get("/api/v1/users/me")

            assert suspended_resp.status_code == 200
            assert suspended_resp.headers.get("cache-control") == "no-store"
            suspended_body = suspended_resp.json()
            assert suspended_body["email"] == suspended_email
            assert suspended_body["status"] == "suspended"
            assert suspended_body["role"] == "user"
    finally:
        app.dependency_overrides.clear()

    stored_suspended = await user_repo.get_by_email(db, suspended_email)
    assert stored_suspended is not None
    assert stored_suspended.status == "suspended"
    assert stored_suspended.role == "user"


@pytest.mark.asyncio
async def test_users_me_patch_sets_no_store_trims_username_and_deduplicates_saved_sectors(
    db: AsyncConnection,
) -> None:
    from app.main import app

    email = "analyst.254b@example.com"

    try:
        async with _make_client(
            db, current_user="  Analyst.254B@Example.COM  "
        ) as client:
            patch_resp = await client.patch(
                "/api/v1/users/me",
                json={
                    "username": "   Grace Desk   ",
                    "saved_sectors": [
                        " ai_semiconductors ",
                        "hk_tech",
                        "ai_semiconductors",
                        "   ",
                        "",
                        "hk_tech ",
                    ],
                },
            )
            assert patch_resp.status_code == 200
            assert patch_resp.headers.get("cache-control") == "no-store"
            body = patch_resp.json()
            assert body["email"] == email
            assert body["username"] == "Grace Desk"
            assert body["saved_sectors"] == ["ai_semiconductors", "hk_tech"]

            # Blank username after strip becomes None and does not overwrite existing username
            blank_resp = await client.patch(
                "/api/v1/users/me",
                json={"username": "    "},
            )
            assert blank_resp.status_code == 200
            assert blank_resp.headers.get("cache-control") == "no-store"
            assert blank_resp.json()["username"] == "Grace Desk"
    finally:
        app.dependency_overrides.clear()

    # Defense-in-depth: direct update_me call with unvalidated model_construct body
    direct_response = Response()
    unvalidated_body = UserUpdateRequest.model_construct(
        username="  Direct Desk  ",
        saved_sectors=["  biotech ", "biotech", "", "  ", "energy "],
        preferences=None,
    )
    direct_profile = await users_routes.update_me(
        body=unvalidated_body,
        db=db,
        user="  Analyst.254B@Example.COM ",
        response=direct_response,
    )
    assert direct_response.headers.get("Cache-Control") == "no-store"
    assert direct_profile.username == "Direct Desk"
    assert direct_profile.saved_sectors == ["biotech", "energy"]
