"""Authentication and user profile schemas."""

from __future__ import annotations

import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class GoogleAuthRequest(BaseModel):
    credential: str = Field(..., min_length=20, max_length=8192)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: str
    email: str
    display_name: str = Field(serialization_alias="displayName")
    avatar_url: str | None = Field(default=None, serialization_alias="avatarUrl")
    plan_tier: str = Field(serialization_alias="planTier")
    ranking_opt_in: bool = Field(serialization_alias="rankingOptIn")
    public_name: str | None = Field(default=None, serialization_alias="publicName")
    created_at: datetime = Field(serialization_alias="createdAt")


class AuthResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    access_token: str = Field(serialization_alias="accessToken")
    token_type: str = Field(default="bearer", serialization_alias="tokenType")
    expires_in: int = Field(serialization_alias="expiresIn")
    user: UserOut


_CONTROL_CHARS = re.compile(r"[\x00-\x1f\x7f]")


class UpdateProfileRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    display_name: str | None = Field(default=None, alias="displayName", min_length=1, max_length=120)
    ranking_opt_in: bool | None = Field(default=None, alias="rankingOptIn")
    public_name: str | None = Field(default=None, alias="publicName", max_length=40)

    @field_validator("display_name", "public_name", mode="before")
    @classmethod
    def _clean_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise ValueError("Must be a string")
        cleaned = _CONTROL_CHARS.sub("", value).strip()
        return cleaned if cleaned else None
