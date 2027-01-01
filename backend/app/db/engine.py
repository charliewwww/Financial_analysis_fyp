"""
Async database engine — PostgreSQL via asyncpg + SQLAlchemy Core.

Replaces the synchronous sqlite3 connection in database/reports_db.py.

Design:
  - One AsyncEngine per process (created at startup, disposed at shutdown)
  - FastAPI dependency `get_db` yields a transactional AsyncConnection per request
  - All callers use SQLAlchemy Core constructs (select/insert/update) —
    no ORM sessions, no lazy loading surprises

Usage in a route:
    from app.db.engine import get_db
    from sqlalchemy.ext.asyncio import AsyncConnection

    @router.get("/example")
    async def example(db: AsyncConnection = Depends(get_db)):
        result = await db.execute(select(reports_table))
        return result.mappings().all()
"""

from __future__ import annotations

import asyncio
import logging
import random
import weakref
from collections.abc import AsyncGenerator, Awaitable, Callable
from typing import TYPE_CHECKING, TypeVar

from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine, create_async_engine

from app.core.config import settings

if TYPE_CHECKING:
    pass

logger = logging.getLogger(__name__)
_T = TypeVar("_T")

# ── Module-level engine singleton ──────────────────────────────────
# Populated by init_engine() during lifespan startup.
# Using a sentinel rather than None so type-checkers know the type.
_engine: AsyncEngine | None = None

# Per-event-loop write locks serialize SQLite write transactions inside this
# process so concurrent 12-worker board fanouts never collide on deferred
# SQLite read->write lock upgrades (which bypass PRAGMA busy_timeout).
_sqlite_write_locks: weakref.WeakKeyDictionary[
    asyncio.AbstractEventLoop, asyncio.Lock
] = weakref.WeakKeyDictionary()

_SQLITE_LOCKED_MARKERS = (
    "database is locked",
    "database table is locked",
    "database schema is locked",
    "sqlite_busy",
    "cannot start a transaction within a transaction",
)


def _normalize_async_db_url(url: str) -> str:
    """Coerce a plain PostgreSQL URL to the asyncpg driver SQLAlchemy needs.

    Managed hosts (Render, Railway, Heroku, …) hand out sync-style URLs like
    ``postgres://…`` or ``postgresql://…``. SQLAlchemy's async engine requires an
    explicit async driver, so upgrade the scheme to ``postgresql+asyncpg://``.
    URLs that already name a driver (``postgresql+asyncpg://``) or use SQLite are
    returned unchanged.
    """
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        url = "postgresql+asyncpg://" + url[len("postgresql://") :]
    return url


def init_engine() -> AsyncEngine:
    """
    Create the module-level AsyncEngine from settings.database_url.

    Called once in the FastAPI lifespan, not at import time, so unit tests
    can override settings before the engine is constructed.

    SQLite (local dev): pool_size and max_overflow are not supported by
    StaticPool / NullPool; we omit them and let SQLAlchemy pick defaults.
    """
    global _engine
    db_url = _normalize_async_db_url(settings.database_url)
    is_sqlite = db_url.startswith("sqlite")
    kwargs: dict = {"echo": False}
    if is_sqlite:
        # Many pipelines write while they wait on the model pool.
        kwargs["connect_args"] = {"timeout": 30}
    else:
        kwargs.update(
            pool_size=5,
            max_overflow=10,
            pool_pre_ping=True,
        )
    _engine = create_async_engine(db_url, **kwargs)
    if is_sqlite and ":memory:" not in db_url:
        _enable_sqlite_wal(_engine)
    return _engine


def _enable_sqlite_wal(engine: AsyncEngine) -> None:
    """Let readers and writers share the file while a long scan is in flight."""
    from sqlalchemy import event

    @event.listens_for(engine.sync_engine, "connect")
    def _pragmas(dbapi_conn, _record) -> None:
        cursor = dbapi_conn.cursor()
        try:
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.execute("PRAGMA busy_timeout=30000")
            cursor.execute("PRAGMA synchronous=NORMAL")
            cursor.execute("PRAGMA temp_store=MEMORY")
        finally:
            cursor.close()


