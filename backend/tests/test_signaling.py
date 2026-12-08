from __future__ import annotations

import uuid

import pytest
from channels.db import database_sync_to_async
from channels.routing import URLRouter
from channels.testing import WebsocketCommunicator
from rest_framework_simplejwt.tokens import RefreshToken

from apps.rooms.models import Room, RoomParticipant
from apps.signaling.auth import JWTAuthMiddlewareStack
from apps.signaling.routing import websocket_urlpatterns
from apps.users.models import User

# All tests here use `transaction=True`: Channels consumers do their DB work
# via `database_sync_to_async`, which runs on a *different thread with its
# own DB connection* than the one pytest-django wraps in a rolled-back
# transaction. Without `transaction=True` (which gives real commits + a
# truncate-based reset between tests, like Django's TransactionTestCase),
# writes made from inside the consumer either aren't visible to it (still
# uncommitted on another connection) or leak between tests (committed for
# real but never rolled back).


def _app():
    return JWTAuthMiddlewareStack(URLRouter(websocket_urlpatterns))


@database_sync_to_async
def _token(user) -> str:
    return str(RefreshToken.for_user(user).access_token)


@database_sync_to_async
def _create_room_with_creator() -> tuple[Room, User]:
    user = User.objects.create_user(
        username=f"creator-{uuid.uuid4().hex[:8]}", password="pass12345"
    )
    room = Room.objects.create(created_by=user)
    RoomParticipant.objects.create(room=room, user=user)
    return room, user


async def _assert_rejected(communicator: WebsocketCommunicator, code: int) -> None:
    """Rejections accept the handshake and then close with the contract's
    44xx code; closing before accept would surface as a bare 1006 in browsers.
    """
    connected, _ = await communicator.connect()
    assert connected is True
    message = await communicator.receive_output()
    assert message == {"type": "websocket.close", "code": code}


@database_sync_to_async
def _create_user(prefix: str) -> User:
    return User.objects.create_user(
        username=f"{prefix}-{uuid.uuid4().hex[:8]}", password="pass12345"
    )


@pytest.mark.django_db(transaction=True)
async def test_room_ws_rejects_missing_token():
    room, _ = await _create_room_with_creator()
    communicator = WebsocketCommunicator(_app(), f"/ws/rooms/{room.room_code}/")
    await _assert_rejected(communicator, 4401)
    await communicator.disconnect()


@pytest.mark.django_db(transaction=True)
async def test_room_ws_rejects_invalid_token():
    room, _ = await _create_room_with_creator()
    communicator = WebsocketCommunicator(
        _app(), f"/ws/rooms/{room.room_code}/?token=not-a-real-token"
    )
    await _assert_rejected(communicator, 4401)
    await communicator.disconnect()


@pytest.mark.django_db(transaction=True)
async def test_room_ws_rejects_non_participant():
    room, _creator = await _create_room_with_creator()
    outsider = await _create_user("outsider")
    token = await _token(outsider)
    communicator = WebsocketCommunicator(_app(), f"/ws/rooms/{room.room_code}/?token={token}")
    await _assert_rejected(communicator, 4403)
    await communicator.disconnect()


@pytest.mark.django_db(transaction=True)
async def test_room_ws_accepts_participant_and_survives_unknown_message_type():
    room, creator = await _create_room_with_creator()
    token = await _token(creator)
    communicator = WebsocketCommunicator(_app(), f"/ws/rooms/{room.room_code}/?token={token}")
    connected, _ = await communicator.connect()
    assert connected is True

    # Unknown type: contract requires this be rejected gracefully, not crash
    # the consumer or close the connection.
    await communicator.send_json_to({"type": "totally_bogus", "payload": {}})
    response = await communicator.receive_json_from()
    assert response["type"] == "error"
    assert response["payload"]["code"] == "UNKNOWN_TYPE"

    # Missing payload key entirely.
    await communicator.send_json_to({"type": "offer"})
    response = await communicator.receive_json_from()
    assert response["type"] == "error"
    assert response["payload"]["code"] == "INVALID_ENVELOPE"

    # Oversized message (>16KB).
    await communicator.send_json_to({"type": "offer", "payload": {"sdp": "x" * (17 * 1024)}})
    response = await communicator.receive_json_from()
    assert response["type"] == "error"
    assert response["payload"]["code"] == "MESSAGE_TOO_LARGE"

    # The connection is still alive and functional after all of the above.
    await communicator.send_json_to({"type": "not_a_type_either", "payload": {}})
    response = await communicator.receive_json_from()
    assert response["type"] == "error"

    await communicator.disconnect()


@pytest.mark.django_db(transaction=True)
async def test_matchmaking_ws_rejects_missing_token():
    communicator = WebsocketCommunicator(_app(), "/ws/matchmaking/")
    await _assert_rejected(communicator, 4401)
    await communicator.disconnect()


@pytest.mark.django_db(transaction=True)
async def test_matchmaking_ws_sends_queue_joined_on_connect():
    user = await _create_user("mm-user")
    token = await _token(user)
    communicator = WebsocketCommunicator(_app(), f"/ws/matchmaking/?token={token}")
    connected, _ = await communicator.connect()
    assert connected is True
    response = await communicator.receive_json_from()
    assert response == {"type": "queue_joined", "payload": {}}
    await communicator.disconnect()


@pytest.mark.django_db(transaction=True)
async def test_room_ws_rejects_unknown_room_with_4404():
    user = await _create_user("lost")
    token = await _token(user)
    communicator = WebsocketCommunicator(_app(), f"/ws/rooms/nosuchroom/?token={token}")
    await _assert_rejected(communicator, 4404)
    await communicator.disconnect()
