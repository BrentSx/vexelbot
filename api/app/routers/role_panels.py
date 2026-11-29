from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.security import require_internal_token
from app.models.role_panels import RoleAssignment, RoleGroup, RoleOption, RolePanel, RolePanelSettings
from app.schemas.role_panels import (
    RoleGroupCreate,
    RoleGroupOut,
    RoleGroupUpdate,
    RoleGroupWithOptions,
    RoleOptionCreate,
    RoleOptionOut,
    RoleOptionUpdate,
    RolePanelCreate,
    RolePanelOut,
    RolePanelPublish,
    RolePanelSettingsOut,
    RolePanelSettingsUpdate,
    RolePanelUpdate,
    RolePanelWithDetails,
    SelectionResult,
    SelectRequest,
    ToggleRequest,
)

router = APIRouter(prefix="/role-panels", tags=["role-panels"], dependencies=[Depends(require_internal_token)])


async def _current_holder_count(db: AsyncSession, option_id: int, exclude_user_id: int | None = None) -> int:
    """Current holders of an option, derived from the latest assignment row
    per user (ordered by id, which is reliably insertion-order — unlike
    created_at, which can tie at SQLite's 1-second resolution)."""
    stmt = select(RoleAssignment).where(RoleAssignment.option_id == option_id).order_by(RoleAssignment.id)
    rows = list((await db.execute(stmt)).scalars().all())
    latest: dict[int, str] = {}
    for row in rows:
        latest[row.user_id] = row.action
    return sum(1 for uid, action in latest.items() if action == "added" and uid != exclude_user_id)


async def _load_panel_with_details(db: AsyncSession, panel: RolePanel) -> RolePanelWithDetails:
    groups_stmt = select(RoleGroup).where(RoleGroup.panel_id == panel.id).order_by(RoleGroup.sort_order, RoleGroup.id)
    groups = list((await db.execute(groups_stmt)).scalars().all())

    groups_out = []
    for group in groups:
        options_stmt = (
            select(RoleOption).where(RoleOption.group_id == group.id).order_by(RoleOption.sort_order, RoleOption.id)
        )
        options = list((await db.execute(options_stmt)).scalars().all())
        groups_out.append(
            RoleGroupWithOptions(
                **RoleGroupOut.model_validate(group).model_dump(),
                options=[RoleOptionOut.model_validate(o) for o in options],
            )
        )

    return RolePanelWithDetails(**RolePanelOut.model_validate(panel).model_dump(), groups=groups_out)


# ---- Panels ----------------------------------------------------------------


@router.post("", response_model=RolePanelOut, status_code=201)
async def create_panel(body: RolePanelCreate, db: AsyncSession = Depends(get_db)) -> RolePanel:
    panel = RolePanel(**body.model_dump())
    db.add(panel)
    await db.commit()
    await db.refresh(panel)
    return panel


@router.get("/guild/{guild_id}", response_model=list[RolePanelOut])
async def list_panels(guild_id: int, db: AsyncSession = Depends(get_db)) -> list[RolePanel]:
    stmt = select(RolePanel).where(RolePanel.guild_id == guild_id).order_by(RolePanel.created_at.desc())
    return list((await db.execute(stmt)).scalars().all())


@router.get("/panel/{panel_id}", response_model=RolePanelWithDetails)
async def get_panel(panel_id: int, db: AsyncSession = Depends(get_db)) -> RolePanelWithDetails:
    panel = await db.get(RolePanel, panel_id)
    if panel is None:
        raise HTTPException(status_code=404, detail="Panel not found")
    return await _load_panel_with_details(db, panel)


@router.get("/message/{guild_id}/{message_id}", response_model=RolePanelWithDetails)
async def get_panel_by_message(guild_id: int, message_id: int, db: AsyncSession = Depends(get_db)) -> RolePanelWithDetails:
    """Reverse lookup used by the bot for reaction add/remove events, which
    only carry a message id."""
    stmt = select(RolePanel).where(RolePanel.guild_id == guild_id, RolePanel.message_id == message_id)
    panel = (await db.execute(stmt)).scalar_one_or_none()
    if panel is None:
        raise HTTPException(status_code=404, detail="No panel found for that message")
    return await _load_panel_with_details(db, panel)


