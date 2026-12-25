"""
Cycle 248 — Track 248B (EXACTLY 5 pytest tests -> 663 API):
Backend OAuth Configuration Hardening (`backend/app/core/oauth.py`):
  1. `google_configured()` rejects whitespace-only values (`"   "`) and
     placeholder stubs (`"changeme"`, `"replace-me"`, `"your-client-id"`, `"todo"`).
  2. `google_configured()` rejects short `< 16`-char `session_secret_key` when
     `app_env == "production"`, while accepting strong `>= 16`-char secrets in
     production.
  3. `google_configured()` accepts valid non-placeholder dev credentials when
     `app_env == "development"`.
  4. `ensure_google_registered()` returns `False` when unconfigured and
     registers `"google"` idempotently once (without raising on repeated calls)
     when configured, stripping `client_id` and `client_secret`.
  5. `_is_real_secret()` handles `None`, non-strings, padded whitespace,
     mixed-case placeholders, and legitimate OAuth client IDs cleanly.
"""

from __future__ import annotations

from unittest.mock import patch

from authlib.integrations.starlette_client import OAuth

from app.core import oauth as oauth_mod
from app.core.oauth import (
    MIN_PRODUCTION_SESSION_SECRET_LEN,
    _is_real_secret,
    ensure_google_registered,
    google_configured,
)


def test_google_configured_rejects_whitespace_and_placeholder_stubs() -> None:
    valid_id = "1234567890-validclient.apps.googleusercontent.com"
    valid_secret = "GOCSPX-valid-google-client-secret"
    valid_session = "strong-production-session-signing-key-32chars"

    bad_values = [
        "",
        "   ",
        "\t\n ",
        "changeme",
        "change-me",
        "replace-me",
        "replace_me",
        "placeholder",
        "your-client-id",
        "your-client-secret",
        "your-secret",
        "todo",
        "xxx",
        "...",
        "  CHANGEME  ",
    ]

    for bad in bad_values:
        with (
            patch.object(oauth_mod.settings, "app_env", "development"),
            patch.object(oauth_mod.settings, "google_client_id", bad),
            patch.object(oauth_mod.settings, "google_client_secret", valid_secret),
            patch.object(oauth_mod.settings, "session_secret_key", valid_session),
        ):
            assert google_configured() is False, f"expected False for client_id={bad!r}"

        with (
            patch.object(oauth_mod.settings, "app_env", "development"),
            patch.object(oauth_mod.settings, "google_client_id", valid_id),
            patch.object(oauth_mod.settings, "google_client_secret", bad),
            patch.object(oauth_mod.settings, "session_secret_key", valid_session),
        ):
            assert google_configured() is False, f"expected False for client_secret={bad!r}"

        with (
            patch.object(oauth_mod.settings, "app_env", "development"),
            patch.object(oauth_mod.settings, "google_client_id", valid_id),
            patch.object(oauth_mod.settings, "google_client_secret", valid_secret),
            patch.object(oauth_mod.settings, "session_secret_key", bad),
        ):
            assert google_configured() is False, f"expected False for session_secret={bad!r}"


def test_google_configured_enforces_production_session_secret_min_length() -> None:
    assert MIN_PRODUCTION_SESSION_SECRET_LEN == 16

    valid_id = "9876543210-prod.apps.googleusercontent.com"
    valid_secret = "GOCSPX-prod-client-secret-value"

    weak_prod_secrets = [
        "short",
        "123456789012345",  # 15 chars
        "   123456789012345   ",  # 15 chars after strip
    ]
    for weak in weak_prod_secrets:
        with (
            patch.object(oauth_mod.settings, "app_env", "production"),
            patch.object(oauth_mod.settings, "google_client_id", valid_id),
            patch.object(oauth_mod.settings, "google_client_secret", valid_secret),
            patch.object(oauth_mod.settings, "session_secret_key", weak),
        ):
            assert google_configured() is False, f"expected False for weak prod secret {weak!r}"

    strong_prod_secrets = [
        "1234567890abcdef",  # exactly 16 chars
        "  a-very-strong-production-session-signing-secret-64  ",
    ]
    for strong in strong_prod_secrets:
        with (
            patch.object(oauth_mod.settings, "app_env", "production"),
            patch.object(oauth_mod.settings, "google_client_id", valid_id),
            patch.object(oauth_mod.settings, "google_client_secret", valid_secret),
            patch.object(oauth_mod.settings, "session_secret_key", strong),
        ):
            assert google_configured() is True, f"expected True for strong prod secret {strong!r}"


