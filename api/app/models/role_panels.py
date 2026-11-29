from datetime import datetime, timezone

from sqlalchemy import BigInteger, Boolean, DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.models.guild import JsonBlob
from app.models.invites import AutoId


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class RolePanel(Base):
    """A configurable role-selection message. No DB-level foreign keys here,
    matching the rest of this codebase (invites/giveaways) — cascading
    deletes for groups/options are handled explicitly in the router."""

    __tablename__ = "role_panels"

    id: Mapped[int] = mapped_column(AutoId, primary_key=True, autoincrement=True)
    guild_id: Mapped[int] = mapped_column(BigInteger, index=True)
    channel_id: Mapped[int] = mapped_column(BigInteger)
    message_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(100))
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    embed_config: Mapped[dict] = mapped_column(JsonBlob, default=dict, server_default="{}")
    # draft (not yet published) | published | disabled (published but blocking new interactions) | missing (message was deleted)
    status: Mapped[str] = mapped_column(String(20), default="draft", server_default="draft")
    created_by: Mapped[int] = mapped_column(BigInteger)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, server_default=func.now(), onupdate=_utcnow
    )


class RoleGroup(Base):
    """One self-contained selection group within a panel (its own interaction
    type and selection rules); a panel can have several, rendered together."""

    __tablename__ = "role_groups"

    id: Mapped[int] = mapped_column(AutoId, primary_key=True, autoincrement=True)
    panel_id: Mapped[int] = mapped_column(BigInteger, index=True)
    name: Mapped[str] = mapped_column(String(100))
    interaction_type: Mapped[str] = mapped_column(String(20))  # button | dropdown | reaction
    selection_mode: Mapped[str] = mapped_column(String(20))  # toggle | exclusive | multi
    min_selections: Mapped[int | None] = mapped_column(Integer, nullable=True)
    max_selections: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, server_default=func.now())


class RoleOption(Base):
    """One role a member can pick within a group."""

    __tablename__ = "role_options"

    id: Mapped[int] = mapped_column(AutoId, primary_key=True, autoincrement=True)
    group_id: Mapped[int] = mapped_column(BigInteger, index=True)
    role_id: Mapped[int] = mapped_column(BigInteger, index=True)
    label: Mapped[str] = mapped_column(String(80))
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    emoji: Mapped[str | None] = mapped_column(String(100), nullable=True)
    style: Mapped[str | None] = mapped_column(String(20), nullable=True)  # button style; ignored for dropdown/reaction
    requires_role_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    conflicts_with_role_ids: Mapped[list] = mapped_column(JsonBlob, default=list, server_default="[]")
    max_members: Mapped[int | None] = mapped_column(Integer, nullable=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    sort_order: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, server_default=func.now())


class RoleAssignment(Base):
    """Append-only log of every add/remove; current holders of an option are
    derived from the latest row per user rather than a separate live table,
    so there's one source of truth and no sync-drift to worry about."""

    __tablename__ = "role_assignments"

    id: Mapped[int] = mapped_column(AutoId, primary_key=True, autoincrement=True)
    guild_id: Mapped[int] = mapped_column(BigInteger, index=True)
    panel_id: Mapped[int] = mapped_column(BigInteger, index=True)
    option_id: Mapped[int] = mapped_column(BigInteger, index=True)
    role_id: Mapped[int] = mapped_column(BigInteger)
    user_id: Mapped[int] = mapped_column(BigInteger, index=True)
    action: Mapped[str] = mapped_column(String(10))  # added | removed
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, server_default=func.now())


class RolePanelSettings(Base):
    """Per-guild settings for the whole reaction-roles feature (currently just
    the optional assignment-log channel)."""

    __tablename__ = "role_panel_settings"

    guild_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    logging_channel_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, server_default=func.now(), onupdate=_utcnow
    )
