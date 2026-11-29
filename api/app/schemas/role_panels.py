from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

InteractionType = Literal["button", "dropdown", "reaction"]
SelectionMode = Literal["toggle", "exclusive", "multi"]
PanelStatus = Literal["draft", "published", "disabled", "missing"]
ButtonStyle = Literal["primary", "secondary", "success", "danger"]


class RolePanelCreate(BaseModel):
    guild_id: int
    channel_id: int
    name: str
    description: str | None = None
    created_by: int


class RolePanelUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    embed_config: dict | None = None
    status: PanelStatus | None = None


class RolePanelPublish(BaseModel):
    message_id: int


class RolePanelOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    guild_id: int
    channel_id: int
    message_id: int | None
    name: str
    description: str | None
    embed_config: dict
    status: PanelStatus
    created_by: int
    created_at: datetime
    updated_at: datetime


class RoleGroupCreate(BaseModel):
    name: str
    interaction_type: InteractionType
    selection_mode: SelectionMode
    min_selections: int | None = None
    max_selections: int | None = None


class RoleGroupUpdate(BaseModel):
    name: str | None = None
    selection_mode: SelectionMode | None = None
    min_selections: int | None = None
    max_selections: int | None = None


class RoleGroupOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    panel_id: int
    name: str
    interaction_type: InteractionType
    selection_mode: SelectionMode
    min_selections: int | None
    max_selections: int | None
    sort_order: int


class RoleOptionCreate(BaseModel):
    role_id: int
    label: str
    description: str | None = None
    emoji: str | None = None
    style: ButtonStyle | None = None
    requires_role_id: int | None = None
    conflicts_with_role_ids: list[int] = []
    max_members: int | None = None


class RoleOptionUpdate(BaseModel):
    label: str | None = None
    description: str | None = None
    emoji: str | None = None
    style: ButtonStyle | None = None
    requires_role_id: int | None = None
    conflicts_with_role_ids: list[int] | None = None
    max_members: int | None = None
    enabled: bool | None = None


class RoleOptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    group_id: int
    role_id: int
    label: str
    description: str | None
    emoji: str | None
    style: str | None
    requires_role_id: int | None
    conflicts_with_role_ids: list[int]
    max_members: int | None
    enabled: bool
    sort_order: int


class RoleGroupWithOptions(RoleGroupOut):
    options: list[RoleOptionOut]


class RolePanelWithDetails(RolePanelOut):
    groups: list[RoleGroupWithOptions]


class RolePanelSettingsUpdate(BaseModel):
    logging_channel_id: int | None = None


class RolePanelSettingsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    guild_id: int
    logging_channel_id: int | None


ToggleDirection = Literal["toggle", "add", "remove"]


class ToggleRequest(BaseModel):
    user_id: int
    member_role_ids: list[int] = []
    # Buttons flip based on current state ("toggle"); a reaction add/remove
    # event is one-directional and must not flip the other way just because
    # the member happened to already/not-yet hold the role.
    direction: ToggleDirection = "toggle"


class SelectRequest(BaseModel):
    user_id: int
    member_role_ids: list[int] = []
    selected_option_ids: list[int] = []


class SelectionResult(BaseModel):
    blocked: bool
    message: str
    to_add: list[int] = []
    to_remove: list[int] = []
