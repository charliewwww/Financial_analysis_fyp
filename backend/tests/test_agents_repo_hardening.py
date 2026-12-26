"""
Cycle 251 — Track 251A (EXACTLY 5 pytest tests):
Repository-level hardening for ``app.db.repositories.agents``:
  1. Mixed-case/whitespace ``user_email`` normalization across
     ``create_agent_with_skill``, ``list_agents``, ``get_agent``, and
     ``get_agent_for_run``, including pre-existing legacy mixed-case
     ``"  Dev@Local "`` DB rows and built-in-only blank-email scoping.
  2. Case-insensitive name collision rejection (``AgentNameConflictError``)
     against built-in desks and caller's own custom agents across mixed-case
     owner emails, while allowing a different user (``"other@local"``) to
     create an agent with the same custom name.
  3. Validation guards rejecting blank/whitespace ``name``, blank
     ``skill_content``, and blank ``user_email`` with ``ValueError``, plus
     trimming ``description``, ``skill_name``, and lowercasing ``skill_type``.
  4. ``delete_agent`` removes caller's custom agent and cascades its ``skills``
     rows when called with mixed-case/padded email, including legacy mixed-case
     owner rows.
  5. ``delete_agent`` returns ``False`` without deleting rows/skills for
     built-in agents, another user's custom agents, or blank ``user_email``.
"""

from __future__ import annotations

from datetime import datetime, timezone

import pytest
from sqlalchemy import insert, select
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.repositories import agents as agent_repo
from app.db.tables import agents, skills

VALID_SKILL_CONTENT = (
    "Track dealer gamma positioning, options skew, and catalyst risk-reward "
    "across US semiconductors and HKEX Hang Seng TECH leaders."
)


@pytest.mark.asyncio
async def test_mixed_case_whitespace_email_normalization_and_legacy_rows(
    db: AsyncConnection,
) -> None:
    """Test 1: Mixed-case/padded emails normalize across create/list/get/run and legacy rows."""
    assert agent_repo._normalize_email("  Dev@Local ") == "dev@local"
    assert agent_repo._normalize_email("DEV@LOCAL") == "dev@local"
    assert agent_repo._normalize_email("   ") == ""
    assert agent_repo._normalize_email(None) == ""

    await agent_repo.ensure_builtin_agents(db)
    now = datetime.now(timezone.utc)

    # Seed a pre-existing legacy DB row with un-normalized mixed-case padded email
    legacy_id = int(
        (
            await db.execute(
                insert(agents)
                .values(
                    name="Legacy Mixed Case Desk",
                    description="Pre-existing row with padded mixed-case owner.",
                    identity_layer="You are Legacy Mixed Case Desk.",
                    is_builtin=False,
                    user_email="  Dev@Local ",
                    created_at=now,
                )
                .returning(agents.c.id)
            )
        ).scalar_one()
    )
    await db.execute(
        insert(skills).values(
            agent_id=legacy_id,
            name="Legacy Flow Skill",
            skill_type="domain",
            content="Monitor HKEX southbound flows and short-selling ratios.",
            version=1,
            created_at=now,
            updated_at=now,
        )
    )

    created = await agent_repo.create_agent_with_skill(
        db,
        name="Modern Normalized Desk",
        description="Created with padded uppercase owner email.",
        skill_name="Modern Lens",
        skill_type="domain",
        skill_content=VALID_SKILL_CONTENT,
        user_email="  DEV@LOCAL\t",
    )

    stored_owner = (
        await db.execute(
            select(agents.c.user_email).where(agents.c.id == created.id)
        )
    ).scalar_one()
    assert stored_owner == "dev@local"

    listed_lower = await agent_repo.list_agents(db, user_email="dev@local")
    listed_mixed = await agent_repo.list_agents(db, user_email="  Dev@LOCAL ")
    assert {a.name for a in listed_lower} == {a.name for a in listed_mixed}
    assert "Legacy Mixed Case Desk" in {a.name for a in listed_lower}
    assert "Modern Normalized Desk" in {a.name for a in listed_lower}
    assert len(listed_lower) == 6

    # Blank email scopes strictly to built-ins only
    blank_list = await agent_repo.list_agents(db, user_email="   ")
    assert len(blank_list) == 4
    assert all(a.is_builtin for a in blank_list)

    # get_agent and get_agent_for_run resolve both legacy & new rows across casing
    legacy_runtime = await agent_repo.get_agent(db, legacy_id, user_email="dev@local")
    assert legacy_runtime is not None
    assert "Legacy Flow Skill" in legacy_runtime.identity_layer

    created_runtime = await agent_repo.get_agent(
        db, created.id, user_email="  Dev@Local "
    )
    assert created_runtime is not None
    assert "Modern Lens" in created_runtime.identity_layer

    run_legacy = await agent_repo.get_agent_for_run(
        db, legacy_id, user_email="DEV@LOCAL"
    )
    assert run_legacy is not None
    assert run_legacy.id == legacy_id

    run_created = await agent_repo.get_agent_for_run(
        db, created.id, user_email="dev@local"
    )
    assert run_created is not None
    assert run_created.id == created.id

    # Blank email never resolves custom agents, while built-ins still resolve
    assert await agent_repo.get_agent(db, legacy_id, user_email="   ") is None
    assert await agent_repo.get_agent_for_run(db, created.id, user_email="  ") is None
    default_builtin = await agent_repo.get_default_agent(db)
    assert (
        await agent_repo.get_agent(db, default_builtin.id, user_email="   ")
        is not None
    )


