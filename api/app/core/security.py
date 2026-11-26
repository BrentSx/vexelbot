from fastapi import Header, HTTPException, status

from app.core.config import get_settings


async def require_internal_token(authorization: str = Header(default="")) -> None:
    """Gates every API route behind a shared secret the bot process sends.

    This is service-to-service auth (bot <-> API), not end-user auth; the
    dashboard will get its own session-based auth when it's built.
    """
    settings = get_settings()
    expected = f"Bot {settings.bot_internal_token}"
    if authorization != expected:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid internal token")
