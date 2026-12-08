from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/", include("apps.users.urls")),
    path("api/", include("apps.rooms.urls")),
    path("api/", include("apps.sessions.urls")),
    path("api/match/", include("apps.matchmaking.urls")),
    path("api/", include("apps.moderation.urls")),
    path("api/", include("apps.telemetry.urls")),
]

# Serve the built frontend same-origin with the API (SERVE_FRONTEND), so one
# ngrok tunnel serves the UI, REST API and WebSockets during development.
# Production serves the frontend from Vercel instead. Inert unless enabled
# and a production build actually exists on disk.
if settings.SERVE_FRONTEND:
    import os

    _frontend_dist = settings.FRONTEND_DIST
    if os.path.isdir(_frontend_dist):
        from django.views.static import serve as _static_serve

        urlpatterns += [
            re_path(
                r"^assets/(?P<path>.*)$",
                _static_serve,
                {"document_root": os.path.join(_frontend_dist, "assets")},
            ),
            # Top-level files Vite copies from public/ (favicon.svg, etc.).
            re_path(
                r"^(?P<path>[\w.-]+\.(?:svg|ico|png|webp|txt|webmanifest))$",
                _static_serve,
                {"document_root": _frontend_dist},
            ),
            re_path(
                r"^(?!api/|admin/|ws/).*$",
                _static_serve,
                {"document_root": _frontend_dist, "path": "index.html"},
            ),
        ]
