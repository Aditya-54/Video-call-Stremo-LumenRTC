"""Top-level Channels websocket routing table.

Aggregates websocket_urlpatterns from each app that owns a consumer. Per the
protocol contract, all three routes live under apps/signaling since they are
all "control-plane websocket" concerns (rooms, matchmaking, session state) —
kept in one app to avoid duplicating the JWT-auth-on-connect logic three
times across app boundaries.
"""

from apps.signaling.routing import websocket_urlpatterns

__all__ = ["websocket_urlpatterns"]
