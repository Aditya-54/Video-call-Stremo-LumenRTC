from __future__ import annotations

from rest_framework import serializers

from apps.rooms.models import Room, RoomType


class RoomCreateSerializer(serializers.Serializer):
    room_type = serializers.ChoiceField(choices=RoomType.choices, default=RoomType.PRIVATE)


class RoomSerializer(serializers.ModelSerializer):
    created_by = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta:
        model = Room
        fields = ("id", "room_code", "status", "created_by", "created_at", "expires_at")
        read_only_fields = fields


class RoomSummarySerializer(serializers.ModelSerializer):
    """No PII of other participants — just aggregate counts."""

    participant_count = serializers.SerializerMethodField()

    class Meta:
        model = Room
        fields = (
            "id",
            "room_code",
            "room_type",
            "status",
            "created_at",
            "expires_at",
            "participant_count",
        )
        read_only_fields = fields

    def get_participant_count(self, obj: Room) -> int:
        return obj.participants.filter(left_at__isnull=True).count()


class RoomJoinResponseSerializer(serializers.Serializer):
    room_code = serializers.CharField()
    ws_url = serializers.CharField()
    session_id = serializers.CharField(allow_null=True)
