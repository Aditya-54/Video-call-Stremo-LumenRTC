"""Domain-specific API exceptions.

Every exception here renders through ``common.exceptions.handlers.custom_exception_handler``
into the contract-mandated shape::

    {"error": {"code": "ROOM_NOT_FOUND", "message": "Room does not exist or has expired."}}

Subclass :class:`APIError` for any new domain error instead of raising bare
DRF exceptions, so the ``code`` is always deliberate and stable for frontend
consumption (the frontend branches on ``error.code``, not on HTTP status
alone or on message text).
"""

from __future__ import annotations

from rest_framework import status
from rest_framework.exceptions import APIException


class APIError(APIException):
    """Base class for all domain errors. Always carries a stable `code`."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "An error occurred."
    default_code = "ERROR"

    def __init__(self, message: str | None = None, code: str | None = None) -> None:
        self.code = code or self.default_code
        detail = message or self.default_detail
        super().__init__(detail=detail, code=self.code)


class RoomNotFound(APIError):
    status_code = status.HTTP_404_NOT_FOUND
    default_detail = "Room does not exist or has expired."
    default_code = "ROOM_NOT_FOUND"


class RoomFull(APIError):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "Room has reached its participant capacity."
    default_code = "ROOM_FULL"


class RoomClosed(APIError):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "Room is closed."
    default_code = "ROOM_CLOSED"


class NotRoomParticipant(APIError):
    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "You are not a participant of this room."
    default_code = "NOT_ROOM_PARTICIPANT"


class NotRoomCreator(APIError):
    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "Only the room creator may perform this action."
    default_code = "NOT_ROOM_CREATOR"


class UserBlocked(APIError):
    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "This action is not allowed due to a block between users."
    default_code = "USER_BLOCKED"


class AlreadyMatched(APIError):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "A match is already in progress for this user."
    default_code = "ALREADY_MATCHED"


class SessionNotFound(APIError):
    status_code = status.HTTP_404_NOT_FOUND
    default_detail = "Session does not exist."
    default_code = "SESSION_NOT_FOUND"


class NotSessionParticipant(APIError):
    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "You are not a participant of this session."
    default_code = "NOT_SESSION_PARTICIPANT"


class ValidationFailed(APIError):
    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "Request payload failed validation."
    default_code = "VALIDATION_FAILED"


class ServiceUnavailable(APIError):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = "Service is not ready."
    default_code = "NOT_READY"
