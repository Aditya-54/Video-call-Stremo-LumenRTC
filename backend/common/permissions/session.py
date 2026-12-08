from __future__ import annotations

from rest_framework.permissions import BasePermission
from rest_framework.request import Request
from rest_framework.views import APIView


class IsSessionParticipant(BasePermission):
    """Object-level permission: request.user must be a participant of the session."""

    message = "You are not a participant of this session."

    def has_object_permission(self, request: Request, view: APIView, obj) -> bool:
        return obj.participants.filter(user=request.user).exists()
