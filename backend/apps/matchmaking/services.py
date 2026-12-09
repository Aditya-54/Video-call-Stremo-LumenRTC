"""Redis-backed matchmaking service.

The correctness requirement is: **two concurrent match requests must never
both "win" the same pairing, and a user must never be matched twice.**

We get atomicity from a single Lua script executed by Redis (Lua scripts run
to completion without interleaving with any other command, including another
invocation of the same script from a different process/thread — this is the
same guarantee EVAL/EVALSHA always provide, no separate WATCH/MULTI needed).
The script, in one atomic step:

  1. Pops candidates off the head of the FIFO waiting queue (requesters
     join at the tail with RPUSH and are taken from the head with LPOP, so
     whoever has waited longest is matched first).
  2. Skips (and later restores, in order) any candidate the requester has
     blocked or is blocked by, or was matched with moments ago (so "Next"
     prefers someone new; the exclusion lapses after
     MATCHMAKING_RECENT_PARTNER_SECONDS so nobody waits forever).
  3. Drops a stale self-entry if the requester is somehow already queued.
  4. Returns the first acceptable candidate, OR, if none exist, pushes the
     requester onto the queue and returns nil.

Because this all happens inside one EVAL call, there is no window in which
two callers could both observe the same "winning" candidate.

Retries: a waiting user is re-tried periodically (see `retry_match`, driven
by the matchmaking websocket) so a pairing that was skipped only because the
partner was "recent" happens once that exclusion lapses. In retry mode the
script first atomically removes the requester from the queue and aborts if
they were not in it — i.e. someone else already popped (matched) them — so a
retry can never double-match a user.
"""

from __future__ import annotations

import dataclasses
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.conf import settings
from django.db import transaction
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
local is_retry = ARGV[2] == '1'
local blocked = {}
for i = 3, #ARGV do
    blocked[ARGV[i]] = true
end

if is_retry and redis.call('LREM', queue_key, 0, requester) == 0 then
    -- no longer waiting (already matched by someone else): do nothing
    return false
end

local skipped = {}
local winner = nil

while true do
    local candidate = redis.call('LPOP', queue_key)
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

-- put skipped candidates back at the head, in their original order, so
-- they keep their place in line
for i = #skipped, 1, -1 do
    redis.call('LPUSH', queue_key, skipped[i])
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


def _dequeue_from_redis(user_id: str, blocked_ids: list[str], *, retry: bool = False) -> str | None:
    client = get_redis_client()
    result = client.eval(_MATCH_LUA, 1, _queue_key(), user_id, "1" if retry else "0", *blocked_ids)
    if isinstance(result, bytes):
        result = result.decode()
    return result or None


def _recent_key(user_id) -> str:
    return f"{_queue_key()}:recent:{user_id}"


def _remember_partners(user_a_id, user_b_id) -> None:
    """Record a pairing (both directions) so the next search prefers someone new."""
    client = get_redis_client()
    now = timezone.now().timestamp()
    ttl = settings.MATCHMAKING_RECENT_PARTNER_SECONDS
    pipe = client.pipeline()
    for me, other in ((user_a_id, user_b_id), (user_b_id, user_a_id)):
        pipe.zadd(_recent_key(me), {str(other): now})
        pipe.expire(_recent_key(me), ttl * 2)
    pipe.execute()


def _recent_partner_ids(user) -> list[str]:
    client = get_redis_client()
    cutoff = timezone.now().timestamp() - settings.MATCHMAKING_RECENT_PARTNER_SECONDS
    key = _recent_key(user.id)
    client.zremrangebyscore(key, "-inf", cutoff)
    return [m.decode() if isinstance(m, bytes) else m for m in client.zrange(key, 0, -1)]


def _remove_from_redis_queue(user_id: str) -> None:
    client = get_redis_client()
    client.lrem(_queue_key(), 0, user_id)


def _blocked_user_ids(user) -> list[str]:
    ids = set(Block.objects.filter(blocker=user).values_list("blocked_id", flat=True)) | set(
        Block.objects.filter(blocked=user).values_list("blocker_id", flat=True)
    )
    return [str(i) for i in ids]


class _RequestNoLongerWaiting(Exception):
    """One side's MatchRequest was cancelled or matched concurrently."""


def _claim_request(req: MatchRequest, session: Session) -> None:
    """Mark a request MATCHED only if it is still WAITING (a conditional
    UPDATE, so a concurrent cancel can't be overwritten)."""
    claimed = MatchRequest.objects.filter(id=req.id, status=MatchRequestStatus.WAITING).update(
        status=MatchRequestStatus.MATCHED, matched_session=session
    )
    if claimed != 1:
        raise _RequestNoLongerWaiting(str(req.id))
    req.status = MatchRequestStatus.MATCHED
    req.matched_session = session


def _create_match(user_a, user_b, req_a: MatchRequest, req_b: MatchRequest) -> Room | None:
    """Persist a pairing atomically: the room, both participants, the
    session and both requests are written in ONE transaction, so a failure
    part-way never leaves a half-built match behind. Notifications go out
    only after the commit. Returns None if either request stopped waiting
    in the meantime (e.g. the user cancelled)."""
    try:
        with transaction.atomic():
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

            _claim_request(req_a, session)
            _claim_request(req_b, session)
    except _RequestNoLongerWaiting as exc:
        logger.info("Match abandoned: request %s is no longer waiting", exc)
        return None

    _remember_partners(user_a.id, user_b.id)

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
    room = _try_match(user, my_request, max_attempts=max_attempts, retry=False)
    return MatchOutcome(
        status="searching",
        match_request_id=str(my_request.id),
        room_code=room.room_code if room else None,
    )


def retry_match(user) -> Room | None:
    """Try again to pair a user who is still waiting. Safe to call at any
    time: a no-op unless the user has a live WAITING request and is still in
    the queue."""
    # Fast path (runs every few seconds per waiting socket): a retry can only
    # change anything when a "recent partner" exclusion has lapsed. Without
    # any recent partners, newcomers already find this user in the queue, so
    # skip the database entirely.
    if not get_redis_client().exists(_recent_key(user.id)):
        return None
    my_request = (
        MatchRequest.objects.filter(user=user, status=MatchRequestStatus.WAITING)
        .order_by("-created_at")
        .first()
    )
    if my_request is None or my_request.expires_at <= timezone.now():
        return None
    return _try_match(user, my_request, max_attempts=5, retry=True)


def _try_match(user, my_request: MatchRequest, *, max_attempts: int, retry: bool) -> Room | None:
    excluded_ids = sorted(set(_blocked_user_ids(user)) | set(_recent_partner_ids(user)))

    for attempt in range(max_attempts):
        # Only the first call may run in retry mode: it takes the requester
        # out of the queue, and every later call re-queues them if needed.
        candidate_id = _dequeue_from_redis(str(user.id), excluded_ids, retry=retry and attempt == 0)
        if candidate_id is None:
            return None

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
        if room is not None:
            return room
        # One side stopped waiting while we were pairing. If it was us, stop;
        # if it was the candidate, look for someone else.
        my_request.refresh_from_db(fields=["status"])
        if my_request.status != MatchRequestStatus.WAITING:
            # We cancelled; the candidate is still waiting, so give them
            # back their place at the head of the queue.
            get_redis_client().lpush(_queue_key(), candidate_id)
            return None

    # Exhausted retries against stale entries; queue self and wait normally.
    _remove_from_redis_queue(str(user.id))
    client = get_redis_client()
    client.rpush(_queue_key(), str(user.id))
    return None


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
