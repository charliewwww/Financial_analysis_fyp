"""
Cycle 247 — Track 247A (EXACTLY 5 pytest tests):
Backend Auth Security Hardening (`backend/app/core/auth.py`):
  1. `is_admin()` returns `False` for a stored user with `role="admin"` and
     `status="suspended"`, while returning `True` for `role="admin"` and
     `status="active"`.
  2. `require_admin()` rejects a suspended DB admin with HTTP 403 (and invalid
     sessions fail with HTTP 401), never granting operator access.
  3. `_sanitize_session_token()` rejects empty, whitespace-only, `> 512`-char
     oversized tokens, and tokens containing `\\r`, `\\n`, `\\x00`, DEL, or
     embedded spaces, while preserving valid opaque tokens.
  4. `get_current_user()` ignores oversized/control-char session cookies
     without querying `auth_repo.get_valid_session` or calling `hash_token`,
     returning HTTP 401 in production mode.
  5. `hash_token()` deterministically produces a 64-char lowercase SHA-256 hex
     digest distinct from the raw token input.
"""

from __future__ import annotations

import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncConnection
from starlette.requests import Request

from app.core import auth as auth_core
from app.core.auth import (
    MAX_SESSION_TOKEN_LEN,
    _email_from_session,
    _sanitize_session_token,
    get_current_user,
    hash_token,
    is_admin,
    require_admin,
)
from app.db.repositories import auth as auth_repo
from app.db.repositories import users as user_repo


def _request_with_cookie(name: str, token: str) -> Request:
    header = f"{name}={token}".encode("latin-1")
    return Request(
        {
            "type": "http",
            "path": "/api/v1/users/me",
            "query_string": b"",
            "headers": [(b"cookie", header)],
        }
    )


@pytest.mark.asyncio
async def test_is_admin_rejects_suspended_db_admin_and_allows_active_admin(
    db: AsyncConnection,
) -> None:
    await user_repo.record_login(db, "active-ops@example.com", role="admin")
    await user_repo.record_login(db, "suspended-ops@example.com", role="admin")
    await user_repo.set_status(db, "suspended-ops@example.com", "suspended")
    await user_repo.get_or_create(db, "regular-user@example.com")

    with patch.object(auth_core.settings, "auth_bootstrap_admin_emails", ""):
        assert await is_admin(db, "active-ops@example.com") is True
        assert await is_admin(db, "suspended-ops@example.com") is False
        assert await is_admin(db, "regular-user@example.com") is False


@pytest.mark.asyncio
async def test_require_admin_rejects_suspended_db_admin_with_403(
    db: AsyncConnection,
) -> None:
    email = "revoked-admin@example.com"
    await user_repo.record_login(db, email, role="admin")
    await user_repo.set_status(db, email, "suspended")

    raw_token = secrets.token_urlsafe(32)
    await auth_repo.create_session(
        db,
        token_hash=hash_token(raw_token),
        user_email=email,
        expires_at=datetime.now(timezone.utc) + timedelta(days=1),
    )

    with (
        patch.object(auth_core.settings, "auth_bootstrap_admin_emails", ""),
        patch.object(auth_core.settings, "auth_bypass_email", ""),
        patch.object(auth_core.settings, "app_env", "production"),
    ):
        with pytest.raises(HTTPException) as admin_exc:
            await require_admin(db=db, user=email)
        assert admin_exc.value.status_code == 403

        req = _request_with_cookie(auth_core.settings.session_cookie_name, raw_token)
        with pytest.raises(HTTPException) as auth_exc:
            await get_current_user(req, db)
        assert auth_exc.value.status_code == 401


def test_sanitize_session_token_rejects_invalid_and_preserves_valid_tokens() -> None:
    assert MAX_SESSION_TOKEN_LEN == 512

    invalid_inputs: list[str | None] = [
        None,
        "",
        "   ",
        "\t\r\n",
        "a" * (MAX_SESSION_TOKEN_LEN + 1),
        "x" * 4096,
        "tok\ren",
        "tok\nen",
        "tok\r\nen",
        "tok\x00en",
        "tok\x1fen",
        "tok\x7fen",
        "\rtok",
        "tok\n",
        "tok en",
        "tok\ten",
        "tok\u00a0en",
    ]
    for bad in invalid_inputs:
        assert _sanitize_session_token(bad) is None, f"expected None for {bad!r}"

    opaque = secrets.token_urlsafe(32)
    assert _sanitize_session_token(opaque) == opaque
    assert _sanitize_session_token(f"  {opaque}  ") == opaque
    boundary = "a" * MAX_SESSION_TOKEN_LEN
    assert _sanitize_session_token(boundary) == boundary


@pytest.mark.asyncio
async def test_get_current_user_ignores_malformed_cookies_without_db_lookup(
    db: AsyncConnection,
) -> None:
    malformed_cookies = [
        "x" * (MAX_SESSION_TOKEN_LEN + 100),
        "bad\x00token",
        "bad\r\ntoken",
        "bad\ntoken",
        "bad\x7ftoken",
        "bad token",
        "   ",
    ]

    get_session_mock = AsyncMock(return_value=None)
    hash_mock = MagicMock(side_effect=AssertionError("hash_token must not be called"))

    with (
        patch.object(auth_core.settings, "auth_bypass_email", ""),
        patch.object(auth_core.settings, "app_env", "production"),
        patch.object(auth_core.auth_repo, "get_valid_session", get_session_mock),
        patch.object(auth_core, "hash_token", hash_mock),
    ):
        for raw_cookie in malformed_cookies:
            req = _request_with_cookie(
                auth_core.settings.session_cookie_name, raw_cookie
            )
            with pytest.raises(HTTPException) as exc:
                await get_current_user(req, db)
            assert exc.value.status_code == 401
            assert await _email_from_session(db, raw_cookie) is None

    get_session_mock.assert_not_called()
    hash_mock.assert_not_called()


def test_hash_token_deterministic_sha256_hex_distinct_from_raw() -> None:
    raw = "opaque-session-token-247a-sample"
    digest_1 = hash_token(raw)
    digest_2 = hash_token(raw)
    other_digest = hash_token(raw + "!")

    assert digest_1 == digest_2
    assert digest_1 != raw
    assert digest_1 != other_digest
    assert len(digest_1) == 64
    assert re.fullmatch(r"[0-9a-f]{64}", digest_1) is not None
    assert digest_1 == hashlib.sha256(raw.encode("utf-8")).hexdigest()
