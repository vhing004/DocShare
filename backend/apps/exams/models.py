import uuid

from django.conf import settings
from django.db import models

from apps.core.models import SoftDeleteModel, TimeStampedModel
from apps.documents.models import DocumentVisibility, Grade, Subject
from apps.imports.models import QuestionType


class ExamDifficulty(models.TextChoices):
    """Mức độ khó của đề thi."""

    EASY = "easy", "Cơ bản"
    MEDIUM = "medium", "Trung bình"
    HARD = "hard", "Nâng cao"
    MIXED = "mixed", "Tổng hợp"


class ExamStatus(models.TextChoices):
    """Trạng thái xuất bản của đề thi."""

    DRAFT = "draft", "Bản nháp"
    PUBLISHED = "published", "Đã xuất bản"


class ExamReviewStatus(models.TextChoices):
    """Trạng thái kiểm duyệt công khai của đề thi."""

    NONE = "none", "Chưa gửi duyệt"
    PENDING_REVIEW = "pending_review", "Chờ duyệt công khai"
    APPROVED = "approved", "Đã duyệt công khai"
    REJECTED = "rejected", "Bị từ chối"


class Exam(SoftDeleteModel):
    """Đề thi chính thức được xuất bản từ phiên nhập đề hoặc tạo mới."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="exams",
        verbose_name="Người tạo",
    )
    title = models.CharField(max_length=255, verbose_name="Tên đề thi")
    description = models.TextField(blank=True, verbose_name="Mô tả")
    subject = models.CharField(
        max_length=50,
        choices=Subject.choices,
        default=Subject.OTHER,
        blank=True,
        verbose_name="Môn học",
    )
    grade = models.CharField(
        max_length=20,
        choices=Grade.choices,
        default=Grade.OTHER,
        blank=True,
        verbose_name="Khối lớp",
    )
    year = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        verbose_name="Năm học / năm thi",
    )
    difficulty = models.CharField(
        max_length=20,
        choices=ExamDifficulty.choices,
        default=ExamDifficulty.MEDIUM,
        verbose_name="Độ khó",
    )
    duration_minutes = models.PositiveSmallIntegerField(
        default=45,
        verbose_name="Thời gian làm bài (phút)",
    )
    visibility = models.CharField(
        max_length=20,
        choices=DocumentVisibility.choices,
        default=DocumentVisibility.PRIVATE,
        db_index=True,
        verbose_name="Mức hiển thị",
    )
    status = models.CharField(
        max_length=20,
        choices=ExamStatus.choices,
        default=ExamStatus.PUBLISHED,
        db_index=True,
        verbose_name="Trạng thái",
    )
    review_status = models.CharField(
        max_length=20,
        choices=ExamReviewStatus.choices,
        default=ExamReviewStatus.NONE,
        db_index=True,
        verbose_name="Trạng thái duyệt công khai",
    )
    review_note = models.TextField(
        blank=True,
        default="",
        verbose_name="Ghi chú kiểm duyệt",
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="reviewed_exams",
        verbose_name="Người duyệt",
    )
    reviewed_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Thời điểm duyệt",
    )
    shuffle_questions = models.BooleanField(
        default=False,
        verbose_name="Xáo trộn câu hỏi",
    )
    shuffle_options = models.BooleanField(
        default=False,
        verbose_name="Xáo trộn phương án",
    )
    show_answer_immediately = models.BooleanField(
        default=False,
        verbose_name="Hiện đáp án ngay sau từng câu",
    )
    question_count = models.PositiveIntegerField(
        default=0,
        verbose_name="Số lượng câu hỏi",
    )
    attempt_count = models.PositiveIntegerField(
        default=0,
        verbose_name="Số lượt làm bài",
    )
    average_score = models.FloatField(
        null=True,
        blank=True,
        verbose_name="Điểm trung bình",
    )
    current_version = models.PositiveIntegerField(
        default=1,
        verbose_name="Phiên bản hiện tại",
    )

    class Meta:
        db_table = "exams"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["owner", "-created_at"]),
            models.Index(fields=["visibility", "status", "-created_at"]),
            models.Index(fields=["subject", "grade"]),
        ]
        verbose_name = "Đề thi"
        verbose_name_plural = "Danh sách đề thi"

    def __str__(self) -> str:
        return f"{self.title} (v{self.current_version})"


class ExamVersion(TimeStampedModel):
    """Phiên bản nội dung của đề thi để bảo toàn lịch sử khi chỉnh sửa."""

    exam = models.ForeignKey(
        Exam,
        on_delete=models.CASCADE,
        related_name="versions",
        verbose_name="Đề thi",
    )
    version_number = models.PositiveIntegerField(default=1, verbose_name="Số phiên bản")
    change_note = models.CharField(max_length=255, blank=True, verbose_name="Ghi chú thay đổi")

    class Meta:
        db_table = "exam_versions"
        ordering = ["-version_number"]
        unique_together = [("exam", "version_number")]
        verbose_name = "Phiên bản đề thi"
        verbose_name_plural = "Danh sách phiên bản đề thi"

    def __str__(self) -> str:
        return f"{self.exam.title} - v{self.version_number}"


class Question(TimeStampedModel):
    """Câu hỏi chính thức thuộc một phiên bản đề thi."""

    exam_version = models.ForeignKey(
        ExamVersion,
        on_delete=models.CASCADE,
        related_name="questions",
        verbose_name="Phiên bản đề thi",
    )
    order_index = models.PositiveIntegerField(verbose_name="Thứ tự trong đề")
    content = models.TextField(verbose_name="Nội dung câu hỏi")
    question_type = models.CharField(
        max_length=20,
        choices=QuestionType.choices,
        default=QuestionType.SINGLE_CHOICE,
        verbose_name="Loại câu hỏi",
    )
    correct_answer = models.CharField(max_length=10, verbose_name="Đáp án đúng")
    explanation = models.TextField(blank=True, verbose_name="Lời giải")
    source_page = models.PositiveIntegerField(
        null=True,
        blank=True,
        verbose_name="Trang gốc",
    )

    class Meta:
        db_table = "exam_questions"
        ordering = ["order_index"]
        indexes = [
            models.Index(fields=["exam_version", "order_index"]),
        ]
        verbose_name = "Câu hỏi đề thi"
        verbose_name_plural = "Danh sách câu hỏi đề thi"

    def __str__(self) -> str:
        return f"Câu {self.order_index} ({self.exam_version})"


class ExamOption(TimeStampedModel):
    """Phương án lựa chọn của một câu hỏi trong đề thi."""

    question = models.ForeignKey(
        Question,
        on_delete=models.CASCADE,
        related_name="options",
        verbose_name="Câu hỏi",
    )
    label = models.CharField(max_length=5, verbose_name="Nhãn phương án")
    content = models.TextField(verbose_name="Nội dung phương án")
    is_correct = models.BooleanField(default=False, verbose_name="Là đáp án đúng")
    order_index = models.PositiveSmallIntegerField(verbose_name="Thứ tự phương án")

    class Meta:
        db_table = "exam_question_options"
        ordering = ["order_index"]
        verbose_name = "Phương án câu hỏi"
        verbose_name_plural = "Danh sách phương án câu hỏi"

    def __str__(self) -> str:
        return f"{self.label}. {self.content[:40]}"


class QuestionComment(TimeStampedModel):
    """Bình luận/giải thích học thuật gắn với câu hỏi của đề thi (hiển thị sau khi làm bài)."""

    exam = models.ForeignKey(
        Exam,
        on_delete=models.CASCADE,
        related_name="question_comments",
        verbose_name="Đề thi",
    )
    question_order = models.PositiveIntegerField(
        db_index=True,
        verbose_name="Số thứ tự câu hỏi",
    )
    question = models.ForeignKey(
        Question,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="comments",
        verbose_name="Câu hỏi gốc",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="question_comments",
        verbose_name="Người bình luận",
    )
    parent = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="replies",
        verbose_name="Bình luận cha",
    )
    content = models.TextField(max_length=1500, verbose_name="Nội dung")
    is_author_reply = models.BooleanField(
        default=False,
        verbose_name="Phản hồi từ tác giả đề thi",
    )
    author_liked = models.BooleanField(
        default=False,
        verbose_name="Tác giả đề thi đã thích",
    )
    author_liked_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Thời điểm tác giả thích",
    )

    class Meta:
        db_table = "exam_question_comments"
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["exam", "question_order", "created_at"]),
        ]
        verbose_name = "Bình luận câu hỏi"
        verbose_name_plural = "Danh sách bình luận câu hỏi"

    def __str__(self) -> str:
        return f"Comment câu {self.question_order} ({self.exam_id})"
