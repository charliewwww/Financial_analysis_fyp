"""
Cycle 254 — Track 254A (EXACTLY 5 pytest tests -> 718 API):
Backend Security Headers Middleware, Production Startup Validation & Config
Sanitization Hardening (`backend/app/core/config.py`, `backend/app/main.py`):
  1. `GET /health` returns all 4 baseline HTTP security headers
     (`x-content-type-options: nosniff`, `x-frame-options: DENY`,
     `referrer-policy: strict-origin-when-cross-origin`,
     `permissions-policy: camera=(), microphone=(), geolocation=()`) without
     breaking existing `Cache-Control: no-store` headers on
     `/api/v1/auth/config` or `/api/v1/system/health`.
  2. `validate_production_settings` rejects whitespace-padded
     `auth_bypass_email`, placeholder/blank Google OAuth credentials, and
     short (`< 16` chars) `session_secret_key` with clear `RuntimeError`
     messages.
  3. `validate_production_settings` rejects `cookie_secure=False` and
     wildcard `"*"` in `cors_origins` in production.
  4. `validate_production_settings` passes cleanly for a valid production
     config AND is a no-op in `development` mode.
  5. `Settings.bootstrap_admin_emails` deduplicates/normalizes emails
     preserving order and `Settings.sanitized_cors_origins` strips whitespace,
     strips trailing slashes (except bare `"*"`), drops empty entries, and
     deduplicates cleanly.
"""

from __future__ import annotations

from unittest.mock import patch

import httpx
import pytest
from sqlalchemy.ext.asyncio import AsyncConnection

from app.api.routes import auth as auth_routes
from app.core.auth import get_current_user, require_admin
from app.core.config import Settings
from app.db.engine import get_db
from app.main import validate_production_settings

EXPECTED_SECURITY_HEADERS = {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
}


def _valid_prod_settings(**overrides) -> Settings:
    base = {
        "app_env": "production",
        "auth_bypass_email": "",
        "google_client_id": "1234567890-prodclient.apps.googleusercontent.com",
        "google_client_secret": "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et",
        "session_secret_key": "strong-production-session-secret-32chars",
        "cookie_secure": True,
        "cors_origins": ["https://marketpulse.example.com"],
    }
    base.update(overrides)
    return Settings(_env_file=None, **base)


@pytest.mark.asyncio
async def test_security_headers_injected_without_breaking_no_store_headers(
    db: AsyncConnection,
) -> None:
    from app.main import app

    async def _override_db():
        yield db

    async def _override_admin():
        return "operator@example.com"

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_current_user] = _override_admin
    app.dependency_overrides[require_admin] = _override_admin

    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://test",
            follow_redirects=False,
        ) as client:
            health_resp = await client.get("/health")

            with (
                patch.object(auth_routes.settings, "app_env", "development"),
                patch.object(auth_routes.settings, "auth_bypass_email", ""),
                patch.object(auth_routes, "google_configured", return_value=False),
            ):
                auth_cfg_resp = await client.get("/api/v1/auth/config")

            with (
                patch("agents.llm_client.check_llm_health", return_value=True),
                patch(
                    "app.api.routes.system._chromadb_doc_count", return_value=12
                ),
                patch("app.api.routes.system.settings.llm_provider", "ollama"),
                patch(
                    "app.api.routes.system.settings.reasoning_model",
                    "qwen3.5:9b",
                ),
            ):
                sys_health_resp = await client.get("/api/v1/system/health")
    finally:
        app.dependency_overrides.clear()

    assert health_resp.status_code == 200
    assert health_resp.json()["status"] == "ok"
    for name, expected in EXPECTED_SECURITY_HEADERS.items():
        assert health_resp.headers.get(name) == expected

    assert auth_cfg_resp.status_code == 200
    assert auth_cfg_resp.headers.get("cache-control") == "no-store"
    for name, expected in EXPECTED_SECURITY_HEADERS.items():
        assert auth_cfg_resp.headers.get(name) == expected

    assert sys_health_resp.status_code == 200
    assert sys_health_resp.headers.get("cache-control") == "no-store"
    for name, expected in EXPECTED_SECURITY_HEADERS.items():
        assert sys_health_resp.headers.get(name) == expected


