"""Repository helpers for MarketPulse analyst agents."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import delete, func, insert, or_, select, update
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine

from app.core.builtin_agents import BUILTIN_AGENTS, DEFAULT_AGENT_NAME
from app.db.tables import agents, skills
from app.schemas.agents import AgentRuntimeSchema, AgentSummarySchema


class AgentNameConflictError(Exception):
    """Raised when a custom agent name collides case-insensitively with a visible agent."""


def _normalize_email(email: str | None) -> str:
    """Return canonical trimmed lowercase email address."""
    return (email or "").strip().lower()


def _email_match(norm_email: str) -> Any:
    """Case- and whitespace-insensitive match predicate for agents.user_email."""
    return func.lower(func.trim(agents.c.user_email)) == norm_email


def _normalize_ts(value: Any) -> str:
    if value is None:
        return ""
    return value.isoformat() if hasattr(value, "isoformat") else str(value)


def _row_to_runtime(row: Any, *, identity_layer: str | None = None) -> AgentRuntimeSchema:
    data = dict(row)
    data["created_at"] = _normalize_ts(data.get("created_at"))
    updated = _normalize_ts(data.get("updated_at"))
    data["updated_at"] = updated or None
    data["identity_layer"] = identity_layer if identity_layer is not None else data.get("identity_layer") or ""
    return AgentRuntimeSchema.model_validate(data)


def _runtime_to_summary(agent: AgentRuntimeSchema) -> AgentSummarySchema:
    return AgentSummarySchema.model_validate(agent.model_dump(exclude={"identity_layer"}))


def _agent_columns() -> tuple[Any, ...]:
    return (
        agents.c.id,
        agents.c.name,
        agents.c.description,
        agents.c.identity_layer,
        agents.c.is_builtin,
        agents.c.created_at,
        agents.c.updated_at,
    )


async def _skill_rows_for_agent(db: AsyncConnection, agent_id: int) -> list[Any]:
    return (
        await db.execute(
            select(
                skills.c.name,
                skills.c.skill_type,
                skills.c.content,
                skills.c.version,
            )
            .where(skills.c.agent_id == agent_id)
            .order_by(skills.c.id.asc())
        )
    ).mappings().all()


def _compose_identity_layer(base_identity: str | None, skill_rows: list[Any]) -> str:
    parts: list[str] = []
    if base_identity and base_identity.strip():
        parts.append(base_identity.strip())

    if skill_rows:
        skill_docs = []
        for row in skill_rows:
            skill_docs.append(
                f"### {row['name']} v{row['version']} ({row['skill_type']})\n"
                f"{str(row['content']).strip()}"
            )
        parts.append(
            "## Attached Analyst Skills\n"
            "Use these skills as the agent's specialist lens. They change emphasis, "
            "not the MarketPulse evidence standard or output schema.\n\n"
            + "\n\n".join(skill_docs)
        )

    return "\n\n".join(parts)


async def _row_to_runtime_with_skills(db: AsyncConnection, row: Any) -> AgentRuntimeSchema:
    skill_rows = await _skill_rows_for_agent(db, int(row["id"]))
    identity_layer = _compose_identity_layer(row.get("identity_layer"), skill_rows)
    return _row_to_runtime(row, identity_layer=identity_layer)


async def ensure_builtin_agents(db: AsyncConnection) -> None:
    """Create or refresh the built-in agent rows idempotently."""
    now = datetime.now(timezone.utc)
    for definition in BUILTIN_AGENTS:
        existing = (
            await db.execute(
                select(agents.c.id).where(agents.c.name == definition.name)
            )
        ).scalar_one_or_none()

        values = {
            "description": definition.description,
            "identity_layer": definition.identity_layer,
            "is_builtin": True,
        }
        if existing is None:
            await db.execute(
                insert(agents).values(
                    name=definition.name,
                    created_at=now,
                    **values,
                )
            )
        else:
            await db.execute(
                update(agents)
                .where(agents.c.id == existing)
                .values(updated_at=now, **values)
            )


async def ensure_builtin_agents_for_engine(engine: AsyncEngine) -> None:
    """Seed built-in agents during FastAPI startup."""
    async with engine.begin() as db:
        await ensure_builtin_agents(db)


async def list_agents(
    db: AsyncConnection,
    user_email: str | None = None,
) -> list[AgentSummarySchema]:
    await ensure_builtin_agents(db)
    stmt = select(*_agent_columns())
    if user_email is not None:
        # Per-user isolation (case/whitespace-hardened superset of
        # `agents.c.user_email == user_email`): only shared built-ins plus this
        # user's own custom agents. Legacy orphan agents and blank emails stay
        # restricted to built-ins only.
        norm_email = _normalize_email(user_email)
        if not norm_email:
            stmt = stmt.where(agents.c.is_builtin.is_(True))
        else:
            stmt = stmt.where(
                or_(agents.c.is_builtin.is_(True), _email_match(norm_email))
            )
    stmt = stmt.order_by(agents.c.is_builtin.desc(), agents.c.id.asc())
    rows = (await db.execute(stmt)).mappings().all()
    return [_runtime_to_summary(_row_to_runtime(row)) for row in rows]


async def get_agent(
    db: AsyncConnection,
    agent_id: int,
    user_email: str | None = None,
) -> AgentRuntimeSchema | None:
    await ensure_builtin_agents(db)
    stmt = select(*_agent_columns()).where(agents.c.id == agent_id)
    if user_email is not None:
        # Only resolve built-ins or agents the caller owns (case/whitespace-
        # hardened superset of `agents.c.user_email == user_email`); other
        # users' agents are treated as if they do not exist, and blank emails
        # only resolve built-ins.
        norm_email = _normalize_email(user_email)
        if not norm_email:
            stmt = stmt.where(agents.c.is_builtin.is_(True))
        else:
            stmt = stmt.where(
                or_(agents.c.is_builtin.is_(True), _email_match(norm_email))
            )
    row = (await db.execute(stmt)).mappings().first()
    return await _row_to_runtime_with_skills(db, row) if row else None


async def get_default_agent(db: AsyncConnection) -> AgentRuntimeSchema:
    await ensure_builtin_agents(db)
    row = (
        await db.execute(
            select(*_agent_columns()).where(agents.c.name == DEFAULT_AGENT_NAME)
        )
    ).mappings().one()
    return await _row_to_runtime_with_skills(db, row)


async def has_visible_agent_name(
    db: AsyncConnection,
    *,
    name: str,
    user_email: str,
) -> bool:
    """Return True if ``name`` matches any built-in or caller-owned agent name
    case-insensitively (ignoring surrounding whitespace)."""
    await ensure_builtin_agents(db)
    target = (name or "").strip().lower()
    if not target:
        return False
    # Case- and whitespace-hardened owner match (superset of
    # `agents.c.user_email == user_email`).
    norm_email = _normalize_email(user_email)
    scope_clause = (
        or_(agents.c.is_builtin.is_(True), _email_match(norm_email))
        if norm_email
        else agents.c.is_builtin.is_(True)
    )
    rows = (
        await db.execute(select(agents.c.name).where(scope_clause))
    ).scalars().all()
    return any(str(existing).strip().lower() == target for existing in rows)


async def create_agent_with_skill(
    db: AsyncConnection,
    *,
    name: str,
    description: str | None,
    skill_name: str | None,
    skill_type: str,
    skill_content: str,
    user_email: str,
) -> AgentSummarySchema:
    """Create a custom analyst agent and attach its first domain skill.

    The agent is owned by normalized ``user_email`` and is visible only to that
    user. Rejects blank required inputs with ``ValueError`` and
    case-insensitive name collisions against built-in agents or the caller's
    existing custom agents before inserting.
    """
    owner_email = _normalize_email(user_email)
    if not owner_email:
        raise ValueError("User email must not be blank.")
    cleaned_name = (name or "").strip()
    if not cleaned_name:
        raise ValueError("Agent name must not be blank.")
    cleaned_content = (skill_content or "").strip()
    if not cleaned_content:
        raise ValueError("Skill content must not be blank.")
    cleaned_description = (
        description.strip() or None if isinstance(description, str) else None
    )
    cleaned_skill_name = (skill_name or "").strip() or f"{cleaned_name} Skill"
    cleaned_skill_type = (skill_type or "").strip().lower() or "domain"

    await ensure_builtin_agents(db)
    if await has_visible_agent_name(db, name=cleaned_name, user_email=owner_email):
        raise AgentNameConflictError(f"Agent {cleaned_name!r} already exists.")

    now = datetime.now(timezone.utc)
    identity_layer = (
        f"You are {cleaned_name}, a custom MarketPulse analyst. Apply the attached "
        "skill as your specialty lens while staying evidence-gated, source-aware, "
        "and conservative."
    )
    agent_id = (
        await db.execute(
            insert(agents)
            .values(
                name=cleaned_name,
                description=cleaned_description,
                identity_layer=identity_layer,
                is_builtin=False,
                user_email=owner_email,
                created_at=now,
            )
            .returning(agents.c.id)
        )
    ).scalar_one()

    await db.execute(
        insert(skills).values(
            agent_id=agent_id,
            name=cleaned_skill_name,
            skill_type=cleaned_skill_type,
            content=cleaned_content,
            version=1,
            created_at=now,
            updated_at=now,
        )
    )

    agent = await get_agent(db, int(agent_id))
    if agent is None:
        raise RuntimeError("Created agent could not be loaded.")
    return _runtime_to_summary(agent)


async def get_agent_for_run(
    db: AsyncConnection,
    agent_id: int | None,
    user_email: str | None = None,
) -> AgentRuntimeSchema | None:
    """Resolve an optional request agent id to the runtime agent config.

    When ``user_email`` is supplied, only built-in agents or agents owned by
    that user resolve; another user's agent is treated as not found.
    """
    if agent_id is None:
        return await get_default_agent(db)
    return await get_agent(db, agent_id, user_email=user_email)


async def delete_agent(
    db: AsyncConnection,
    agent_id: int,
    *,
    user_email: str,
) -> bool:
    """Delete a user's own custom agent and its skills.

    Returns ``True`` when a row was deleted.  Built-in agents and agents owned
    by a different user are never deleted (and return ``False`` so the caller
    can respond with 404 without revealing whether the agent exists).
    """
    owner_email = _normalize_email(user_email)
    if not owner_email:
        return False

    await ensure_builtin_agents(db)
    row = (
        await db.execute(
            select(agents.c.id, agents.c.is_builtin, agents.c.user_email).where(
                agents.c.id == agent_id
            )
        )
    ).mappings().first()

    # Normalized owner check (hardened superset of `row["user_email"] != user_email`)
    if (
        row is None
        or row["is_builtin"]
        or _normalize_email(row["user_email"]) != owner_email
    ):
        return False

    await db.execute(delete(skills).where(skills.c.agent_id == agent_id))
    await db.execute(delete(agents).where(agents.c.id == agent_id))
    return True