from __future__ import annotations

from rest_framework import serializers


class MatchRequestResponseSerializer(serializers.Serializer):
    status = serializers.CharField()
    match_request_id = serializers.CharField()


class MatchStatusResponseSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=["idle", "searching", "matched"])
    room_code = serializers.CharField(required=False)
    session_id = serializers.CharField(required=False)