def test_validate_production_settings_rejects_bypass_placeholders_and_short_secret() -> None:
    # Whitespace-padded auth_bypass_email must fail fast in production
    with pytest.raises(RuntimeError, match="AUTH_BYPASS_EMAIL must be empty"):
        validate_production_settings(
            _valid_prod_settings(auth_bypass_email="  dev@example.com  ")
        )

    # Blank or placeholder OAuth credentials / session secret must fail fast
    bad_credential_cases = [
        ("google_client_id", "   ", "GOOGLE_CLIENT_ID"),
        ("google_client_id", "changeme", "GOOGLE_CLIENT_ID"),
        ("google_client_secret", "  replace-me  ", "GOOGLE_CLIENT_SECRET"),
        ("google_client_secret", "", "GOOGLE_CLIENT_SECRET"),
        ("session_secret_key", "", "SESSION_SECRET_KEY"),
        ("session_secret_key", "your-secret", "SESSION_SECRET_KEY"),
    ]
    for field_name, bad_val, expected_env_name in bad_credential_cases:
        with pytest.raises(RuntimeError, match=expected_env_name):
            validate_production_settings(
                _valid_prod_settings(**{field_name: bad_val})
            )

    # Short (< 16 chars after strip) session_secret_key must fail fast
    for weak_secret in ("short", "123456789012345", "   123456789012345   "):
        with pytest.raises(
            RuntimeError, match=r"SESSION_SECRET_KEY must be at least 16"
        ):
            validate_production_settings(
                _valid_prod_settings(session_secret_key=weak_secret)
            )


def test_validate_production_settings_rejects_insecure_cookie_and_wildcard_cors() -> None:
    with pytest.raises(
        RuntimeError,
        match=r"COOKIE_SECURE must be True when APP_ENV=production\.",
    ):
        validate_production_settings(_valid_prod_settings(cookie_secure=False))

    for wildcard_origins in (
        ["*"],
        [" * "],
        ["https://marketpulse.example.com/", " * "],
    ):
        with pytest.raises(
            RuntimeError,
            match=r"CORS_ORIGINS must not contain '\*' when allow_credentials is enabled in production\.",
        ):
            validate_production_settings(
                _valid_prod_settings(cors_origins=wildcard_origins)
            )


def test_validate_production_settings_passes_valid_production_and_is_noop_in_development() -> None:
    # Valid production configuration (including whitespace-only bypass email and exact 16-char secret)
    valid_cfg = _valid_prod_settings(
        auth_bypass_email="   ",
        session_secret_key="  1234567890abcdef  ",
        cors_origins=[
            "https://marketpulse.example.com/",
            "https://desk.example.com",
        ],
    )
    assert validate_production_settings(valid_cfg) is None

    # Development mode must be a complete no-op even with dev-only defaults
    dev_cfg = Settings(
        _env_file=None,
        app_env="development",
        auth_bypass_email="dev@example.com",
        google_client_id="changeme",
        google_client_secret="",
        session_secret_key="short",
        cookie_secure=False,
        cors_origins=["*"],
    )
    assert validate_production_settings(dev_cfg) is None


def test_settings_bootstrap_admin_emails_and_sanitized_cors_origins() -> None:
    cfg = Settings(
        _env_file=None,
        auth_bootstrap_admin_emails=(
            "  Ops@Example.COM , admin@example.com, ops@example.com , , "
            "ADMIN@EXAMPLE.COM , analyst@example.com  "
        ),
        cors_origins=[
            "  http://localhost:3000/  ",
            "https://marketpulse.example.com///",
            "",
            "   ",
            "/",
            "///",
            "http://localhost:3000",
            " * ",
            "https://marketpulse.example.com",
            "*",
        ],
    )

    assert cfg.bootstrap_admin_emails == [
        "ops@example.com",
        "admin@example.com",
        "analyst@example.com",
    ]
    assert cfg.sanitized_cors_origins == [
        "http://localhost:3000",
        "https://marketpulse.example.com",
        "*",
    ]

    empty_cfg = Settings(
        _env_file=None,
        auth_bootstrap_admin_emails=" , ,   ",
        cors_origins=["", "   ", "/"],
    )
    assert empty_cfg.bootstrap_admin_emails == []
    assert empty_cfg.sanitized_cors_origins == []
