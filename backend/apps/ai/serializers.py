from rest_framework import serializers


class ExplainQuestionRequestSerializer(serializers.Serializer):
    """Dữ liệu đầu vào yêu cầu giải thích câu hỏi bằng AI."""

    question_id = serializers.IntegerField(min_value=1)
    attempt_id = serializers.UUIDField(required=False, allow_null=True)
