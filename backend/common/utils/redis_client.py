"""Shared Redis client helper.

Used for anything ephemeral/presence-related that must NOT live in
PostgreSQL: the matchmaking queue, per-user matchmaking status, and (via
django-redis) the DRF throttle cache and the Channels channel layer.
"""

from __future__ import annotations

from functools import lru_cache

import redis
from django.conf import settings


@lru_cache(maxsize=1)
def get_redis_client() -> redis.Redis:
    """Return a process-wide singleton redis-py client (decoded responses)."""
    return redis.Redis.from_url(settings.REDIS_URL, decode_responses=True)


def ping() -> bool:
    """Used by the /api/ready/ endpoint. Never raises — returns False on failure."""
    try:
        return bool(get_redis_client().ping())
    except redis.RedisError:
        return False
