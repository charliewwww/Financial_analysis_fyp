"""
Users router — profile management for authenticated users.

Endpoints:
    GET   /api/v1/users/me          Fetch the current user's profile
    PATCH /api/v1/users/me          Update username, saved sectors, or preferences
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncConnection

from app.core.auth import CurrentUser
from app.core.config import settings
from app.db.engine import get_db
from app.db.repositories import users as user_repo
from app.schemas.users import UserDetailSchema, UserUpdateRequest

router = APIRouter(prefix="/users", tags=["users"])

DB = Annotated[AsyncConnection, Depends(get_db)]


@router.get(
    "/me",
    response_model=UserDetailSchema,
    summary="Get my profile",
    description=(
        "Returns the profile for the authenticated user. "
        "A blank profile is created automatically on the first call."
    ),
)
async def get_me(
    db: DB,
    user: CurrentUser,
    response: Response = None,  # type: ignore[assignment]
) -> UserDetailSchema:
    if response is not None:
        response.headers["Cache-Control"] = "no-store"
    norm_user = (user or "").strip().lower()
    profile = await user_repo.get_or_create(db, norm_user)
    # Keep an active bootstrap operator's stored role in sync with the config
    # list, so the UI's admin surfaces match what the server will actually
    # authorize. Never auto-promote a suspended account.
    if (
        norm_user in settings.bootstrap_admin_emails
        and profile.status == "active"
        and profile.role != "admin"
    ):
        await user_repo.set_role(db, norm_user, "admin")
        profile = await user_repo.get_or_create(db, norm_user)
    return profile


@router.patch(
    "/me",
    response_model=UserDetailSchema,
    summary="Update my profile",
    description=(
        "Partial update — only fields present in the request body are changed. "
        "Omitted fields are left unchanged."
    ),
)
async def update_me(
    body: UserUpdateRequest,
    db: DB,
    user: CurrentUser,
    response: Response = None,  # type: ignore[assignment]
) -> UserDetailSchema:
    if response is not None:
        response.headers["Cache-Control"] = "no-store"
    norm_user = (user or "").strip().lower()
    # Ensure the row exists before updating
    await user_repo.get_or_create(db, norm_user)

    clean_username: str | None = body.username
    if isinstance(clean_username, str):
        stripped = clean_username.strip()
        clean_username = stripped or None

    clean_sectors: list[str] | None = (
        list(dict.fromkeys(s.strip() for s in body.saved_sectors if s and s.strip()))
        if body.saved_sectors is not None
        else None
    )

    return await user_repo.update_profile(
        db,
        norm_user,
        username=clean_username,
        saved_sectors=clean_sectors,
        preferences=body.preferences,
    )
