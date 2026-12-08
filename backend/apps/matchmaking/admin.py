from django.contrib import admin

from apps.matchmaking.models import MatchRequest


@admin.register(MatchRequest)
class MatchRequestAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "status", "created_at", "expires_at")
