"""Channels consumers for the three websocket routes in
docs/protocol-contract.md.

All three enforce, in `connect()`, before joining any group (rejections
use `reject()`, which accepts then closes so the 44xx code reaches the
browser):
  1. A valid JWT was resolved to a real user by JWTAuthMiddleware
     (else close(4401), per contract).
  2. The user is an actual participant of the room/session they're
     connecting to — room/session membership is NEVER trusted from the
     message body, only from the DB, checked at connect time.

Django/Channels never parses or relays actual media — `offer`/`answer`/
`ice_candidate` payloads are forwarded opaquely between the two browsers.
"""

from __future__ import annotations

import asyncio
import logging

from channels.db import database_sync_to_async
from django.conf import settings

from apps.matchmaking.services import retry_match, user_group_name
from apps.rooms.models import Room, RoomParticipant, RoomStatus
from apps.sessions.models import Session, SessionState
from apps.signaling.validation import ValidatingJsonWebsocketConsumer

logger = logging.getLogger("lumenrtc.signaling")

CLOSE_UNAUTHENTICATED = 4401
CLOSE_NOT_FOUND = 4404
CLOSE_FORBIDDEN = 4403


async def reject(consumer, code: int) -> None:
    """Refuse a connection with one of the contract's 44xx close codes.

    Closing *before* `accept()` makes the ASGI server refuse the HTTP
    upgrade itself (Daphne answers `403 Access denied`), so the browser only
    ever sees a generic 1006 and the custom code is lost. Accepting first
    and then closing delivers the real close frame, letting the frontend
    tell auth/membership/not-found failures (terminal) apart from transient
    network drops (retryable). No group is joined and no message is
    relayed before the close, so accepting briefly grants nothing.

    The short pause matters behind reverse proxies (Render's edge, in
    production): sent back-to-back, the close frame leaves in the same TCP
    segment as the 101 response, and a proxy that only switches to tunnelling
    after parsing the 101 silently drops it, leaving the socket open forever.
    """
    consumer.rejected = True
    await consumer.accept()
    await asyncio.sleep(settings.WS_REJECT_CLOSE_DELAY_SECONDS)
    await consumer.close(code=code)


class RoomConsumer(ValidatingJsonWebsocketConsumer):
    """`/ws/rooms/{room_code}/` — relays offer/answer/ice_candidate opaquely
    between the (at most two, for private rooms) active participants.
    """

    allowed_client_types = frozenset({"offer", "answer", "ice_candidate", "leave"})

    async def connect(self) -> None:
        user = self.scope.get("user")
        if user is None or not user.is_authenticated:
            await reject(self, CLOSE_UNAUTHENTICATED)
            return

        room_code = self.scope["url_route"]["kwargs"]["room_code"]
        room = await self._get_active_room(room_code)
        if room is None:
            await reject(self, CLOSE_NOT_FOUND)
            return

        is_participant = await self._is_active_participant(room, user)
        if not is_participant:
            await reject(self, CLOSE_FORBIDDEN)
            return

        self.room_id = room.id
        self.room_code = room.room_code
        self.group_name = f"room_{room.room_code}"
        self.user = user

        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

        # By the time a second participant's WS connects, the REST join call
        # that preceded it has already created the room's Session (see
        # apps/rooms/views.py::_attach_session) — surfacing it here is what
        # lets the *first* participant (already connected, waiting) learn the
        # session_id without an extra REST round-trip.
        session_id = await self._get_active_session_id(room)
        await self.channel_layer.group_send(
            self.group_name,
            {
                "type": "room.peer_joined",
                "sender_channel": self.channel_name,
                "payload": {
                    "user_id": str(user.id),
                    "display_name": user.display_name,
                    "session_id": session_id,
                },
            },
        )

    async def disconnect(self, close_code: int) -> None:
        group_name = getattr(self, "group_name", None)
        if group_name is None:
            return
        await self._mark_left(getattr(self, "room_id", None), getattr(self, "user", None))
        await self.channel_layer.group_discard(group_name, self.channel_name)
        await self.channel_layer.group_send(
            group_name,
            {
                "type": "room.peer_left",
                "sender_channel": self.channel_name,
                "payload": {"user_id": str(self.user.id)},
            },
        )

    async def dispatch_message(self, msg_type: str, payload: dict) -> None:
        if msg_type == "leave":
            await self.close(code=1000)
            return
        # offer / answer / ice_candidate: relay opaquely, sender excluded.
        await self.channel_layer.group_send(
            self.group_name,
            {
                "type": "room.relay",
                "sender_channel": self.channel_name,
                "msg_type": msg_type,
                "payload": payload,
            },
        )

    async def room_relay(self, event: dict) -> None:
        if event["sender_channel"] == self.channel_name:
            return
        await self.send_json({"type": event["msg_type"], "payload": event["payload"]})

    async def room_peer_joined(self, event: dict) -> None:
        if event["sender_channel"] == self.channel_name:
            return
        await self.send_json({"type": "peer_joined", "payload": event["payload"]})

    async def room_peer_left(self, event: dict) -> None:
        if event["sender_channel"] == self.channel_name:
            return
        await self.send_json({"type": "peer_left", "payload": event["payload"]})

    @database_sync_to_async
    def _get_active_room(self, room_code: str) -> Room | None:
        try:
            # Case-insensitive to match apps/rooms/views.py's REST lookup —
            # see the comment there for why.
            room = Room.objects.get(room_code__iexact=room_code)
        except Room.DoesNotExist:
            return None
        if room.status != RoomStatus.ACTIVE or room.is_expired:
            return None
        return room

    @database_sync_to_async
    def _is_active_participant(self, room: Room, user) -> bool:
        return RoomParticipant.objects.filter(room=room, user=user, left_at__isnull=True).exists()

    @database_sync_to_async
    def _get_active_session_id(self, room: Room) -> str | None:
        session = (
            Session.objects.filter(room=room)
            .exclude(state=SessionState.ENDED)
            .order_by("-started_at")
            .first()
        )
        return str(session.id) if session else None

    @database_sync_to_async
    def _mark_left(self, room_id, user) -> None:
        if room_id is None or user is None:
            return
        from django.utils import timezone

        RoomParticipant.objects.filter(room_id=room_id, user=user, left_at__isnull=True).update(
            left_at=timezone.now()
        )


