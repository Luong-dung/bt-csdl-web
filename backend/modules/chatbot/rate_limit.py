"""W49-01: in-process sliding-window limit per client (enough for one backend process)."""
import time
from collections import deque
from threading import Lock
from typing import Callable

WINDOW_SECONDS = 60.0


class RateLimiter:
    def __init__(self, clock: Callable[[], float] = time.monotonic):
        self.clock = clock
        self.lock = Lock()
        self.hits: dict[str, deque[float]] = {}

    def check(self, key: str, limit: int) -> int | None:
        """Record a hit and return None, or return the seconds to wait when ``key`` is over ``limit``."""
        now = self.clock()
        with self.lock:
            hits = self.hits.setdefault(key, deque())
            while hits and now - hits[0] >= WINDOW_SECONDS:
                hits.popleft()
            if len(hits) >= limit:
                return int(WINDOW_SECONDS - (now - hits[0])) + 1
            hits.append(now)
            # Forget idle clients so the map does not grow without bound.
            if len(self.hits) > 10_000:
                for stale in [k for k, v in self.hits.items() if not v or now - v[-1] >= WINDOW_SECONDS]:
                    del self.hits[stale]
            return None
