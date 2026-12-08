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

# Dev-only convenience: serve the built frontend (client-web/dist) same-origin
# so the whole app can go through a single tunnel (ngrok, etc.) for testing
# on a second device. Production deploys the frontend separately on Vercel —
# see docs/deployment.md — this block is inert (and never imported) unless
# DEBUG is on and a production build actually exists on disk.
if settings.DEBUG:
    import os

    _frontend_dist = os.path.join(settings.BASE_DIR.parent, "client-web", "dist")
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
