from __future__ import annotations

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.matchmaking.services import cancel_match, get_status, request_match
from common.utils.throttling import MatchRequestRateThrottle


class MatchRequestView(APIView):
    """POST /api/match/request/.

    Per protocol-contract.md the response shape is always exactly
    ``{"status": "searching", "match_request_id": ...}`` — even when a
    pairing happens to complete synchronously inside this call, the actual
    pairing notification is delivered to BOTH users over
    ``/ws/matchmaking/`` as a `match_found` event. This keeps the REST
    contract simple and avoids a race between "this caller already knows"
    and "the other caller finds out over the socket".
    """

    permission_classes = [IsAuthenticated]
    throttle_classes = [MatchRequestRateThrottle]

    def post(self, request: Request) -> Response:
        outcome = request_match(request.user)
        return Response(
            {"status": "searching", "match_request_id": outcome.match_request_id},
            status=status.HTTP_200_OK,
        )


class MatchCancelView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        cancel_match(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MatchStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(get_status(request.user))
