from __future__ import annotations

import concurrent.futures
import uuid

import pytest
from django.db import connection

from apps.matchmaking.models import MatchRequest, MatchRequestStatus
from apps.matchmaking.services import _create_match, cancel_match, request_match, retry_match
from apps.moderation.models import Block
from apps.rooms.models import Room
from apps.sessions.models import Session
from apps.users.models import User
from common.utils.redis_client import get_redis_client


def _redis_available() -> bool:
    try:
        return get_redis_client().ping()
    except Exception:  # noqa: BLE001
        return False


requires_redis = pytest.mark.skipif(
    not _redis_available(), reason="requires a reachable Redis (REDIS_URL)"
)


def _wipe_matchmaking_keys(settings) -> None:
    client = get_redis_client()
    keys = client.keys(f"{settings.MATCHMAKING_QUEUE_KEY}*")
    if keys:
        client.delete(*keys)


@pytest.fixture(autouse=True)
def _clean_queue(settings):
    if _redis_available():
        _wipe_matchmaking_keys(settings)
    yield
    if _redis_available():
        _wipe_matchmaking_keys(settings)


def _session_users(outcome) -> set:
    req = MatchRequest.objects.get(id=outcome.match_request_id)
    if req.matched_session_id is None:
        return set()
    return set(req.matched_session.participants.values_list("user_id", flat=True))


@requires_redis
@pytest.mark.django_db
def test_two_sequential_requests_are_paired_exactly_once():
    user_a = User.objects.create_user(username="a", password="pass12345")
    user_b = User.objects.create_user(username="b", password="pass12345")

    outcome_a = request_match(user_a)
    assert outcome_a.status == "searching"
    assert (
        MatchRequest.objects.get(id=outcome_a.match_request_id).status == MatchRequestStatus.WAITING
    )

    outcome_b = request_match(user_b)
    assert outcome_b.status == "searching"

    req_a = MatchRequest.objects.get(id=outcome_a.match_request_id)
    req_b = MatchRequest.objects.get(id=outcome_b.match_request_id)
    assert req_a.status == MatchRequestStatus.MATCHED
    assert req_b.status == MatchRequestStatus.MATCHED
    assert req_a.matched_session_id == req_b.matched_session_id
    assert Session.objects.count() == 1
    assert Room.objects.count() == 1

    session = req_a.matched_session
    matched_user_ids = set(session.participants.values_list("user_id", flat=True))
    assert matched_user_ids == {user_a.id, user_b.id}


@requires_redis
@pytest.mark.django_db
def test_a_lone_requester_keeps_searching():
    user = User.objects.create_user(username="solo", password="pass12345")
    outcome = request_match(user)
    assert outcome.status == "searching"
    assert Session.objects.count() == 0


@requires_redis
@pytest.mark.django_db(transaction=True)
def test_concurrent_match_requests_never_double_match():
    """The core atomicity guarantee: fire many concurrent match requests (10
    pairs = 20 users) from separate threads and assert that Redis's atomic
    Lua pairing never lets two threads both "win" the same candidate, and no
    user ends up in more than one session.

    Uses transaction=True (real commits, not a wrapped-and-rolled-back test
    transaction) because each worker thread gets its own DB connection and
    must actually see rows committed by other threads.
    """
    pair_count = 10
    users = [
        User.objects.create_user(username=f"race-{uuid.uuid4().hex[:8]}", password="pass12345")
        for _ in range(pair_count * 2)
    ]

    results: list = []

    def _worker(user):
        try:
            return request_match(user)
        finally:
            connection.close()  # each thread must not leak/share connections

    with concurrent.futures.ThreadPoolExecutor(max_workers=pair_count * 2) as pool:
        futures = [pool.submit(_worker, u) for u in users]
        for f in concurrent.futures.as_completed(futures):
            results.append(f.result())

    connection.close()

    # Invariant 1: exactly pair_count sessions/rooms were created — no more,
    # no fewer. If two threads had both "won" the same candidate we'd see
    # more sessions than pairs, or a user matched into two different ones.
    assert Session.objects.count() == pair_count
    assert Room.objects.count() == pair_count

    # Invariant 2: every user was matched exactly once (no double-matching).
    all_user_ids_in_sessions = list(Session.objects.values_list("participants__user_id", flat=True))
    assert len(all_user_ids_in_sessions) == len(set(all_user_ids_in_sessions)) == pair_count * 2

    # Invariant 3: every session has exactly two distinct participants.
    for session in Session.objects.prefetch_related("participants"):
        participant_ids = {p.user_id for p in session.participants.all()}
        assert len(participant_ids) == 2


