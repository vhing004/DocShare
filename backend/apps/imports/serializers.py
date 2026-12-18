from rest_framework import serializers

from apps.documents.models import DocumentVisibility, Grade, Subject
from apps.documents.services import StorageService
from apps.exams.models import ExamDifficulty
from apps.imports.models import ImportLog, ImportSession, ParsedQuestion, QuestionOption


class ImportLogSerializer(serializers.ModelSerializer):
    """Serializer cho nhật ký từng chặng nhập đề."""

    class Meta:
        model = ImportLog
        fields = ["id", "step", "level", "message", "created_at"]


class QuestionOptionSerializer(serializers.ModelSerializer):
    """Serializer cho phương án trắc nghiệm."""

    class Meta:
        model = QuestionOption
        fields = ["id", "label", "content", "is_correct", "order_index"]


class ParsedQuestionSerializer(serializers.ModelSerializer):
    """Serializer cho câu hỏi đã phân tích kèm danh sách phương án."""

    options = QuestionOptionSerializer(many=True, read_only=True)

    class Meta:
        model = ParsedQuestion
        fields = [
            "id",
            "order_index",
            "question_number",
            "content",
            "question_type",
            "correct_answer",
            "answer_source",
            "explanation",
            "source_page",
            "confidence_score",
            "confidence_level",
            "confidence_reasons",
            "is_skipped",
            "options",
        ]


class ImportSessionListSerializer(serializers.ModelSerializer):
    """Serializer tóm tắt phiên nhập đề cho danh sách."""

    error_code = serializers.SerializerMethodField()
    error_stage = serializers.SerializerMethodField()
    retryable = serializers.SerializerMethodField()

    class Meta:
        model = ImportSession
        fields = [
            "id",
            "title",
            "subject",
            "grade",
            "year",
            "source_filename",
            "source_file_size",
            "file_classification",
            "status",
            "progress_percent",
            "total_pages",
            "total_questions",
            "green_count",
            "yellow_count",
            "red_count",
            "error_message",
            "error_code",
            "error_stage",
            "retryable",
            "published_exam",
            "created_at",
            "updated_at",
        ]

    def _error_meta(self, obj: ImportSession) -> dict:
        meta = obj.raw_metadata if isinstance(obj.raw_metadata, dict) else {}
        err = meta.get("error")
        return err if isinstance(err, dict) else {}

    def get_error_code(self, obj: ImportSession) -> str | None:
        return self._error_meta(obj).get("code")

    def get_error_stage(self, obj: ImportSession) -> str | None:
        return self._error_meta(obj).get("stage")

    def get_retryable(self, obj: ImportSession) -> bool:
        return bool(self._error_meta(obj).get("retryable", False))


class ImportSessionDetailSerializer(ImportSessionListSerializer):
    """Serializer chi tiết phiên nhập đề kèm logs và presigned URL file gốc."""

    logs = ImportLogSerializer(many=True, read_only=True)
    source_file_url = serializers.SerializerMethodField()

    class Meta(ImportSessionListSerializer.Meta):
        fields = ImportSessionListSerializer.Meta.fields + [
            "answer_filename",
            "raw_metadata",
            "logs",
            "source_file_url",
        ]

    def get_source_file_url(self, obj: ImportSession) -> str | None:
        if not obj.source_file_path:
            return None
        try:
            return StorageService.get_presigned_url(
                file_path=obj.source_file_path,
                disposition="inline",
                filename=obj.source_filename,
            )
        except Exception:
            return None


class ImportSessionCreateSerializer(serializers.Serializer):
    """Serializer validate dữ liệu upload đề thi mới."""

    file = serializers.FileField()
    answer_file = serializers.FileField(required=False, allow_null=True)
    title = serializers.CharField(max_length=255, required=False, allow_blank=True)
    subject = serializers.ChoiceField(
        choices=Subject.choices, default=Subject.OTHER, required=False
    )
    grade = serializers.ChoiceField(choices=Grade.choices, default=Grade.OTHER, required=False)
    year = serializers.IntegerField(min_value=1990, max_value=2100, required=False, allow_null=True)


class QuestionOptionInputSerializer(serializers.Serializer):
    """Serializer nhận dữ liệu phương án khi tạo hoặc sửa câu hỏi."""

    label = serializers.CharField(max_length=5)
    content = serializers.CharField(allow_blank=True, required=False, default="")

    def validate_label(self, value: str) -> str:
        cleaned = value.strip().upper()
        if not cleaned or len(cleaned) > 5:
            raise serializers.ValidationError("Nhãn phương án không hợp lệ.")
        return cleaned


class ParsedQuestionWriteSerializer(serializers.Serializer):
    """Serializer tạo mới hoặc cập nhật câu hỏi trong màn hình xem lại."""

    content = serializers.CharField(required=False, allow_blank=True)
    explanation = serializers.CharField(required=False, allow_blank=True)
    correct_answer = serializers.CharField(max_length=10, required=False, allow_blank=True)
    is_skipped = serializers.BooleanField(required=False)
    source_page = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    options = QuestionOptionInputSerializer(many=True, required=False)
    after_question_id = serializers.IntegerField(required=False, allow_null=True)

    def validate_correct_answer(self, value: str) -> str:
        return value.strip().upper()


class QuestionReorderSerializer(serializers.Serializer):
    """Serializer sắp xếp lại thứ tự câu hỏi theo danh sách ID."""

    question_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        allow_empty=False,
    )


class PublishExamSerializer(serializers.Serializer):
    """Serializer cấu hình đề thi khi xuất bản từ ImportSession."""

    title = serializers.CharField(max_length=255)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    subject = serializers.ChoiceField(choices=Subject.choices, default=Subject.OTHER)
    grade = serializers.ChoiceField(choices=Grade.choices, default=Grade.OTHER)
    year = serializers.IntegerField(min_value=1990, max_value=2100, required=False, allow_null=True)
    difficulty = serializers.ChoiceField(
        choices=ExamDifficulty.choices,
        default=ExamDifficulty.MEDIUM,
    )
    duration_minutes = serializers.IntegerField(min_value=1, max_value=300, default=45)
    visibility = serializers.ChoiceField(
        choices=DocumentVisibility.choices,
        default=DocumentVisibility.PRIVATE,
    )
    shuffle_questions = serializers.BooleanField(default=False)
    shuffle_options = serializers.BooleanField(default=False)
    show_answer_immediately = serializers.BooleanField(default=False)
    request_public_review = serializers.BooleanField(default=False)
