"""Security & Compliance tests: CORS whitelist, security headers, rate limiting, production config guards."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.config import Settings
from app.rate_limit import rate_limiter


def test_security_headers_and_cors_whitelist(client):
    # Allowed origin receives exact origin echo + credentials header
    res = client.get("/api/health", headers={"Origin": "http://localhost:5173"})
    assert res.status_code == 200
    assert res.headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert res.headers.get("access-control-allow-credentials") == "true"
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"

    # Disallowed origin MUST NOT receive Access-Control-Allow-Origin
    evil = client.get("/api/health", headers={"Origin": "https://evil.example.com"})
    assert evil.status_code == 200
    assert evil.headers.get("access-control-allow-origin") is None


def test_rate_limiting_returns_429_with_retry_after(app, test_settings):
    from fastapi.testclient import TestClient

    rate_limiter.reset()
    test_settings.rate_limit_auth_per_min = 3
    with TestClient(app) as c:
        for _ in range(3):
            r = c.post("/api/auth/google", json={"credential": "invalid-credential-value-0001"})
            assert r.status_code == 401
        blocked = c.post("/api/auth/google", json={"credential": "invalid-credential-value-0001"})
        assert blocked.status_code == 429
        assert int(blocked.headers["retry-after"]) >= 1


def test_production_config_security_guards():
    with pytest.raises(ValidationError):
        Settings(app_env="production", jwt_secret="short", cookie_secure=True)

    with pytest.raises(ValidationError):
        Settings(
            app_env="production",
            jwt_secret="a" * 40,
            cookie_secure=False,
        )

    with pytest.raises(ValidationError):
        Settings(cors_origins="*")
