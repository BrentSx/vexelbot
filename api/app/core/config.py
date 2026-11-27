from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="NEXUS_", extra="ignore")

    database_url: str = "postgresql+asyncpg://nexus:nexus@localhost:5432/nexus"
    redis_url: str = "redis://localhost:6379/0"
    # Redis is a pure cache layer (everything using it fails open to Postgres).
    # Set to false for the no-Docker "fast setup" path so the app doesn't waste
    # a connection attempt + timeout on every cached read when Redis isn't running.
    redis_enabled: bool = True
    bot_internal_token: str = "dev-internal-token"
    environment: str = "development"


@lru_cache
def get_settings() -> Settings:
    return Settings()
