"""In-memory sliding-window rate limiter for Auth, Cloud Sync, Reports, and Ranking endpoints."""

from __future__ import annotations

import math
import threading
import time
from collections import defaultdict, deque
from collections.abc import Callable

from fastapi import Depends, HTTPException, Request, status

from app.config import Settings, get_settings


class SlidingWindowRateLimiter:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str, limit: int, window_seconds: int = 60) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= limit:
                retry_after = max(1, math.ceil(q[0] + window_seconds - now))
                return False, retry_after
            q.append(now)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


rate_limiter = SlidingWindowRateLimiter()


def _client_identifier(request: Request, trusted_proxy_count: int = 0) -> str:
    """Resolve the client IP.

    X-Forwarded-For is only honoured when TRUSTED_PROXY_COUNT > 0, and then only the entry
    appended by our own outermost trusted proxy (counted from the right) is used. Anything
    further left is client-controlled and therefore spoofable.
    """
    if trusted_proxy_count > 0:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            hops = [h.strip() for h in forwarded.split(",") if h.strip()]
            if len(hops) >= trusted_proxy_count:
                return f"ip:{hops[-trusted_proxy_count]}"
    host = request.client.host if request.client else "unknown"
    return f"ip:{host}"


def rate_limit_dep(bucket: str, limit_getter: Callable[[Settings], int], window_seconds: int = 60):
    """Build a FastAPI dependency that enforces a per-client sliding-window rate limit."""

    def _enforce(request: Request, settings: Settings = Depends(get_settings)) -> None:
        if not settings.rate_limit_enabled:
            return
        limit = limit_getter(settings)
        ident = _client_identifier(request, settings.trusted_proxy_count)
        allowed, retry_after = rate_limiter.check(f"{bucket}:{ident}", limit, window_seconds)
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please try again shortly.",
                headers={"Retry-After": str(retry_after)},
            )

    return _enforce
