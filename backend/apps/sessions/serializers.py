from __future__ import annotations

from rest_framework import serializers

from apps.sessions.models import QualitySnapshot, Session, SessionParticipant


class SessionParticipantSerializer(serializers.ModelSerializer):
    user_id = serializers.PrimaryKeyRelatedField(source="user", read_only=True)

    class Meta:
        model = SessionParticipant
        fields = ("user_id", "role", "joined_at", "left_at")
        read_only_fields = fields


class SessionListSerializer(serializers.ModelSerializer):
    class Meta:
        model = Session
        fields = ("id", "state", "started_at", "ended_at", "termination_reason")
        read_only_fields = fields


class SessionDetailSerializer(serializers.ModelSerializer):
    participants = SessionParticipantSerializer(many=True, read_only=True)
    room_code = serializers.CharField(source="room.room_code", read_only=True, default=None)

    class Meta:
        model = Session
        fields = (
            "id",
            "room_code",
            "state",
            "started_at",
            "ended_at",
            "termination_reason",
            "participants",
        )
        read_only_fields = fields


class TelemetrySerializer(serializers.ModelSerializer):
    """Mirrors the telemetry schema in docs/protocol-contract.md exactly
    (camelCase on the wire, snake_case on the model)."""

    timestamp = serializers.DateTimeField()
    rtt = serializers.FloatField(min_value=0)
    jitter = serializers.FloatField(min_value=0)
    packetLoss = serializers.FloatField(source="packet_loss", min_value=0, max_value=1)
    bitrateKbps = serializers.FloatField(source="bitrate_kbps", min_value=0)
    fps = serializers.FloatField(min_value=0)
    framesDropped = serializers.IntegerField(source="frames_dropped", min_value=0)
    resolution = serializers.CharField(max_length=20)
    qoeScore = serializers.FloatField(source="qoe_score", min_value=0, max_value=1)
    qualityProfile = serializers.CharField(source="quality_profile", max_length=10)
    networkState = serializers.CharField(source="network_state", max_length=20)

    class Meta:
        model = QualitySnapshot
        fields = (
            "timestamp",
            "rtt",
            "jitter",
            "packetLoss",
            "bitrateKbps",
            "fps",
            "framesDropped",
            "resolution",
            "qoeScore",
            "qualityProfile",
            "networkState",
        )
