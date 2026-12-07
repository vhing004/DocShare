from django.conf import settings
from django.contrib.contenttypes.fields import GenericForeignKey
from django.contrib.contenttypes.models import ContentType
from django.db import models
from django.db.models import Q

from apps.core.models import TimeStampedModel


class ReportTargetType(models.TextChoices):
    """Loại đối tượng có thể bị báo cáo trong Giai đoạn 1."""

    DOCUMENT = "document", "Tài liệu"
    EXAM = "exam", "Đề thi"
    QUESTION = "question", "Câu hỏi"
    USER = "user", "Người dùng"


class ReportReason(models.TextChoices):
    """Lý do báo cáo chuẩn hóa theo đặc tả mục 13.3."""

    SPAM = "spam", "Spam / Quảng cáo"
    INAPPROPRIATE = "inappropriate", "Nội dung không phù hợp"
    COPYRIGHT = "copyright", "Vi phạm bản quyền"
    MISLEADING = "misleading", "Thông tin / Đáp án sai lệch"
    HARASSMENT = "harassment", "Quấy rối / Công kích"
    OTHER = "other", "Lý do khác"


class ReportStatus(models.TextChoices):
    """Trạng thái xử lý báo cáo vi phạm."""

    PENDING = "pending", "Chờ xử lý"
    REVIEWING = "reviewing", "Đang xem xét"
    RESOLVED = "resolved", "Đã xử lý (vi phạm)"
    DISMISSED = "dismissed", "Đã bác bỏ"


class WarningSeverity(models.TextChoices):
    """Mức độ cảnh cáo và xử phạt theo đặc tả mục 13.5."""

    WARNING = "warning", "Cảnh cáo nhắc nhở"
    RESTRICT_PUBLISH = "restrict_publish", "Hạn chế đăng công khai"
    TEMP_BAN = "temp_ban", "Khóa tạm thời"
    PERMANENT_BAN = "permanent_ban", "Khóa vĩnh viễn"


class Report(TimeStampedModel):
    """Báo cáo vi phạm đa hình (polymorphic) cho tài liệu, đề thi, câu hỏi, người dùng."""

    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="submitted_reports",
        verbose_name="Người báo cáo",
    )
    content_type = models.ForeignKey(
        ContentType,
        on_delete=models.CASCADE,
        verbose_name="Loại nội dung (ContentType)",
    )
    object_id = models.CharField(
        max_length=64,
        db_index=True,
        verbose_name="ID đối tượng",
    )
    target = GenericForeignKey("content_type", "object_id")
    target_type = models.CharField(
        max_length=20,
        choices=ReportTargetType.choices,
        db_index=True,
        verbose_name="Nhóm đối tượng",
    )
    reason = models.CharField(
        max_length=30,
        choices=ReportReason.choices,
        db_index=True,
        verbose_name="Lý do",
    )
    description = models.TextField(
        blank=True,
        max_length=1000,
        verbose_name="Mô tả chi tiết",
    )
    status = models.CharField(
        max_length=20,
        choices=ReportStatus.choices,
        default=ReportStatus.PENDING,
        db_index=True,
        verbose_name="Trạng thái",
    )
    priority = models.PositiveSmallIntegerField(
        default=0,
        db_index=True,
        verbose_name="Độ ưu tiên",
    )
    auto_hidden_triggered = models.BooleanField(
        default=False,
        verbose_name="Đã kích hoạt tự ẩn",
    )
    previous_visibility = models.CharField(
        max_length=20,
        blank=True,
        verbose_name="Hiển thị trước khi tự ẩn",
    )
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="resolved_reports",
        verbose_name="Người xử lý",
    )
    resolved_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Thời điểm xử lý",
    )
    resolution_note = models.TextField(
        blank=True,
        verbose_name="Ghi chú xử lý",
    )

    class Meta:
        db_table = "moderation_reports"
        verbose_name = "Báo cáo vi phạm"
        verbose_name_plural = "Báo cáo vi phạm"
        ordering = ["-priority", "-created_at"]
        indexes = [
            models.Index(
                fields=["content_type", "object_id", "status"],
                name="idx_report_target_status",
            ),
        ]
        constraints = [
            # Mỗi người dùng chỉ có tối đa 1 báo cáo đang mở cho cùng 1 đối tượng
            models.UniqueConstraint(
                fields=["reporter", "content_type", "object_id"],
                condition=Q(status__in=[ReportStatus.PENDING, ReportStatus.REVIEWING]),
                name="uniq_active_report_per_user_target",
            ),
        ]

    def __str__(self) -> str:
        return f"Report #{self.pk} [{self.target_type}:{self.object_id}] ({self.status})"


class Warning(TimeStampedModel):
    """Cảnh cáo và xử phạt tài khoản vi phạm."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="warnings",
        verbose_name="Người bị cảnh cáo",
    )
    issued_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="issued_warnings",
        verbose_name="Người xử phạt",
    )
    report = models.ForeignKey(
        Report,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="warnings",
        verbose_name="Báo cáo liên quan",
    )
    severity = models.CharField(
        max_length=20,
        choices=WarningSeverity.choices,
        default=WarningSeverity.WARNING,
        db_index=True,
        verbose_name="Mức độ",
    )
    reason = models.TextField(verbose_name="Lý do xử phạt")
    expires_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Hết hạn lúc",
    )
    is_active = models.BooleanField(
        default=True,
        db_index=True,
        verbose_name="Đang hiệu lực",
    )

    class Meta:
        db_table = "moderation_warnings"
        verbose_name = "Cảnh cáo vi phạm"
        verbose_name_plural = "Cảnh cáo vi phạm"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Warning #{self.pk} -> {self.user_id} ({self.severity})"


class AdminLog(TimeStampedModel):
    """Nhật ký hoạt động quản trị và kiểm duyệt (chỉ thêm mới, không sửa/xóa)."""

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="admin_logs",
        verbose_name="Người thực hiện",
    )
    action = models.CharField(
        max_length=50,
        db_index=True,
        verbose_name="Hành động",
    )
    target_type = models.CharField(
        max_length=30,
        blank=True,
        verbose_name="Loại đối tượng",
    )
    target_id = models.CharField(
        max_length=64,
        blank=True,
        verbose_name="ID đối tượng",
    )
    target_repr = models.CharField(
        max_length=255,
        blank=True,
        verbose_name="Mô tả đối tượng",
    )
    details = models.JSONField(
        default=dict,
        blank=True,
        verbose_name="Chi tiết",
    )
    ip_address = models.GenericIPAddressField(
        null=True,
        blank=True,
        verbose_name="Địa chỉ IP",
    )

    class Meta:
        db_table = "moderation_admin_logs"
        verbose_name = "Nhật ký quản trị"
        verbose_name_plural = "Nhật ký quản trị"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"AdminLog #{self.pk} [{self.action}]"
