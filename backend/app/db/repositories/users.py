"""
User details repository — CRUD for the user_details table.

One row per authenticated user (keyed on Cloudflare email).
Created automatically on first profile access; updated via the Profile page.

Operations:
    get_or_create(db, email)             → UserDetailSchema
    update(db, email, **fields)          → UserDetailSchema
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, insert, select, update
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.tables import user_details
from app.pipeline.signal_extractor import _safe_http_url
from app.schemas.users import UserDetailSchema


# ── Constants & Helpers ────────────────────────────────────────────

_VALID_ROLES = frozenset({"user", "admin"})
_VALID_STATUSES = frozenset({"active", "suspended"})


def _normalize_email(email: str) -> str:
    """Return canonical trimmed lowercase email address."""
    return (email or "").strip().lower()


def _sanitize_picture(url: str | None) -> str | None:
    """Allow only trimmed http(s) avatar URLs; return None for unsafe or malformed values."""
    cleaned = _safe_http_url(url)
    return cleaned or None


def _normalize_optional_role(role: str | None) -> str | None:
    """Return canonical valid role ('user' | 'admin') or None if unset/unknown."""
    if not isinstance(role, str):
        return None
    cleaned = role.strip().lower()
    return cleaned if cleaned in _VALID_ROLES else None


def _email_match(norm_email: str):
    """Case- and whitespace-insensitive match predicate for user_details.email."""
    return func.lower(func.trim(user_details.c.email)) == norm_email


def _row_to_schema(row: Any) -> UserDetailSchema:
    d = dict(row)
    d["picture"] = _sanitize_picture(d.get("picture"))
    d["created_at"] = d["created_at"].isoformat() if hasattr(d.get("created_at"), "isoformat") else str(d.get("created_at", ""))
    d["updated_at"] = d["updated_at"].isoformat() if hasattr(d.get("updated_at"), "isoformat") else (d.get("updated_at") and str(d.get("updated_at")))
    if d.get("last_login_at") is not None:
        d["last_login_at"] = (
            d["last_login_at"].isoformat()
            if hasattr(d.get("last_login_at"), "isoformat")
            else str(d["last_login_at"])
        )
    return UserDetailSchema.model_validate(d)


# ── Queries ────────────────────────────────────────────────────────

async def get_or_create(
    db: AsyncConnection,
    email: str,
    *,
    role: str | None = None,
    username: str | None = None,
    picture: str | None = None,
) -> UserDetailSchema:
    """
    Return the profile for *email*, creating a blank row if one doesn't exist yet.

    This is called on every authenticated request to /api/v1/users/me so that
    new users get a profile automatically on first login. The optional
    ``role``/``username``/``picture`` are only applied when the row is first
    created (an existing profile is returned unchanged).
    """
    norm_email = _normalize_email(email)
    row = (
        await db.execute(
            select(user_details).where(_email_match(norm_email))
        )
    ).mappings().first()

    if row is not None:
        return _row_to_schema(row)

    # First visit — create a blank profile
    now = datetime.now(timezone.utc)
    safe_role = _normalize_optional_role(role) or "user"
    safe_picture = _sanitize_picture(picture)
    result = await db.execute(
        insert(user_details)
        .values(
            email=norm_email,
            username=username,
            saved_sectors=[],
            preferences={},
            role=safe_role,
            status="active",
            picture=safe_picture,
            created_at=now,
            updated_at=now,
        )
        .returning(*user_details.c)
    )
    return _row_to_schema(result.mappings().one())


async def update_profile(
    db: AsyncConnection,
    email: str,
    *,
    username: str | None = None,
    saved_sectors: list[str] | None = None,
    preferences: dict[str, Any] | None = None,
) -> UserDetailSchema:
    """
    Partial update — only the fields explicitly passed are changed.

    Returns the updated profile row.
    """
    norm_email = _normalize_email(email)
    values: dict[str, Any] = {"updated_at": datetime.now(timezone.utc)}

    if username is not None:
        values["username"] = username
    if saved_sectors is not None:
        values["saved_sectors"] = saved_sectors
    if preferences is not None:
        values["preferences"] = preferences

    result = await db.execute(
        update(user_details)
        .where(_email_match(norm_email))
        .values(**values)
        .returning(*user_details.c)
    )
    row = result.mappings().first()

    # If no row existed yet (shouldn't happen in normal flow), create and apply supplied fields
    if row is None:
        created = await get_or_create(db, norm_email, username=username)
        if saved_sectors is None and preferences is None:
            return created
        retry_result = await db.execute(
            update(user_details)
            .where(_email_match(norm_email))
            .values(**values)
            .returning(*user_details.c)
        )
        row = retry_result.mappings().first()
        if row is None:
            return created

    return _row_to_schema(row)


# ── Authentication helpers ──────────────────────────────────────────

async def get_by_email(
    db: AsyncConnection,
    email: str,
) -> UserDetailSchema | None:
    """Return the profile for *email*, or ``None`` if no row exists."""
    norm_email = _normalize_email(email)
    row = (
        await db.execute(
            select(user_details).where(_email_match(norm_email))
        )
    ).mappings().first()
    return _row_to_schema(row) if row is not None else None


async def record_login(
    db: AsyncConnection,
    email: str,
    *,
    role: str | None = None,
    picture: str | None = None,
    username: str | None = None,
) -> UserDetailSchema:
    """
    Stamp a successful sign-in: ensure the profile exists (using the provider's
    display name on first creation), set ``last_login_at``, and optionally
    refresh the avatar or (for a bootstrap admin) upgrade the role. A user-set
    username is never overwritten here.
    """
    norm_email = _normalize_email(email)
    safe_role = _normalize_optional_role(role)
    safe_picture = _sanitize_picture(picture)

    await get_or_create(
        db,
        norm_email,
        role=safe_role,
        picture=safe_picture,
        username=username,
    )

    now = datetime.now(timezone.utc)
    values: dict[str, Any] = {"updated_at": now, "last_login_at": now}
    if picture is not None:
        values["picture"] = safe_picture
    if safe_role is not None:
        values["role"] = safe_role

    result = await db.execute(
        update(user_details)
        .where(_email_match(norm_email))
        .values(**values)
        .returning(*user_details.c)
    )
    row = result.mappings().first()
    if row is None:
        return await get_or_create(
            db, norm_email, role=safe_role, picture=safe_picture
        )
    return _row_to_schema(row)


async def set_role(db: AsyncConnection, email: str, role: str) -> None:
    """Set a user's authorization role ('user' or 'admin')."""
    norm_email = _normalize_email(email)
    norm_role = role.strip().lower() if isinstance(role, str) else ""
    if norm_role not in _VALID_ROLES:
        raise ValueError(
            f"Invalid role {role!r}; expected one of {sorted(_VALID_ROLES)}."
        )
    await db.execute(
        update(user_details)
        .where(_email_match(norm_email))
        .values(role=norm_role, updated_at=datetime.now(timezone.utc))
    )


async def set_status(db: AsyncConnection, email: str, status: str) -> None:
    """Set a user's account status ('active' or 'suspended')."""
    norm_email = _normalize_email(email)
    norm_status = status.strip().lower() if isinstance(status, str) else ""
    if norm_status not in _VALID_STATUSES:
        raise ValueError(
            f"Invalid status {status!r}; expected one of {sorted(_VALID_STATUSES)}."
        )
    await db.execute(
        update(user_details)
        .where(_email_match(norm_email))
        .values(status=norm_status, updated_at=datetime.now(timezone.utc))
    )


async def list_users(db: AsyncConnection) -> list[UserDetailSchema]:
    """All user profiles, newest first (operator console)."""
    rows = (
        await db.execute(
            select(user_details).order_by(user_details.c.created_at.desc())
        )
    ).mappings().all()
    return [_row_to_schema(r) for r in rows]
