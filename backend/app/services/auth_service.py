"""Auth service: Google upsert, refresh token rotation & reuse detection, account erasure."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config import Settings
from app.models.user import OAuthAccount, User, UserSession, new_uuid, utcnow
from app.security import create_access_token, generate_refresh_token, hash_token


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def default_public_alias(user_id: str) -> str:
    return f"Focus #{user_id.replace('-', '')[:6].upper()}"


def upsert_google_user(db: Session, idinfo: dict[str, Any]) -> User:
    sub = str(idinfo["sub"])
    email = str(idinfo["email"]).strip().lower()
    display_name = str(idinfo.get("name") or email.split("@")[0])[:120]
    avatar_url = str(idinfo["picture"])[:512] if idinfo.get("picture") else None

    oauth = db.scalar(
        select(OAuthAccount).where(
            OAuthAccount.provider == "google",
            OAuthAccount.provider_user_id == sub,
        )
    )
    if oauth is not None:
        user = db.get(User, oauth.user_id)
        if user is not None:
            user.email = email
            if not user.display_name:
                user.display_name = display_name
            user.avatar_url = avatar_url
            user.updated_at = utcnow()
            db.commit()
            db.refresh(user)
            return user

    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(
            id=new_uuid(),
            email=email,
            display_name=display_name,
            avatar_url=avatar_url,
            plan_tier="free",
            ranking_opt_in=False,
            public_name=None,
        )
        db.add(user)
        db.flush()
    else:
        user.avatar_url = avatar_url or user.avatar_url
        user.updated_at = utcnow()

    if oauth is None:
        db.add(
            OAuthAccount(
                id=new_uuid(),
                user_id=user.id,
                provider="google",
                provider_user_id=sub,
            )
        )

    db.commit()
    db.refresh(user)
    return user


def issue_session_tokens(
    db: Session,
    user: User,
    settings: Settings,
    *,
    family_id: str | None = None,
) -> tuple[str, int, str]:
    raw_refresh = generate_refresh_token()
    session = UserSession(
        id=new_uuid(),
        user_id=user.id,
        family_id=family_id or new_uuid(),
        token_hash=hash_token(raw_refresh),
        expires_at=utcnow() + timedelta(days=settings.refresh_token_expire_days),
    )
    db.add(session)
    db.commit()

    access_token, expires_in = create_access_token(user.id, settings)
    return access_token, expires_in, raw_refresh


def rotate_refresh_token(
    db: Session,
    raw_refresh_token: str | None,
    settings: Settings,
) -> tuple[User, str, int, str]:
    if not raw_refresh_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing refresh token",
        )

    token_hash = hash_token(raw_refresh_token)
    session = db.scalar(select(UserSession).where(UserSession.token_hash == token_hash))
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    now = utcnow()
    if session.revoked_at is not None:
        # Refresh token reuse detected -> revoke entire token family to protect against theft.
        db.execute(
            update(UserSession)
            .where(UserSession.family_id == session.family_id, UserSession.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token reuse detected; please sign in again",
        )

    if _as_utc(session.expires_at) <= now:
        session.revoked_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token has expired",
        )

    user = db.get(User, session.user_id)
    if user is None:
        session.revoked_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User no longer exists",
        )

    session.revoked_at = now
    access_token, expires_in, new_refresh = issue_session_tokens(
        db, user, settings, family_id=session.family_id
    )
    return user, access_token, expires_in, new_refresh


def revoke_refresh_token(db: Session, raw_refresh_token: str | None) -> None:
    if not raw_refresh_token:
        return
    token_hash = hash_token(raw_refresh_token)
    session = db.scalar(select(UserSession).where(UserSession.token_hash == token_hash))
    if session is not None and session.revoked_at is None:
        session.revoked_at = utcnow()
        db.commit()


def delete_user_account(db: Session, user: User) -> None:
    db.delete(user)
    db.commit()
