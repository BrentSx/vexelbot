from datetime import datetime, timezone

from sqlalchemy import BigInteger, Boolean, DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base

# SQLite's autoincrement rowid alias requires an INTEGER (not BIGINT) primary key.
AutoId = BigInteger().with_variant(Integer(), "sqlite")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class InviteBonus(Base):
    """One manual adjustment from /invite-add or /invite-remove (amount can be negative)."""

    __tablename__ = "invite_bonuses"

    id: Mapped[int] = mapped_column(AutoId, primary_key=True, autoincrement=True)
    guild_id: Mapped[int] = mapped_column(BigInteger, index=True)
    user_id: Mapped[int] = mapped_column(BigInteger, index=True)
    amount: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[int] = mapped_column(BigInteger)
    # Python-side default (not just server_default): comparisons like
    # "created_at > reset_at" need sub-second precision, and SQLite's
    # CURRENT_TIMESTAMP only has 1-second resolution.
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, server_default=func.now())


class InviteStatReset(Base):
    """Marks when a member's stats were last reset; stats only count data after reset_at."""

    __tablename__ = "invite_stat_resets"

    guild_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    user_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    reset_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, server_default=func.now())
    reset_by: Mapped[int] = mapped_column(BigInteger)


class Invite(Base):
    """Cached invite metadata. NOT YET POPULATED: Vexel's API/gateway don't expose invite
    creation, listing, deletion, or usage counts, so nothing writes to this table today.
    It exists so real tracking can be turned on later without a new migration — see
    bot/src/commands/invites/ for the user-facing explanation of what's unavailable."""

    __tablename__ = "invites"

    guild_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    code: Mapped[str] = mapped_column(String(32), primary_key=True)
    inviter_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    uses: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    max_uses: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_vanity: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    deleted: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class InviteJoin(Base):
    """One member's join (and later, leave) attributed to an invite. NOT YET POPULATED,
    for the same reason as Invite above — kept ready for when Vexel adds invite support."""

    __tablename__ = "invite_joins"

    id: Mapped[int] = mapped_column(AutoId, primary_key=True, autoincrement=True)
    guild_id: Mapped[int] = mapped_column(BigInteger, index=True)
    member_id: Mapped[int] = mapped_column(BigInteger, index=True)
    inviter_id: Mapped[int | None] = mapped_column(BigInteger, index=True, nullable=True)
    invite_code: Mapped[str | None] = mapped_column(String(32), nullable=True)
    join_type: Mapped[str] = mapped_column(String(20))  # normal | vanity | unknown
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, server_default=func.now())
    left_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    fake: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