def is_sqlite_engine(engine: AsyncEngine) -> bool:
    """Return True when ``engine`` uses a SQLite backend."""
    return str(getattr(engine, "url", "")).startswith("sqlite")


def is_sqlite_locked_error(exc: BaseException | None) -> bool:
    """Return True when ``exc`` (or its cause/orig chain) is a transient SQLite lock error."""
    seen: set[int] = set()
    stack: list[BaseException] = [exc] if isinstance(exc, BaseException) else []
    while stack:
        current = stack.pop()
        obj_id = id(current)
        if obj_id in seen:
            continue
        seen.add(obj_id)
        msg = f"{type(current).__name__} {current}".lower()
        if any(marker in msg for marker in _SQLITE_LOCKED_MARKERS):
            return True
        orig = getattr(current, "orig", None)
        if isinstance(orig, BaseException):
            stack.append(orig)
        if current.__cause__ is not None:
            stack.append(current.__cause__)
        if current.__context__ is not None:
            stack.append(current.__context__)
    return False


def _get_sqlite_write_lock() -> asyncio.Lock:
    loop = asyncio.get_running_loop()
    lock = _sqlite_write_locks.get(loop)
    if lock is None:
        lock = asyncio.Lock()
        _sqlite_write_locks[loop] = lock
    return lock


async def run_write_tx(
    operation: Callable[[AsyncConnection], Awaitable[_T]],
    *,
    engine: AsyncEngine | None = None,
    max_retries: int = 6,
    base_delay: float = 0.05,
) -> _T:
    """Execute a transactional DB write with SQLite lock serialization & retry.

    On SQLite, concurrent async writers in the same process serialize through a
    per-event-loop asyncio.Lock and retry any transient ``database is locked``
    error (e.g., from another process or an open request connection) with
    jittered exponential backoff.  On PostgreSQL, executes directly with zero
    extra locking overhead.
    """
    eng = engine if engine is not None else get_engine()
    if not is_sqlite_engine(eng):
        async with eng.begin() as conn:
            return await operation(conn)

    lock = _get_sqlite_write_lock()
    attempts = max(1, int(max_retries) + 1)
    for attempt in range(attempts):
        try:
            async with lock:
                async with eng.begin() as conn:
                    return await operation(conn)
        except Exception as exc:
            if attempt >= attempts - 1 or not is_sqlite_locked_error(exc):
                raise
            delay = min(1.5, base_delay * (2 ** attempt))
            jittered = delay * (0.75 + 0.5 * random.random())
            logger.warning(
                "SQLite write locked (attempt %d/%d) — retrying in %.3fs: %s",
                attempt + 1,
                attempts,
                jittered,
                exc,
            )
            await asyncio.sleep(jittered)
    raise RuntimeError("Unreachable SQLite retry loop exit")


def get_engine() -> AsyncEngine:
    """Return the module-level engine. Raises if called before lifespan startup."""
    if _engine is None:
        raise RuntimeError(
            "Database engine has not been initialised. "
            "Ensure init_engine() is called during the FastAPI lifespan."
        )
    return _engine


async def dispose_engine() -> None:
    """Gracefully close all pooled connections. Called during lifespan shutdown."""
    global _engine
    if _engine is not None:
        await _engine.dispose()
        _engine = None


# ── FastAPI dependency ─────────────────────────────────────────────

async def get_db() -> AsyncGenerator[AsyncConnection, None]:
    """
    FastAPI dependency that yields a transactional AsyncConnection.

    The connection is automatically committed on a clean exit and rolled
    back on any exception — identical behaviour to the original
    `with _get_conn() as conn:` pattern in reports_db.py.

    Declare in routes as:
        db: Annotated[AsyncConnection, Depends(get_db)]
    """
    async with get_engine().begin() as conn:
        yield conn