def test_google_configured_accepts_valid_dev_credentials() -> None:
    with (
        patch.object(oauth_mod.settings, "app_env", "development"),
        patch.object(
            oauth_mod.settings,
            "google_client_id",
            "111222333-dev.apps.googleusercontent.com",
        ),
        patch.object(
            oauth_mod.settings,
            "google_client_secret",
            "GOCSPX-local-dev-secret",
        ),
        patch.object(oauth_mod.settings, "session_secret_key", "dev-secret"),
    ):
        assert google_configured() is True


def test_ensure_google_registered_is_false_when_unconfigured_and_idempotent_when_configured() -> None:
    fresh_oauth = OAuth()

    with (
        patch.object(oauth_mod, "oauth", fresh_oauth),
        patch.object(oauth_mod.settings, "app_env", "development"),
        patch.object(oauth_mod.settings, "google_client_id", "changeme"),
        patch.object(oauth_mod.settings, "google_client_secret", ""),
        patch.object(oauth_mod.settings, "session_secret_key", ""),
    ):
        assert ensure_google_registered() is False
        assert fresh_oauth.create_client("google") is None

    register_calls: list[tuple[tuple, dict]] = []
    real_register = fresh_oauth.register

    def _spy_register(*args, **kwargs):
        register_calls.append((args, kwargs))
        return real_register(*args, **kwargs)

    with (
        patch.object(oauth_mod, "oauth", fresh_oauth),
        patch.object(fresh_oauth, "register", side_effect=_spy_register),
        patch.object(oauth_mod.settings, "app_env", "production"),
        patch.object(
            oauth_mod.settings,
            "google_client_id",
            "  555666777-oidc.apps.googleusercontent.com  ",
        ),
        patch.object(
            oauth_mod.settings,
            "google_client_secret",
            "  GOCSPX-stripped-secret  ",
        ),
        patch.object(
            oauth_mod.settings,
            "session_secret_key",
            "production-signing-key-at-least-16",
        ),
    ):
        assert ensure_google_registered() is True
        assert ensure_google_registered() is True
        assert ensure_google_registered() is True

        assert len(register_calls) == 1
        _, kwargs = register_calls[0]
        assert kwargs["name"] == "google"
        assert kwargs["client_id"] == "555666777-oidc.apps.googleusercontent.com"
        assert kwargs["client_secret"] == "GOCSPX-stripped-secret"
        client = fresh_oauth.create_client("google")
        assert client is not None
        assert client.client_id == "555666777-oidc.apps.googleusercontent.com"


def test_is_real_secret_handles_none_non_strings_whitespace_placeholders_and_real_ids() -> None:
    rejected: list[object] = [
        None,
        12345,
        True,
        ["not-a-string"],
        {"secret": "value"},
        "",
        "   ",
        "\r\n\t",
        "changeme",
        "ChangeMe",
        "  CHANGE-ME  ",
        "Replace-Me",
        "REPLACE_ME",
        "  Placeholder ",
        "Your-Client-ID",
        "YOUR-CLIENT-SECRET",
        "Your-Secret",
        "ToDo",
        "XXX",
        "...",
    ]
    for item in rejected:
        assert _is_real_secret(item) is False, f"expected False for {item!r}"  # type: ignore[arg-type]

    accepted = [
        "109876543210-abc123def456.apps.googleusercontent.com",
        "  109876543210-abc123def456.apps.googleusercontent.com  ",
        "GOCSPX-realSecretValue_9876",
        "prod-signing-secret-with-entropy-0123456789",
        "dev-key",
    ]
    for item in accepted:
        assert _is_real_secret(item) is True, f"expected True for {item!r}"
