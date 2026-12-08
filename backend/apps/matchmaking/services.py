"""Redis-backed matchmaking service.

The correctness requirement is: **two concurrent match requests must never
both "win" the same pairing, and a user must never be matched twice.**

We get atomicity from a single Lua script executed by Redis (Lua scripts run
to completion without interleaving with any other command, including another
invocation of the same script from a different process/thread — this is the
same guarantee EVAL/EVALSHA always provide, no separate WATCH/MULTI needed).
The script, in one atomic step:

  1. Pops candidates off the FIFO waiting queue.
  2. Skips (and later restores, in order) any candidate the requester has
     blocked or is blocked by.
  3. Drops a stale self-entry if the requester is somehow already queued.
  4. Returns the first acceptable candidate, OR, if none exist, pushes the
     requester onto the queue and returns nil.

Because this all happens inside one EVAL call, there is no window in which
two callers could both observe the same "winning" candidate.
"""

from __future__ import annotations

import dataclasses
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.conf import settings
from django.utils import timezone

from apps.matchmaking.models import MatchRequest, MatchRequestStatus
from apps.moderation.models import Block
from apps.rooms.models import Room, RoomParticipant, RoomType
from apps.sessions.models import Session, SessionParticipant, SessionParticipantRole, SessionState
from common.utils.redis_client import get_redis_client

logger = logging.getLogger("lumenrtc.matchmaking")

_MATCH_LUA = """
local queue_key = KEYS[1]
local requester = ARGV[1]
local blocked = {}
for i = 2, #ARGV do
    blocked[ARGV[i]] = true
end

local skipped = {}
local winner = nil

while true do
    local candidate = redis.call('RPOP', queue_key)
    if not candidate then
        break
    end
    if candidate == requester then
        -- stale self entry from a previous crashed/duplicate request; drop it
    elseif blocked[candidate] then
        table.insert(skipped, candidate)
    else
        winner = candidate
        break
    end
end

-- restore skipped (blocked) candidates to the tail, preserving their
-- original relative order
for i = #skipped, 1, -1 do
    redis.call('RPUSH', queue_key, skipped[i])
end

if not winner then
    redis.call('RPUSH', queue_key, requester)
end

return winner
"""


def user_group_name(user_id) -> str:
    """Channels group name a user's /ws/matchmaking/ connection joins."""
    return f"mm_user_{user_id}"


def _queue_key() -> str:
    return settings.MATCHMAKING_QUEUE_KEY


def _push_ws_event(user_id, event_type: str, payload: dict) -> None:
    channel_layer = get_channel_layer()
    if channel_layer is None:  # pragma: no cover - misconfiguration guard
        logger.warning("No channel layer configured; skipping %s for %s", event_type, user_id)
        return
    async_to_sync(channel_layer.group_send)(
        user_group_name(user_id),
        {"type": "matchmaking.event", "event_type": event_type, "payload": payload},
    )


@dataclasses.dataclass(frozen=True)
class MatchOutcome:
    status: str  # "searching" | "matched"
    match_request_id: str
    room_code: str | None = None


def _dequeue_from_redis(user_id: str, blocked_ids: list[str]) -> str | None:
    client = get_redis_client()
    result = client.eval(_MATCH_LUA, 1, _queue_key(), user_id, *blocked_ids)
    return result


def _remove_from_redis_queue(user_id: str) -> None:
    client = get_redis_client()
    client.lrem(_queue_key(), 0, user_id)


def _blocked_user_ids(user) -> list[str]:
    ids = set(Block.objects.filter(blocker=user).values_list("blocked_id", flat=True)) | set(
        Block.objects.filter(blocked=user).values_list("blocker_id", flat=True)
    )
    return [str(i) for i in ids]


def _create_match(user_a, user_b, req_a: MatchRequest, req_b: MatchRequest) -> Room:
    room = Room.objects.create(created_by=user_b, room_type=RoomType.MATCHMAKING)
    RoomParticipant.objects.create(room=room, user=user_b)
    RoomParticipant.objects.create(room=room, user=user_a)

    session = Session.objects.create(room=room, state=SessionState.WAITING)
    SessionParticipant.objects.create(
        session=session, user=user_b, role=SessionParticipantRole.INITIATOR
    )
    SessionParticipant.objects.create(
        session=session, user=user_a, role=SessionParticipantRole.PARTICIPANT
    )

    req_a.status = MatchRequestStatus.MATCHED
    req_a.matched_session = session
    req_a.save(update_fields=["status", "matched_session"])

    req_b.status = MatchRequestStatus.MATCHED
    req_b.matched_session = session
    req_b.save(update_fields=["status", "matched_session"])

    match_payload = {"room_code": room.room_code, "session_id": str(session.id)}
    _push_ws_event(user_a.id, "match_found", match_payload)
    _push_ws_event(user_b.id, "match_found", match_payload)

    return room


def request_match(user, *, max_attempts: int = 5) -> MatchOutcome:
    existing = (
        MatchRequest.objects.filter(user=user, status=MatchRequestStatus.WAITING)
        .order_by("-created_at")
        .first()
    )
    if existing is not None and existing.expires_at > timezone.now():
        # Idempotent: don't double-enqueue the same user in Redis.
        return MatchOutcome(status="searching", match_request_id=str(existing.id))

    my_request = MatchRequest.objects.create(user=user, status=MatchRequestStatus.WAITING)
    blocked_ids = _blocked_user_ids(user)

    for _ in range(max_attempts):
        candidate_id = _dequeue_from_redis(str(user.id), blocked_ids)
        if candidate_id is None:
            return MatchOutcome(status="searching", match_request_id=str(my_request.id))

        candidate_request = (
            MatchRequest.objects.select_related("user")
            .filter(
                user_id=candidate_id,
                status=MatchRequestStatus.WAITING,
            )
            .order_by("-created_at")
            .first()
        )
        if candidate_request is None or candidate_request.expires_at <= timezone.now():
            # Stale queue entry (e.g. process crash before cleanup). Drop it
            # and try again rather than matching a ghost.
            logger.info("Discarding stale matchmaking queue entry for %s", candidate_id)
            continue

        room = _create_match(user, candidate_request.user, my_request, candidate_request)
        return MatchOutcome(
            status="searching",
            match_request_id=str(my_request.id),
            room_code=room.room_code,
        )

    # Exhausted retries against stale entries; queue self and wait normally.
    _remove_from_redis_queue(str(user.id))
    client = get_redis_client()
    client.rpush(_queue_key(), str(user.id))
    return MatchOutcome(status="searching", match_request_id=str(my_request.id))


def cancel_match(user) -> None:
    _remove_from_redis_queue(str(user.id))
    MatchRequest.objects.filter(user=user, status=MatchRequestStatus.WAITING).update(
        status=MatchRequestStatus.CANCELLED
    )
    _push_ws_event(user.id, "cancelled", {})


def get_status(user) -> dict:
    latest = MatchRequest.objects.filter(user=user).order_by("-created_at").first()
    if latest is None:
        return {"status": "idle"}
    if latest.status == MatchRequestStatus.MATCHED and latest.matched_session_id:
        room = latest.matched_session.room
        if room is not None:
            return {
                "status": "matched",
                "room_code": room.room_code,
                "session_id": str(latest.matched_session_id),
            }
        return {"status": "idle"}
    if latest.status == MatchRequestStatus.WAITING and latest.expires_at > timezone.now():
        return {"status": "searching"}
    return {"status": "idle"}
