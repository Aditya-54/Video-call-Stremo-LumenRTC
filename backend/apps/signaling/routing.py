from django.urls import re_path

from apps.signaling.consumers import MatchmakingConsumer, RoomConsumer, SessionConsumer

websocket_urlpatterns = [
    re_path(r"^ws/rooms/(?P<room_code>[a-zA-Z0-9_-]+)/$", RoomConsumer.as_asgi()),
    re_path(r"^ws/matchmaking/$", MatchmakingConsumer.as_asgi()),
    re_path(r"^ws/session/(?P<session_id>[0-9a-fA-F-]{1,64})/$", SessionConsumer.as_asgi()),
]
