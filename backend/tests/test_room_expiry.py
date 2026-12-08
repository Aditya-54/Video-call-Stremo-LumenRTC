from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from apps.rooms.models import Room


@pytest.mark.django_db
def test_expired_room_reads_as_not_found_on_get(auth_client, make_user):
    client, user = auth_client(make_user("creator"))
    room_code = client.post("/api/rooms/", {"room_type": "private"}, format="json").data[
        "room_code"
    ]
    room = Room.objects.get(room_code=room_code)
    room.expires_at = timezone.now() - timedelta(seconds=1)
    room.save(update_fields=["expires_at"])

    resp = client.get(f"/api/rooms/{room_code}/")
    assert resp.status_code == 404
    assert resp.data["error"]["code"] == "ROOM_NOT_FOUND"


@pytest.mark.django_db
def test_expired_room_reads_as_not_found_on_join(auth_client, make_user):
    creator_client, _ = auth_client(make_user("creator"))
    room_code = creator_client.post("/api/rooms/", {"room_type": "private"}, format="json").data[
        "room_code"
    ]
    room = Room.objects.get(room_code=room_code)
    room.expires_at = timezone.now() - timedelta(seconds=1)
    room.save(update_fields=["expires_at"])

    joiner_client, _ = auth_client(make_user("joiner"))
    resp = joiner_client.post(f"/api/rooms/{room_code}/join/")
    assert resp.status_code == 404
    assert resp.data["error"]["code"] == "ROOM_NOT_FOUND"


@pytest.mark.django_db
def test_fresh_room_has_expected_default_ttl():
    from django.conf import settings

    from apps.users.models import User

    user = User.objects.create_user(username="ttl-user", password="pass12345")
    room = Room.objects.create(created_by=user)
    delta = room.expires_at - room.created_at
    assert abs(delta.total_seconds() - settings.ROOM_TTL_HOURS * 3600) < 5
