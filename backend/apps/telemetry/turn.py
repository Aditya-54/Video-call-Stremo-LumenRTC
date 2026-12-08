"""Short-lived TURN credentials for the browser.

Django never relays media itself; it only hands the browser time-limited
TURN credentials. Providers, chosen by configuration (first match wins):

1. **Cloudflare TURN** when ``CLOUDFLARE_TURN_KEY_ID`` and
   ``CLOUDFLARE_TURN_KEY_API_TOKEN`` are set. The backend calls Cloudflare's
   ``generate-ice-servers`` endpoint; the key secret never reaches the browser.
2. **Metered / Open Relay** (500 MB/month free, no card) when
   ``METERED_TURN_DOMAIN`` (``<app>.metered.live``) and
   ``METERED_TURN_API_KEY`` are set. The backend calls
   ``GET /api/v1/turn/credentials?apiKey=...``.

   Managed-provider results are cached briefly so every call setup doesn't
   hit the provider, and the ICE servers are passed through as-is.
3. **Self-hosted coturn** (local Docker / your own server) when
   ``TURN_SECRET`` and ``TURN_URLS`` are set, using coturn's standard
   "REST API" scheme::

       username   = "<unix-expiry-timestamp>:<user-id>"
       credential = base64( HMAC-SHA1(turn_secret, username) )

With neither configured, no TURN servers are returned and calls use STUN
only (fine on most home networks, unreliable on strict office/campus
networks).
"""

from __future__ import annotations

import base64
import dataclasses
import hashlib
import hmac
import json
import logging
import time
import urllib.error
import urllib.parse
import urllib.request

from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger("lumenrtc.turn")

CLOUDFLARE_URL = (
    "https://rtc.live.cloudflare.com/v1/turn/keys/{key_id}/credentials/generate-ice-servers"
)
CLOUDFLARE_CACHE_KEY = "lumenrtc:turn:cloudflare"
METERED_URL = "https://{domain}/api/v1/turn/credentials?apiKey={api_key}"
METERED_CACHE_KEY = "lumenrtc:turn:metered"


@dataclasses.dataclass(frozen=True)
class TurnCredentials:
    urls: list[str]
    username: str
    credential: str
    ttl: int
    # Full RTCIceServer list for the browser (may include several entries,
    # e.g. Cloudflare's STUN + TURN). `urls/username/credential` above mirror
    # the first TURN entry for older clients.
    ice_servers: list[dict] = dataclasses.field(default_factory=list)


def generate_turn_credentials(user_id: str) -> TurnCredentials:
    if settings.CLOUDFLARE_TURN_KEY_ID and settings.CLOUDFLARE_TURN_KEY_API_TOKEN:
        return _managed_credentials(CLOUDFLARE_CACHE_KEY, _fetch_cloudflare_ice_servers)
    if settings.METERED_TURN_DOMAIN and settings.METERED_TURN_API_KEY:
        return _managed_credentials(METERED_CACHE_KEY, _fetch_metered_ice_servers)
    if settings.TURN_SECRET and settings.TURN_URLS:
        return _coturn_credentials(user_id)
    return TurnCredentials(urls=[], username="", credential="", ttl=0)


def _coturn_credentials(user_id: str) -> TurnCredentials:
    ttl = settings.TURN_CRED_TTL_SECONDS
    expiry = int(time.time()) + ttl
    username = f"{expiry}:{user_id}"
    digest = hmac.new(
        settings.TURN_SECRET.encode("utf-8"), username.encode("utf-8"), hashlib.sha1
    ).digest()
    credential = base64.b64encode(digest).decode("utf-8")
    urls = list(settings.TURN_URLS)
    return TurnCredentials(
        urls=urls,
        username=username,
        credential=credential,
        ttl=ttl,
        ice_servers=[{"urls": urls, "username": username, "credential": credential}],
    )


def _managed_credentials(cache_key: str, fetch) -> TurnCredentials:
    ttl = settings.TURN_CRED_TTL_SECONDS
    ice_servers = cache.get(cache_key)
    if ice_servers is None:
        ice_servers = fetch(ttl)
        if ice_servers:
            # Re-use for a fraction of the TTL so handed-out credentials
            # always have plenty of lifetime left.
            cache.set(cache_key, ice_servers, timeout=max(ttl // 4, 60))

    turn = next((s for s in ice_servers if s.get("username")), None)
    return TurnCredentials(
        urls=_as_list(turn["urls"]) if turn else [],
        username=turn["username"] if turn else "",
        credential=turn["credential"] if turn else "",
        ttl=ttl if ice_servers else 0,
        ice_servers=ice_servers,
    )


def _fetch_cloudflare_ice_servers(ttl: int) -> list[dict]:
    request = urllib.request.Request(
        CLOUDFLARE_URL.format(key_id=settings.CLOUDFLARE_TURN_KEY_ID),
        data=json.dumps({"ttl": ttl}).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {settings.CLOUDFLARE_TURN_KEY_API_TOKEN}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    return _request_ice_servers(request, "Cloudflare")


def _fetch_metered_ice_servers(ttl: int) -> list[dict]:
    url = METERED_URL.format(
        domain=settings.METERED_TURN_DOMAIN.removeprefix("https://").strip("/"),
        api_key=urllib.parse.quote(settings.METERED_TURN_API_KEY),
    )
    return _request_ice_servers(urllib.request.Request(url, method="GET"), "Metered")


def _request_ice_servers(request: urllib.request.Request, provider: str) -> list[dict]:
    try:
        with urllib.request.urlopen(request, timeout=5) as response:  # noqa: S310 - fixed https URL
            body = json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        # Never fail the call over this: the browser falls back to STUN.
        # (Exception text never includes the URL, so no key is logged.)
        logger.warning("%s TURN credential request failed: %s", provider, exc)
        return []

    # Cloudflare: {"iceServers": [...]}; Metered: a bare list.
    servers = body.get("iceServers") if isinstance(body, dict) else body
    if isinstance(servers, dict):  # legacy single-server shape
        servers = [servers]
    return [s for s in servers or [] if isinstance(s, dict) and s.get("urls")]


def _as_list(urls: str | list[str]) -> list[str]:
    """RTCIceServer.urls may be a single string (Metered) or a list."""
    return [urls] if isinstance(urls, str) else list(urls)
