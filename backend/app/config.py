"""Application configuration loaded from environment variables / .env."""

from functools import lru_cache
from typing import Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_DEV_SECRET = "change-me-to-a-strong-random-secret-at-least-32-chars"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: Literal["development", "test", "production"] = "development"
    database_url: str = "sqlite:///./timer_traker.db"

    # Auth & JWT
    jwt_secret: str = DEFAULT_DEV_SECRET
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = Field(default=20, ge=5, le=60)
    refresh_token_expire_days: int = Field(default=30, ge=1, le=90)
    google_client_id: str = ""

    # CORS & Cookies
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    cookie_domain: str | None = None
    refresh_cookie_name: str = "tt_refresh_token"

    # Security limits
    max_kv_payload_bytes: int = Field(default=1_048_576, ge=1024, le=2_097_152)
    rate_limit_enabled: bool = True
    rate_limit_auth_per_min: int = Field(default=20, ge=1)
    rate_limit_sync_per_min: int = Field(default=120, ge=1)
    rate_limit_report_per_min: int = Field(default=60, ge=1)
    # Number of trusted reverse proxies in front of the API (0 = ignore X-Forwarded-For).
    trusted_proxy_count: int = Field(default=0, ge=0, le=5)

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]
        return [o for o in origins if o != "*"]

    @field_validator("cookie_domain", mode="before")
    @classmethod
    def _empty_domain_to_none(cls, v: str | None) -> str | None:
        if v is None or (isinstance(v, str) and not v.strip()):
            return None
        return v.strip()

    @model_validator(mode="after")
    def _validate_production_security(self) -> "Settings":
        if "*" in [o.strip() for o in self.cors_origins.split(",")]:
            raise ValueError("CORS_ORIGINS must not contain '*' when allow_credentials=True")
        if self.cookie_samesite == "none" and not self.cookie_secure and self.app_env == "production":
            raise ValueError("COOKIE_SECURE must be true when COOKIE_SAMESITE=none in production")
        if self.app_env == "production":
            if self.jwt_secret == DEFAULT_DEV_SECRET or len(self.jwt_secret) < 32:
                raise ValueError("JWT_SECRET must be set to a strong >=32 char secret in production")
            if not self.cookie_secure:
                raise ValueError("COOKIE_SECURE must be true in production")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
