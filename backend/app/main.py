"""
MarketPulse — FastAPI application entry point.

Startup / shutdown lifecycle (lifespan):
    1. Initialise the AsyncEngine (asyncpg pool)
    2. Create all tables if they don't exist (idempotent)
    3. Dispose pool on shutdown

Routers are registered under /api/v1 and added piece by piece.
Only /health exists right now — every subsequent piece adds a router.

Run locally:
    cd backend
    uvicorn app.main:app --reload --port 8000
"""

from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager, suppress
from typing import Any, AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.api.routes.markets import warm_market_caches_async
from app.core.config import settings
from app.core.oauth import MIN_PRODUCTION_SESSION_SECRET_LEN, _is_real_secret
from app.db.engine import dispose_engine, init_engine
from app.db.repositories import agents as agent_repo
from app.db.repositories import signals as signal_repo
from app.db.tables import create_all_tables
from app.schemas.common import HealthResponse
from app.services.scheduler import start_scheduler, stop_scheduler

logger = logging.getLogger(__name__)


_BASELINE_SECURITY_HEADERS: tuple[tuple[bytes, bytes], ...] = (
    (b"x-content-type-options", b"nosniff"),
    (b"x-frame-options", b"DENY"),
    (b"referrer-policy", b"strict-origin-when-cross-origin"),
    (b"permissions-policy", b"camera=(), microphone=(), geolocation=()"),
)


