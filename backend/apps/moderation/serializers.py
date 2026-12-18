from rest_framework import serializers

from apps.accounts.models import User, UserRole
from apps.moderation.models import (
    AdminLog,
    Report,
    ReportReason,
    ReportTargetType,
    Warning,
    WarningSeverity,
)


class ReportCreateSerializer(serializers.Serializer):
    """Dữ liệu đầu vào khi người dùng gửi báo cáo vi phạm."""

    target_type = serializers.ChoiceField(choices=ReportTargetType.choices)
    target_id = serializers.CharField(max_length=64)
    reason = serializers.ChoiceField(choices=ReportReason.choices)
    description = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=1000,
        default="",
    )


class ReportSerializer(serializers.ModelSerializer):
    """Serializer hiển thị thông tin báo cáo cho người dùng và kiểm duyệt viên."""

    target_id = serializers.CharField(source="object_id", read_only=True)
    target_summary = serializers.SerializerMethodField()
    reason_display = serializers.CharField(source="get_reason_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    target_type_display = serializers.CharField(source="get_target_type_display", read_only=True)
    reporter_email = serializers.EmailField(source="reporter.email", read_only=True)
    resolved_by_email = serializers.SerializerMethodField()

    class Meta:
        model = Report
        fields = [
            "id",
            "target_type",
            "target_type_display",
            "target_id",
            "target_summary",
            "reason",
            "reason_display",
            "description",
            "status",
            "status_display",
            "priority",
            "auto_hidden_triggered",
            "previous_visibility",
            "reporter_email",
            "resolved_by_email",
            "resolved_at",
            "resolution_note",
            "created_at",
        ]

    def get_resolved_by_email(self, obj: Report) -> str | None:
        return obj.resolved_by.email if obj.resolved_by else None

    def get_target_summary(self, obj: Report) -> str:
        target = obj.target
        if target is None:
            return f"{obj.target_type}:{obj.object_id} (không còn tồn tại)"
        title = getattr(target, "title", None)
        if title:
            return str(title)[:120]
        content = getattr(target, "content", None)
        if content:
            return str(content)[:120]
        email = getattr(target, "email", None)
        if email:
            return str(email)
        return str(target)[:120]


class ReportProcessSerializer(serializers.Serializer):
    """Dữ liệu đầu vào khi kiểm duyệt viên xử lý báo cáo."""

    decision = serializers.ChoiceField(choices=["resolve", "dismiss", "feedback_author"])
    delete_content = serializers.BooleanField(required=False, default=False)
    resolution_note = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=1000,
        default="",
    )
    warning_severity = serializers.ChoiceField(
        choices=WarningSeverity.choices,
        required=False,
        allow_null=True,
        default=None,
    )
    warning_days = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=1,
        max_value=365,
        default=None,
    )


class WarningSerializer(serializers.ModelSerializer):
    """Serializer thông tin cảnh cáo vi phạm."""

    user_email = serializers.EmailField(source="user.email", read_only=True)
    issued_by_email = serializers.SerializerMethodField()
    severity_display = serializers.CharField(source="get_severity_display", read_only=True)

    class Meta:
        model = Warning
        fields = [
            "id",
            "user_email",
            "issued_by_email",
            "report",
            "severity",
            "severity_display",
            "reason",
            "expires_at",
            "is_active",
            "created_at",
        ]

    def get_issued_by_email(self, obj: Warning) -> str | None:
        return obj.issued_by.email if obj.issued_by else None


class AdminLogSerializer(serializers.ModelSerializer):
    """Serializer nhật ký hoạt động quản trị."""

    actor_email = serializers.SerializerMethodField()

    class Meta:
        model = AdminLog
        fields = [
            "id",
            "actor_email",
            "action",
            "target_type",
            "target_id",
            "target_repr",
            "details",
            "ip_address",
            "created_at",
        ]

    def get_actor_email(self, obj: AdminLog) -> str:
        return obj.actor.email if obj.actor else "system"


class AdminUserListSerializer(serializers.ModelSerializer):
    """Serializer danh sách người dùng cho trang quản trị Admin."""

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "username",
            "display_name",
            "role",
            "is_email_verified",
            "is_active",
            "date_joined",
            "last_login",
        ]


class AdminUserRoleUpdateSerializer(serializers.Serializer):
    """Payload đổi vai trò người dùng."""

    role = serializers.ChoiceField(choices=UserRole.choices)


class AdminUserStatusUpdateSerializer(serializers.Serializer):
    """Payload khóa / mở khóa người dùng."""

    is_active = serializers.BooleanField()
    reason = serializers.CharField(required=False, allow_blank=True, max_length=500, default="")