class MatchmakingConsumer(ValidatingJsonWebsocketConsumer):
    """`/ws/matchmaking/` — server-to-client only (queue_joined, match_found,
    cancelled). Any client-sent message is rejected gracefully as unknown
    type, since the contract defines no client -> server messages here.
    """

    allowed_client_types = frozenset()

    async def connect(self) -> None:
        user = self.scope.get("user")
        if user is None or not user.is_authenticated:
            await reject(self, CLOSE_UNAUTHENTICATED)
            return

        self.user = user
        self.group_name = user_group_name(user.id)
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await self.send_json({"type": "queue_joined", "payload": {}})
        self.retry_task = asyncio.ensure_future(self._retry_loop())

    async def disconnect(self, close_code: int) -> None:
        retry_task = getattr(self, "retry_task", None)
        if retry_task is not None:
            retry_task.cancel()
        group_name = getattr(self, "group_name", None)
        if group_name:
            await self.channel_layer.group_discard(group_name, self.channel_name)

    async def _retry_loop(self) -> None:
        """While this user waits, periodically try to pair them again, so a
        match skipped only because the partner was "recent" still happens
        once that preference lapses. A match arrives via `match_found`."""
        while True:
            await asyncio.sleep(settings.MATCHMAKING_RETRY_SECONDS)
            try:
                await database_sync_to_async(retry_match)(self.user)
            except Exception:  # noqa: BLE001 - never let a retry kill the socket
                logger.exception("Matchmaking retry failed for %s", self.user.id)

    async def dispatch_message(self, msg_type: str, payload: dict) -> None:
        pass  # unreachable: allowed_client_types is empty

    async def matchmaking_event(self, event: dict) -> None:
        await self.send_json({"type": event["event_type"], "payload": event["payload"]})


class SessionConsumer(ValidatingJsonWebsocketConsumer):
    """`/ws/session/{session_id}/` — server-to-client only (state_changed,
    reconnect).

    TODO(later phase): nothing yet publishes to `session_{id}` groups
    automatically on room-level peer_joined/peer_left/QoE events — that
    state-machine wiring (CREATED -> WAITING -> CONNECTING -> ... per the
    contract) belongs to the adaptive-QoE/session-lifecycle phase, not this
    control-plane scaffolding pass. The transport (auth, membership check,
    group broadcast) is complete and ready for that logic to call
    `channel_layer.group_send(f"session_{id}", {"type": "session.state_changed", ...})`.
    """

    allowed_client_types = frozenset()

    async def connect(self) -> None:
        user = self.scope.get("user")
        if user is None or not user.is_authenticated:
            await reject(self, CLOSE_UNAUTHENTICATED)
            return

        session_id = self.scope["url_route"]["kwargs"]["session_id"]
        is_participant = await self._is_participant(session_id, user)
        if is_participant is None:
            await reject(self, CLOSE_NOT_FOUND)
            return
        if not is_participant:
            await reject(self, CLOSE_FORBIDDEN)
            return

        self.session_id = session_id
        self.group_name = f"session_{session_id}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code: int) -> None:
        group_name = getattr(self, "group_name", None)
        if group_name:
            await self.channel_layer.group_discard(group_name, self.channel_name)

    async def dispatch_message(self, msg_type: str, payload: dict) -> None:
        pass  # unreachable: allowed_client_types is empty

    async def session_state_changed(self, event: dict) -> None:
        await self.send_json({"type": "state_changed", "payload": {"state": event["state"]}})

    async def session_reconnect(self, event: dict) -> None:
        await self.send_json({"type": "reconnect", "payload": event.get("payload", {})})

    @database_sync_to_async
    def _is_participant(self, session_id, user) -> bool | None:
        try:
            session = Session.objects.get(id=session_id)
        except (Session.DoesNotExist, ValueError):
            return None
        return session.participants.filter(user=user).exists()
