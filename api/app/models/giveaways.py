from datetime import datetime, timezone

from sqlalchemy import BigInteger, DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base

# SQLite's autoincrement rowid alias requires an INTEGER (not BIGINT) primary key.
AutoId = BigInteger().with_variant(Integer(), "sqlite")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Giveaway(Base):
    """An invite contest over a fixed time window. Scored from real,
    already-tracked invite_joins rows whose joined_at falls in the window —
    this never touches a member's lifetime invite stats (no resetting).
    """

    __tablename__ = "giveaways"

    id: Mapped[int] = mapped_column(AutoId, primary_key=True, autoincrement=True)
    guild_id: Mapped[int] = mapped_column(BigInteger, index=True)
    status: Mapped[str] = mapped_column(String(20), default="active", server_default="active")  # active | ended | cancelled
    prize: Mapped[str] = mapped_column(Text)
    channel_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    created_by: Mapped[int] = mapped_column(BigInteger)
    # Python-side default, not just server_default: the leaderboard query
    # compares invite_joins.joined_at against this, and SQLite's
    # CURRENT_TIMESTAMP only has 1-second resolution (see invites.py).
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, server_default=func.now())
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    winner_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    winner_invite_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
