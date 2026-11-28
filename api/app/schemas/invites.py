from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

InviteJoinType = Literal["normal", "vanity", "unknown"]


class InviteBonusCreate(BaseModel):
    guild_id: int
    user_id: int
    amount: int = Field(description="Positive to add, negative to remove")
    reason: str | None = None
    created_by: int


class InviteBonusOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    guild_id: int
    user_id: int
    amount: int
    reason: str | None
    created_by: int
    created_at: datetime


class InviteStatsOut(BaseModel):
    guild_id: int
    user_id: int
    regular: int
    left: int
    fake: int
    active: int
    bonus: int
    total: int


class InviteResetRequest(BaseModel):
    guild_id: int
    user_id: int
    reset_by: int


class InviteResetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    guild_id: int
    user_id: int
    reset_at: datetime
    reset_by: int


class InviteJoinOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    guild_id: int
    member_id: int
    inviter_id: int | None
    invite_code: str | None
    join_type: str
    joined_at: datetime
    left_at: datetime | None
    fake: bool


class InviteInfoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    guild_id: int
    code: str
    inviter_id: int | None
    uses: int
    max_uses: int | None
    created_at: datetime | None
    expires_at: datetime | None
    is_vanity: bool


class InviteUpsert(BaseModel):
    inviter_id: int | None = None
    uses: int = 0
    max_uses: int | None = None
    created_at: datetime | None = None
    expires_at: datetime | None = None
    is_vanity: bool = False


class InviteJoinCreate(BaseModel):
    guild_id: int
    member_id: int
    inviter_id: int | None = None
    invite_code: str | None = None
    join_type: InviteJoinType = "unknown"
