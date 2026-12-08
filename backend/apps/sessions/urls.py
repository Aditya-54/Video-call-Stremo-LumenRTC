from django.urls import path

from apps.sessions.views import SessionDetailView, SessionListView, TelemetryIngestView

urlpatterns = [
    path("sessions/", SessionListView.as_view(), name="session-list"),
    path("sessions/<uuid:session_id>/", SessionDetailView.as_view(), name="session-detail"),
    path(
        "sessions/<uuid:session_id>/telemetry/",
        TelemetryIngestView.as_view(),
        name="session-telemetry",
    ),
]
