from django.conf import settings
from django.db import models

from apps.core.models import TimeStampedModel


class AIFeature(models.TextChoices):
    """Các tính năng gọi AI được theo dõi chi phí."""

    EXPLAIN_QUESTION = "explain_question", "Giải thích câu hỏi"
    SOLVE_ESSAY = "solve_essay", "Giải tự luận"


class AIUsageStatus(models.TextChoices):
    """Trạng thái của một lượt gọi AI."""

    SUCCESS = "success", "Thành công"
    QUOTA_EXCEEDED = "quota_exceeded", "Vượt hạn mức người dùng"
    BUDGET_EXCEEDED = "budget_exceeded", "Vượt ngân sách ngày"
    ERROR = "error", "Lỗi"


class AIExplanationCache(TimeStampedModel):
    """Bộ nhớ đệm lời giải AI theo mã băm nội dung câu hỏi."""

    content_hash = models.CharField(
        max_length=64,
        unique=True,
        db_index=True,
        verbose_name="Mã băm nội dung (SHA-256)",
    )
    explanation = models.TextField(verbose_name="Lời giải AI")
    model_used = models.CharField(max_length=100, verbose_name="Model sử dụng")
    input_tokens = models.PositiveIntegerField(default=0, verbose_name="Token đầu vào")
    output_tokens = models.PositiveIntegerField(default=0, verbose_name="Token đầu ra")
    hit_count = models.PositiveIntegerField(default=0, verbose_name="Số lần dùng lại")
    tokens_saved = models.PositiveIntegerField(default=0, verbose_name="Token đã tiết kiệm")

    class Meta:
        db_table = "ai_explanation_caches"
        ordering = ["-updated_at"]
        verbose_name = "Bộ nhớ đệm lời giải AI"
        verbose_name_plural = "Danh sách bộ nhớ đệm lời giải AI"

    def __str__(self) -> str:
        return f"{self.content_hash[:12]} ({self.model_used}, hits={self.hit_count})"


class AIUsageLog(TimeStampedModel):
    """Nhật ký sử dụng và chi phí AI phục vụ kiểm soát ngân sách."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="ai_usage_logs",
        verbose_name="Người dùng",
    )
    feature = models.CharField(
        max_length=32,
        choices=AIFeature.choices,
        db_index=True,
        verbose_name="Tính năng",
    )
    question_id = models.PositiveBigIntegerField(
        null=True,
        blank=True,
        db_index=True,
        verbose_name="ID câu hỏi",
    )
    content_hash = models.CharField(
        max_length=64,
        blank=True,
        db_index=True,
        verbose_name="Mã băm nội dung",
    )
    model = models.CharField(max_length=100, blank=True, verbose_name="Model")
    input_tokens = models.PositiveIntegerField(default=0, verbose_name="Token đầu vào")
    output_tokens = models.PositiveIntegerField(default=0, verbose_name="Token đầu ra")
    estimated_cost_usd = models.DecimalField(
        max_digits=10,
        decimal_places=6,
        default=0,
        verbose_name="Chi phí ước tính (USD)",
    )
    cache_hit = models.BooleanField(default=False, verbose_name="Lấy từ cache")
    status = models.CharField(
        max_length=20,
        choices=AIUsageStatus.choices,
        default=AIUsageStatus.SUCCESS,
        db_index=True,
        verbose_name="Trạng thái",
    )
    error_code = models.CharField(max_length=64, blank=True, verbose_name="Mã lỗi")
    latency_ms = models.PositiveIntegerField(default=0, verbose_name="Độ trễ (ms)")

    class Meta:
        db_table = "ai_usage_logs"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "-created_at"]),
            models.Index(fields=["status", "-created_at"]),
        ]
        verbose_name = "Nhật ký sử dụng AI"
        verbose_name_plural = "Danh sách nhật ký sử dụng AI"

    def __str__(self) -> str:
        return f"[{self.feature}] {self.status} (cache={self.cache_hit})"
