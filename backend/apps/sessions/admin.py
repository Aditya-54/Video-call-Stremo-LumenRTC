from django.contrib import admin

from apps.sessions.models import QualitySnapshot, Session, SessionParticipant


@admin.register(Session)
class SessionAdmin(admin.ModelAdmin):
    list_display = ("id", "room", "state", "started_at", "ended_at")


@admin.register(SessionParticipant)
class SessionParticipantAdmin(admin.ModelAdmin):
    list_display = ("session", "user", "role", "joined_at", "left_at")


@admin.register(QualitySnapshot)
class QualitySnapshotAdmin(admin.ModelAdmin):
    list_display = ("session", "timestamp", "qoe_score", "network_state")
