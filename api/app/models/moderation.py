from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base

# SQLite's autoincrement rowid alias requires an INTEGER (not BIGINT) primary
# key; Postgres gets the real BIGINT/BIGSERIAL. Only matters for the PK.
AutoId = BigInteger().with_variant(Integer(), "sqlite")


class ModerationCase(Base):
    __tablename__ = "moderation_cases"

    id: Mapped[int] = mapped_column(AutoId, primary_key=True, autoincrement=True)
    guild_id: Mapped[int] = mapped_column(BigInteger, index=True)
    # Sequential per-guild case number shown to staff (#1, #2, ...), distinct from the global id.
    case_number: Mapped[int] = mapped_column(BigInteger)
    user_id: Mapped[int] = mapped_column(BigInteger, index=True)
    moderator_id: Mapped[int] = mapped_column(BigInteger)
    action: Mapped[str] = mapped_column(String(20))
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    duration_seconds: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    # Warnings can be "cleared" (set inactive) without erasing the audit trail.
    # Other actions stay active=true permanently; it's only meaningful for warns.
    active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
