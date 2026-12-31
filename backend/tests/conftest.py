"""Pytest fixtures: isolated per-test SQLite DB, mocked Google ID token verifier, and TestClient."""

from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.config import Settings, get_settings
from app.db import Base, build_engine, get_db
from app.main import create_app
from app.rate_limit import rate_limiter

TEST_GOOGLE_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com"
TEST_JWT_SECRET = "test-secret-key-with-more-than-thirty-two-characters-0001"


@pytest.fixture()
def test_settings(tmp_path: Path) -> Settings:
    db_file = tmp_path / "test_timer_traker.db"
    return Settings(
        app_env="test",
        database_url=f"sqlite:///{db_file}",
        jwt_secret=TEST_JWT_SECRET,
        google_client_id=TEST_GOOGLE_CLIENT_ID,
        cors_origins="http://localhost:5173,https://timer-traker.vercel.app",
        cookie_secure=False,
        cookie_samesite="lax",
        rate_limit_enabled=True,
        rate_limit_auth_per_min=50,
        rate_limit_sync_per_min=200,
        rate_limit_report_per_min=100,
    )


@pytest.fixture()
def db_session_factory(test_settings: Settings):
    eng = build_engine(test_settings.database_url)
    Base.metadata.create_all(bind=eng)
    factory = sessionmaker(bind=eng, autoflush=False, autocommit=False, expire_on_commit=False)
    yield factory
    Base.metadata.drop_all(bind=eng)
    eng.dispose()


@pytest.fixture()
def db(db_session_factory) -> Generator[Session, None, None]:
    session = db_session_factory()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def fake_google_tokens() -> dict[str, dict]:
    return {
        "valid-token-alice-00000001": {
            "sub": "google-sub-alice",
            "email": "alice@example.com",
            "email_verified": True,
            "name": "Alice Nguyen",
            "picture": "https://lh3.googleusercontent.com/a/alice",
            "aud": TEST_GOOGLE_CLIENT_ID,
            "iss": "https://accounts.google.com",
        },
        "valid-token-bob-0000000002": {
            "sub": "google-sub-bob",
            "email": "bob@example.com",
            "email_verified": True,
            "name": "Bob Tran",
            "picture": "https://lh3.googleusercontent.com/a/bob",
            "aud": TEST_GOOGLE_CLIENT_ID,
            "iss": "https://accounts.google.com",
        },
        "valid-token-carol-00000003": {
            "sub": "google-sub-carol",
            "email": "carol@example.com",
            "email_verified": True,
            "name": "Carol Le",
            "picture": "https://lh3.googleusercontent.com/a/carol",
            "aud": TEST_GOOGLE_CLIENT_ID,
            "iss": "https://accounts.google.com",
        },
    }


@pytest.fixture()
def app(test_settings: Settings, db_session_factory, fake_google_tokens: dict, monkeypatch):
    rate_limiter.reset()

    def _fake_verify(token: str, _request, audience: str):
        if token not in fake_google_tokens:
            raise ValueError("Invalid token")
        info = dict(fake_google_tokens[token])
        if audience and info.get("aud") != audience:
            raise ValueError("Wrong audience")
        return info

    monkeypatch.setattr("app.security.google_id_token.verify_oauth2_token", _fake_verify)

    application = create_app(test_settings)

    def _override_get_db() -> Generator[Session, None, None]:
        s = db_session_factory()
        try:
            yield s
        finally:
            s.close()

    application.dependency_overrides[get_db] = _override_get_db
    application.dependency_overrides[get_settings] = lambda: test_settings
    return application


@pytest.fixture()
def client(app) -> Generator[TestClient, None, None]:
    with TestClient(app) as c:
        yield c


def auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def login_user(client: TestClient, credential: str = "valid-token-alice-00000001") -> dict:
    res = client.post("/api/auth/google", json={"credential": credential})
    assert res.status_code == 200, res.text
    return res.json()
