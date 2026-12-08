from __future__ import annotations

from rest_framework import serializers

from apps.moderation.models import Block, Report


class ReportCreateSerializer(serializers.ModelSerializer):
    session_id = serializers.UUIDField()

    class Meta:
        model = Report
        fields = ("id", "session_id", "reason", "created_at")
        read_only_fields = ("id", "created_at")

    def validate_reason(self, value: str) -> str:
        if not value.strip():
            raise serializers.ValidationError("reason must not be empty.")
        return value


class BlockCreateSerializer(serializers.ModelSerializer):
    """Block by user id, or by session id ("the other person in this call"),
    which lets anonymous random-match users block without ever learning the
    other side's account id."""

    blocked_user_id = serializers.UUIDField(required=False)
    session_id = serializers.UUIDField(required=False)

    class Meta:
        model = Block
        fields = ("id", "blocked_user_id", "session_id", "created_at")
        read_only_fields = ("id", "created_at")

    def validate(self, attrs):
        if bool(attrs.get("blocked_user_id")) == bool(attrs.get("session_id")):
            raise serializers.ValidationError(
                "Provide exactly one of blocked_user_id or session_id."
            )
        return attrs