@router.patch("/panel/{panel_id}", response_model=RolePanelOut)
async def update_panel(panel_id: int, body: RolePanelUpdate, db: AsyncSession = Depends(get_db)) -> RolePanel:
    panel = await db.get(RolePanel, panel_id)
    if panel is None:
        raise HTTPException(status_code=404, detail="Panel not found")

    data = body.model_dump(exclude_unset=True)
    embed_patch = data.pop("embed_config", None)
    if embed_patch is not None:
        panel.embed_config = {**panel.embed_config, **embed_patch}
    for field, value in data.items():
        setattr(panel, field, value)

    await db.commit()
    await db.refresh(panel)
    return panel


@router.post("/panel/{panel_id}/publish", response_model=RolePanelOut)
async def publish_panel(panel_id: int, body: RolePanelPublish, db: AsyncSession = Depends(get_db)) -> RolePanel:
    panel = await db.get(RolePanel, panel_id)
    if panel is None:
        raise HTTPException(status_code=404, detail="Panel not found")
    panel.message_id = body.message_id
    panel.status = "published"
    await db.commit()
    await db.refresh(panel)
    return panel


@router.delete("/panel/{panel_id}", status_code=204)
async def delete_panel(panel_id: int, db: AsyncSession = Depends(get_db)) -> None:
    group_ids_stmt = select(RoleGroup.id).where(RoleGroup.panel_id == panel_id)
    group_ids = [row[0] for row in (await db.execute(group_ids_stmt)).all()]
    if group_ids:
        await db.execute(delete(RoleOption).where(RoleOption.group_id.in_(group_ids)))
        await db.execute(delete(RoleGroup).where(RoleGroup.panel_id == panel_id))
    await db.execute(delete(RolePanel).where(RolePanel.id == panel_id))
    await db.commit()


# ---- Groups -----------------------------------------------------------------


@router.post("/panel/{panel_id}/groups", response_model=RoleGroupOut, status_code=201)
async def create_group(panel_id: int, body: RoleGroupCreate, db: AsyncSession = Depends(get_db)) -> RoleGroup:
    panel = await db.get(RolePanel, panel_id)
    if panel is None:
        raise HTTPException(status_code=404, detail="Panel not found")

    sort_order = (await db.execute(select(func.count()).select_from(RoleGroup).where(RoleGroup.panel_id == panel_id))).scalar_one()
    group = RoleGroup(panel_id=panel_id, sort_order=sort_order, **body.model_dump())
    db.add(group)
    await db.commit()
    await db.refresh(group)
    return group


@router.patch("/groups/{group_id}", response_model=RoleGroupOut)
async def update_group(group_id: int, body: RoleGroupUpdate, db: AsyncSession = Depends(get_db)) -> RoleGroup:
    group = await db.get(RoleGroup, group_id)
    if group is None:
        raise HTTPException(status_code=404, detail="Group not found")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(group, field, value)
    await db.commit()
    await db.refresh(group)
    return group


@router.delete("/groups/{group_id}", status_code=204)
async def delete_group(group_id: int, db: AsyncSession = Depends(get_db)) -> None:
    await db.execute(delete(RoleOption).where(RoleOption.group_id == group_id))
    await db.execute(delete(RoleGroup).where(RoleGroup.id == group_id))
    await db.commit()


# ---- Options -----------------------------------------------------------------


@router.post("/groups/{group_id}/options", response_model=RoleOptionOut, status_code=201)
async def create_option(group_id: int, body: RoleOptionCreate, db: AsyncSession = Depends(get_db)) -> RoleOption:
    group = await db.get(RoleGroup, group_id)
    if group is None:
        raise HTTPException(status_code=404, detail="Group not found")

    sort_order = (await db.execute(select(func.count()).select_from(RoleOption).where(RoleOption.group_id == group_id))).scalar_one()
    option = RoleOption(group_id=group_id, sort_order=sort_order, **body.model_dump())
    db.add(option)
    await db.commit()
    await db.refresh(option)
    return option


