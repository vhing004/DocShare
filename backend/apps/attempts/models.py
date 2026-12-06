import uuid

from django.conf import settings
from django.db import models

from apps.core.models import TimeStampedModel


class AttemptMode(models.TextChoices):
    """Chế độ làm bài."""

    PRACTICE = "practice", "Luyện tập"
    EXAM = "exam", "Thi thử"


class AttemptStatus(models.TextChoices):
    """Trạng thái của một lượt làm bài."""

    IN_PROGRESS = "in_progress", "Đang làm"
    SUBMITTED = "submitted", "Đã nộp"
    EXPIRED = "expired", "Hết giờ"


class Attempt(TimeStampedModel):
    """Lượt làm bài của người dùng trên một phiên bản đề thi."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="attempts",
        verbose_name="Người làm bài",
    )
    exam = models.ForeignKey(
        "exams.Exam",
        on_delete=models.CASCADE,
        related_name="attempts",
        verbose_name="Đề thi",
    )
    exam_version = models.ForeignKey(
        "exams.ExamVersion",
        on_delete=models.PROTECT,
        related_name="attempts",
        verbose_name="Phiên bản đề thi",
    )
    mode = models.CharField(
        max_length=20,
        choices=AttemptMode.choices,
        default=AttemptMode.PRACTICE,
        verbose_name="Chế độ",
    )
    status = models.CharField(
        max_length=20,
        choices=AttemptStatus.choices,
        default=AttemptStatus.IN_PROGRESS,
        db_index=True,
        verbose_name="Trạng thái",
    )
    question_order = models.JSONField(
        default=list,
        blank=True,
        verbose_name="Thứ tự câu hỏi",
    )
    option_orders = models.JSONField(
        default=dict,
        blank=True,
        verbose_name="Thứ tự phương án theo câu",
    )
    started_at = models.DateTimeField(auto_now_add=True, verbose_name="Bắt đầu lúc")
    expires_at = models.DateTimeField(null=True, blank=True, verbose_name="Hết hạn lúc")
    submitted_at = models.DateTimeField(null=True, blank=True, verbose_name="Nộp bài lúc")
    time_spent_seconds = models.PositiveIntegerField(
        default=0,
        verbose_name="Thời gian làm (giây)",
    )
    score = models.FloatField(null=True, blank=True, verbose_name="Điểm số (thang 10)")
    correct_count = models.PositiveIntegerField(default=0, verbose_name="Số câu đúng")
    wrong_count = models.PositiveIntegerField(default=0, verbose_name="Số câu sai")
    unanswered_count = models.PositiveIntegerField(default=0, verbose_name="Số câu bỏ trống")
    total_questions = models.PositiveIntegerField(default=0, verbose_name="Tổng số câu")
    is_anomaly_fast = models.BooleanField(
        default=False,
        verbose_name="Nộp quá nhanh bất thường",
    )
    last_synced_at = models.DateTimeField(null=True, blank=True, verbose_name="Đồng bộ cuối lúc")

    class Meta:
        db_table = "attempts"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "-created_at"]),
            models.Index(fields=["exam", "status"]),
            models.Index(fields=["user", "exam", "mode", "status"]),
        ]
        verbose_name = "Lượt làm bài"
        verbose_name_plural = "Danh sách lượt làm bài"

    def __str__(self) -> str:
        return f"{self.user} - {self.exam.title} ({self.get_mode_display()})"


class AttemptAnswer(TimeStampedModel):
    """Câu trả lời của người dùng cho từng câu hỏi trong một lượt làm bài."""

    attempt = models.ForeignKey(
        Attempt,
        on_delete=models.CASCADE,
        related_name="answers",
        verbose_name="Lượt làm bài",
    )
    question = models.ForeignKey(
        "exams.Question",
        on_delete=models.CASCADE,
        related_name="attempt_answers",
        verbose_name="Câu hỏi",
    )
    selected_answer = models.CharField(
        max_length=255,
        blank=True,
        verbose_name="Đáp án đã chọn",
    )
    selected_payload = models.JSONField(
        default=dict,
        blank=True,
        verbose_name="Dữ liệu lựa chọn mở rộng",
    )
    is_flagged = models.BooleanField(default=False, verbose_name="Đánh dấu xem lại")
    is_correct = models.BooleanField(null=True, blank=True, verbose_name="Kết quả đúng/sai")
    earned_points = models.FloatField(default=0.0, verbose_name="Điểm câu hỏi")
    answered_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời điểm trả lời")

    class Meta:
        db_table = "attempt_answers"
        unique_together = [("attempt", "question")]
        indexes = [
            models.Index(fields=["attempt", "question"]),
        ]
        verbose_name = "Câu trả lời"
        verbose_name_plural = "Danh sách câu trả lời"

    def __str__(self) -> str:
        return f"Attempt {self.attempt_id} - Q{self.question_id}: {self.selected_answer or '-'}"
