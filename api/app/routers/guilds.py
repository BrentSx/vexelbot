from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.security import require_internal_token
from app.models.guild import Guild, ModuleSetting
from app.schemas.guild import GuildOut, GuildSettingsPatch, GuildUpsert, ModuleSettingOut, ModuleSettingUpdate
from app.services.module_cache import get_cached_module, invalidate_cached_module, set_cached_module

router = APIRouter(prefix="/guilds", tags=["guilds"], dependencies=[Depends(require_internal_token)])


@router.put("/{guild_id}", response_model=GuildOut)
async def upsert_guild(guild_id: int, body: GuildUpsert, db: AsyncSession = Depends(get_db)) -> Guild:
    if body.id != guild_id:
        raise HTTPException(status_code=400, detail="guild_id mismatch")

    guild = await db.get(Guild, guild_id)
    if guild is None:
        guild = Guild(id=guild_id, name=body.name)
        db.add(guild)
    else:
        guild.name = body.name

    await db.commit()
    await db.refresh(guild)
    return guild


@router.get("/{guild_id}", response_model=GuildOut)
async def get_guild(guild_id: int, db: AsyncSession = Depends(get_db)) -> Guild:
    guild = await db.get(Guild, guild_id)
    if guild is None:
        raise HTTPException(status_code=404, detail="Guild not found")
    return guild


@router.patch("/{guild_id}/settings", response_model=GuildOut)
async def patch_guild_settings(
    guild_id: int, body: GuildSettingsPatch, db: AsyncSession = Depends(get_db)
) -> Guild:
    """Shallow-merges top-level keys (staff_roles, welcome, security, logging, ...) into Guild.settings."""
    guild = await db.get(Guild, guild_id)
    if guild is None:
        raise HTTPException(status_code=404, detail="Guild not found")

    guild.settings = {**guild.settings, **body.settings}
    await db.commit()
    await db.refresh(guild)
    return guild


@router.get("/{guild_id}/modules", response_model=list[ModuleSettingOut])
async def list_modules(guild_id: int, db: AsyncSession = Depends(get_db)) -> list[ModuleSetting]:
    result = await db.execute(select(ModuleSetting).where(ModuleSetting.guild_id == guild_id))
    return list(result.scalars().all())


@router.get("/{guild_id}/modules/{module}", response_model=ModuleSettingOut)
async def get_module(guild_id: int, module: str, db: AsyncSession = Depends(get_db)) -> ModuleSetting:
    # This is read on nearly every command/event the bot handles, so it's cached;
    # a Redis outage just means falling through to Postgres, never a failed request.
    cached = await get_cached_module(guild_id, module)
    if cached is not None:
        return ModuleSetting(guild_id=guild_id, module=module, **cached)

    setting = await db.get(ModuleSetting, {"guild_id": guild_id, "module": module})
    if setting is None:
        # Modules default to disabled/empty config until a server configures them.
        setting = ModuleSetting(guild_id=guild_id, module=module, enabled=False, config={})

    await set_cached_module(guild_id, module, setting.enabled, setting.config)
    return setting


@router.patch("/{guild_id}/modules/{module}", response_model=ModuleSettingOut)
async def update_module(
    guild_id: int, module: str, body: ModuleSettingUpdate, db: AsyncSession = Depends(get_db)
) -> ModuleSetting:
    setting = await db.get(ModuleSetting, {"guild_id": guild_id, "module": module})
    if setting is None:
        setting = ModuleSetting(
            guild_id=guild_id,
            module=module,
            enabled=body.enabled if body.enabled is not None else False,
            config=body.config if body.config is not None else {},
        )
        db.add(setting)
    else:
        if body.enabled is not None:
            setting.enabled = body.enabled
        if body.config is not None:
            # Shallow merge, not replace: a module's config is a bag of
            # independent keys (e.g. invites' tracking_channel_id vs
            # leaderboard_enabled), so setting one must not wipe the others.
            setting.config = {**setting.config, **body.config}

    await db.commit()
    await db.refresh(setting)
    await invalidate_cached_module(guild_id, module)
    return setting
