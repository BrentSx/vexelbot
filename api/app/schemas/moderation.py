from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

ModerationAction = Literal[
    "ban", "unban", "kick", "timeout", "untimeout", "warn", "purge", "slowmode", "lock", "unlock"
]


class ModerationCaseCreate(BaseModel):
    guild_id: int
    user_id: int
    moderator_id: int
    action: ModerationAction
    reason: str | None = None
    duration_seconds: int | None = Field(default=None, ge=1)


class ModerationCaseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    guild_id: int
    case_number: int
    user_id: int
    moderator_id: int
    action: str
    reason: str | None
    duration_seconds: int | None
    active: bool
    created_at: datetime


class ClearWarningsOut(BaseModel):
    cleared: int
