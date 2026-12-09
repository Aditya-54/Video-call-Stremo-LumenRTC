from __future__ import annotations

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.moderation.models import Block
from apps.rooms.models import Room, RoomParticipant, RoomStatus
from apps.rooms.serializers import (
    RoomCreateSerializer,
    RoomJoinResponseSerializer,
    RoomSerializer,
    RoomSummarySerializer,
)
from apps.sessions.models import Session, SessionParticipant, SessionParticipantRole, SessionState
from common.exceptions.errors import (
    NotRoomCreator,
    RoomFull,
    RoomNotFound,
    UserBlocked,
)
from common.utils.throttling import RoomCreateRateThrottle


def _get_active_room_or_404(room_code: str) -> Room:
    """Room expiry is enforced HERE, at read/join time — an expired room
    reads as ROOM_NOT_FOUND (404-shaped), never a 500 and never a "closed"
    room a client could otherwise probe the existence of.
    """
    try:
        # Case-insensitive: room codes are generated lowercase, but a user
        # may type/paste them in any case (mobile keyboards auto-capitalize,
        # the join form's own UX historically upper-cased input) — matching
        # case-sensitively here would silently 404 a real, active room.
        room = Room.objects.get(room_code__iexact=room_code)
    except Room.DoesNotExist as exc:
        raise RoomNotFound() from exc
    if room.status != RoomStatus.ACTIVE or room.is_expired:
        raise RoomNotFound()
    return room


def _attach_session(room: Room) -> Session | None:
    """Once a room has 2+ active participants, a call session exists for it
    — this is the private-room equivalent of what matchmaking does
    synchronously in `_create_match`. Telemetry (`/api/sessions/{id}/telemetry/`)
    can only be persisted once a session exists, so this must run on the
    join that brings the room to 2 participants (and stay idempotent for
    reconnects/rejoins).
    """
    active_participants = list(
        room.participants.filter(left_at__isnull=True).select_related("user")
    )
    if len(active_participants) < 2:
        return None

    session = room.sessions.exclude(state=SessionState.ENDED).order_by("-started_at").first()
    if session is None:
        session = Session.objects.create(room=room, state=SessionState.WAITING)

    for participant in active_participants:
        role = (
            SessionParticipantRole.INITIATOR
            if participant.user_id == room.created_by_id
            else SessionParticipantRole.PARTICIPANT
        )
        SessionParticipant.objects.get_or_create(
            session=session, user=participant.user, defaults={"role": role}
        )
    return session


class RoomListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get_throttles(self):
        if self.request.method == "POST":
            return [RoomCreateRateThrottle()]
        return super().get_throttles()

    def post(self, request: Request) -> Response:
        serializer = RoomCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        room = Room.objects.create(
            created_by=request.user,
            room_type=serializer.validated_data["room_type"],
        )
        RoomParticipant.objects.create(room=room, user=request.user)
        return Response(RoomSerializer(room).data, status=status.HTTP_201_CREATED)


class RoomDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request, room_code: str) -> Response:
        room = _get_active_room_or_404(room_code)
        return Response(RoomSummarySerializer(room).data)

    def delete(self, request: Request, room_code: str) -> Response:
        room = _get_active_room_or_404(room_code)
        if room.created_by_id != request.user.id:
            raise NotRoomCreator()
        room.status = RoomStatus.CLOSED
        room.save(update_fields=["status"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class RoomJoinView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request, room_code: str) -> Response:
        room = _get_active_room_or_404(room_code)

        # Lock the room row for the check-then-insert below: without it, two
        # people joining the last free place at the same instant could both
        # pass the capacity check and over-fill the room.
        with transaction.atomic():
            room = Room.objects.select_for_update().get(pk=room.pk)
            active_participants = room.participants.filter(left_at__isnull=True)
            already_in = active_participants.filter(user=request.user).exists()

            if not already_in:
                for participant in active_participants.select_related("user"):
                    if Block.exists_between(request.user.id, participant.user_id):
                        raise UserBlocked()
                if active_participants.count() >= room.max_participants:
                    raise RoomFull()

            RoomParticipant.objects.update_or_create(
                room=room,
                user=request.user,
                defaults={"left_at": None},
            )
            session = _attach_session(room)
        ws_url = f"{settings.WS_BASE_URL}/ws/rooms/{room.room_code}/"
        return Response(
            RoomJoinResponseSerializer(
                {
                    "room_code": room.room_code,
                    "ws_url": ws_url,
                    "session_id": str(session.id) if session else None,
                }
            ).data
        )


class RoomLeaveView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request, room_code: str) -> Response:
        room = _get_active_room_or_404(room_code)
        RoomParticipant.objects.filter(room=room, user=request.user, left_at__isnull=True).update(
            left_at=timezone.now()
        )
        return Response(status=status.HTTP_204_NO_CONTENT)
