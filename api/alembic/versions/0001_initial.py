"""initial schema: guilds, module_settings, moderation_cases

Revision ID: 0001
Revises:
Create Date: 2026-11-26

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Native JSONB on Postgres, plain JSON elsewhere (SQLite's "fast setup" mode, or tests).
JsonBlob = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")
# SQLite's autoincrement rowid alias requires an INTEGER (not BIGINT) primary key.
AutoId = sa.BigInteger().with_variant(sa.Integer(), "sqlite")


def upgrade() -> None:
    op.create_table(
        "guilds",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("settings", JsonBlob, nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "module_settings",
        sa.Column("guild_id", sa.BigInteger(), primary_key=True),
        sa.Column("module", sa.String(length=50), primary_key=True),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("config", JsonBlob, nullable=False, server_default="{}"),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "moderation_cases",
        sa.Column("id", AutoId, primary_key=True, autoincrement=True),
        sa.Column("guild_id", sa.BigInteger(), nullable=False),
        sa.Column("case_number", sa.BigInteger(), nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("moderator_id", sa.BigInteger(), nullable=False),
        sa.Column("action", sa.String(length=20), nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("duration_seconds", sa.BigInteger(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        # Declared inline (not via a separate create_unique_constraint) because SQLite
        # can't ALTER a table to add a constraint after the fact.
        sa.UniqueConstraint("guild_id", "case_number", name="uq_moderation_cases_guild_case_number"),
    )
    op.create_index("ix_moderation_cases_guild_id", "moderation_cases", ["guild_id"])
    op.create_index("ix_moderation_cases_user_id", "moderation_cases", ["user_id"])


def downgrade() -> None:
    op.drop_table("moderation_cases")
    op.drop_table("module_settings")
    op.drop_table("guilds")
