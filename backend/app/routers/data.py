"""Per-user Cloud Sync KV endpoints: GET/PUT/DELETE /api/data/{key} with anti-IDOR and payload limits."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_db
from app.models.kv_data import UserKVData
from app.models.user import User, utcnow
from app.rate_limit import rate_limit_dep
from app.schemas.data import ALLOWED_KV_KEYS
from app.security import get_current_user

router = APIRouter(prefix="/api/data", tags=["data"])

sync_rate_limit = rate_limit_dep("sync", lambda s: s.rate_limit_sync_per_min)


def _validate_key(key: str) -> str:
    if key not in ALLOWED_KV_KEYS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported data key: {key}",
        )
    return key


def _contains_data_image_uri(value: Any) -> bool:
    if isinstance(value, str):
        return value.lstrip().lower().startswith("data:image/")
    if isinstance(value, list):
        return any(_contains_data_image_uri(item) for item in value)
    if isinstance(value, dict):
        return any(_contains_data_image_uri(v) for v in value.values())
    return False


@router.get("", dependencies=[Depends(sync_rate_limit)])
def get_all_data(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    rows = db.scalars(select(UserKVData).where(UserKVData.user_id == current_user.id)).all()
    return {row.key: row.value for row in rows}


@router.get("/{key}", dependencies=[Depends(sync_rate_limit)])
def get_data(
    key: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    _validate_key(key)
    row = db.get(UserKVData, (current_user.id, key))
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Key not found")
    return row.value


@router.put("/{key}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(sync_rate_limit)])
async def put_data(
    key: str,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    current_user: User = Depends(get_current_user),
) -> Response:
    _validate_key(key)
    content_length = request.headers.get("content-length")
    if content_length is not None:
        try:
            if int(content_length) > settings.max_kv_payload_bytes:
                raise HTTPException(
                    status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                    detail=f"Payload exceeds maximum allowed size ({settings.max_kv_payload_bytes} bytes)",
                )
        except ValueError:
            pass

    raw = await request.body()
    if len(raw) > settings.max_kv_payload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Payload exceeds maximum allowed size ({settings.max_kv_payload_bytes} bytes)",
        )
    if not raw:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Request body must be valid JSON")

    try:
        parsed = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid JSON payload") from exc

    if _contains_data_image_uri(parsed):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Embedded base64 images are not allowed in cloud sync storage",
        )

    # Never persist local uploaded wallpaper flag as cloud wallpaper source.
    if key == "settings" and isinstance(parsed, dict) and parsed.get("wallpaper") == "upload":
        parsed = {**parsed, "wallpaper": "none"}

    row = db.get(UserKVData, (current_user.id, key))
    if row is None:
        db.add(UserKVData(user_id=current_user.id, key=key, value=parsed, updated_at=utcnow()))
    else:
        row.value = parsed
        row.updated_at = utcnow()
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{key}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(sync_rate_limit)])
def delete_data(
    key: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    _validate_key(key)
    row = db.get(UserKVData, (current_user.id, key))
    if row is not None:
        db.delete(row)
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
