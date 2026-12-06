from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.exams.models import Exam, ExamOption, Question

User = get_user_model()


class ExamOwnerSerializer(serializers.ModelSerializer):
    """Thông tin tóm tắt người tạo đề thi."""

    class Meta:
        model = User
        fields = ["id", "display_name", "avatar_url"]


class ExamOptionSerializer(serializers.ModelSerializer):
    """Serializer cho phương án của câu hỏi đề thi."""

    class Meta:
        model = ExamOption
        fields = ["id", "label", "content", "order_index"]


class QuestionSerializer(serializers.ModelSerializer):
    """Serializer cho câu hỏi đề thi (ẩn đáp án đúng nếu không phải chủ sở hữu ở chế độ xem trước)."""

    options = ExamOptionSerializer(many=True, read_only=True)

    class Meta:
        model = Question
        fields = ["id", "order_index", "content", "question_type", "source_page", "options"]


class ExamListSerializer(serializers.ModelSerializer):
    """Serializer tóm tắt đề thi cho danh sách."""

    owner = ExamOwnerSerializer(read_only=True)

    class Meta:
        model = Exam
        fields = [
            "id",
            "title",
            "description",
            "subject",
            "grade",
            "year",
            "difficulty",
            "duration_minutes",
            "visibility",
            "status",
            "shuffle_questions",
            "shuffle_options",
            "show_answer_immediately",
            "question_count",
            "attempt_count",
            "average_score",
            "current_version",
            "owner",
            "created_at",
            "updated_at",
        ]


class ExamDetailSerializer(ExamListSerializer):
    """Serializer chi tiết đề thi kèm cờ quyền sở hữu."""

    is_owner = serializers.SerializerMethodField()

    class Meta(ExamListSerializer.Meta):
        fields = ExamListSerializer.Meta.fields + ["is_owner"]

    def get_is_owner(self, obj: Exam) -> bool:
        request = self.context.get("request")
        if not request or not request.user or not request.user.is_authenticated:
            return False
        return obj.owner_id == request.user.id


class ExamUpdateSerializer(serializers.ModelSerializer):
    """Serializer cập nhật metadata và chế độ hiển thị của đề thi."""

    class Meta:
        model = Exam
        fields = [
            "title",
            "description",
            "subject",
            "grade",
            "year",
            "difficulty",
            "duration_minutes",
            "visibility",
            "shuffle_questions",
            "shuffle_options",
            "show_answer_immediately",
        ]

    def validate_title(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Tên đề thi không được để trống.")
        return cleaned

    def validate_duration_minutes(self, value: int) -> int:
        if value < 1 or value > 300:
            raise serializers.ValidationError("Thời gian làm bài phải từ 1 đến 300 phút.")
        return value

    def validate_visibility(self, value: str) -> str:
        if value == "public" and self.instance and self.instance.question_count <= 0:
            raise serializers.ValidationError("Không thể công khai đề thi chưa có câu hỏi.")
        return value
