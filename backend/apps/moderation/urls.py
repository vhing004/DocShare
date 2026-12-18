from django.urls import path

from apps.moderation.views import (
    AdminLogListView,
    AdminUserListView,
    AdminUserRoleUpdateView,
    AdminUserStatusUpdateView,
    ModerationExamQueueView,
    ModerationExamReviewView,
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
    path("exams/", ModerationExamQueueView.as_view(), name="moderation-exam-queue"),
    path(
        "exams/<uuid:pk>/review/",
        ModerationExamReviewView.as_view(),
        name="moderation-exam-review",
    ),
    path("logs/", AdminLogListView.as_view(), name="moderation-logs"),
    path("users/", AdminUserListView.as_view(), name="admin-user-list"),
    path("users/<int:pk>/role/", AdminUserRoleUpdateView.as_view(), name="admin-user-role"),
    path("users/<int:pk>/status/", AdminUserStatusUpdateView.as_view(), name="admin-user-status"),
]
