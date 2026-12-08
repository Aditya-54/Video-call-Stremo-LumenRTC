from django.urls import path

from apps.telemetry.views import HealthView, ReadyView, TurnCredentialsView

urlpatterns = [
    path("turn-credentials/", TurnCredentialsView.as_view(), name="turn-credentials"),
    path("health/", HealthView.as_view(), name="health"),
    path("ready/", ReadyView.as_view(), name="ready"),
]
