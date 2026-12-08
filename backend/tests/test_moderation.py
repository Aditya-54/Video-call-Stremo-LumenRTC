from __future__ import annotations

import pytest
from rest_framework.test import APIClient

from apps.moderation.models import Block
from apps.rooms.models import Room
from apps.sessions.models import Session, SessionParticipant
from apps.users.models import User


def _client(user) -> APIClient:
    client = APIClient()
    client.force_authenticate(user)
    return client


def _session_with(*users) -> Session:
    room = Room.objects.create(created_by=users[0])
    session = Session.objects.create(room=room)
    for u in users:
        SessionParticipant.objects.create(session=session, user=u)
    return session


@pytest.mark.django_db
def test_block_the_other_person_in_a_call_by_session_id():
    me = User.objects.create_user(username="me", password="pass12345")
    them = User.objects.create_user(username="them", password="pass12345")
    session = _session_with(me, them)

    res = _client(me).post("/api/blocks/", {"session_id": str(session.id)}, format="json")

    assert res.status_code == 201
    assert Block.objects.filter(blocker=me, blocked=them).exists()


@pytest.mark.django_db
def test_cannot_block_via_a_session_you_were_not_in():
    me = User.objects.create_user(username="me2", password="pass12345")
    a = User.objects.create_user(username="a2", password="pass12345")
    b = User.objects.create_user(username="b2", password="pass12345")
    session = _session_with(a, b)

    res = _client(me).post("/api/blocks/", {"session_id": str(session.id)}, format="json")

    assert res.status_code == 404
    assert not Block.objects.exists()


@pytest.mark.django_db
def test_block_needs_exactly_one_target():
    me = User.objects.create_user(username="me3", password="pass12345")
    res = _client(me).post("/api/blocks/", {}, format="json")
    assert res.status_code == 400
