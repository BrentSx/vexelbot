from datetime import datetime

from pydantic import BaseModel, ConfigDict


class ModuleSettingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    guild_id: int
    module: str
    enabled: bool
    config: dict


class ModuleSettingUpdate(BaseModel):
    enabled: bool | None = None
    config: dict | None = None


class GuildOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    settings: dict
    created_at: datetime


class GuildUpsert(BaseModel):
    id: int
    name: str


class GuildSettingsPatch(BaseModel):
    """Shallow-merged into Guild.settings, e.g. {"staff_roles": {...}}, {"welcome": {...}}."""

    settings: dict
