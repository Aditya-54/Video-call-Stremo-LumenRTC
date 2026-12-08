from __future__ import annotations

import secrets

from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.users.models import User
from apps.users.serializers import (
    LoginSerializer,
    LogoutSerializer,
    RefreshSerializer,
    RegisterSerializer,
    UserSerializer,
)
from common.exceptions.errors import ValidationFailed
from common.utils.throttling import GuestRateThrottle, LoginRateThrottle, RegisterRateThrottle


def _tokens_for_user(user: User) -> dict[str, str]:
    refresh = RefreshToken.for_user(user)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


def _auth_payload(user: User) -> dict:
    return {"user": UserSerializer(user).data, **_tokens_for_user(user)}


def _generate_guest_identity() -> tuple[str, str]:
    for _ in range(10):
        suffix = secrets.randbelow(9000) + 1000
        username = f"guest_{secrets.token_hex(4)}"
        display_name = f"Guest-{suffix}"
        if not User.objects.filter(username=username).exists():
            return username, display_name
    # Astronomically unlikely fallback.
    return f"guest_{secrets.token_hex(8)}", f"Guest-{secrets.randbelow(9000) + 1000}"


class RegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [RegisterRateThrottle]

    def post(self, request: Request) -> Response:
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.create_user(
            username=serializer.validated_data["username"],
            password=serializer.validated_data["password"],
            is_guest=False,
        )
        return Response(_auth_payload(user), status=status.HTTP_201_CREATED)


class GuestView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [GuestRateThrottle]

    def post(self, request: Request) -> Response:
        username, display_name = _generate_guest_identity()
        user = User.objects.create_user(
            username=username,
            password=None,
            is_guest=True,
            display_name=display_name,
        )
        return Response(_auth_payload(user), status=status.HTTP_201_CREATED)


class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [LoginRateThrottle]

    def post(self, request: Request) -> Response:
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        return Response(_auth_payload(user), status=status.HTTP_200_OK)


class RefreshView(APIView):
    permission_classes = [AllowAny]

    def post(self, request: Request) -> Response:
        serializer = RefreshSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            refresh = RefreshToken(serializer.validated_data["refresh"])
            access = str(refresh.access_token)
        except TokenError as exc:
            raise ValidationFailed(str(exc), code="INVALID_TOKEN") from exc
        return Response({"access": access}, status=status.HTTP_200_OK)


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            token = RefreshToken(serializer.validated_data["refresh"])
            token.blacklist()
        except TokenError as exc:
            raise ValidationFailed(str(exc), code="INVALID_TOKEN") from exc
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(UserSerializer(request.user).data)