@requires_redis
@pytest.mark.django_db
def test_next_prefers_someone_new_over_the_previous_partner():
    a = User.objects.create_user(username="next-a", password="pass12345")
    b = User.objects.create_user(username="next-b", password="pass12345")
    c = User.objects.create_user(username="next-c", password="pass12345")

    request_match(a)
    first = request_match(b)
    assert _session_users(first) == {a.id, b.id}

    # Get B and C both waiting, with B first in line for the next pop (a
    # block between them keeps them from pairing with each other).
    Block.objects.create(blocker=b, blocked=c)
    request_match(b)
    request_match(c)

    # A presses "Next": without the recent-partner rule A would get B again.
    second_a = request_match(a)
    assert _session_users(second_a) == {a.id, c.id}


@requires_redis
@pytest.mark.django_db
def test_previous_partners_wait_then_rematch_when_nobody_else_comes(settings):
    a = User.objects.create_user(username="pair-a", password="pass12345")
    b = User.objects.create_user(username="pair-b", password="pass12345")
    request_match(a)
    request_match(b)

    # Both press "Next" with nobody else around: no instant rematch.
    again_a = request_match(a)
    again_b = request_match(b)
    assert _session_users(again_a) == set()
    assert _session_users(again_b) == set()

    # Once the "recent partner" preference lapses, a retry pairs them again
    # rather than leaving both searching forever.
    settings.MATCHMAKING_RECENT_PARTNER_SECONDS = 0
    room = retry_match(a)
    assert room is not None
    assert _session_users(again_a) == {a.id, b.id}
    # B was popped by A's retry, so B's own retry is a safe no-op.
    assert retry_match(b) is None
    assert Session.objects.count() == 2


@requires_redis
@pytest.mark.django_db
def test_retry_is_a_no_op_for_a_user_who_is_not_waiting():
    user = User.objects.create_user(username="idle", password="pass12345")
    assert retry_match(user) is None


@requires_redis
@pytest.mark.django_db
def test_queue_is_first_come_first_served():
    first = User.objects.create_user(username="fifo-1", password="pass12345")
    second = User.objects.create_user(username="fifo-2", password="pass12345")
    newcomer = User.objects.create_user(username="fifo-3", password="pass12345")
    # A block keeps the two waiting users from pairing with each other.
    Block.objects.create(blocker=first, blocked=second)

    request_match(first)
    request_match(second)

    outcome = request_match(newcomer)
    assert _session_users(outcome) == {first.id, newcomer.id}
    # The one still waiting keeps their place for the next person.
    later = User.objects.create_user(username="fifo-4", password="pass12345")
    assert _session_users(request_match(later)) == {second.id, later.id}


@requires_redis
@pytest.mark.django_db
def test_a_match_with_a_cancelled_request_writes_nothing():
    a = User.objects.create_user(username="tx-a", password="pass12345")
    b = User.objects.create_user(username="tx-b", password="pass12345")
    req_a = MatchRequest.objects.create(user=a, status=MatchRequestStatus.WAITING)
    req_b = MatchRequest.objects.create(user=b, status=MatchRequestStatus.WAITING)
    cancel_match(b)  # b gives up while the pairing is in flight

    assert _create_match(a, b, req_a, req_b) is None
    assert Room.objects.count() == 0
    assert Session.objects.count() == 0
    req_a.refresh_from_db()
    assert req_a.status == MatchRequestStatus.WAITING
