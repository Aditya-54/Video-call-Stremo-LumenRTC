from __future__ import annotations

import logging

from django.db import connection
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.telemetry.turn import generate_turn_credentials
from common.utils.redis_client import ping as redis_ping

logger = logging.getLogger("lumenrtc.telemetry")


class TurnCredentialsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        creds = generate_turn_credentials(str(request.user.id))
        return Response(
            {
                "urls": creds.urls,
                "username": creds.username,
                "credential": creds.credential,
                "ttl": creds.ttl,
                "ice_servers": creds.ice_servers,
            }
        )


class HealthView(APIView):
    permission_classes = [AllowAny]

    def get(self, request: Request) -> Response:
        return Response({"status": "ok"})


def _database_ok() -> bool:
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        return True
    except Exception:  # noqa: BLE001 - readiness probe must never raise
        logger.exception("Readiness check: database ping failed")
        return False


class ReadyView(APIView):
    permission_classes = [AllowAny]

    def get(self, request: Request) -> Response:
        db_ok = _database_ok()
        redis_ok = redis_ping()
        checks = {
            "database": "ok" if db_ok else "unavailable",
            "redis": "ok" if redis_ok else "unavailable",
        }
        if db_ok and redis_ok:
            return Response({"status": "ok", "checks": checks})
        return Response(
            {
                "error": {
                    "code": "NOT_READY",
                    "message": "One or more dependencies are unavailable.",
                },
                "checks": checks,
            },
            status=503,
        )
