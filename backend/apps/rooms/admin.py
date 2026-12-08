from django.contrib import admin

from apps.rooms.models import Room, RoomParticipant


@admin.register(Room)
class RoomAdmin(admin.ModelAdmin):
    list_display = ("room_code", "created_by", "room_type", "status", "created_at", "expires_at")
    search_fields = ("room_code",)


@admin.register(RoomParticipant)
class RoomParticipantAdmin(admin.ModelAdmin):
    list_display = ("room", "user", "joined_at", "left_at")
