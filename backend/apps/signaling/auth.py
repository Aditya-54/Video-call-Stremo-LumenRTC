"""JWT-over-query-param auth for Channels websocket connections.

Per docs/protocol-contract.md: "WebSocket auth: JWT access token passed as
`?token=<access>` query param on the WS URL." Channels' built-in
AuthMiddlewareStack only understands Django sessions, so this replaces it
for our websocket routes. It never rejects the connection itself (that
decision belongs to each consumer's `connect()`, which needs to distinguish
"no user" from other close reasons) — it only resolves `scope["user"]`,
falling back to AnonymousUser on any failure.
"""

from __future__ import annotations

from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from django.contrib.auth.models import AnonymousUser
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken


@database_sync_to_async
def _resolve_user(token: str):
    from apps.users.models import User

    try:
        validated = AccessToken(token)
        user_id = validated["user_id"]
    except (TokenError, KeyError, ValueError):
        return AnonymousUser()
    try:
        return User.objects.get(id=user_id, is_active=True)
    except (User.DoesNotExist, ValueError):
        return AnonymousUser()


class JWTAuthMiddleware(BaseMiddleware):
    async def __call__(self, scope, receive, send):
        query_string = scope.get("query_string", b"").decode("utf-8", errors="ignore")
        token = parse_qs(query_string).get("token", [None])[0]
        scope["user"] = await _resolve_user(token) if token else AnonymousUser()
        return await super().__call__(scope, receive, send)


def JWTAuthMiddlewareStack(inner):
    return JWTAuthMiddleware(inner)
