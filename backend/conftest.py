from __future__ import annotations

import pytest
from django.core.cache import cache as django_cache
from rest_framework.test import APIClient

from apps.users.models import User


@pytest.fixture(autouse=True)
def _in_memory_channel_layer(settings):
    """Most tests don't need a real Redis-backed channel layer — Channels'
    InMemoryChannelLayer gives the same group_send/group semantics for a
    single test process without requiring a Redis server. Tests that
    specifically exercise the Redis-backed matchmaking *queue* (not the
    channel layer) still talk to real Redis via common.utils.redis_client.
    """
    settings.CHANNEL_LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}


@pytest.fixture(autouse=True)
def _locmem_throttle_cache(settings):
    """DRF's throttle classes (common/utils/throttling.py) read/write
    through Django's cache framework, which we point at Redis in real
    deployments (django-redis). Tests shouldn't need a live Redis just to
    exercise throttle *logic* — swap in Django's in-process LocMemCache so
    every test that hits a throttled endpoint works without one. Only
    tests/test_matchmaking.py talks to real Redis on purpose, via
    common.utils.redis_client directly (not through this cache setting).
    """
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
    django_cache.clear()
    yield
    django_cache.clear()


@pytest.fixture
def api_client() -> APIClient:
    return APIClient()


@pytest.fixture
def make_user(db):
    def _make_user(username: str = "alice", password: str = "pass12345", **kwargs) -> User:
        return User.objects.create_user(username=username, password=password, **kwargs)

    return _make_user


@pytest.fixture
def auth_client(make_user):
    def _auth_client(user=None):
        user = user or make_user()
        client = APIClient()
        from rest_framework_simplejwt.tokens import RefreshToken

        access = str(RefreshToken.for_user(user).access_token)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        return client, user

    return _auth_client


def access_token_for(user) -> str:
    from rest_framework_simplejwt.tokens import RefreshToken

    return str(RefreshToken.for_user(user).access_token)
