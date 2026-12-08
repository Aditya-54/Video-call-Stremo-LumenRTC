"""Short-lived coturn REST API credential generation.

Django never runs a TURN server itself (coturn runs separately, per the
migration plan) — it only issues time-limited credentials the browser hands
to coturn. Algorithm is coturn's standard "REST API" scheme:

    username  = "<unix-expiry-timestamp>:<user-id>"
    credential = base64( HMAC-SHA1(turn_secret, username) )

TURN_SECRET must match the `static-auth-secret` configured on the coturn
server, and both must be provisioned via environment variables — never
hardcoded (see backend/.env.example).
"""

from __future__ import annotations

import base64
import dataclasses
import hashlib
import hmac
import time

from django.conf import settings


@dataclasses.dataclass(frozen=True)
class TurnCredentials:
    urls: list[str]
    username: str
    credential: str
    ttl: int


def generate_turn_credentials(user_id: str) -> TurnCredentials:
    ttl = settings.TURN_CRED_TTL_SECONDS
    expiry = int(time.time()) + ttl
    username = f"{expiry}:{user_id}"
    digest = hmac.new(
        settings.TURN_SECRET.encode("utf-8"), username.encode("utf-8"), hashlib.sha1
    ).digest()
    credential = base64.b64encode(digest).decode("utf-8")
    return TurnCredentials(
        urls=list(settings.TURN_URLS), username=username, credential=credential, ttl=ttl
    )
