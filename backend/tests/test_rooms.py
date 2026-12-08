from __future__ import annotations

import pytest

from apps.rooms.models import RoomParticipant


@pytest.mark.django_db
def test_creator_can_create_and_retrieve_room(auth_client):
    client, user = auth_client()
    resp = client.post("/api/rooms/", {"room_type": "private"}, format="json")
    assert resp.status_code == 201
    room_code = resp.data["room_code"]
    assert resp.data["created_by"] == user.id

    detail = client.get(f"/api/rooms/{room_code}/")
    assert detail.status_code == 200
    assert detail.data["room_code"] == room_code
    # summary must not leak PII of other participants
    assert "created_by" not in detail.data


@pytest.mark.django_db
def test_join_unknown_room_code_returns_room_not_found(auth_client):
    client, _ = auth_client()
    resp = client.post("/api/rooms/does-not-exist/join/")
    assert resp.status_code == 404
    assert resp.data["error"]["code"] == "ROOM_NOT_FOUND"


@pytest.mark.django_db
def test_join_requires_knowing_the_room_code(auth_client, make_user):
    """A user with no invitation (i.e. who never learns the room_code) has no
    way to join a private room — there is no listing endpoint. This test
    documents that the room_code itself IS the capability token: joining
    with the correct code succeeds, and there's no other route in."""
    creator_client, creator = auth_client(make_user("creator"))
    create_resp = creator_client.post("/api/rooms/", {"room_type": "private"}, format="json")
    room_code = create_resp.data["room_code"]

    joiner_client, joiner = auth_client(make_user("joiner"))
    join_resp = joiner_client.post(f"/api/rooms/{room_code}/join/")
    assert join_resp.status_code == 200
    assert join_resp.data["room_code"] == room_code
    assert "ws_url" in join_resp.data

    assert (
        RoomParticipant.objects.filter(
            room__room_code=room_code, user=joiner, left_at__isnull=True
        ).count()
        == 1
    )


@pytest.mark.django_db
def test_room_join_respects_capacity(auth_client, make_user):
    creator_client, creator = auth_client(make_user("creator"))
    room_code = creator_client.post("/api/rooms/", {"room_type": "private"}, format="json").data[
        "room_code"
    ]

    second_client, _ = auth_client(make_user("second"))
    assert second_client.post(f"/api/rooms/{room_code}/join/").status_code == 200

    third_client, _ = auth_client(make_user("third"))
    resp = third_client.post(f"/api/rooms/{room_code}/join/")
    assert resp.status_code == 409
    assert resp.data["error"]["code"] == "ROOM_FULL"


@pytest.mark.django_db
def test_only_creator_can_delete_room(auth_client, make_user):
    creator_client, creator = auth_client(make_user("creator"))
    room_code = creator_client.post("/api/rooms/", {"room_type": "private"}, format="json").data[
        "room_code"
    ]

    other_client, _ = auth_client(make_user("other"))
    other_client.post(f"/api/rooms/{room_code}/join/")

    denied = other_client.delete(f"/api/rooms/{room_code}/")
    assert denied.status_code == 403
    assert denied.data["error"]["code"] == "NOT_ROOM_CREATOR"

    allowed = creator_client.delete(f"/api/rooms/{room_code}/")
    assert allowed.status_code == 204

    # A closed room reads as not-found, not as some other status.
    assert creator_client.get(f"/api/rooms/{room_code}/").status_code == 404


@pytest.mark.django_db
def test_leave_room(auth_client, make_user):
    creator_client, creator = auth_client(make_user("creator"))
    room_code = creator_client.post("/api/rooms/", {"room_type": "private"}, format="json").data[
        "room_code"
    ]
    resp = creator_client.post(f"/api/rooms/{room_code}/leave/")
    assert resp.status_code == 204
    participant = RoomParticipant.objects.get(room__room_code=room_code, user=creator)
    assert participant.left_at is not None
