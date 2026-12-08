from django.contrib import admin

from apps.users.models import User


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ("username", "display_name", "is_guest", "is_active", "created_at")
    search_fields = ("username", "display_name")
    readonly_fields = ("id", "created_at", "updated_at")
