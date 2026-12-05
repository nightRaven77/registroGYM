import math
import os
import threading
import time
from collections import deque
from typing import Deque, Dict, Tuple
from fastapi import HTTPException, Request, status


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter keyed by client identifier."""

    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self.max_requests = max(1, int(max_requests))
        self.window_seconds = max(1, int(window_seconds))
        self._buckets: Dict[str, Deque[float]] = {}
        self._lock = threading.Lock()

    def check_and_record(self, key: str) -> Tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - self.window_seconds

        with self._lock:
            bucket = self._buckets.get(key)
            if bucket is None:
                bucket = deque()
                self._buckets[key] = bucket

            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= self.max_requests:
                retry_after = max(1, int(math.ceil(self.window_seconds - (now - bucket[0]))))
                return False, retry_after

            bucket.append(now)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


def get_client_ip(request: Request) -> str:
    """Resolve client IP, trusting X-Forwarded-For only when TRUST_PROXY_HEADERS is enabled."""
    trust_proxy = os.environ.get("TRUST_PROXY_HEADERS", "false").strip().lower() in ("1", "true", "yes")
    if trust_proxy:
        xff = request.headers.get("x-forwarded-for", "").strip()
        if xff:
            first_ip = xff.split(",")[0].strip()
            if first_ip:
                return first_ip
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


login_rate_limiter = SlidingWindowRateLimiter(
    max_requests=int(os.environ.get("AUTH_LOGIN_RATE_LIMIT", "10")),
    window_seconds=int(os.environ.get("AUTH_RATE_WINDOW_SECONDS", "60")),
)

register_rate_limiter = SlidingWindowRateLimiter(
    max_requests=int(os.environ.get("AUTH_REGISTER_RATE_LIMIT", "5")),
    window_seconds=int(os.environ.get("AUTH_RATE_WINDOW_SECONDS", "60")),
)


def enforce_login_rate_limit(request: Request) -> None:
    client_ip = get_client_ip(request)
    allowed, retry_after = login_rate_limiter.check_and_record(f"login:{client_ip}")
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Demasiados intentos de inicio de sesión. Intenta nuevamente en {retry_after}s.",
            headers={"Retry-After": str(retry_after)},
        )


def enforce_register_rate_limit(request: Request) -> None:
    client_ip = get_client_ip(request)
    allowed, retry_after = register_rate_limiter.check_and_record(f"register:{client_ip}")
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Demasiados intentos de registro. Intenta nuevamente en {retry_after}s.",
            headers={"Retry-After": str(retry_after)},
        )


def reset_auth_rate_limiters() -> None:
    login_rate_limiter.reset()
    register_rate_limiter.reset()
