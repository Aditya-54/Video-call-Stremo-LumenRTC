from django.urls import path

from apps.rooms.views import RoomDetailView, RoomJoinView, RoomLeaveView, RoomListCreateView

urlpatterns = [
    path("rooms/", RoomListCreateView.as_view(), name="room-list-create"),
    path("rooms/<str:room_code>/", RoomDetailView.as_view(), name="room-detail"),
    path("rooms/<str:room_code>/join/", RoomJoinView.as_view(), name="room-join"),
    path("rooms/<str:room_code>/leave/", RoomLeaveView.as_view(), name="room-leave"),
]
