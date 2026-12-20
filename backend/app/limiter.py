import math
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass


@dataclass(frozen=True)
class RateLimitResult:
    allowed: bool
    limit: int
    remaining: int
    reset_seconds: int

    def headers(self) -> dict[str, str]:
        headers = {
            "RateLimit-Limit": str(self.limit),
            "RateLimit-Remaining": str(self.remaining),
            "RateLimit-Reset": str(self.reset_seconds),
        }
        if not self.allowed:
            headers["Retry-After"] = str(self.reset_seconds)
        return headers


class FixedWindowRateLimiter:
    """In-memory limiter: at most `limit` requests per client in each window.

    State lives in this process only. That is enough for one Render instance.
    """

    def __init__(
        self,
        limit: int,
        window_seconds: int,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.limit = limit
        self.window_seconds = window_seconds
        self._clock = clock
        self._windows: dict[str, tuple[float, int]] = {}  # client key -> (window start, count)
        self._lock = threading.Lock()

    def check(self, client_key: str) -> RateLimitResult:
        now = self._clock()
        with self._lock:
            self._remove_expired_windows(now)
            window_start, count = self._windows.get(client_key, (now, 0))
            reset_seconds = max(1, math.ceil(window_start + self.window_seconds - now))

            if count >= self.limit:
                return RateLimitResult(False, self.limit, 0, reset_seconds)

            self._windows[client_key] = (window_start, count + 1)
            return RateLimitResult(True, self.limit, self.limit - count - 1, reset_seconds)

    def _remove_expired_windows(self, now: float) -> None:
        expired = [key for key, (window_start, _) in self._windows.items() if now - window_start >= self.window_seconds]
        for key in expired:
            del self._windows[key]
