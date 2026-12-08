from __future__ import annotations

from rest_framework import status
from rest_framework.generics import ListAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.sessions.models import QualitySnapshot, Session
from apps.sessions.serializers import (
    SessionDetailSerializer,
    SessionListSerializer,
    TelemetrySerializer,
)
from common.exceptions.errors import SessionNotFound


class SessionListView(ListAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = SessionListSerializer

    def get_queryset(self):
        return Session.objects.filter(participants__user=self.request.user).distinct()


def _get_own_session_or_404(session_id, user) -> Session:
    try:
        return Session.objects.prefetch_related("participants").get(
            id=session_id, participants__user=user
        )
    except Session.DoesNotExist as exc:
        raise SessionNotFound() from exc


class SessionDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request, session_id) -> Response:
        session = _get_own_session_or_404(session_id, request.user)
        return Response(SessionDetailSerializer(session).data)


class TelemetryIngestView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request, session_id) -> Response:
        session = _get_own_session_or_404(session_id, request.user)
        serializer = TelemetrySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        QualitySnapshot.objects.create(
            session=session, reported_by=request.user, **serializer.validated_data
        )
        return Response(status=status.HTTP_202_ACCEPTED)
