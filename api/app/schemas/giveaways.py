from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

GiveawayStatus = Literal["active", "ended", "cancelled"]


class GiveawayCreate(BaseModel):
    guild_id: int
    prize: str
    ends_at: datetime
    channel_id: int | None = None
    created_by: int


class GiveawayOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    guild_id: int
    status: GiveawayStatus
    prize: str
    channel_id: int | None
    created_by: int
    started_at: datetime
    ends_at: datetime
    ended_at: datetime | None
    winner_id: int | None
    winner_invite_count: int | None


class GiveawayLeaderboardEntry(BaseModel):
    user_id: int
    invite_count: int


class GiveawayEndResult(BaseModel):
    giveaway: GiveawayOut
    leaderboard: list[GiveawayLeaderboardEntry]
