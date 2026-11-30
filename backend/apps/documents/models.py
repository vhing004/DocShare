from django.conf import settings
from django.db import models

from apps.core.models import SoftDeleteModel, TimeStampedModel


class DocumentVisibility(models.TextChoices):
    """Mức hiển thị của tài liệu."""

    PUBLIC = "public", "Công khai"
    LINK_ONLY = "link_only", "Chỉ người có liên kết"
    PRIVATE = "private", "Riêng tư"


class AccessType(models.TextChoices):
    """Loại truy cập tài liệu."""

    VIEW = "view", "Xem"
    DOWNLOAD = "download", "Tải về"


class Subject(models.TextChoices):
    """Môn học phổ biến."""

    MATH = "math", "Toán"
    PHYSICS = "physics", "Vật lý"
    CHEMISTRY = "chemistry", "Hóa học"
    BIOLOGY = "biology", "Sinh học"
    LITERATURE = "literature", "Ngữ văn"
    HISTORY = "history", "Lịch sử"
    GEOGRAPHY = "geography", "Địa lý"
    ENGLISH = "english", "Tiếng Anh"
    INFORMATICS = "informatics", "Tin học"
    OTHER = "other", "Khác"


class Grade(models.TextChoices):
    """Khối lớp / Cấp học."""

    GRADE_6 = "grade_6", "Lớp 6"
    GRADE_7 = "grade_7", "Lớp 7"
    GRADE_8 = "grade_8", "Lớp 8"
    GRADE_9 = "grade_9", "Lớp 9"
    GRADE_10 = "grade_10", "Lớp 10"
    GRADE_11 = "grade_11", "Lớp 11"
    GRADE_12 = "grade_12", "Lớp 12"
    UNIVERSITY = "university", "Đại học"
    OTHER = "other", "Khác"


class Document(SoftDeleteModel):
    """
    Model quản lý tài liệu tải lên.
    Hỗ trợ lưu trữ file trên MinIO, phiên bản, 3 mức hiển thị và xóa mềm.
    """

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="documents",
        verbose_name="Người sở hữu",
    )
    title = models.CharField(max_length=255, verbose_name="Tiêu đề")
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
    visibility = models.CharField(
        max_length=20,
        choices=DocumentVisibility.choices,
        default=DocumentVisibility.PRIVATE,
        db_index=True,
        verbose_name="Mức hiển thị",
    )

    # File storage thông tin
    file_path = models.CharField(
        max_length=500,
        verbose_name="Đường dẫn file trên MinIO",
    )
    original_filename = models.CharField(
        max_length=255,
        verbose_name="Tên file gốc",
    )
    file_size = models.PositiveBigIntegerField(verbose_name="Dung lượng (bytes)")
    mime_type = models.CharField(max_length=100, verbose_name="MIME type thực")
    sha256_hash = models.CharField(
        max_length=64,
        db_index=True,
        verbose_name="Mã hash SHA-256",
    )

    # Thông tin hỗ trợ hiển thị
    page_count = models.PositiveIntegerField(
        null=True,
        blank=True,
        verbose_name="Số trang",
    )
    thumbnail_path = models.CharField(
        max_length=500,
        blank=True,
        verbose_name="Đường dẫn thumbnail",
    )

    # Thống kê
    view_count = models.PositiveIntegerField(default=0, verbose_name="Lượt xem")
    download_count = models.PositiveIntegerField(default=0, verbose_name="Lượt tải")

    class Meta:
        verbose_name = "Tài liệu"
        verbose_name_plural = "Kho tài liệu"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["visibility", "subject", "grade"]),
            models.Index(fields=["owner", "is_deleted"]),
            models.Index(fields=["sha256_hash"]),
        ]

    def __str__(self):
        return f"{self.title} ({self.get_visibility_display()})"

    @property
    def is_public(self) -> bool:
        return self.visibility == DocumentVisibility.PUBLIC

    @property
    def is_link_only(self) -> bool:
        return self.visibility == DocumentVisibility.LINK_ONLY

    @property
    def is_private(self) -> bool:
        return self.visibility == DocumentVisibility.PRIVATE


class DocumentVersion(TimeStampedModel):
    """
    Lưu trữ lịch sử các phiên bản của tài liệu.
    Mỗi khi người dùng cập nhật nội dung file mới, phiên bản cũ sẽ được lưu lại.
    """

    document = models.ForeignKey(
        Document,
        on_delete=models.CASCADE,
        related_name="versions",
        verbose_name="Tài liệu gốc",
    )
    version_number = models.PositiveIntegerField(verbose_name="Số phiên bản")
    file_path = models.CharField(
        max_length=500,
        verbose_name="Đường dẫn file trên MinIO",
    )
    original_filename = models.CharField(
        max_length=255,
        verbose_name="Tên file gốc",
    )
    file_size = models.PositiveBigIntegerField(verbose_name="Dung lượng (bytes)")
    sha256_hash = models.CharField(
        max_length=64,
        verbose_name="Mã hash SHA-256",
    )
    change_note = models.TextField(blank=True, verbose_name="Ghi chú thay đổi")
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        verbose_name="Người tải lên",
    )

    class Meta:
        verbose_name = "Phiên bản tài liệu"
        verbose_name_plural = "Các phiên bản tài liệu"
        ordering = ["-version_number"]
        unique_together = ("document", "version_number")

    def __str__(self):
        return f"{self.document.title} - v{self.version_number}"


class FileAccess(TimeStampedModel):
    """
    Nhật ký truy cập tài liệu: ghi nhận lượt xem hoặc tải về.
    """

    document = models.ForeignKey(
        Document,
        on_delete=models.CASCADE,
        related_name="access_logs",
        verbose_name="Tài liệu",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        verbose_name="Người dùng",
    )
    access_type = models.CharField(
        max_length=20,
        choices=AccessType.choices,
        verbose_name="Loại truy cập",
    )
    ip_address = models.GenericIPAddressField(
        null=True,
        blank=True,
        verbose_name="Địa chỉ IP",
    )
    user_agent = models.CharField(
        max_length=500,
        blank=True,
        verbose_name="User Agent",
    )

    class Meta:
        verbose_name = "Nhật ký truy cập file"
        verbose_name_plural = "Nhật ký truy cập file"
        ordering = ["-created_at"]

    def __str__(self):
        user_display = self.user.email if self.user else "Khách ẩn danh"
        return f"{user_display} - {self.get_access_type_display()} - {self.document.title}"
