"""Structured request logging middleware.

Emits one JSON log line per request to the ``lumenrtc.request`` logger with:
request id, user id (if authenticated), path, method, latency in ms, and
status code. Never logs headers, cookies, query strings, or body content —
those can carry tokens/passwords.
"""

from __future__ import annotations

import json
import logging
import time
import uuid
from collections.abc import Callable

from django.http import HttpRequest, HttpResponse

logger = logging.getLogger("lumenrtc.request")

REQUEST_ID_HEADER = "X-Request-ID"


class RequestLoggingMiddleware:
    """Django middleware (not DRF-specific — applies to every request)."""

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]) -> None:
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        request_id = request.headers.get(REQUEST_ID_HEADER) or uuid.uuid4().hex
        request.request_id = request_id  # type: ignore[attr-defined]
        start = time.monotonic()

        response = self.get_response(request)

        latency_ms = round((time.monotonic() - start) * 1000, 2)
        user = getattr(request, "user", None)
        user_id = (
            str(user.id) if user is not None and getattr(user, "is_authenticated", False) else None
        )

        log_entry = {
            "request_id": request_id,
            "user_id": user_id,
            "method": request.method,
            "path": request.path,
            "status": response.status_code,
            "latency_ms": latency_ms,
        }
        logger.info(json.dumps(log_entry, default=str))

        response[REQUEST_ID_HEADER] = request_id
        return response
