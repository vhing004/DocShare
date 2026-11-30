from django.contrib.auth import get_user_model
from rest_framework import serializers

from .models import (
    Document,
    DocumentVersion,
    DocumentVisibility,
    Grade,
    Subject,
)
from .services import StorageService

User = get_user_model()


class DocumentOwnerSerializer(serializers.ModelSerializer):
    """Thông tin tác giả tài liệu (tối giản)."""

    class Meta:
        model = User
        fields = ["id", "display_name", "avatar_url"]
        read_only_fields = fields


class DocumentListSerializer(serializers.ModelSerializer):
    """Serializer danh sách tài liệu."""

    owner = DocumentOwnerSerializer(read_only=True)

    class Meta:
        model = Document
        fields = [
            "id",
            "title",
            "description",
            "subject",
            "grade",
            "visibility",
            "original_filename",
            "file_size",
            "mime_type",
            "page_count",
            "thumbnail_path",
            "view_count",
            "download_count",
            "owner",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class DocumentDetailSerializer(DocumentListSerializer):
    """Serializer chi tiết tài liệu kèm Presigned URL xem trực tuyến."""

    view_url = serializers.SerializerMethodField()
    is_owner = serializers.SerializerMethodField()

    class Meta(DocumentListSerializer.Meta):
        fields = DocumentListSerializer.Meta.fields + [
            "sha256_hash",
            "view_url",
            "is_owner",
        ]

    def get_view_url(self, obj: Document) -> str:
        """Sinh Presigned URL cho xem inline (24h nếu public, 1h nếu private/link_only)."""
        ttl = 86400 if obj.visibility == DocumentVisibility.PUBLIC else 3600
        return StorageService.get_presigned_url(
            file_path=obj.file_path,
            ttl_seconds=ttl,
            disposition="inline",
            filename=obj.original_filename,
        )

    def get_is_owner(self, obj: Document) -> bool:
        request = self.context.get("request")
        if not request or not request.user or not request.user.is_authenticated:
            return False
        return obj.owner_id == request.user.id


class DocumentUploadSerializer(serializers.Serializer):
    """Serializer kiểm tra dữ liệu khi tải tài liệu mới lên."""

    file = serializers.FileField()
    title = serializers.CharField(max_length=255, required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    subject = serializers.ChoiceField(
        choices=Subject.choices,
        required=False,
        default=Subject.OTHER,
    )
    grade = serializers.ChoiceField(
        choices=Grade.choices,
        required=False,
        default=Grade.OTHER,
    )
    visibility = serializers.ChoiceField(
        choices=DocumentVisibility.choices,
        required=False,
        default=DocumentVisibility.PRIVATE,
    )

    def validate_file(self, value):
        """Kiểm tra MIME type thực và dung lượng qua StorageService."""
        StorageService.validate_file(value)
        return value


class DocumentUpdateSerializer(serializers.ModelSerializer):
    """Serializer cập nhật metadata hoặc mức hiển thị tài liệu."""

    class Meta:
        model = Document
        fields = ["title", "description", "subject", "grade", "visibility"]


class DocumentVersionSerializer(serializers.ModelSerializer):
    """Serializer thông tin các phiên bản tài liệu."""

    uploaded_by = DocumentOwnerSerializer(read_only=True)

    class Meta:
        model = DocumentVersion
        fields = [
            "id",
            "version_number",
            "original_filename",
            "file_size",
            "change_note",
            "uploaded_by",
            "created_at",
        ]
        read_only_fields = fields


class DocumentVersionUploadSerializer(serializers.Serializer):
    """Serializer upload phiên bản mới cho tài liệu."""

    file = serializers.FileField()
    change_note = serializers.CharField(required=False, allow_blank=True, default="")

    def validate_file(self, value):
        StorageService.validate_file(value)
        return value
