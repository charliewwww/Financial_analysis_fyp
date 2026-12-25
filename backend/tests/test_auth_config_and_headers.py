"""
Cycle 235 — Track 235A (EXACTLY 5 pytest tests -> 563 / 563):
Backend Auth Config Transparency & Cache-Control: no-store Security Headers:
  1. `GET /api/v1/auth/config` returns `google_configured`, `dev_login_available`,
     `auth_bypass_active` (bool), `session_ttl_days` (positive int), and
     `Cache-Control: no-store` with zero secrets exposed.
  2. `POST /api/v1/auth/signup` trims/lowercases `"  Trader@Example.COM  "` into
     `email == "trader@example.com"`, returns `status == "open"`, `ok is True`,
     `google_configured` bool, and `Cache-Control: no-store`.
  3. `POST /api/v1/auth/logout` returns `{"ok": True}` with `Cache-Control: no-store`
     and sets `SIGNED_OUT_COOKIE` cleanly even without an active session cookie
     (and revokes any active DB session when present).
  4. `GET /api/v1/auth/dev-login` returns a redirect with `Cache-Control: no-store`
     both when dev login is enabled and when disabled/bypassed.
  5. `GET /api/v1/auth/login` (and `/callback`) when Google OIDC is unconfigured
     redirects cleanly to `/login?error=not_configured` with `Cache-Control: no-store`.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import httpx
import pytest
from sqlalchemy.ext.asyncio import AsyncConnection

from app.api.routes import auth as auth_routes
from app.core.auth import SIGNED_OUT_COOKIE, hash_token
from app.db.engine import get_db
from app.db.repositories import auth as auth_repo
from app.db.repositories import users as user_repo


def _make_client(db: AsyncConnection) -> httpx.AsyncClient:
    from app.main import app

    async def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db
    transport = httpx.ASGITransport(app=app)
    return httpx.AsyncClient(
        transport=transport,
        base_url="http://test",
        follow_redirects=False,
    )


@pytest.mark.asyncio
async def test_auth_config_returns_public_metadata_and_no_store_header(
    db: AsyncConnection,
) -> None:
    from app.main import app

    try:
        async with _make_client(db) as client:
            with (
                patch.object(auth_routes.settings, "app_env", "development"),
                patch.object(auth_routes.settings, "auth_bypass_email", ""),
                patch.object(auth_routes.settings, "session_ttl_days", 30),
                patch.object(auth_routes, "google_configured", return_value=False),
            ):
                resp = await client.get("/api/v1/auth/config")

            with (
                patch.object(auth_routes.settings, "app_env", "development"),
                patch.object(
                    auth_routes.settings, "auth_bypass_email", "ops@example.com"
                ),
                patch.object(auth_routes.settings, "session_ttl_days", 14),
                patch.object(auth_routes, "google_configured", return_value=True),
            ):
                bypass_resp = await client.get("/api/v1/auth/config")
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 200
    assert resp.headers.get("cache-control") == "no-store"
    payload = resp.json()
    assert payload == {
        "google_configured": False,
        "dev_login_available": True,
        "auth_bypass_active": False,
        "session_ttl_days": 30,
    }
    assert isinstance(payload["google_configured"], bool)
    assert isinstance(payload["dev_login_available"], bool)
    assert isinstance(payload["auth_bypass_active"], bool)
    assert isinstance(payload["session_ttl_days"], int)
    assert payload["session_ttl_days"] > 0

    assert bypass_resp.status_code == 200
    assert bypass_resp.headers.get("cache-control") == "no-store"
    bypass_payload = bypass_resp.json()
    assert bypass_payload == {
        "google_configured": True,
        "dev_login_available": False,
        "auth_bypass_active": True,
        "session_ttl_days": 14,
    }
    assert "session_secret_key" not in bypass_payload
    assert "google_client_secret" not in bypass_payload
    assert "auth_bypass_email" not in bypass_payload


@pytest.mark.asyncio
async def test_auth_signup_normalizes_email_and_returns_open_status(
    db: AsyncConnection,
) -> None:
    from app.main import app

    try:
        async with _make_client(db) as client:
            with patch.object(auth_routes, "google_configured", return_value=True):
                resp = await client.post(
                    "/api/v1/auth/signup",
                    json={"email": "  Trader@Example.COM  ", "name": "Trader"},
                )
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 200
    assert resp.headers.get("cache-control") == "no-store"
    body = resp.json()
    assert body["ok"] is True
    assert body["status"] == "open"
    assert body["email"] == "trader@example.com"
    assert isinstance(body["google_configured"], bool)
    assert body["google_configured"] is True
    assert "trader@example.com" in body["message"]


@pytest.mark.asyncio
async def test_auth_logout_returns_no_store_and_sets_signed_out_cookie(
    db: AsyncConnection,
) -> None:
    from app.main import app

    await user_repo.get_or_create(db, "logout-user@example.com")
    raw_token = "logout-active-session-token"
    token_hash = hash_token(raw_token)
    await auth_repo.create_session(
        db,
        token_hash=token_hash,
        user_email="logout-user@example.com",
        expires_at=datetime.now(timezone.utc) + timedelta(days=1),
    )

    try:
        async with _make_client(db) as client:
            no_cookie_resp = await client.post("/api/v1/auth/logout")
            client.cookies.set(
                auth_routes.settings.session_cookie_name, raw_token
            )
            active_resp = await client.post("/api/v1/auth/logout")
    finally:
        app.dependency_overrides.clear()

    assert no_cookie_resp.status_code == 200
    assert no_cookie_resp.json() == {"ok": True}
    assert no_cookie_resp.headers.get("cache-control") == "no-store"
    no_cookie_set_headers = no_cookie_resp.headers.get_list("set-cookie")
    assert any(
        header.startswith(f"{SIGNED_OUT_COOKIE}=1")
        for header in no_cookie_set_headers
    )
    assert any(
        header.startswith(f"{auth_routes.settings.session_cookie_name}=")
        for header in no_cookie_set_headers
    )

    assert active_resp.status_code == 200
    assert active_resp.json() == {"ok": True}
    assert active_resp.headers.get("cache-control") == "no-store"
    assert await auth_repo.get_valid_session(db, token_hash) is None


@pytest.mark.asyncio
async def test_auth_dev_login_redirects_with_no_store_enabled_and_disabled(
    db: AsyncConnection,
) -> None:
    from app.main import app

    frontend_base = auth_routes.settings.frontend_base_url.rstrip("/")

    try:
        async with _make_client(db) as client:
            with (
                patch.object(auth_routes.settings, "app_env", "development"),
                patch.object(auth_routes.settings, "auth_bypass_email", ""),
            ):
                enabled_resp = await client.get("/api/v1/auth/dev-login")

            with (
                patch.object(auth_routes.settings, "app_env", "production"),
                patch.object(auth_routes.settings, "auth_bypass_email", ""),
            ):
                prod_disabled_resp = await client.get("/api/v1/auth/dev-login")

            with (
                patch.object(auth_routes.settings, "app_env", "development"),
                patch.object(
                    auth_routes.settings, "auth_bypass_email", "dev@local"
                ),
            ):
                bypass_disabled_resp = await client.get("/api/v1/auth/dev-login")
    finally:
        app.dependency_overrides.clear()

    assert enabled_resp.status_code == 307
    assert enabled_resp.headers.get("location") == f"{frontend_base}/"
    assert enabled_resp.headers.get("cache-control") == "no-store"
    assert any(
        header.startswith(f"{SIGNED_OUT_COOKIE}=")
        for header in enabled_resp.headers.get_list("set-cookie")
    )

    for disabled_resp in (prod_disabled_resp, bypass_disabled_resp):
        assert disabled_resp.status_code == 307
        assert (
            disabled_resp.headers.get("location")
            == f"{frontend_base}/login?error=not_configured"
        )
        assert disabled_resp.headers.get("cache-control") == "no-store"


@pytest.mark.asyncio
async def test_auth_login_unconfigured_redirects_with_no_store_header(
    db: AsyncConnection,
) -> None:
    from app.main import app

    frontend_base = auth_routes.settings.frontend_base_url.rstrip("/")

    try:
        async with _make_client(db) as client:
            with patch.object(auth_routes, "google_configured", return_value=False):
                login_resp = await client.get("/api/v1/auth/login")
                callback_resp = await client.get("/api/v1/auth/callback")
    finally:
        app.dependency_overrides.clear()

    assert login_resp.status_code == 307
    assert (
        login_resp.headers.get("location")
        == f"{frontend_base}/login?error=not_configured"
    )
    assert login_resp.headers.get("cache-control") == "no-store"

    assert callback_resp.status_code == 307
    assert (
        callback_resp.headers.get("location")
        == f"{frontend_base}/login?error=not_configured"
    )
    assert callback_resp.headers.get("cache-control") == "no-store"
