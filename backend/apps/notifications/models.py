from django.conf import settings
from django.db import models

from apps.core.models import TimeStampedModel


class NotificationType(models.TextChoices):
    """Phân loại thông báo hệ thống cho người dùng và quản trị viên."""

    REPORT_NEW = "report_new", "Báo cáo vi phạm mới"
    EXAM_REVIEW_PENDING = "exam_review_pending", "Đề thi chờ duyệt công khai"
    EXAM_REVIEW_RESULT = "exam_review_result", "Kết quả duyệt đề thi"
    ANSWER_FEEDBACK = "answer_feedback", "Góp ý đáp án / câu hỏi"
    QUESTION_COMMENT = "question_comment", "Bình luận câu hỏi mới"
    COMMENT_REPLY = "comment_reply", "Phản hồi từ tác giả"
    COMMENT_LIKE = "comment_like", "Tác giả đã thích bình luận"
    MODERATION_ACTION = "moderation_action", "Thông báo kiểm duyệt"
    REGRADE_RESULT = "regrade_result", "Kết quả chấm lại bài thi"


class Notification(TimeStampedModel):
    """Thông báo gửi tới người dùng hoặc quản trị viên."""

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
        verbose_name="Người nhận",
    )
    notification_type = models.CharField(
        max_length=32,
        choices=NotificationType.choices,
        db_index=True,
        verbose_name="Loại thông báo",
    )
    title = models.CharField(max_length=200, verbose_name="Tiêu đề")
    message = models.TextField(verbose_name="Nội dung")
    target_url = models.CharField(max_length=500, blank=True, default="", verbose_name="Liên kết")
    is_read = models.BooleanField(default=False, db_index=True, verbose_name="Đã đọc")
    metadata = models.JSONField(default=dict, blank=True, verbose_name="Dữ liệu bổ sung")

    class Meta:
        db_table = "notifications"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["recipient", "is_read", "-created_at"]),
        ]
        verbose_name = "Thông báo"
        verbose_name_plural = "Danh sách thông báo"

    def __str__(self) -> str:
        return f"[{self.notification_type}] {self.title}"
