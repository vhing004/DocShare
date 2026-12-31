from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.permissions import IsAdminRole, IsEmailVerified, IsModeratorOrAbove
from apps.documents.models import DocumentVisibility
from apps.exams.models import Exam, ExamReviewStatus
from apps.exams.serializers import ExamListSerializer
from apps.moderation.models import AdminLog, Report
from apps.moderation.serializers import (
    AdminLogSerializer,
    AdminUserListSerializer,
    AdminUserRoleUpdateSerializer,
    AdminUserStatusUpdateSerializer,
    ReportCreateSerializer,
    ReportProcessSerializer,
    ReportSerializer,
)
from apps.moderation.services import (
    ACTIVE_REPORT_STATUSES,
    create_report_and_check_autohide,
    get_moderation_stats,
    process_report,
    update_user_active_status,
    update_user_role,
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
            .order_by("-created_at", "-pk")
        )


class ModerationReportQueueView(generics.ListAPIView):
    """GET /api/moderation/reports/ — Hàng đợi báo cáo cho kiểm duyệt viên / quản trị viên."""

    permission_classes = [IsAuthenticated, IsModeratorOrAbove]
    serializer_class = ReportSerializer

    def get_queryset(self):
        qs = (
            Report.objects.select_related("reporter", "resolved_by", "content_type")
            .prefetch_related("target")
            .order_by("-priority", "-created_at", "-pk")
        )
        status_filter = self.request.query_params.get("status")
        if status_filter == "active":
            qs = qs.filter(status__in=ACTIVE_REPORT_STATUSES)
        elif status_filter:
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
            delete_content=data.get("delete_content", False),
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
    """GET /api/moderation/logs/ — Nhật ký hoạt động quản trị (chỉ Admin)."""

    permission_classes = [IsAuthenticated, IsAdminRole]
    serializer_class = AdminLogSerializer

    def get_queryset(self):
        qs = AdminLog.objects.select_related("actor").order_by("-created_at", "-pk")
        action = self.request.query_params.get("action")
        if action:
            qs = qs.filter(action=action)
        return qs


class AdminUserListView(generics.ListAPIView):
    """GET /api/moderation/users/ — Danh sách người dùng cho Admin."""

    permission_classes = [IsAuthenticated, IsAdminRole]
    serializer_class = AdminUserListSerializer

    def get_queryset(self):
        qs = User.objects.order_by("-date_joined", "-pk")
        q = (self.request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(email__icontains=q) | Q(username__icontains=q) | Q(display_name__icontains=q)
            )
        role = self.request.query_params.get("role")
        if role:
            qs = qs.filter(role=role)
        is_active = self.request.query_params.get("is_active")
        if is_active in ("true", "false"):
            qs = qs.filter(is_active=(is_active == "true"))
        return qs


class AdminUserRoleUpdateView(APIView):
    """PATCH /api/moderation/users/<id>/role/ — Đổi vai trò người dùng (chỉ Admin)."""

    permission_classes = [IsAuthenticated, IsAdminRole]

    def patch(self, request, pk: int):
        target_user = get_object_or_404(User, pk=pk)
        serializer = AdminUserRoleUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated = update_user_role(
            actor=request.user,
            target_user=target_user,
            new_role=serializer.validated_data["role"],
            ip_address=_get_client_ip(request),
        )
        return Response(AdminUserListSerializer(updated).data)


class AdminUserStatusUpdateView(APIView):
    """PATCH /api/moderation/users/<id>/status/ — Khóa hoặc mở khóa tài khoản (chỉ Admin)."""

    permission_classes = [IsAuthenticated, IsAdminRole]

    def patch(self, request, pk: int):
        target_user = get_object_or_404(User, pk=pk)
        serializer = AdminUserStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated = update_user_active_status(
            actor=request.user,
            target_user=target_user,
            is_active=serializer.validated_data["is_active"],
            reason=serializer.validated_data.get("reason", ""),
            ip_address=_get_client_ip(request),
        )
        return Response(AdminUserListSerializer(updated).data)


class ModerationExamQueueView(generics.ListAPIView):
    """GET /api/moderation/exams/ — Danh sách đề thi chờ kiểm duyệt công khai."""

    permission_classes = [IsAuthenticated, IsModeratorOrAbove]
    serializer_class = ExamListSerializer

    def get_queryset(self):
        review_status = self.request.query_params.get(
            "review_status", ExamReviewStatus.PENDING_REVIEW
        ).strip()
        qs = Exam.objects.select_related("owner").order_by("-updated_at", "-pk")
        if review_status and review_status != "all":
            qs = qs.filter(review_status=review_status)
        return qs


class ModerationExamReviewView(APIView):
    """POST /api/moderation/exams/<uuid:pk>/review/ — Duyệt hoặc từ chối công khai đề thi."""

    permission_classes = [IsAuthenticated, IsModeratorOrAbove]

    def post(self, request, pk):
        exam = get_object_or_404(Exam.objects.select_related("owner"), pk=pk)
        decision = (request.data.get("decision") or "").strip().lower()
        review_note = (request.data.get("review_note") or "").strip()

        if decision not in ("approve", "reject"):
            return Response(
                {"detail": "Giá trị decision phải là 'approve' hoặc 'reject'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if decision == "reject" and not review_note:
            return Response(
                {"detail": "Vui lòng nhập lý do từ chối để tác giả biết cách chỉnh sửa."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.now()
        if decision == "approve":
            exam.review_status = ExamReviewStatus.APPROVED
            exam.visibility = DocumentVisibility.PUBLIC
            exam.review_note = review_note
        else:
            exam.review_status = ExamReviewStatus.REJECTED
            exam.visibility = DocumentVisibility.PRIVATE
            exam.review_note = review_note

        exam.reviewed_by = request.user
        exam.reviewed_at = now
        exam.save(
            update_fields=[
                "review_status",
                "visibility",
                "review_note",
                "reviewed_by",
                "reviewed_at",
                "updated_at",
            ]
        )

        AdminLog.objects.create(
            actor=request.user,
            action=f"exam_review_{decision}",
            target_type="exam",
            target_id=str(exam.id),
            target_repr=exam.title[:255],
            details={"title": exam.title, "review_note": review_note},
            ip_address=_get_client_ip(request),
        )

        from apps.notifications.models import NotificationType
        from apps.notifications.services import create_notification

        if decision == "approve":
            create_notification(
                recipient=exam.owner,
                notification_type=NotificationType.EXAM_REVIEW_RESULT,
                title=f"Đề thi '{exam.title}' đã được duyệt công khai",
                message="Đề thi của bạn hiện đã hiển thị trên Thư viện đề công khai.",
                target_url=f"/exams/{exam.id}",
                metadata={"exam_id": str(exam.id), "decision": "approve"},
            )
        else:
            create_notification(
                recipient=exam.owner,
                notification_type=NotificationType.EXAM_REVIEW_RESULT,
                title=f"Đề thi '{exam.title}' chưa được duyệt công khai",
                message=f"Lý do: {review_note}",
                target_url=f"/exams/{exam.id}/edit",
                metadata={"exam_id": str(exam.id), "decision": "reject"},
            )

        return Response(ExamListSerializer(exam, context={"request": request}).data)
