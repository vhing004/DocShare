import uuid

from django.conf import settings
from django.db import models

from apps.core.models import TimeStampedModel
from apps.documents.models import Grade, Subject


class FileClassification(models.TextChoices):
    """Phân loại file đầu vào của phiên nhập đề."""

    PENDING = "pending", "Chờ phân loại"
    PDF_TEXT = "pdf_text", "PDF văn bản"
    DOCX = "docx", "Word (DOCX)"
    PDF_SCANNED = "pdf_scanned", "PDF bản quét (chưa hỗ trợ OCR)"
    INVALID = "invalid", "File không hợp lệ"


class ImportStatus(models.TextChoices):
    """Trạng thái xử lý phiên nhập đề."""

    PENDING = "pending", "Chờ xử lý"
    PROCESSING = "processing", "Đang xử lý"
    COMPLETED = "completed", "Hoàn thành"
    FAILED = "failed", "Thất bại"


class QuestionType(models.TextChoices):
    """Loại câu hỏi (GĐ1 chỉ hỗ trợ trắc nghiệm 1 đáp án)."""

    SINGLE_CHOICE = "single_choice", "Trắc nghiệm 1 đáp án"


class AnswerSource(models.TextChoices):
    """Nguồn xác định đáp án đúng."""

    INLINE_FORMAT = "inline_format", "Đánh dấu trực tiếp trong phương án"
    ANSWER_TABLE = "answer_table", "Bảng đáp án cuối đề"
    ANSWER_FILE = "answer_file", "Tệp đáp án riêng"
    SOLUTION = "solution", "Trích từ lời giải"
    NONE = "none", "Chưa xác định"


class ConfidenceLevel(models.TextChoices):
    """Mức độ tin cậy phân tích câu hỏi."""

    HIGH = "high", "Cao (Xanh)"
    MEDIUM = "medium", "Trung bình (Vàng)"
    LOW = "low", "Thấp (Đỏ)"


class ImportLogLevel(models.TextChoices):
    """Mức độ log trong quá trình xử lý."""

    INFO = "info", "Thông tin"
    WARNING = "warning", "Cảnh báo"
    ERROR = "error", "Lỗi"