@router.patch("/options/{option_id}", response_model=RoleOptionOut)
async def update_option(option_id: int, body: RoleOptionUpdate, db: AsyncSession = Depends(get_db)) -> RoleOption:
    option = await db.get(RoleOption, option_id)
    if option is None:
        raise HTTPException(status_code=404, detail="Option not found")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(option, field, value)
    await db.commit()
    await db.refresh(option)
    return option


@router.delete("/options/{option_id}", status_code=204)
async def delete_option(option_id: int, db: AsyncSession = Depends(get_db)) -> None:
    await db.execute(delete(RoleOption).where(RoleOption.id == option_id))
    await db.commit()


# ---- Settings -----------------------------------------------------------------


@router.get("/settings/{guild_id}", response_model=RolePanelSettingsOut)
async def get_settings(guild_id: int, db: AsyncSession = Depends(get_db)) -> RolePanelSettingsOut:
    settings = await db.get(RolePanelSettings, guild_id)
    if settings is None:
        return RolePanelSettingsOut(guild_id=guild_id, logging_channel_id=None)
    return settings


@router.put("/settings/{guild_id}", response_model=RolePanelSettingsOut)
async def upsert_settings(guild_id: int, body: RolePanelSettingsUpdate, db: AsyncSession = Depends(get_db)) -> RolePanelSettings:
    settings = await db.get(RolePanelSettings, guild_id)
    if settings is None:
        settings = RolePanelSettings(guild_id=guild_id, logging_channel_id=body.logging_channel_id)
        db.add(settings)
    else:
        settings.logging_channel_id = body.logging_channel_id
    await db.commit()
    await db.refresh(settings)
    return settings


# ---- Member selection --------------------------------------------------------


@router.post("/options/{option_id}/toggle", response_model=SelectionResult)
async def toggle_option(option_id: int, body: ToggleRequest, db: AsyncSession = Depends(get_db)) -> SelectionResult:
    """Single-option add/remove: used for button clicks and emoji reactions,
    where each interaction names exactly one option."""
    option = await db.get(RoleOption, option_id)
    if option is None or not option.enabled:
        return SelectionResult(blocked=True, message="This role option is no longer available.")

    group = await db.get(RoleGroup, option.group_id)
    panel = await db.get(RolePanel, group.panel_id) if group else None
    if group is None or panel is None or panel.status != "published":
        return SelectionResult(blocked=True, message="This panel is no longer available.")

    siblings_stmt = select(RoleOption).where(RoleOption.group_id == group.id, RoleOption.enabled.is_(True))
    siblings = list((await db.execute(siblings_stmt)).scalars().all())
    sibling_role_ids = {o.role_id for o in siblings}
    held_role_ids = set(body.member_role_ids) & sibling_role_ids
    already_has = option.role_id in held_role_ids

    if body.direction == "add" and already_has:
        return SelectionResult(blocked=False, message=f"You already have the **{option.label}** role.")
    if body.direction == "remove" and not already_has:
        return SelectionResult(blocked=False, message="No change — you didn't have that role.")

    should_remove = already_has if body.direction == "toggle" else body.direction == "remove"

    if should_remove:
        remaining = len(held_role_ids) - 1
        if group.min_selections and remaining < group.min_selections:
            return SelectionResult(
                blocked=True, message=f"You need at least {group.min_selections} selection(s) in this group."
            )
        db.add(
            RoleAssignment(
                guild_id=panel.guild_id, panel_id=panel.id, option_id=option.id, role_id=option.role_id,
                user_id=body.user_id, action="removed",
            )
        )
        await db.commit()
        return SelectionResult(blocked=False, message=f"Removed the **{option.label}** role.", to_remove=[option.role_id])

    if option.requires_role_id is not None and option.requires_role_id not in body.member_role_ids:
        return SelectionResult(blocked=True, message=f"You need <@&{option.requires_role_id}> first.")

    conflict_ids = set(option.conflicts_with_role_ids or [])
    if conflict_ids & set(body.member_role_ids):
        return SelectionResult(blocked=True, message="That role conflicts with one you already have.")

    if option.max_members is not None:
        current = await _current_holder_count(db, option.id)
        if current >= option.max_members:
            return SelectionResult(blocked=True, message="This role is currently full.")

    to_remove: list[int] = []
    if group.selection_mode == "exclusive" and held_role_ids:
        to_remove = list(held_role_ids)
    elif group.max_selections is not None and len(held_role_ids) >= group.max_selections:
        return SelectionResult(
            blocked=True, message=f"You can only select {group.max_selections} role(s) from this group."
        )

    for role_id in to_remove:
        removed_option = next((o for o in siblings if o.role_id == role_id), None)
        if removed_option is not None:
            db.add(
                RoleAssignment(
                    guild_id=panel.guild_id, panel_id=panel.id, option_id=removed_option.id, role_id=role_id,
                    user_id=body.user_id, action="removed",
                )
            )

    db.add(
        RoleAssignment(
            guild_id=panel.guild_id, panel_id=panel.id, option_id=option.id, role_id=option.role_id,
            user_id=body.user_id, action="added",
        )
    )
    await db.commit()
    return SelectionResult(blocked=False, message=f"Added the **{option.label}** role.", to_add=[option.role_id], to_remove=to_remove)


