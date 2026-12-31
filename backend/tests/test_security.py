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


def _hit_auth(c, xff: str | None = None):
    headers = {"X-Forwarded-For": xff} if xff else {}
    return c.post("/api/auth/google", json={"credential": "invalid-credential-value-0001"}, headers=headers)


def test_spoofed_x_forwarded_for_cannot_bypass_rate_limit(app, test_settings):
    from fastapi.testclient import TestClient

    rate_limiter.reset()
    test_settings.rate_limit_auth_per_min = 3
    test_settings.trusted_proxy_count = 0
    with TestClient(app) as c:
        for i in range(3):
            assert _hit_auth(c, xff=f"10.0.0.{i}").status_code == 401
        assert _hit_auth(c, xff="10.9.9.9").status_code == 429


def test_trusted_proxy_uses_rightmost_forwarded_hop(app, test_settings):
    from fastapi.testclient import TestClient

    rate_limiter.reset()
    test_settings.rate_limit_auth_per_min = 2
    test_settings.trusted_proxy_count = 1
    with TestClient(app) as c:
        # Attacker rotates the left (client-controlled) entry; proxy appends the real IP on the right.
        for i in range(2):
            assert _hit_auth(c, xff=f"6.6.6.{i}, 203.0.113.7").status_code == 401
        assert _hit_auth(c, xff="6.6.6.99, 203.0.113.7").status_code == 429
        # A different real client is unaffected.
        assert _hit_auth(c, xff="6.6.6.1, 203.0.113.8").status_code == 401


def test_api_security_headers_hardened(client):
    res = client.get("/api/health")
    assert res.headers.get("content-security-policy") == "default-src 'none'; frame-ancestors 'none'"
    assert "camera=()" in res.headers.get("permissions-policy", "")
    # HSTS is production-only (the test env is plain HTTP).
    assert res.headers.get("strict-transport-security") is None


def test_hsts_enabled_in_production():
    from fastapi.testclient import TestClient

    from app.main import create_app

    cfg = Settings(app_env="production", jwt_secret="p" * 40, cookie_secure=True)
    with TestClient(create_app(cfg)) as c:
        hsts = c.get("/api/health").headers.get("strict-transport-security")
        assert hsts and "max-age=31536000" in hsts
