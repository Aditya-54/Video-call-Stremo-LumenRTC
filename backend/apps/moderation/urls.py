from django.urls import path

from apps.moderation.views import BlockCreateView, BlockDeleteView, ReportCreateView

urlpatterns = [
    path("reports/", ReportCreateView.as_view(), name="report-create"),
    path("blocks/", BlockCreateView.as_view(), name="block-create"),
    path("blocks/<uuid:user_id>/", BlockDeleteView.as_view(), name="block-delete"),
]
