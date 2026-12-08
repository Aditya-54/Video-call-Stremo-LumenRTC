"""Redis-backed DRF throttle classes matching the contract's rate limits.

We reuse DRF's built-in ``SimpleRateThrottle`` machinery (which stores
counters in Django's cache framework) and point ``CACHES["default"]`` at
Redis via ``django-redis`` (see config/settings/base.py). This gives us a
Redis-backed fixed-window counter without hand-rolling one, while still
being a real DRF throttle class per app scope, as required by the brief.

Rate limits (per docs/protocol-contract.md):
  - guest sessions: 30/min/IP (anonymous account creation)
  - login: 5/min/IP
  - register: 5/hour/IP
  - match/request: 10/min/user
  - reports: 5/hour/user
  - room creation: 20/hour/user
"""

from __future__ import annotations

from rest_framework.throttling import AnonRateThrottle, UserRateThrottle


class GuestRateThrottle(AnonRateThrottle):
    """30/min/IP — caps anonymous account creation (it is the one write
    endpoint anyone can hit without a token)."""

    scope = "guest"


class LoginRateThrottle(AnonRateThrottle):
    """5/min/IP — keyed by IP because login has no authenticated user yet."""

    scope = "login"


class RegisterRateThrottle(AnonRateThrottle):
    """5/hour/IP."""

    scope = "register"


class MatchRequestRateThrottle(UserRateThrottle):
    """10/min/user."""

    scope = "match_request"


class ReportRateThrottle(UserRateThrottle):
    """5/hour/user."""

    scope = "report"


class RoomCreateRateThrottle(UserRateThrottle):
    """20/hour/user."""

    scope = "room_create"
