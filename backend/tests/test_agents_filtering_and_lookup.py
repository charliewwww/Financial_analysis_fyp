"""
Cycle 236 — Track 236A (EXACTLY 5 pytest tests -> 568 / 568):
Backend Agents Scope Filtering, Single Lookup & Case-Insensitive Name Guard:
  1. `GET /api/v1/agents?scope=builtin` returns only built-in agents;
     `?scope=custom` returns only custom agents; `?scope=ALL` returns all.
  2. `GET /api/v1/agents?scope=invalid` returns HTTP 400.
  3. `GET /api/v1/agents/{agent_id}` returns 200 for built-in and caller's own
     custom agent, and 404 for unknown ID or another user's custom agent.
  4. `POST /api/v1/agents` rejects case-insensitive collision with built-in
     agent name (`"momentum analyst"`) with HTTP 409 Conflict.
  5. `POST /api/v1/agents` creates a custom agent cleanly, then rejects
     case-insensitive duplicate custom agent name with HTTP 409, and
     `DELETE /api/v1/agents/{id}` still works cleanly.
"""

from __future__ import annotations

import httpx
import pytest
from sqlalchemy.ext.asyncio import AsyncConnection

from app.core.auth import get_current_user
from app.db.engine import get_db
from app.db.repositories import agents as agent_repo

ALICE_EMAIL = "alice@example.com"
BOB_EMAIL = "bob@example.com"
VALID_SKILL_CONTENT = (
    "Focus on dealer gamma positioning, options skew shifts, volume surges, "
    "and catalyst risk-reward discipline across US and HKEX leaders."
)


def _make_client(
    db: AsyncConnection,
    *,
    user_email: str = ALICE_EMAIL,
) -> httpx.AsyncClient:
    from app.main import app

    async def _override_db():
        yield db

    async def _override_user():
        return user_email

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_current_user] = _override_user
    transport = httpx.ASGITransport(app=app)
    return httpx.AsyncClient(transport=transport, base_url="http://test")


@pytest.mark.asyncio
async def test_list_agents_scope_filtering_builtin_custom_and_all(
    db: AsyncConnection,
) -> None:
    from app.main import app

    await agent_repo.create_agent_with_skill(
        db,
        name="HKEX Catalyst Scout",
        description="Tracks Southbound flows and HKEX filings.",
        skill_name="HKEX Flow Lens",
        skill_type="domain",
        skill_content=VALID_SKILL_CONTENT,
        user_email=ALICE_EMAIL,
    )
    await agent_repo.create_agent_with_skill(
        db,
        name="Bob Private Macro",
        description="Hidden from Alice.",
        skill_name="Macro Lens",
        skill_type="domain",
        skill_content=VALID_SKILL_CONTENT,
        user_email=BOB_EMAIL,
    )

    try:
        async with _make_client(db, user_email=ALICE_EMAIL) as client:
            builtin_resp = await client.get("/api/v1/agents?scope=builtin")
            custom_resp = await client.get("/api/v1/agents?scope=custom")
            all_upper_resp = await client.get("/api/v1/agents?scope=ALL")
            blank_resp = await client.get("/api/v1/agents?scope=")
            default_resp = await client.get("/api/v1/agents")
    finally:
        app.dependency_overrides.clear()

    assert builtin_resp.status_code == 200
    builtin_items = builtin_resp.json()
    assert len(builtin_items) == 4
    assert all(item["is_builtin"] is True for item in builtin_items)
    assert all("identity_layer" not in item for item in builtin_items)

    assert custom_resp.status_code == 200
    custom_items = custom_resp.json()
    assert [item["name"] for item in custom_items] == ["HKEX Catalyst Scout"]
    assert all(item["is_builtin"] is False for item in custom_items)

    assert all_upper_resp.status_code == 200
    all_items = all_upper_resp.json()
    assert len(all_items) == 5
    assert {item["name"] for item in all_items} == {
        item["name"] for item in builtin_items
    } | {"HKEX Catalyst Scout"}
    assert "Bob Private Macro" not in {item["name"] for item in all_items}

    assert blank_resp.status_code == 200
    assert len(blank_resp.json()) == 5
    assert default_resp.status_code == 200
    assert len(default_resp.json()) == 5


@pytest.mark.asyncio
async def test_list_agents_invalid_scope_returns_400(
    db: AsyncConnection,
) -> None:
    from app.main import app

    try:
        async with _make_client(db, user_email=ALICE_EMAIL) as client:
            resp = await client.get("/api/v1/agents?scope=invalid")
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 400
    assert resp.json()["detail"] == (
        "Invalid scope. Use 'all', 'builtin', or 'custom'."
    )