@pytest.mark.asyncio
async def test_case_insensitive_name_collision_and_cross_user_isolation(
    db: AsyncConnection,
) -> None:
    """Test 2: Rejects case-insensitive built-in/self collisions while isolating other users."""
    with pytest.raises(agent_repo.AgentNameConflictError):
        await agent_repo.create_agent_with_skill(
            db,
            name="  momentum analyst ",
            description="Collides with built-in Momentum Analyst.",
            skill_name="Shadow Skill",
            skill_type="domain",
            skill_content=VALID_SKILL_CONTENT,
            user_email="  Dev@Local ",
        )

    first = await agent_repo.create_agent_with_skill(
        db,
        name="HKEX Catalyst Desk",
        description="Tracks Southbound Stock Connect flows.",
        skill_name="HKEX Lens",
        skill_type="domain",
        skill_content=VALID_SKILL_CONTENT,
        user_email="  Dev@Local ",
    )
    assert first.name == "HKEX Catalyst Desk"

    assert (
        await agent_repo.has_visible_agent_name(
            db, name="  hkex catalyst desk ", user_email="DEV@LOCAL"
        )
        is True
    )
    assert (
        await agent_repo.has_visible_agent_name(
            db, name="   ", user_email="dev@local"
        )
        is False
    )
    assert (
        await agent_repo.has_visible_agent_name(
            db, name="Risk Analyst", user_email="   "
        )
        is True
    )
    assert (
        await agent_repo.has_visible_agent_name(
            db, name="HKEX Catalyst Desk", user_email="   "
        )
        is False
    )

    with pytest.raises(agent_repo.AgentNameConflictError):
        await agent_repo.create_agent_with_skill(
            db,
            name="  hKeX cAtAlYsT dEsK  ",
            description="Same owner with different casing.",
            skill_name="Dup Lens",
            skill_type="domain",
            skill_content=VALID_SKILL_CONTENT,
            user_email="dev@local",
        )

    # A different user can cleanly create a custom agent with the exact same name
    assert (
        await agent_repo.has_visible_agent_name(
            db, name="HKEX Catalyst Desk", user_email="other@local"
        )
        is False
    )
    other_created = await agent_repo.create_agent_with_skill(
        db,
        name="HKEX Catalyst Desk",
        description="Separate user's own desk.",
        skill_name="Other Lens",
        skill_type="domain",
        skill_content=VALID_SKILL_CONTENT,
        user_email="other@local",
    )
    assert other_created.id != first.id
    assert await agent_repo.get_agent(db, first.id, user_email="other@local") is None
    assert (
        await agent_repo.get_agent(db, other_created.id, user_email="dev@local") is None
    )


@pytest.mark.asyncio
async def test_create_agent_validation_guards_and_field_normalization(
    db: AsyncConnection,
) -> None:
    """Test 3: Blank required fields raise ValueError; optional/type fields normalize cleanly."""
    with pytest.raises(ValueError, match="Agent name must not be blank"):
        await agent_repo.create_agent_with_skill(
            db,
            name="   ",
            description="Valid description",
            skill_name="Skill",
            skill_type="domain",
            skill_content=VALID_SKILL_CONTENT,
            user_email="dev@local",
        )

    with pytest.raises(ValueError, match="Skill content must not be blank"):
        await agent_repo.create_agent_with_skill(
            db,
            name="Valid Desk",
            description="Valid description",
            skill_name="Skill",
            skill_type="domain",
            skill_content=" \n\t ",
            user_email="dev@local",
        )

    with pytest.raises(ValueError, match="User email must not be blank"):
        await agent_repo.create_agent_with_skill(
            db,
            name="Valid Desk",
            description="Valid description",
            skill_name="Skill",
            skill_type="domain",
            skill_content=VALID_SKILL_CONTENT,
            user_email="   ",
        )

    trimmed = await agent_repo.create_agent_with_skill(
        db,
        name="  Options Skew Specialist  ",
        description="  Audits implied volatility skew and term structure.  ",
        skill_name="  Volatility Skew Lens  ",
        skill_type="  MACRO  ",
        skill_content="  Monitor IV rank, put/call skew, and dealer gamma shifts.  ",
        user_email="  Dev@Local ",
    )
    assert trimmed.name == "Options Skew Specialist"
    assert (
        trimmed.description == "Audits implied volatility skew and term structure."
    )

    skill_row = (
        await db.execute(
            select(skills.c.name, skills.c.skill_type, skills.c.content).where(
                skills.c.agent_id == trimmed.id
            )
        )
    ).mappings().one()
    assert skill_row["name"] == "Volatility Skew Lens"
    assert skill_row["skill_type"] == "macro"
    assert (
        skill_row["content"]
        == "Monitor IV rank, put/call skew, and dealer gamma shifts."
    )

    # Blank optional fields fall back cleanly to defaults
    defaults_agent = await agent_repo.create_agent_with_skill(
        db,
        name="  Earnings Revision Desk  ",
        description="   ",
        skill_name="   ",
        skill_type="   ",
        skill_content="  Compare quarterly guidance against consensus estimates.  ",
        user_email="dev@local",
    )
    assert defaults_agent.description is None
    default_skill = (
        await db.execute(
            select(skills.c.name, skills.c.skill_type).where(
                skills.c.agent_id == defaults_agent.id
            )
        )
    ).mappings().one()
    assert default_skill["name"] == "Earnings Revision Desk Skill"
    assert default_skill["skill_type"] == "domain"


