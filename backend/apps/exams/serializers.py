from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.documents.models import Grade, Subject
from apps.exams.models import (
    Exam,
    ExamDifficulty,
    ExamOption,
    ExamReviewStatus,
    Question,
    QuestionComment,
)
from apps.imports.models import QuestionType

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
            "review_status",
            "review_note",
            "reviewed_at",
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
        if value == "public" and self.instance:
            if self.instance.question_count <= 0:
                raise serializers.ValidationError("Không thể công khai đề thi chưa có câu hỏi.")
            request = self.context.get("request")
            user = getattr(request, "user", None)
            is_staff = bool(user and getattr(user, "role", None) in ("admin", "moderator"))
            if not is_staff and self.instance.review_status != ExamReviewStatus.APPROVED:
                raise serializers.ValidationError(
                    "Đề thi cần được quản trị viên duyệt trước khi chuyển sang công khai."
                )
        return value


class ExamOptionEditorSerializer(serializers.ModelSerializer):
    """Serializer đọc phương án trong màn hình sửa đề."""

    class Meta:
        model = ExamOption
        fields = ["id", "label", "content", "is_correct", "order_index"]


class QuestionEditorSerializer(serializers.ModelSerializer):
    """Serializer đọc câu hỏi đầy đủ đáp án & giải thích cho tác giả sửa đề."""

    options = ExamOptionEditorSerializer(many=True, read_only=True)

    class Meta:
        model = Question
        fields = [
            "id",
            "order_index",
            "content",
            "question_type",
            "correct_answer",
            "explanation",
            "source_page",
            "options",
        ]


class ExamOptionWriteSerializer(serializers.Serializer):
    """Serializer ghi phương án khi cập nhật đề thi."""

    label = serializers.CharField(max_length=10)
    content = serializers.CharField(allow_blank=True, default="")


class QuestionWriteSerializer(serializers.Serializer):
    """Serializer ghi câu hỏi khi cập nhật đề thi thành phiên bản mới."""

    id = serializers.IntegerField(min_value=1, required=False)
    content = serializers.CharField()
    question_type = serializers.ChoiceField(
        choices=QuestionType.choices, default=QuestionType.SINGLE_CHOICE
    )
    correct_answer = serializers.CharField(max_length=10)
    explanation = serializers.CharField(required=False, allow_blank=True, default="")
    source_page = serializers.IntegerField(required=False, allow_null=True)
    options = ExamOptionWriteSerializer(many=True)

    def validate(self, attrs):
        content = (attrs.get("content") or "").strip()
        if not content:
            raise serializers.ValidationError("Nội dung câu hỏi không được để trống.")
        non_empty_opts = [
            opt for opt in attrs.get("options", []) if (opt.get("content") or "").strip()
        ]
        if len(non_empty_opts) < 2:
            raise serializers.ValidationError("Mỗi câu hỏi cần ít nhất 2 phương án có nội dung.")
        valid_labels = {opt["label"].strip().upper() for opt in non_empty_opts}
        if len(valid_labels) != len(non_empty_opts):
            raise serializers.ValidationError("Nhãn các phương án trong một câu không được trùng.")
        correct = (attrs.get("correct_answer") or "").strip().upper()
        if not correct or correct not in valid_labels:
            raise serializers.ValidationError("Đáp án đúng phải khớp với một phương án hợp lệ.")
        attrs["content"] = content
        attrs["correct_answer"] = correct
        return attrs


class ExamEditorSaveSerializer(serializers.Serializer):
    """Serializer lưu toàn bộ chỉnh sửa đề thi và tạo ExamVersion mới."""

    title = serializers.CharField(max_length=255)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    subject = serializers.ChoiceField(choices=Subject.choices, default=Subject.OTHER)
    grade = serializers.ChoiceField(choices=Grade.choices, default=Grade.OTHER)
    year = serializers.IntegerField(min_value=1990, max_value=2100, required=False, allow_null=True)
    difficulty = serializers.ChoiceField(
        choices=ExamDifficulty.choices, default=ExamDifficulty.MEDIUM
    )
    duration_minutes = serializers.IntegerField(min_value=1, max_value=300, default=45)
    shuffle_questions = serializers.BooleanField(default=False)
    shuffle_options = serializers.BooleanField(default=False)
    show_answer_immediately = serializers.BooleanField(default=False)
    change_note = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    regrade_previous_attempts = serializers.BooleanField(required=False, default=False)
    questions = QuestionWriteSerializer(many=True)

    def validate_title(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Tên đề thi không được để trống.")
        return cleaned

    def validate_questions(self, value):
        if not value:
            raise serializers.ValidationError("Đề thi phải có ít nhất 1 câu hỏi.")
        return value


class QuestionCommentReplySerializer(serializers.ModelSerializer):
    """Serializer phản hồi (cấp 2) cho bình luận câu hỏi."""

    author = ExamOwnerSerializer(read_only=True)

    class Meta:
        model = QuestionComment
        fields = [
            "id",
            "question_order",
            "author",
            "content",
            "is_author_reply",
            "author_liked",
            "author_liked_at",
            "parent",
            "created_at",
        ]


class QuestionCommentSerializer(serializers.ModelSerializer):
    """Serializer bình luận gốc kèm danh sách phản hồi (1 cấp)."""

    author = ExamOwnerSerializer(read_only=True)
    replies = QuestionCommentReplySerializer(many=True, read_only=True)

    class Meta:
        model = QuestionComment
        fields = [
            "id",
            "question_order",
            "author",
            "content",
            "is_author_reply",
            "author_liked",
            "author_liked_at",
            "parent",
            "created_at",
            "replies",
        ]


class QuestionCommentCreateSerializer(serializers.Serializer):
    """Serializer tạo mới bình luận hoặc trả lời cho một câu hỏi."""

    question_order = serializers.IntegerField(min_value=1)
    question_id = serializers.IntegerField(required=False, allow_null=True)
    parent_id = serializers.IntegerField(required=False, allow_null=True)
    content = serializers.CharField(max_length=1500)

    def validate_content(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Nội dung bình luận không được để trống.")
        return cleaned
