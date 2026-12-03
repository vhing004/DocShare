from rest_framework import serializers

from apps.documents.models import Grade, Subject
from apps.documents.services import StorageService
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
            "created_at",
            "updated_at",
        ]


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