@pytest.mark.asyncio
async def test_get_agent_detail_builtin_own_unknown_and_cross_user_isolation(
    db: AsyncConnection,
) -> None:
    from app.main import app

    default_builtin = await agent_repo.get_default_agent(db)
    alice_custom = await agent_repo.create_agent_with_skill(
        db,
        name="Alice Earnings Lens",
        description="Reads margin commentary and guidance revisions.",
        skill_name="Earnings Lens",
        skill_type="domain",
        skill_content=VALID_SKILL_CONTENT,
        user_email=ALICE_EMAIL,
    )
    bob_custom = await agent_repo.create_agent_with_skill(
        db,
        name="Bob Private Desk",
        description="Belongs strictly to Bob.",
        skill_name="Bob Lens",
        skill_type="domain",
        skill_content=VALID_SKILL_CONTENT,
        user_email=BOB_EMAIL,
    )

    try:
        async with _make_client(db, user_email=ALICE_EMAIL) as client:
            builtin_resp = await client.get(f"/api/v1/agents/{default_builtin.id}")
            own_resp = await client.get(f"/api/v1/agents/{alice_custom.id}")
            unknown_resp = await client.get("/api/v1/agents/999999")
            other_user_resp = await client.get(f"/api/v1/agents/{bob_custom.id}")
    finally:
        app.dependency_overrides.clear()

    assert builtin_resp.status_code == 200
    builtin_body = builtin_resp.json()
    assert builtin_body["id"] == default_builtin.id
    assert builtin_body["name"] == default_builtin.name
    assert builtin_body["is_builtin"] is True
    assert "identity_layer" not in builtin_body

    assert own_resp.status_code == 200
    own_body = own_resp.json()
    assert own_body["id"] == alice_custom.id
    assert own_body["name"] == "Alice Earnings Lens"
    assert own_body["is_builtin"] is False
    assert "identity_layer" not in own_body

    assert unknown_resp.status_code == 404
    assert unknown_resp.json()["detail"] == "Agent not found."

    assert other_user_resp.status_code == 404
    assert other_user_resp.json()["detail"] == "Agent not found."


@pytest.mark.asyncio
async def test_create_agent_rejects_case_insensitive_builtin_name_conflict(
    db: AsyncConnection,
) -> None:
    from app.main import app

    try:
        async with _make_client(db, user_email=ALICE_EMAIL) as client:
            resp = await client.post(
                "/api/v1/agents",
                json={
                    "name": "momentum analyst",
                    "description": "Attempts to shadow a built-in desk.",
                    "skill_name": "Shadow Momentum",
                    "skill_content": VALID_SKILL_CONTENT,
                },
            )
            custom_resp = await client.get("/api/v1/agents?scope=custom")
    finally:
        app.dependency_overrides.clear()

    assert resp.status_code == 409
    assert "already exists" in resp.json()["detail"].lower()
    assert custom_resp.status_code == 200
    assert custom_resp.json() == []


@pytest.mark.asyncio
async def test_create_custom_agent_rejects_case_insensitive_duplicate_and_deletes_cleanly(
    db: AsyncConnection,
) -> None:
    from app.main import app

    try:
        async with _make_client(db, user_email=ALICE_EMAIL) as client:
            create_resp = await client.post(
                "/api/v1/agents",
                json={
                    "name": "Options Flow Specialist",
                    "description": "Monitors volatility and dealer positioning.",
                    "skill_name": "Options Flow Skill",
                    "skill_content": VALID_SKILL_CONTENT,
                },
            )
            dup_resp = await client.post(
                "/api/v1/agents",
                json={
                    "name": "  oPtIoNs FlOw SpEcIaLiSt  ",
                    "description": "Duplicate with different casing.",
                    "skill_name": "Dup Skill",
                    "skill_content": VALID_SKILL_CONTENT,
                },
            )
            assert create_resp.status_code == 201
            created = create_resp.json()
            agent_id = created["id"]

            delete_resp = await client.delete(f"/api/v1/agents/{agent_id}")
            lookup_after_delete = await client.get(f"/api/v1/agents/{agent_id}")
    finally:
        app.dependency_overrides.clear()

    assert created["name"] == "Options Flow Specialist"
    assert created["is_builtin"] is False
    assert dup_resp.status_code == 409
    assert "already exists" in dup_resp.json()["detail"].lower()
    assert delete_resp.status_code == 204
    assert lookup_after_delete.status_code == 404
    assert lookup_after_delete.json()["detail"] == "Agent not found."
