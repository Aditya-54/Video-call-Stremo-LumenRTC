from __future__ import annotations

import secrets
import string
import uuid
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone

# Excludes visually ambiguous characters (0/o, 1/l/i) — these codes are
# meant to be read off one screen and typed into another, often on a phone
# keyboard, so a code that *looks* unambiguous matters more than maximizing
# the alphabet. Room-code lookup is also case-insensitive (see
# apps/rooms/views.py::_get_active_room_or_404) as a second line of defense
# against transcription mismatches.
ROOM_CODE_ALPHABET = "".join(c for c in string.ascii_lowercase + string.digits if c not in "il0o1")
ROOM_CODE_LENGTH = 8


def generate_room_code() -> str:
    return "".join(secrets.choice(ROOM_CODE_ALPHABET) for _ in range(ROOM_CODE_LENGTH))


def default_room_expiry() -> timezone.datetime:
    return timezone.now() + timedelta(hours=settings.ROOM_TTL_HOURS)


class RoomType(models.TextChoices):
    PRIVATE = "private", "Private"
    MATCHMAKING = "matchmaking", "Matchmaking"


class RoomStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    CLOSED = "closed", "Closed"


class Room(models.Model):
    """A signaling room. Media never flows through Django — this is purely
    the control-plane record of who's allowed in `/ws/rooms/{room_code}/`.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    room_code = models.CharField(max_length=32, unique=True, default=generate_room_code)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="rooms_created"
    )
    room_type = models.CharField(max_length=20, choices=RoomType.choices, default=RoomType.PRIVATE)
    status = models.CharField(max_length=20, choices=RoomStatus.choices, default=RoomStatus.ACTIVE)
    max_participants = models.PositiveSmallIntegerField(default=2)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(default=default_room_expiry)

    class Meta:
        db_table = "rooms"

    def __str__(self) -> str:
        return self.room_code

    @property
    def is_expired(self) -> bool:
        return timezone.now() >= self.expires_at

    @property
    def is_joinable(self) -> bool:
        return self.status == RoomStatus.ACTIVE and not self.is_expired


class RoomParticipant(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    room = models.ForeignKey(Room, on_delete=models.CASCADE, related_name="participants")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="room_memberships"
    )
    joined_at = models.DateTimeField(auto_now_add=True)
    left_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "room_participants"
        constraints = [
            models.UniqueConstraint(fields=["room", "user"], name="unique_room_participant")
        ]

    def __str__(self) -> str:
        return f"{self.user_id} in {self.room_id}"

    @property
    def is_active(self) -> bool:
        return self.left_at is None
