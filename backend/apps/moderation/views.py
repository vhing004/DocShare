from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.permissions import IsEmailVerified, IsModeratorOrAbove
from apps.moderation.models import AdminLog, Report
from apps.moderation.serializers import (
    AdminLogSerializer,
    ReportCreateSerializer,
    ReportProcessSerializer,
    ReportSerializer,
)
from apps.moderation.services import (
    create_report_and_check_autohide,
    get_moderation_stats,
    process_report,
)


def _get_client_ip(request) -> str | None:
    """Lấy IP thực của client từ header hoặc REMOTE_ADDR."""
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


class ReportCreateView(APIView):
    """POST /api/reports/ — Gửi báo cáo vi phạm mới."""

    permission_classes = [IsAuthenticated, IsEmailVerified]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "report"

    def post(self, request):
        serializer = ReportCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        report, auto_hidden_now = create_report_and_check_autohide(
            reporter=request.user,
            target_type=data["target_type"],
            target_id=data["target_id"],
            reason=data["reason"],
            description=data.get("description", ""),
            ip_address=_get_client_ip(request),
        )

        return Response(
            {
                "report": ReportSerializer(report).data,
                "auto_hidden": auto_hidden_now,
            },
            status=status.HTTP_201_CREATED,
        )


class MyReportListView(generics.ListAPIView):
    """GET /api/reports/mine/ — Danh sách báo cáo do người dùng hiện tại đã gửi."""

    permission_classes = [IsAuthenticated]
    serializer_class = ReportSerializer

    def get_queryset(self):
        return (
            Report.objects.filter(reporter=self.request.user)
            .select_related("reporter", "resolved_by", "content_type")
            .prefetch_related("target")
            .order_by("-created_at")
        )


class ModerationReportQueueView(generics.ListAPIView):
    """GET /api/moderation/reports/ — Hàng đợi báo cáo cho kiểm duyệt viên / quản trị viên."""

    permission_classes = [IsAuthenticated, IsModeratorOrAbove]
    serializer_class = ReportSerializer

    def get_queryset(self):
        qs = (
            Report.objects.select_related("reporter", "resolved_by", "content_type")
            .prefetch_related("target")
            .order_by("-priority", "-created_at")
        )
        status_filter = self.request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)
        target_type = self.request.query_params.get("target_type")
        if target_type:
            qs = qs.filter(target_type=target_type)
        reason = self.request.query_params.get("reason")
        if reason:
            qs = qs.filter(reason=reason)
        return qs


class ModerationReportProcessView(APIView):
    """POST /api/moderation/reports/<id>/process/ — Xử lý báo cáo vi phạm."""

    permission_classes = [IsAuthenticated, IsModeratorOrAbove]

    def post(self, request, pk: int):
        report = get_object_or_404(Report, pk=pk)
        serializer = ReportProcessSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        result = process_report(
            report=report,
            actor=request.user,
            decision=data["decision"],
            resolution_note=data.get("resolution_note", ""),
            warning_severity=data.get("warning_severity"),
            warning_days=data.get("warning_days"),
            ip_address=_get_client_ip(request),
        )

        return Response(
            {
                "report": ReportSerializer(result["report"]).data,
                "closed_count": result["closed_count"],
                "hidden": result["hidden"],
                "restored": result["restored"],
                "warning_issued": result["warning"] is not None,
            }
        )


class ModerationStatsView(APIView):
    """GET /api/moderation/stats/ — Thống kê kiểm duyệt và vận hành cơ bản."""

    permission_classes = [IsAuthenticated, IsModeratorOrAbove]

    def get(self, request):
        return Response(get_moderation_stats())


class AdminLogListView(generics.ListAPIView):
    """GET /api/moderation/logs/ — Nhật ký hoạt động quản trị."""

    permission_classes = [IsAuthenticated, IsModeratorOrAbove]
    serializer_class = AdminLogSerializer

    def get_queryset(self):
        qs = AdminLog.objects.select_related("actor").order_by("-created_at")
        action = self.request.query_params.get("action")
        if action:
            qs = qs.filter(action=action)
        return qs
