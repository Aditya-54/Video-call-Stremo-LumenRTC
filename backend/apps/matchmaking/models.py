from __future__ import annotations

import uuid
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone


class MatchRequestStatus(models.TextChoices):
    WAITING = "waiting", "Waiting"
    MATCHED = "matched", "Matched"
    CANCELLED = "cancelled", "Cancelled"
    EXPIRED = "expired", "Expired"


def default_match_expiry() -> timezone.datetime:
    return timezone.now() + timedelta(seconds=settings.MATCH_REQUEST_TTL_SECONDS)


class MatchRequest(models.Model):
    """Durable record of a matchmaking request. The Redis queue (see
    services.py) is the source of truth for *who is currently waiting and
    gets paired atomically*; this table is the durable/auditable mirror used
    to answer GET /api/match/status/ and to link to the resulting Session.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="match_requests"
    )
    status = models.CharField(
        max_length=20, choices=MatchRequestStatus.choices, default=MatchRequestStatus.WAITING
    )
    matched_session = models.ForeignKey(
        "call_sessions.Session", on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(default=default_match_expiry)

    class Meta:
        db_table = "match_requests"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.user_id} ({self.status})"
