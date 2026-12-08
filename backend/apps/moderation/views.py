from __future__ import annotations

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.moderation.models import Block, Report
from apps.moderation.serializers import BlockCreateSerializer, ReportCreateSerializer
from apps.sessions.models import Session
from apps.users.models import User
from common.exceptions.errors import SessionNotFound, ValidationFailed
from common.utils.throttling import ReportRateThrottle


class ReportCreateView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ReportRateThrottle]

    def post(self, request: Request) -> Response:
        serializer = ReportCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        session_id = serializer.validated_data["session_id"]

        if not Session.objects.filter(id=session_id, participants__user=request.user).exists():
            raise SessionNotFound()

        report = Report.objects.create(
            reporter=request.user,
            session_id=session_id,
            reason=serializer.validated_data["reason"],
        )
        return Response(
            {"id": str(report.id), "created_at": report.created_at},
            status=status.HTTP_201_CREATED,
        )


class BlockCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        serializer = BlockCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        blocked_user_id = serializer.validated_data.get("blocked_user_id")

        session_id = serializer.validated_data.get("session_id")
        if session_id is not None:
            if not Session.objects.filter(id=session_id, participants__user=request.user).exists():
                raise SessionNotFound()
            other = (
                Session.objects.get(id=session_id)
                .participants.exclude(user=request.user)
                .values_list("user_id", flat=True)
                .first()
            )
            if other is None:
                raise ValidationFailed(
                    "Nobody else is in this call to block.", code="NO_PEER_TO_BLOCK"
                )
            blocked_user_id = other

        if str(blocked_user_id) == str(request.user.id):
            raise ValidationFailed("You cannot block yourself.", code="CANNOT_BLOCK_SELF")
        if not User.objects.filter(id=blocked_user_id).exists():
            raise ValidationFailed("Target user does not exist.", code="USER_NOT_FOUND")

        block, _ = Block.objects.get_or_create(blocker=request.user, blocked_id=blocked_user_id)
        return Response(
            {"id": str(block.id), "created_at": block.created_at},
            status=status.HTTP_201_CREATED,
        )


class BlockDeleteView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request: Request, user_id: str) -> Response:
        Block.objects.filter(blocker=request.user, blocked_id=user_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