class ImportSession(TimeStampedModel):
    """Phiên nhập đề thi từ file PDF hoặc DOCX."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="import_sessions",
        verbose_name="Người tạo",
    )
    title = models.CharField(max_length=255, verbose_name="Tiêu đề đề thi")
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

    # Thông tin file gốc lưu trên MinIO (private-uploads)
    source_file_path = models.CharField(
        max_length=500,
        verbose_name="MinIO key file đề",
    )
    source_filename = models.CharField(max_length=255, verbose_name="Tên file đề")
    source_mime_type = models.CharField(max_length=100, verbose_name="MIME type file đề")
    source_file_size = models.PositiveBigIntegerField(verbose_name="Dung lượng file đề (bytes)")

    # Tệp đáp án riêng (tùy chọn)
    answer_file_path = models.CharField(
        max_length=500,
        blank=True,
        verbose_name="MinIO key file đáp án",
    )
    answer_filename = models.CharField(
        max_length=255,
        blank=True,
        verbose_name="Tên file đáp án",
    )

    # Trạng thái pipeline
    file_classification = models.CharField(
        max_length=20,
        choices=FileClassification.choices,
        default=FileClassification.PENDING,
        verbose_name="Phân loại file",
    )
    status = models.CharField(
        max_length=20,
        choices=ImportStatus.choices,
        default=ImportStatus.PENDING,
        db_index=True,
        verbose_name="Trạng thái",
    )
    progress_percent = models.PositiveSmallIntegerField(
        default=0,
        verbose_name="Tiến độ (%)",
    )
    total_pages = models.PositiveIntegerField(
        null=True,
        blank=True,
        verbose_name="Tổng số trang",
    )
    total_questions = models.PositiveIntegerField(
        default=0,
        verbose_name="Tổng số câu hỏi",
    )
    green_count = models.PositiveIntegerField(default=0, verbose_name="Số câu Xanh")
    yellow_count = models.PositiveIntegerField(default=0, verbose_name="Số câu Vàng")
    red_count = models.PositiveIntegerField(default=0, verbose_name="Số câu Đỏ")
    error_message = models.TextField(blank=True, verbose_name="Thông báo lỗi")
    raw_metadata = models.JSONField(
        default=dict,
        blank=True,
        verbose_name="Metadata bổ sung",
    )
    published_exam = models.ForeignKey(
        "exams.Exam",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="source_import_sessions",
        verbose_name="Đề thi đã xuất bản",
    )

    class Meta:
        db_table = "import_sessions"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "-created_at"]),
            models.Index(fields=["user", "status"]),
        ]
        verbose_name = "Phiên nhập đề"
        verbose_name_plural = "Danh sách phiên nhập đề"

    def __str__(self) -> str:
        return f"{self.title} ({self.get_status_display()})"


class ParsedQuestion(TimeStampedModel):
    """Câu hỏi trắc nghiệm được tách tự động từ file đề thi."""

    session = models.ForeignKey(
        ImportSession,
        on_delete=models.CASCADE,
        related_name="questions",
        verbose_name="Phiên nhập đề",
    )
    order_index = models.PositiveIntegerField(verbose_name="Thứ tự trong đề")
    question_number = models.PositiveIntegerField(
        null=True,
        blank=True,
        verbose_name="Số thứ tự câu nhận diện",
    )
    content = models.TextField(verbose_name="Nội dung câu hỏi")
    question_type = models.CharField(
        max_length=20,
        choices=QuestionType.choices,
        default=QuestionType.SINGLE_CHOICE,
        verbose_name="Loại câu hỏi",
    )
    correct_answer = models.CharField(
        max_length=10,
        blank=True,
        verbose_name="Đáp án đúng",
    )
    answer_source = models.CharField(
        max_length=20,
        choices=AnswerSource.choices,
        default=AnswerSource.NONE,
        verbose_name="Nguồn đáp án",
    )
    explanation = models.TextField(blank=True, verbose_name="Lời giải")
    source_page = models.PositiveIntegerField(
        null=True,
        blank=True,
        verbose_name="Trang gốc",
    )
    confidence_score = models.FloatField(default=0.0, verbose_name="Điểm tin cậy")
    confidence_level = models.CharField(
        max_length=10,
        choices=ConfidenceLevel.choices,
        default=ConfidenceLevel.LOW,
        db_index=True,
        verbose_name="Mức tin cậy",
    )
    confidence_reasons = models.JSONField(
        default=list,
        blank=True,
        verbose_name="Lý do chấm điểm tin cậy",
    )
    is_skipped = models.BooleanField(
        default=False,
        verbose_name="Bỏ qua khi xuất bản",
    )

    class Meta:
        db_table = "parsed_questions"
        ordering = ["order_index"]
        indexes = [
            models.Index(fields=["session", "order_index"]),
            models.Index(fields=["session", "confidence_level"]),
        ]
        verbose_name = "Câu hỏi đã phân tích"
        verbose_name_plural = "Danh sách câu hỏi đã phân tích"

    def __str__(self) -> str:
        num = self.question_number or self.order_index
        return f"Câu {num} ({self.confidence_level})"


class QuestionOption(TimeStampedModel):
    """Phương án lựa chọn của một câu hỏi đã phân tích."""

    question = models.ForeignKey(
        ParsedQuestion,
        on_delete=models.CASCADE,
        related_name="options",
        verbose_name="Câu hỏi",
    )
    label = models.CharField(max_length=5, verbose_name="Nhãn phương án")
    content = models.TextField(verbose_name="Nội dung phương án")
    is_correct = models.BooleanField(default=False, verbose_name="Là đáp án đúng")
    order_index = models.PositiveSmallIntegerField(verbose_name="Thứ tự phương án")

    class Meta:
        db_table = "question_options"
        ordering = ["order_index"]
        verbose_name = "Phương án câu hỏi"
        verbose_name_plural = "Danh sách phương án câu hỏi"

    def __str__(self) -> str:
        return f"{self.label}. {self.content[:40]}"


class ImportLog(TimeStampedModel):
    """Nhật ký từng chặng xử lý của một phiên nhập đề."""

    session = models.ForeignKey(
        ImportSession,
        on_delete=models.CASCADE,
        related_name="logs",
        verbose_name="Phiên nhập đề",
    )
    step = models.CharField(max_length=50, verbose_name="Chặng xử lý")
    level = models.CharField(
        max_length=10,
        choices=ImportLogLevel.choices,
        default=ImportLogLevel.INFO,
        verbose_name="Mức độ",
    )
    message = models.TextField(verbose_name="Nội dung log")

    class Meta:
        db_table = "import_logs"
        ordering = ["created_at", "id"]
        verbose_name = "Nhật ký nhập đề"
        verbose_name_plural = "Nhật ký nhập đề"

    def __str__(self) -> str:
        return f"[{self.step}] {self.level}: {self.message[:50]}"