@router.post("/groups/{group_id}/select", response_model=SelectionResult)
async def select_group(group_id: int, body: SelectRequest, db: AsyncSession = Depends(get_db)) -> SelectionResult:
    """Full-set selection: used for dropdowns, where Discord always sends the
    complete current selection rather than a single toggled option. Applies
    all-or-nothing — if any newly-selected option fails validation, nothing
    in the batch is changed."""
    group = await db.get(RoleGroup, group_id)
    panel = await db.get(RolePanel, group.panel_id) if group else None
    if group is None or panel is None or panel.status != "published":
        return SelectionResult(blocked=True, message="This panel is no longer available.")

    options_stmt = select(RoleOption).where(RoleOption.group_id == group.id, RoleOption.enabled.is_(True))
    options = list((await db.execute(options_stmt)).scalars().all())
    options_by_id = {o.id: o for o in options}
    sibling_role_ids = {o.role_id for o in options}

    selected = [options_by_id[oid] for oid in body.selected_option_ids if oid in options_by_id]
    desired_role_ids = {o.role_id for o in selected}
    held_role_ids = set(body.member_role_ids) & sibling_role_ids

    count = len(selected)
    if group.min_selections and count < group.min_selections:
        return SelectionResult(blocked=True, message=f"Select at least {group.min_selections} option(s).")
    if group.max_selections and count > group.max_selections:
        return SelectionResult(blocked=True, message=f"Select at most {group.max_selections} option(s).")
    if group.selection_mode == "exclusive" and count > 1:
        return SelectionResult(blocked=True, message="Only one option can be selected in this group.")

    newly_selected = [o for o in selected if o.role_id not in held_role_ids]
    for option in newly_selected:
        if option.requires_role_id is not None and option.requires_role_id not in body.member_role_ids:
            return SelectionResult(blocked=True, message=f"You need <@&{option.requires_role_id}> to select **{option.label}**.")
        conflict_ids = set(option.conflicts_with_role_ids or [])
        if conflict_ids & set(body.member_role_ids):
            return SelectionResult(blocked=True, message=f"**{option.label}** conflicts with a role you already have.")
        if option.max_members is not None:
            current = await _current_holder_count(db, option.id)
            if current >= option.max_members:
                return SelectionResult(blocked=True, message=f"**{option.label}** is currently full.")

    to_remove_options = [o for o in options if o.role_id in held_role_ids and o.role_id not in desired_role_ids]

    for option in newly_selected:
        db.add(
            RoleAssignment(
                guild_id=panel.guild_id, panel_id=panel.id, option_id=option.id, role_id=option.role_id,
                user_id=body.user_id, action="added",
            )
        )
    for option in to_remove_options:
        db.add(
            RoleAssignment(
                guild_id=panel.guild_id, panel_id=panel.id, option_id=option.id, role_id=option.role_id,
                user_id=body.user_id, action="removed",
            )
        )
    await db.commit()

    to_add = [o.role_id for o in newly_selected]
    to_remove = [o.role_id for o in to_remove_options]
    if not to_add and not to_remove:
        return SelectionResult(blocked=False, message="No changes made.")
    return SelectionResult(blocked=False, message="Your roles have been updated.", to_add=to_add, to_remove=to_remove)
