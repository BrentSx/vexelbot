"""reaction roles: panels, groups, options, assignment log, per-guild settings

Revision ID: 0005
Revises: 0004
Create Date: 2026-11-29

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0005"
down_revision: Union[str, None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

AutoId = sa.BigInteger().with_variant(sa.Integer(), "sqlite")
JsonBlob = sa.JSON()


def upgrade() -> None:
    op.create_table(
        "role_panels",
        sa.Column("id", AutoId, primary_key=True, autoincrement=True),
        sa.Column("guild_id", sa.BigInteger(), nullable=False),
        sa.Column("channel_id", sa.BigInteger(), nullable=False),
        sa.Column("message_id", sa.BigInteger(), nullable=True),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("embed_config", JsonBlob, nullable=False, server_default="{}"),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="draft"),
        sa.Column("created_by", sa.BigInteger(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_role_panels_guild_id", "role_panels", ["guild_id"])
    op.create_index("ix_role_panels_message_id", "role_panels", ["message_id"])

    op.create_table(
        "role_groups",
        sa.Column("id", AutoId, primary_key=True, autoincrement=True),
        sa.Column("panel_id", sa.BigInteger(), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("interaction_type", sa.String(length=20), nullable=False),
        sa.Column("selection_mode", sa.String(length=20), nullable=False),
        sa.Column("min_selections", sa.Integer(), nullable=True),
        sa.Column("max_selections", sa.Integer(), nullable=True),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_role_groups_panel_id", "role_groups", ["panel_id"])

    op.create_table(
        "role_options",
        sa.Column("id", AutoId, primary_key=True, autoincrement=True),
        sa.Column("group_id", sa.BigInteger(), nullable=False),
        sa.Column("role_id", sa.BigInteger(), nullable=False),
        sa.Column("label", sa.String(length=80), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("emoji", sa.String(length=100), nullable=True),
        sa.Column("style", sa.String(length=20), nullable=True),
        sa.Column("requires_role_id", sa.BigInteger(), nullable=True),
        sa.Column("conflicts_with_role_ids", JsonBlob, nullable=False, server_default="[]"),
        sa.Column("max_members", sa.Integer(), nullable=True),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_role_options_group_id", "role_options", ["group_id"])
    op.create_index("ix_role_options_role_id", "role_options", ["role_id"])

    op.create_table(
        "role_assignments",
        sa.Column("id", AutoId, primary_key=True, autoincrement=True),
        sa.Column("guild_id", sa.BigInteger(), nullable=False),
        sa.Column("panel_id", sa.BigInteger(), nullable=False),
        sa.Column("option_id", sa.BigInteger(), nullable=False),
        sa.Column("role_id", sa.BigInteger(), nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("action", sa.String(length=10), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_role_assignments_guild_id", "role_assignments", ["guild_id"])
    op.create_index("ix_role_assignments_option_id", "role_assignments", ["option_id"])
    op.create_index("ix_role_assignments_user_id", "role_assignments", ["user_id"])

    op.create_table(
        "role_panel_settings",
        sa.Column("guild_id", sa.BigInteger(), primary_key=True),
        sa.Column("logging_channel_id", sa.BigInteger(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("role_panel_settings")
    op.drop_table("role_assignments")
    op.drop_table("role_options")
    op.drop_table("role_groups")
    op.drop_table("role_panels")
