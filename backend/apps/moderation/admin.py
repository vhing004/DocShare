from django.contrib import admin, messages
from django.utils.html import format_html

from apps.moderation.models import AdminLog, Report, ReportStatus, Warning
from apps.moderation.services import process_report


@admin.register(Report)
class ReportAdmin(admin.ModelAdmin):
    """Giao diện hàng đợi báo cáo vi phạm trên Django Admin."""

    list_display = (
        "id",
        "target_type",
        "object_id",
        "reason",
        "status_badge",
        "priority",
        "auto_hidden_triggered",
        "reporter",
        "created_at",
    )
    list_filter = ("status", "target_type", "reason", "auto_hidden_triggered")
    search_fields = ("object_id", "description", "reporter__email")
    readonly_fields = (
        "reporter",
        "content_type",
        "object_id",
        "target_type",
        "auto_hidden_triggered",
        "previous_visibility",
        "resolved_by",
        "resolved_at",
        "created_at",
        "updated_at",
    )
    ordering = ("-priority", "-created_at")
    actions = ("action_resolve_and_hide", "action_dismiss_and_restore")

    @admin.display(description="Trạng thái")
    def status_badge(self, obj: Report) -> str:
        colors = {
            ReportStatus.PENDING: "#d97706",
            ReportStatus.REVIEWING: "#2563eb",
            ReportStatus.RESOLVED: "#dc2626",
            ReportStatus.DISMISSED: "#16a34a",
        }
        color = colors.get(obj.status, "#6b7280")
        return format_html(
            '<span style="color: {}; font-weight: 600;">{}</span>',
            color,
            obj.get_status_display(),
        )

    @admin.action(description="Xác nhận vi phạm & Ẩn nội dung")
    def action_resolve_and_hide(self, request, queryset):
        processed = 0
        for report in queryset.filter(status__in=[ReportStatus.PENDING, ReportStatus.REVIEWING]):
            process_report(
                report=report,
                actor=request.user,
                decision="resolve",
                resolution_note="Xử lý hàng loạt từ Django Admin.",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
            processed += 1
        self.message_user(request, f"Đã xử lý vi phạm cho {processed} báo cáo.", messages.SUCCESS)

    @admin.action(description="Bác bỏ báo cáo & Khôi phục hiển thị")
    def action_dismiss_and_restore(self, request, queryset):
        processed = 0
        for report in queryset.filter(status__in=[ReportStatus.PENDING, ReportStatus.REVIEWING]):
            process_report(
                report=report,
                actor=request.user,
                decision="dismiss",
                resolution_note="Bác bỏ hàng loạt từ Django Admin.",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
            processed += 1
        self.message_user(
            request, f"Đã bác bỏ & khôi phục cho {processed} báo cáo.", messages.SUCCESS
        )


@admin.register(Warning)
class WarningAdmin(admin.ModelAdmin):
    """Quản lý cảnh cáo và hạn chế tài khoản."""

    list_display = (
        "id",
        "user",
        "severity",
        "is_active",
        "expires_at",
        "issued_by",
        "created_at",
    )
    list_filter = ("severity", "is_active")
    search_fields = ("user__email", "reason")
    readonly_fields = ("created_at", "updated_at")


@admin.register(AdminLog)
class AdminLogAdmin(admin.ModelAdmin):
    """Nhật ký quản trị chỉ đọc (không cho thêm, sửa, xóa)."""

    list_display = ("id", "action", "actor", "target_type", "target_id", "ip_address", "created_at")
    list_filter = ("action", "target_type")
    search_fields = ("actor__email", "target_id", "target_repr")
    readonly_fields = (
        "actor",
        "action",
        "target_type",
        "target_id",
        "target_repr",
        "details",
        "ip_address",
        "created_at",
        "updated_at",
    )

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
