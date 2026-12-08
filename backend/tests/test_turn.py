from __future__ import annotations

import io
import json
from unittest import mock

import pytest
from django.core.cache import cache

from apps.telemetry.turn import CLOUDFLARE_CACHE_KEY, METERED_CACHE_KEY, generate_turn_credentials

CF_RESPONSE = {
    "iceServers": [
        {"urls": ["stun:stun.cloudflare.com:3478"]},
        {
            "urls": [
                "turn:turn.cloudflare.com:3478?transport=udp",
                "turns:turn.cloudflare.com:443?transport=tcp",
            ],
            "username": "cf-user",
            "credential": "cf-pass",
        },
    ]
}


@pytest.fixture(autouse=True)
def _clear_turn_cache():
    cache.delete_many([CLOUDFLARE_CACHE_KEY, METERED_CACHE_KEY])
    yield
    cache.delete_many([CLOUDFLARE_CACHE_KEY, METERED_CACHE_KEY])


def _fake_urlopen(payload):
    response = mock.MagicMock()
    response.__enter__.return_value = io.BytesIO(json.dumps(payload).encode())
    return mock.patch("urllib.request.urlopen", return_value=response)


def test_cloudflare_credentials_are_passed_through_and_cached(settings):
    settings.CLOUDFLARE_TURN_KEY_ID = "key-id"
    settings.CLOUDFLARE_TURN_KEY_API_TOKEN = "key-secret"

    with _fake_urlopen(CF_RESPONSE) as urlopen:
        first = generate_turn_credentials("user-1")
        second = generate_turn_credentials("user-2")

    assert urlopen.call_count == 1  # second call served from cache
    request = urlopen.call_args.args[0]
    assert request.full_url.endswith("/keys/key-id/credentials/generate-ice-servers")
    assert request.get_header("Authorization") == "Bearer key-secret"
    assert first.ice_servers == CF_RESPONSE["iceServers"]
    assert first.username == "cf-user" and first.credential == "cf-pass"
    assert second.ice_servers == first.ice_servers


def test_cloudflare_failure_falls_back_to_no_turn(settings):
    import urllib.error

    settings.CLOUDFLARE_TURN_KEY_ID = "key-id"
    settings.CLOUDFLARE_TURN_KEY_API_TOKEN = "key-secret"
    with mock.patch("urllib.request.urlopen", side_effect=urllib.error.URLError("down")):
        creds = generate_turn_credentials("user-1")
    assert creds.ice_servers == []
    assert creds.urls == []


def test_metered_credentials_are_passed_through(settings):
    settings.CLOUDFLARE_TURN_KEY_ID = ""
    settings.METERED_TURN_DOMAIN = "lumenrtc.metered.live"
    settings.METERED_TURN_API_KEY = "abc123"
    servers = [
        {"urls": "stun:stun.relay.metered.ca:80"},
        {
            "urls": "turn:standard.relay.metered.ca:443",
            "username": "m-user",
            "credential": "m-pass",
        },
    ]
    with _fake_urlopen(servers) as urlopen:
        creds = generate_turn_credentials("user-1")
        generate_turn_credentials("user-2")

    assert urlopen.call_count == 1
    assert urlopen.call_args.args[0].full_url == (
        "https://lumenrtc.metered.live/api/v1/turn/credentials?apiKey=abc123"
    )
    assert creds.ice_servers == servers
    assert creds.username == "m-user"
    assert creds.urls == ["turn:standard.relay.metered.ca:443"]


def test_coturn_scheme_when_cloudflare_not_configured(settings):
    settings.CLOUDFLARE_TURN_KEY_ID = ""
    settings.METERED_TURN_DOMAIN = ""
    settings.TURN_SECRET = "s3cret"
    settings.TURN_URLS = ["turn:turn.example.com:3478"]
    creds = generate_turn_credentials("user-1")
    assert creds.username.endswith(":user-1")
    assert creds.ice_servers == [
        {
            "urls": ["turn:turn.example.com:3478"],
            "username": creds.username,
            "credential": creds.credential,
        }
    ]


def test_no_turn_configured_returns_empty(settings):
    settings.CLOUDFLARE_TURN_KEY_ID = ""
    settings.METERED_TURN_DOMAIN = ""
    settings.TURN_SECRET = ""
    settings.TURN_URLS = []
    assert generate_turn_credentials("user-1").ice_servers == []
