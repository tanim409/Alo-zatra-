import os
import sys
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


REQUIRED_ENV_VARS = [
    "SUPABASE_URL",
    "SUPABASE_SECRET_KEY",
    "DATABASE_URL",
    "JWT_SECRET",
    "BIRTH_HMAC_KEY",
]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    SUPABASE_URL: str = ""
    SUPABASE_SECRET_KEY: str = ""
    DATABASE_URL: str = ""
    JWT_SECRET: str = ""
    BIRTH_HMAC_KEY: str = ""
    CORS_ORIGINS: str = "http://localhost:5173"
    SUPABASE_STORAGE_BUCKET: str = "case-documents"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    DB_SCHEMA: str = "public"
    LLM_PROVIDER: str = "groq"
    LLM_MODEL: str = "openai/gpt-oss-20b"
    LLM_API_KEY: str = ""
    GOOGLE_CLIENT_ID: str = ""
    REDIS_URL: str = ""
    TRUSTED_PROXY_HEADER: str = ""

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


def validate_required_env(settings: Settings) -> None:
    missing = [
        var for var in REQUIRED_ENV_VARS if not getattr(settings, var, "").strip()
    ]
    if missing:
        msg = (
            "STARTUP ERROR: Missing required environment variables: "
            + ", ".join(missing)
            + ". Please set them in backend/.env or the environment."
        )
        print(msg, file=sys.stderr)
        raise RuntimeError(msg)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    validate_required_env(settings)
    return settings
