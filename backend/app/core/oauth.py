"""
Google OIDC client (Authlib).

We delegate "who is this person?" to Google via OpenID Connect, then our own
backend issues and owns the session (see app/core/auth.py). No passwords are
stored anywhere.

The client is registered lazily: if Google credentials and a session secret are
not configured, `google_configured()` returns False and the auth routes fall
back to a clear "sign-in not configured" response (local dev uses the
AUTH_BYPASS_EMAIL / development fallback instead).
"""

from __future__ import annotations

from authlib.integrations.starlette_client import OAuth

from app.core.config import settings

# Google publishes its endpoints + JWKS here; Authlib fetches and caches them,
# and validates the ID-token signature + nonce for us.
GOOGLE_METADATA_URL = "https://accounts.google.com/.well-known/openid-configuration"

MIN_PRODUCTION_SESSION_SECRET_LEN = 16

_PLACEHOLDER_SECRETS: frozenset[str] = frozenset(
    {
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
    }
)

oauth = OAuth()


def _is_real_secret(value: str | None) -> bool:
    """True when `value` is a non-empty, non-placeholder secret string."""
    if not isinstance(value, str):
        return False
    cleaned = value.strip()
    if not cleaned:
        return False
    return cleaned.lower() not in _PLACEHOLDER_SECRETS


def google_configured() -> bool:
    """True when Google OAuth and the session secret are properly configured."""
    if not (
        _is_real_secret(settings.google_client_id)
        and _is_real_secret(settings.google_client_secret)
        and _is_real_secret(settings.session_secret_key)
    ):
        return False
    if (
        settings.app_env == "production"
        and len(settings.session_secret_key.strip()) < MIN_PRODUCTION_SESSION_SECRET_LEN
    ):
        return False
    return True


def _register_google() -> None:
    oauth.register(
        name="google",
        server_metadata_url=GOOGLE_METADATA_URL,
        client_id=settings.google_client_id.strip(),
        client_secret=settings.google_client_secret.strip(),
        client_kwargs={"scope": "openid email profile"},
    )


def ensure_google_registered() -> bool:
    """Idempotently register the Google OIDC client when configured."""
    if not google_configured():
        return False
    clients = getattr(oauth, "_clients", None)
    already_registered = (
        isinstance(clients, dict) and "google" in clients
    ) or oauth.create_client("google") is not None
    if not already_registered:
        _register_google()
    return True


# Register at import time when configured so `oauth.google` is ready to use.
ensure_google_registered()