class SecurityHeadersMiddleware:
    """Pure-ASGI middleware injecting baseline HTTP security headers.

    Avoids Starlette's ``BaseHTTPMiddleware`` buffering overhead so SSE
    streams pass through untouched while every HTTP response receives
    defensive baseline headers unless already set by a route.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_security_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                raw_headers = list(message.get("headers", []))
                existing = {name.lower() for name, _ in raw_headers}
                for header_name, header_value in _BASELINE_SECURITY_HEADERS:
                    if header_name not in existing:
                        raw_headers.append((header_name, header_value))
                message = {**message, "headers": raw_headers}
            await send(message)

        await self.app(scope, receive, send_with_security_headers)


def validate_production_settings(cfg: Any = settings) -> None:
    """Fail fast on unsafe runtime configuration when APP_ENV=production."""
    if getattr(cfg, "app_env", "development") != "production":
        return

    bypass = getattr(cfg, "auth_bypass_email", "")
    if isinstance(bypass, str) and bypass.strip():
        raise RuntimeError(
            "AUTH_BYPASS_EMAIL must be empty when APP_ENV=production."
        )

    missing_or_invalid = [
        name
        for name, value in (
            ("GOOGLE_CLIENT_ID", getattr(cfg, "google_client_id", "")),
            ("GOOGLE_CLIENT_SECRET", getattr(cfg, "google_client_secret", "")),
            ("SESSION_SECRET_KEY", getattr(cfg, "session_secret_key", "")),
        )
        if not _is_real_secret(value)
    ]
    if missing_or_invalid:
        raise RuntimeError(
            "APP_ENV=production requires real authentication to be "
            f"configured. Missing or placeholder: {', '.join(missing_or_invalid)}."
        )

    session_secret = str(getattr(cfg, "session_secret_key", "")).strip()
    if len(session_secret) < MIN_PRODUCTION_SESSION_SECRET_LEN:
        raise RuntimeError(
            "SESSION_SECRET_KEY must be at least "
            f"{MIN_PRODUCTION_SESSION_SECRET_LEN} characters when APP_ENV=production."
        )

    if getattr(cfg, "cookie_secure", True) is False:
        raise RuntimeError(
            "COOKIE_SECURE must be True when APP_ENV=production."
        )

    sanitized_origins = getattr(cfg, "sanitized_cors_origins", None)
    if sanitized_origins is None:
        raw_origins = getattr(cfg, "cors_origins", None) or []
        sanitized_origins = [
            o.strip()
            for o in raw_origins
            if isinstance(o, str) and o.strip()
        ]
    if "*" in sanitized_origins:
        raise RuntimeError(
            "CORS_ORIGINS must not contain '*' when allow_credentials is enabled in production."
        )


async def _reconcile_orphaned_runs(engine) -> None:
    """Fail any runs left pending/running by a previous process (orphans).

    The pipeline executes in an in-process thread pool, so none can have
    survived a restart — mark them failed so they never appear "stuck".
    """
    async with engine.begin() as conn:
        reaped = await signal_repo.fail_stale_runs(conn)
    if reaped:
        logger.info("Reconciled %d orphaned pipeline run(s) as failed.", reaped)


# ── Lifespan ───────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """
    Manage resources that live for the entire application lifetime.

    Startup order matters — engine must exist before tables are created.
    """
    # ── startup ──────────────────────────────────────────────────
    # Fail fast on an unsafe production config. In production we require a real
    # authentication gate and forbid the dev bypass, insecure cookies, and
    # wildcard credentialed CORS origins.
    if settings.app_env == "production":
        validate_production_settings(settings)

    logger.info("Initialising database engine → %s", settings.database_url)
    engine = init_engine()
    await create_all_tables(engine)
    await agent_repo.ensure_builtin_agents_for_engine(engine)
    await _reconcile_orphaned_runs(engine)
    logger.info("Database tables ready.")

    # Track Record engine: a daily job matures predictions / house verdicts
    # into verified outcomes.
    start_scheduler(app)

    # Non-blocking cache pre-warm so the first visit to `/` hits warm macro
    # regime & flagship catalyst caches without delaying server startup.
    warmup_task: asyncio.Task[dict[str, int]] | None = None
    if (
        not os.environ.get("PYTEST_CURRENT_TEST")
        and os.environ.get("SKIP_MARKET_WARMUP", "").strip().lower()
        not in ("1", "true", "yes")
    ):
        logger.info("Scheduling non-blocking market cache warmup.")
        warmup_task = asyncio.create_task(warm_market_caches_async())

    yield

    # ── shutdown ─────────────────────────────────────────────────
    if warmup_task and not warmup_task.done():
        warmup_task.cancel()
        with suppress(asyncio.CancelledError):
            await warmup_task
    stop_scheduler(app)
    logger.info("Disposing database engine.")
    await dispose_engine()


# ── App ────────────────────────────────────────────────────────────

app = FastAPI(
    title="MarketPulse API",
    version="0.1.0",
    description=(
        "Market intelligence pipeline — real-data signal engine. "
        "FastAPI backend for the MarketPulse Next.js frontend."
    ),
    lifespan=lifespan,
    # Disable the default /docs redirect so CORS isn't an issue during dev
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)


# ── CORS & Baseline Security Headers ───────────────────────────────

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.sanitized_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(SecurityHeadersMiddleware)


# ── Session middleware (OAuth transaction state during Google sign-in) ──
# Only the short-lived state/nonce of the login redirect live in this cookie;
# the logged-in session itself is a separate HttpOnly cookie backed by the DB
# (see app/core/auth.py). Added only when a session secret is configured.
if settings.session_secret_key:
    app.add_middleware(
        SessionMiddleware,
        secret_key=settings.session_secret_key,
        session_cookie="mp_oauth",
        https_only=settings.cookie_secure,
        same_site=settings.cookie_samesite,
        max_age=600,  # 10 minutes is plenty for the redirect round-trip
    )


# ── System routes ──────────────────────────────────────────────────

@app.get("/health", response_model=HealthResponse, tags=["system"])
async def health() -> HealthResponse:
    """Liveness probe. Returns 200 if the process is up."""
    return HealthResponse(status="ok", version=app.version)


# ── Feature routers (registered as each piece is built) ───────────

from app.api.routes import (  # noqa: E402
    admin,
    agents,
    auth,
    evaluations,
    logos,
    markets,
    observability,
    pipeline,
    reports,
    sectors,
    signals,
    supply_chain,
    system,
    users,
    watchlist,
)

app.include_router(auth.router, prefix="/api/v1")
app.include_router(admin.router, prefix="/api/v1")
app.include_router(reports.router, prefix="/api/v1")
app.include_router(signals.router, prefix="/api/v1")
app.include_router(pipeline.router, prefix="/api/v1")
app.include_router(agents.router, prefix="/api/v1")
app.include_router(users.router, prefix="/api/v1")
app.include_router(sectors.router, prefix="/api/v1")
app.include_router(logos.router, prefix="/api/v1")
app.include_router(markets.router, prefix="/api/v1")
app.include_router(supply_chain.router, prefix="/api/v1")
app.include_router(system.router, prefix="/api/v1")
app.include_router(system.llm_router, prefix="/api/v1")
app.include_router(evaluations.router, prefix="/api/v1")
app.include_router(observability.router, prefix="/api/v1")
app.include_router(watchlist.router, prefix="/api/v1")

# Future pieces:
