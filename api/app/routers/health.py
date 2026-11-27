import logging

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.db import get_db
from app.core.redis import get_redis

logger = logging.getLogger(__name__)

router = APIRouter(tags=["health"])


@router.get("/health")
async def health() -> dict:
    return {"status": "ok"}


@router.get("/health/ready")
async def health_ready(db: AsyncSession = Depends(get_db)) -> dict:
    """Checks the dependencies the API actually needs (DB required, Redis optional/cache-only)."""
    checks = {"database": "down", "redis": "down"}

    try:
        await db.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception:
        logger.warning("Health check: database unreachable", exc_info=True)

    if not get_settings().redis_enabled:
        checks["redis"] = "disabled"
    else:
        try:
            await get_redis().ping()
            checks["redis"] = "ok"
        except Exception:
            logger.warning("Health check: redis unreachable", exc_info=True)

    # Redis is a best-effort cache elsewhere in the app, so only the DB being down fails readiness.
    status = "ok" if checks["database"] == "ok" else "degraded"
    return {"status": status, "checks": checks}
