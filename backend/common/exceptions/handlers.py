"""DRF EXCEPTION_HANDLER producing the contract error envelope for every API error.

Contract shape (docs/protocol-contract.md):

    {"error": {"code": "ROOM_NOT_FOUND", "message": "Room does not exist or has expired."}}

This handler MUST be reached for every error path: known DRF exceptions
(ValidationError, NotAuthenticated, PermissionDenied, Throttled, Http404, ...),
our own ``common.exceptions.errors.APIError`` subclasses, and finally any
*unexpected* exception that would otherwise surface Django's HTML/traceback
error page. Never leak a stack trace or Django's default `{"detail": ...}`
shape to a client.
"""

from __future__ import annotations

import logging
from typing import Any

from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger("lumenrtc.errors")


def _flatten_validation_detail(detail: Any) -> str:
    """Collapse DRF's (possibly nested) ValidationError detail into one message."""
    if isinstance(detail, dict):
        parts = []
        for field, value in detail.items():
            parts.append(f"{field}: {_flatten_validation_detail(value)}")
        return "; ".join(parts)
    if isinstance(detail, list):
        return "; ".join(_flatten_validation_detail(v) for v in detail)
    return str(detail)


def custom_exception_handler(exc: Exception, context: dict) -> Response:
    """Always returns a Response with the `{"error": {code, message}}` shape."""
    response = drf_exception_handler(exc, context)

    if response is not None:
        code = getattr(exc, "code", None) or getattr(
            exc, "default_code", exc.__class__.__name__.upper()
        )
        message = _flatten_validation_detail(response.data)
        response.data = {"error": {"code": str(code), "message": message}}
        return response

    # Anything not recognised by DRF's default handler (bare exceptions,
    # programming errors, etc.) — log with full context server-side, but
    # never leak internals to the client.
    request = context.get("request")
    view = context.get("view")
    logger.exception(
        "Unhandled exception in %s %s",
        getattr(request, "method", "?"),
        getattr(request, "path", "?"),
        extra={"view": view.__class__.__name__ if view else None},
    )
    return Response(
        {"error": {"code": "INTERNAL_ERROR", "message": "An unexpected error occurred."}},
        status=500,
    )
