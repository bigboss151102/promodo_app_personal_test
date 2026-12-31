"""Tests for Google SSO, refresh token rotation & reuse detection, profile update, and account erasure."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.focus import FocusSession, UserDailyStats
from app.models.kv_data import UserKVData
from app.models.user import OAuthAccount, User, UserSession
from tests.conftest import auth_headers, login_user


def test_google_sso_login_and_me(client):
    res = client.post("/api/auth/google", json={"credential": "valid-token-alice-00000001"})
    assert res.status_code == 200
    assert res.headers.get("cache-control") == "no-store"

    body = res.json()
    assert body["accessToken"]
    assert body["user"]["email"] == "alice@example.com"
    assert body["user"]["displayName"] == "Alice Nguyen"
    assert body["user"]["planTier"] == "free"
    assert body["user"]["rankingOptIn"] is False  # Opt-in default MUST be False

    # HttpOnly refresh cookie must be set
    set_cookie = res.headers.get("set-cookie", "").lower()
    assert "tt_refresh_token=" in set_cookie
    assert "httponly" in set_cookie

    me = client.get("/api/auth/me", headers=auth_headers(body["accessToken"]))
    assert me.status_code == 200
    assert me.json()["email"] == "alice@example.com"


def test_google_sso_rejects_invalid_token(client):
    res = client.post("/api/auth/google", json={"credential": "bogus-invalid-google-token-value"})
    assert res.status_code == 401


def test_refresh_token_rotation_and_reuse_detection(client):
    first = client.post("/api/auth/google", json={"credential": "valid-token-alice-00000001"})
    assert first.status_code == 200
    cookie_1 = first.cookies.get("tt_refresh_token")
    assert cookie_1

    # Rotate once -> succeeds and issues a brand new refresh token
    client.cookies.set("tt_refresh_token", cookie_1)
    refreshed = client.post("/api/auth/refresh")
    assert refreshed.status_code == 200
    cookie_2 = refreshed.cookies.get("tt_refresh_token")
    assert cookie_2 and cookie_2 != cookie_1

    # Replaying revoked cookie_1 -> triggers reuse detection & revokes the whole session family
    client.cookies.set("tt_refresh_token", cookie_1)
    replay = client.post("/api/auth/refresh")
    assert replay.status_code == 401
    assert "reuse" in replay.json()["detail"].lower()

    # Now even cookie_2 (from the same compromised family) MUST be rejected
    client.cookies.set("tt_refresh_token", cookie_2)
    after_family_revoke = client.post("/api/auth/refresh")
    assert after_family_revoke.status_code == 401


def test_logout_revokes_refresh_token(client):
    login_res = client.post("/api/auth/google", json={"credential": "valid-token-alice-00000001"})
    cookie_val = login_res.cookies.get("tt_refresh_token")
    assert cookie_val

    client.cookies.set("tt_refresh_token", cookie_val)
    logout_res = client.post("/api/auth/logout")
    assert logout_res.status_code == 204

    # Subsequent refresh with logged-out token fails
    client.cookies.set("tt_refresh_token", cookie_val)
    retry = client.post("/api/auth/refresh")
    assert retry.status_code == 401


def test_update_profile_and_ranking_opt_in(client):
    data = login_user(client)
    token = data["accessToken"]

    # Opt-in without explicit nickname assigns a safe alias (never exposing email)
    res1 = client.patch("/api/auth/me", json={"rankingOptIn": True}, headers=auth_headers(token))
    assert res1.status_code == 200
    u1 = res1.json()
    assert u1["rankingOptIn"] is True
    assert u1["publicName"] and u1["publicName"].startswith("Focus #")

    # Set custom nickname
    res2 = client.patch(
        "/api/auth/me",
        json={"publicName": "DeepFocusVN", "rankingOptIn": True},
        headers=auth_headers(token),
    )
    assert res2.status_code == 200
    assert res2.json()["publicName"] == "DeepFocusVN"


def test_delete_account_cascades_all_user_data(client, db: Session):
    data = login_user(client)
    token = data["accessToken"]
    user_id = data["user"]["id"]

    # Seed KV data and a focus session for this user
    r_kv = client.put(
        "/api/data/pomoTasks",
        json=[{"id": "t1", "name": "Study"}],
        headers=auth_headers(token),
    )
    assert r_kv.status_code == 204

    now = datetime.now(UTC)
    r_sess = client.post(
        "/api/reports/sessions",
        json={
            "id": "sess-delete-me-1",
            "mode": 0,
            "durationSec": 1500,
            "startedAt": (now - timedelta(minutes=25)).isoformat(),
            "endedAt": now.isoformat(),
        },
        headers=auth_headers(token),
    )
    assert r_sess.status_code == 200
    assert r_sess.json()["created"] == 1

    # Permanently delete account (GDPR / Decree 13 right to erasure)
    del_res = client.delete("/api/auth/me", headers=auth_headers(token))
    assert del_res.status_code == 204

    # Access token is now rejected because the user no longer exists
    assert client.get("/api/auth/me", headers=auth_headers(token)).status_code == 401

    # Verify DB cascade erased every linked record
    assert db.get(User, user_id) is None
    assert db.scalars(select(OAuthAccount).where(OAuthAccount.user_id == user_id)).all() == []
    assert db.scalars(select(UserSession).where(UserSession.user_id == user_id)).all() == []
    assert db.scalars(select(UserKVData).where(UserKVData.user_id == user_id)).all() == []
    assert db.scalars(select(FocusSession).where(FocusSession.user_id == user_id)).all() == []
    assert db.scalars(select(UserDailyStats).where(UserDailyStats.user_id == user_id)).all() == []
