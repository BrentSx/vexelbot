"""invite bonus/reset tables, plus unpopulated invite/invite_join tables for later

Revision ID: 0003
Revises: 0002
Create Date: 2026-11-28

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003"
down_revision: Union[str, None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

AutoId = sa.BigInteger().with_variant(sa.Integer(), "sqlite")


def upgrade() -> None:
    op.create_table(
        "invite_bonuses",
        sa.Column("id", AutoId, primary_key=True, autoincrement=True),
        sa.Column("guild_id", sa.BigInteger(), nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("amount", sa.Integer(), nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("created_by", sa.BigInteger(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_invite_bonuses_guild_id", "invite_bonuses", ["guild_id"])
    op.create_index("ix_invite_bonuses_user_id", "invite_bonuses", ["user_id"])

    op.create_table(
        "invite_stat_resets",
        sa.Column("guild_id", sa.BigInteger(), primary_key=True),
        sa.Column("user_id", sa.BigInteger(), primary_key=True),
        sa.Column("reset_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("reset_by", sa.BigInteger(), nullable=False),
    )

    # Not yet populated by anything — Vexel's API/gateway don't expose invite
    # data (no .../invites routes, no INVITE_CREATE/INVITE_DELETE events).
    # Created now so real tracking can be wired up later with no new migration.
    op.create_table(
        "invites",
        sa.Column("guild_id", sa.BigInteger(), primary_key=True),
        sa.Column("code", sa.String(length=32), primary_key=True),
        sa.Column("inviter_id", sa.BigInteger(), nullable=True),
        sa.Column("uses", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("max_uses", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_vanity", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("deleted", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    op.create_table(
        "invite_joins",
        sa.Column("id", AutoId, primary_key=True, autoincrement=True),
        sa.Column("guild_id", sa.BigInteger(), nullable=False),
        sa.Column("member_id", sa.BigInteger(), nullable=False),
        sa.Column("inviter_id", sa.BigInteger(), nullable=True),
        sa.Column("invite_code", sa.String(length=32), nullable=True),
        sa.Column("join_type", sa.String(length=20), nullable=False),
        sa.Column("joined_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("left_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("fake", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_invite_joins_guild_id", "invite_joins", ["guild_id"])
    op.create_index("ix_invite_joins_member_id", "invite_joins", ["member_id"])
    op.create_index("ix_invite_joins_inviter_id", "invite_joins", ["inviter_id"])


def downgrade() -> None:
    op.drop_table("invite_joins")
    op.drop_table("invites")
    op.drop_table("invite_stat_resets")
    op.drop_table("invite_bonuses")
