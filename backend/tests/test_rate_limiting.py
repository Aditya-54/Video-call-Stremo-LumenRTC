from __future__ import annotations

import pytest
from rest_framework.test import APIClient

# NOTE: the `_locmem_throttle_cache` autouse fixture in conftest.py already
# points the throttle cache at LocMemCache and clears it around every test,
# so these tests work without a running Redis instance.


@pytest.mark.django_db
def test_login_is_throttled_after_five_attempts_per_ip():
    """docs/protocol-contract.md: login 5/min/IP."""
    client = APIClient()
    statuses = []
    for _ in range(6):
        resp = client.post(
            "/api/auth/login/", {"username": "nobody", "password": "wrong"}, format="json"
        )
        statuses.append(resp.status_code)

    # First 5 attempts are evaluated normally (bad creds -> 400), the 6th is
    # throttled before it ever reaches the view logic.
    assert statuses[:5].count(429) == 0
    assert statuses[5] == 429


@pytest.mark.django_db
def test_throttled_response_uses_contract_error_shape():
    client = APIClient()
    for _ in range(6):
        resp = client.post(
            "/api/auth/login/", {"username": "nobody", "password": "wrong"}, format="json"
        )
    assert resp.status_code == 429
    assert "error" in resp.data
    assert "code" in resp.data["error"]
    assert "message" in resp.data["error"]


@pytest.mark.django_db
def test_guest_session_creation_is_throttled_per_ip(settings):
    client = APIClient()
    rate_limit = 30
    statuses = [
        client.post("/api/auth/guest/", {}, format="json").status_code
        for _ in range(rate_limit + 1)
    ]
    assert statuses[:rate_limit] == [201] * rate_limit
    assert statuses[rate_limit] == 429
