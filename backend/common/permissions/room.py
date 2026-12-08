from __future__ import annotations

from rest_framework.permissions import BasePermission
from rest_framework.request import Request
from rest_framework.views import APIView


class IsRoomParticipant(BasePermission):
    """Object-level permission: request.user must be an active participant of the room."""

    message = "You are not a participant of this room."

    def has_object_permission(self, request: Request, view: APIView, obj) -> bool:
        return obj.participants.filter(user=request.user, left_at__isnull=True).exists()


class IsRoomCreator(BasePermission):
    """Object-level permission: request.user must be the room's creator."""

    message = "Only the room creator may perform this action."

    def has_object_permission(self, request: Request, view: APIView, obj) -> bool:
        return obj.created_by_id == request.user.id
