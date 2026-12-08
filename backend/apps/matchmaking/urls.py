from django.urls import path

from apps.matchmaking.views import MatchCancelView, MatchRequestView, MatchStatusView

urlpatterns = [
    path("request/", MatchRequestView.as_view(), name="match-request"),
    path("cancel/", MatchCancelView.as_view(), name="match-cancel"),
    path("status/", MatchStatusView.as_view(), name="match-status"),
]
