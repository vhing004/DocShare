from django.urls import path

from apps.moderation.views import (
    AdminLogListView,
    ModerationReportProcessView,
    ModerationReportQueueView,
    ModerationStatsView,
    MyReportListView,
    ReportCreateView,
)

report_urlpatterns = [
    path("", ReportCreateView.as_view(), name="report-create"),
    path("mine/", MyReportListView.as_view(), name="report-mine"),
]

moderation_urlpatterns = [
    path("reports/", ModerationReportQueueView.as_view(), name="moderation-report-queue"),
    path(
        "reports/<int:pk>/process/",
        ModerationReportProcessView.as_view(),
        name="moderation-report-process",
    ),
    path("stats/", ModerationStatsView.as_view(), name="moderation-stats"),
    path("logs/", AdminLogListView.as_view(), name="moderation-logs"),
]
