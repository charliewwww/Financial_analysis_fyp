"""
Chief Strategist memory repository — the self-refining "lessons" addendum.

After the weekly resolver scores the Chief Strategist's past verdicts, an LLM
distils recent hits/misses into calibration notes stored here and prepended to
the strategist's prompt. Keyed by user_email; a NULL-email row is the shared
house default used when a user has no personal calibration yet.

Operations:
    get_lessons(db, user_email)              → str
    upsert_lessons(db, email, lessons, ...)  → None
"""

from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import delete, func, insert, select, update
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.tables import chief_strategist_memory


def _normalize_email(email: str | None) -> str | None:
    """Return canonical lowercase stripped email, or None for blank/non-string inputs."""
    if not isinstance(email, str):
        return None
    cleaned = email.strip().lower()
    return cleaned or None


def _safe_nonneg_int(value: Any) -> int:
    """Coerce a sample count to a non-negative int, rejecting bool/NaN/Inf/invalid values."""
    if value is None or isinstance(value, bool):
        return 0
    if isinstance(value, int):
        return max(0, value)
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return 0
    if not math.isfinite(number):
        return 0
    return max(0, int(number))


def _safe_unit_float(value: Any) -> float | None:
    """Coerce a hit-rate value to a finite float in [0.0, 1.0], or None if invalid."""
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    if not math.isfinite(number):
        return None
    clamped = max(0.0, min(1.0, number))
    return 0.0 if clamped == 0.0 else clamped


async def get_lessons(
    db: AsyncConnection, user_email: str | None = None
) -> str:
    """
    Return the calibration notes for a user, falling back to the shared
    house default (NULL-email row) when the user has none.
    """
    normalized = _normalize_email(user_email)
    if normalized is not None:
        rows = (
            await db.execute(
                select(
                    chief_strategist_memory.c.user_email,
                    chief_strategist_memory.c.lessons,
                )
                .where(
                    func.lower(func.trim(chief_strategist_memory.c.user_email))
                    == normalized
                )
                .order_by(
                    chief_strategist_memory.c.updated_at.desc(),
                    chief_strategist_memory.c.id.desc(),
                )
            )
        ).all()
        canonical_row = next((row for row in rows if row[0] == normalized), None)
        chosen = canonical_row or (rows[0] if rows else None)
        if chosen and (chosen[1] or "").strip():
            return str(chosen[1]).strip()

    shared = (
        await db.execute(
            select(chief_strategist_memory.c.lessons)
            .where(chief_strategist_memory.c.user_email.is_(None))
            .order_by(
                chief_strategist_memory.c.updated_at.desc(),
                chief_strategist_memory.c.id.desc(),
            )
        )
    ).first()
    return str(shared[0]).strip() if shared and (shared[0] or "").strip() else ""


async def upsert_lessons(
    db: AsyncConnection,
    user_email: str | None,
    lessons: str,
    sample_size: int = 0,
    hit_rate: float | None = None,
) -> None:
    """Create or update the calibration notes for a user (or the shared row)."""
    now = datetime.now(timezone.utc)
    normalized = _normalize_email(user_email)
    clean_lessons = str(lessons or "").strip()
    clean_sample_size = _safe_nonneg_int(sample_size)
    clean_hit_rate = _safe_unit_float(hit_rate)

    if normalized is None:
        existing_rows = (
            await db.execute(
                select(
                    chief_strategist_memory.c.id,
                    chief_strategist_memory.c.user_email,
                )
                .where(chief_strategist_memory.c.user_email.is_(None))
                .order_by(chief_strategist_memory.c.id.asc())
            )
        ).all()
    else:
        existing_rows = (
            await db.execute(
                select(
                    chief_strategist_memory.c.id,
                    chief_strategist_memory.c.user_email,
                )
                .where(
                    func.lower(func.trim(chief_strategist_memory.c.user_email))
                    == normalized
                )
                .order_by(chief_strategist_memory.c.id.asc())
            )
        ).all()

    if existing_rows:
        target = next(
            (row for row in existing_rows if row[1] == normalized),
            existing_rows[0],
        )
        extra_ids = [row[0] for row in existing_rows if row[0] != target[0]]
        if extra_ids:
            await db.execute(
                delete(chief_strategist_memory).where(
                    chief_strategist_memory.c.id.in_(extra_ids)
                )
            )
        await db.execute(
            update(chief_strategist_memory)
            .where(chief_strategist_memory.c.id == target[0])
            .values(
                user_email=normalized,
                lessons=clean_lessons,
                sample_size=clean_sample_size,
                hit_rate=clean_hit_rate,
                updated_at=now,
            )
        )
    else:
        await db.execute(
            insert(chief_strategist_memory).values(
                user_email=normalized,
                lessons=clean_lessons,
                sample_size=clean_sample_size,
                hit_rate=clean_hit_rate,
                updated_at=now,
            )
        )
