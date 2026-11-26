import json
import logging

from app.core.redis import get_redis, module_cache_key

logger = logging.getLogger(__name__)

TTL_SECONDS = 300


async def get_cached_module(guild_id: int, module: str) -> dict | None:
    """Best-effort read-through cache. Redis being down must never break the request."""
    try:
        raw = await get_redis().get(module_cache_key(guild_id, module))
    except Exception:
        logger.warning("Redis unavailable, skipping module cache read", exc_info=True)
        return None
    return json.loads(raw) if raw else None


async def set_cached_module(guild_id: int, module: str, enabled: bool, config: dict) -> None:
    try:
        payload = json.dumps({"enabled": enabled, "config": config})
        await get_redis().set(module_cache_key(guild_id, module), payload, ex=TTL_SECONDS)
    except Exception:
        logger.warning("Redis unavailable, skipping module cache write", exc_info=True)


async def invalidate_cached_module(guild_id: int, module: str) -> None:
    try:
        await get_redis().delete(module_cache_key(guild_id, module))
    except Exception:
        logger.warning("Redis unavailable, skipping module cache invalidation", exc_info=True)
