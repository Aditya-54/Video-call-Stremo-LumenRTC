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
    blocked_user_id = serializers.UUIDField()

    class Meta:
        model = Block
        fields = ("id", "blocked_user_id", "created_at")
        read_only_fields = ("id", "created_at")
