"""Authentication, session refresh rotation, profile/opt-in settings, and account erasure endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_db
from app.models.user import User, utcnow
from app.rate_limit import rate_limit_dep
from app.schemas.auth import AuthResponse, GoogleAuthRequest, UpdateProfileRequest, UserOut
from app.security import get_current_user, verify_google_id_token
from app.services.auth_service import (
    default_public_alias,
    delete_user_account,
    issue_session_tokens,
    revoke_refresh_token,
    rotate_refresh_token,
    upsert_google_user,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])

auth_rate_limit = rate_limit_dep("auth", lambda s: s.rate_limit_auth_per_min)


def _set_refresh_cookie(response: Response, raw_token: str, settings: Settings) -> None:
    response.set_cookie(
        key=settings.refresh_cookie_name,
        value=raw_token,
        max_age=settings.refresh_token_expire_days * 86_400,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        domain=settings.cookie_domain,
        path="/api/auth",
    )


def _clear_refresh_cookie(response: Response, settings: Settings) -> None:
    response.delete_cookie(
        key=settings.refresh_cookie_name,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        domain=settings.cookie_domain,
        path="/api/auth",
    )


@router.post("/google", response_model=AuthResponse, dependencies=[Depends(auth_rate_limit)])
def login_with_google(
    payload: GoogleAuthRequest,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AuthResponse:
    idinfo = verify_google_id_token(payload.credential, settings.google_client_id)
    user = upsert_google_user(db, idinfo)
    access_token, expires_in, raw_refresh = issue_session_tokens(db, user, settings)
    _set_refresh_cookie(response, raw_refresh, settings)
    response.headers["Cache-Control"] = "no-store"
    return AuthResponse(
        access_token=access_token,
        expires_in=expires_in,
        user=UserOut.model_validate(user),
    )


@router.post("/refresh", response_model=AuthResponse, dependencies=[Depends(auth_rate_limit)])
def refresh_session(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AuthResponse:
    raw_refresh = request.cookies.get(settings.refresh_cookie_name)
    try:
        user, access_token, expires_in, new_refresh = rotate_refresh_token(db, raw_refresh, settings)
    except HTTPException:
        _clear_refresh_cookie(response, settings)
        raise
    _set_refresh_cookie(response, new_refresh, settings)
    response.headers["Cache-Control"] = "no-store"
    return AuthResponse(
        access_token=access_token,
        expires_in=expires_in,
        user=UserOut.model_validate(user),
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Response:
    raw_refresh = request.cookies.get(settings.refresh_cookie_name)
    revoke_refresh_token(db, raw_refresh)
    _clear_refresh_cookie(response, settings)
    response.status_code = status.HTTP_204_NO_CONTENT
    response.headers["Cache-Control"] = "no-store"
    return response


@router.get("/me", response_model=UserOut)
def get_me(response: Response, current_user: User = Depends(get_current_user)) -> UserOut:
    response.headers["Cache-Control"] = "no-store"
    return UserOut.model_validate(current_user)


@router.patch("/me", response_model=UserOut)
def update_me(
    payload: UpdateProfileRequest,
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> UserOut:
    fields = payload.model_fields_set
    if "display_name" in fields and payload.display_name is not None:
        current_user.display_name = payload.display_name
    if "public_name" in fields:
        current_user.public_name = payload.public_name
    if "ranking_opt_in" in fields and payload.ranking_opt_in is not None:
        current_user.ranking_opt_in = payload.ranking_opt_in
        if current_user.ranking_opt_in and not current_user.public_name:
            current_user.public_name = default_public_alias(current_user.id)

    current_user.updated_at = utcnow()
    db.commit()
    db.refresh(current_user)
    response.headers["Cache-Control"] = "no-store"
    return UserOut.model_validate(current_user)


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_me(
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    current_user: User = Depends(get_current_user),
) -> Response:
    """GDPR & Vietnam Decree 13/2023/ND-CP compliant right-to-erasure endpoint."""
    delete_user_account(db, current_user)
    _clear_refresh_cookie(response, settings)
    response.status_code = status.HTTP_204_NO_CONTENT
    response.headers["Cache-Control"] = "no-store"
    return response
