from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models


class SessionState(models.TextChoices):
    """Per protocol-contract.md — call session states (server-authoritative)."""

    CREATED = "CREATED", "Created"
    WAITING = "WAITING", "Waiting"
    CONNECTING = "CONNECTING", "Connecting"
    CONNECTED = "CONNECTED", "Connected"
    DEGRADED = "DEGRADED", "Degraded"
    RECONNECTING = "RECONNECTING", "Reconnecting"
    ENDED = "ENDED", "Ended"
    FAILED = "FAILED", "Failed"


class Session(models.Model):
    """A call session — the control-plane record of a WebRTC call. Django
    never touches the media; this just tracks lifecycle + telemetry.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    room = models.ForeignKey(
        "rooms.Room", on_delete=models.SET_NULL, null=True, blank=True, related_name="sessions"
    )
    state = models.CharField(
        max_length=20, choices=SessionState.choices, default=SessionState.CREATED
    )
    started_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    # null=True (not just blank) is deliberate: "no termination reason yet"
    # (call still in progress) is a distinct state from "" (reason unknown).
    termination_reason = models.CharField(max_length=100, null=True, blank=True)  # noqa: DJ001

    class Meta:
        db_table = "call_sessions"
        ordering = ["-started_at"]

    def __str__(self) -> str:
        return f"Session({self.id}) [{self.state}]"


class SessionParticipantRole(models.TextChoices):
    INITIATOR = "initiator", "Initiator"
    PARTICIPANT = "participant", "Participant"


class SessionParticipant(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    session = models.ForeignKey(Session, on_delete=models.CASCADE, related_name="participants")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="session_memberships"
    )
    role = models.CharField(
        max_length=20,
        choices=SessionParticipantRole.choices,
        default=SessionParticipantRole.PARTICIPANT,
    )
    joined_at = models.DateTimeField(auto_now_add=True)
    left_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "session_participants"
        constraints = [
            models.UniqueConstraint(fields=["session", "user"], name="unique_session_participant")
        ]

    def __str__(self) -> str:
        return f"{self.user_id} in session {self.session_id}"


class QualitySnapshot(models.Model):
    """One sampled telemetry point, per docs/protocol-contract.md's telemetry
    schema. Sampled client-side every 3-10s and POSTed here; the server
    never computes network_state/qoe_score itself, only stores what the
    client already computed.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    session = models.ForeignKey(Session, on_delete=models.CASCADE, related_name="quality_snapshots")
    reported_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="quality_snapshots"
    )
    timestamp = models.DateTimeField()
    rtt = models.FloatField(help_text="Round-trip time in ms")
    jitter = models.FloatField(help_text="Jitter in ms")
    packet_loss = models.FloatField(help_text="Fraction 0.0-1.0")
    bitrate_kbps = models.FloatField()
    fps = models.FloatField()
    frames_dropped = models.PositiveIntegerField(default=0)
    resolution = models.CharField(max_length=20)
    qoe_score = models.FloatField(help_text="Client-computed QoE score 0.0-1.0")
    quality_profile = models.CharField(max_length=10)
    network_state = models.CharField(max_length=20)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "quality_snapshots"
        ordering = ["timestamp"]

    def __str__(self) -> str:
        return f"QualitySnapshot(session={self.session_id}, t={self.timestamp})"