@pytest.mark.asyncio
async def test_delete_agent_cascades_skills_for_mixed_case_and_legacy_owner_rows(
    db: AsyncConnection,
) -> None:
    """Test 4: delete_agent removes custom & legacy mixed-case rows and cascades skills."""
    created = await agent_repo.create_agent_with_skill(
        db,
        name="Disposable Flow Desk",
        description="Temporary custom desk.",
        skill_name="Flow Skill",
        skill_type="domain",
        skill_content=VALID_SKILL_CONTENT,
        user_email="dev@local",
    )

    assert (
        await agent_repo.delete_agent(db, created.id, user_email="  DEV@LOCAL ")
        is True
    )
    assert await agent_repo.get_agent(db, created.id) is None
    remaining_created_skills = (
        await db.execute(
            select(skills.c.id).where(skills.c.agent_id == created.id)
        )
    ).all()
    assert remaining_created_skills == []
    assert (
        await agent_repo.delete_agent(db, created.id, user_email="dev@local")
        is False
    )

    # Legacy mixed-case/padded owner row with multiple attached skills
    now = datetime.now(timezone.utc)
    legacy_id = int(
        (
            await db.execute(
                insert(agents)
                .values(
                    name="Legacy Padded Owner Desk",
                    description="Seeded before email normalization.",
                    identity_layer="Legacy identity.",
                    is_builtin=False,
                    user_email="  Dev@Local ",
                    created_at=now,
                )
                .returning(agents.c.id)
            )
        ).scalar_one()
    )
    for idx in (1, 2):
        await db.execute(
            insert(skills).values(
                agent_id=legacy_id,
                name=f"Legacy Skill {idx}",
                skill_type="domain",
                content=f"Legacy skill content {idx}",
                version=idx,
                created_at=now,
                updated_at=now,
            )
        )

    assert (
        await agent_repo.delete_agent(db, legacy_id, user_email="dev@local") is True
    )
    assert await agent_repo.get_agent(db, legacy_id) is None
    remaining_legacy_skills = (
        await db.execute(select(skills.c.id).where(skills.c.agent_id == legacy_id))
    ).all()
    assert remaining_legacy_skills == []


@pytest.mark.asyncio
async def test_delete_agent_protects_builtins_other_users_and_blank_email(
    db: AsyncConnection,
) -> None:
    """Test 5: delete_agent refuses built-ins, other users' agents, and blank emails."""
    default_builtin = await agent_repo.get_default_agent(db)
    owner_agent = await agent_repo.create_agent_with_skill(
        db,
        name="Protected Owner Desk",
        description="Owned strictly by dev@local.",
        skill_name="Owner Skill",
        skill_type="domain",
        skill_content=VALID_SKILL_CONTENT,
        user_email="dev@local",
    )

    # Built-in cannot be deleted by any user
    assert (
        await agent_repo.delete_agent(
            db, default_builtin.id, user_email="dev@local"
        )
        is False
    )
    assert await agent_repo.get_agent(db, default_builtin.id) is not None

    # Another user cannot delete dev@local's custom agent or its skills
    assert (
        await agent_repo.delete_agent(
            db, owner_agent.id, user_email="other@local"
        )
        is False
    )
    # Blank/whitespace user_email cannot delete anything
    assert (
        await agent_repo.delete_agent(db, owner_agent.id, user_email="   ")
        is False
    )
    # Non-existent ID returns False cleanly
    assert (
        await agent_repo.delete_agent(db, 999999, user_email="dev@local") is False
    )

    # Verify owner_agent and its attached skill remain completely intact
    intact_agent = await agent_repo.get_agent(
        db, owner_agent.id, user_email="dev@local"
    )
    assert intact_agent is not None
    intact_skills = (
        await db.execute(
            select(skills.c.id).where(skills.c.agent_id == owner_agent.id)
        )
    ).all()
    assert len(intact_skills) == 1
