from rest_framework import serializers

from apps.attempts.models import Attempt, AttemptMode, AttemptStatus


class StartAttemptSerializer(serializers.Serializer):
    """Dữ liệu đầu vào để bắt đầu hoặc tiếp tục lượt làm bài."""

    exam_id = serializers.UUIDField()
    mode = serializers.ChoiceField(
        choices=AttemptMode.choices,
        default=AttemptMode.PRACTICE,
    )
    resume = serializers.BooleanField(default=True)


class AttemptAnswerSyncItemSerializer(serializers.Serializer):
    """Một câu trả lời cần đồng bộ lên server."""

    question_id = serializers.IntegerField(min_value=1)
    selected_answer = serializers.CharField(
        max_length=255,
        required=False,
        allow_blank=True,
        default="",
    )
    selected_payload = serializers.JSONField(required=False, default=dict)
    is_flagged = serializers.BooleanField(required=False, default=False)


class AttemptBatchSyncSerializer(serializers.Serializer):
    """Danh sách câu trả lời đồng bộ hàng loạt."""

    answers = AttemptAnswerSyncItemSerializer(many=True)


class CheckQuestionSerializer(serializers.Serializer):
    """Dữ liệu kiểm tra đáp án ngay cho 1 câu ở chế độ Luyện tập."""

    question_id = serializers.IntegerField(min_value=1)
    selected_answer = serializers.CharField(
        max_length=255,
        required=False,
        allow_blank=True,
        default="",
    )
    selected_payload = serializers.JSONField(required=False, default=dict)


class AttemptListSerializer(serializers.ModelSerializer):
    """Serializer tóm tắt lượt làm bài cho lịch sử và kiểm tra bài đang làm."""

    exam_id = serializers.UUIDField(source="exam.id", read_only=True)
    exam_title = serializers.CharField(source="exam.title", read_only=True)
    exam_subject = serializers.CharField(source="exam.subject", read_only=True)
    exam_grade = serializers.CharField(source="exam.grade", read_only=True)
    duration_minutes = serializers.IntegerField(source="exam.duration_minutes", read_only=True)

    class Meta:
        model = Attempt
        fields = [
            "id",
            "exam_id",
            "exam_title",
            "exam_subject",
            "exam_grade",
            "duration_minutes",
            "mode",
            "status",
            "score",
            "correct_count",
            "wrong_count",
            "unanswered_count",
            "total_questions",
            "time_spent_seconds",
            "is_anomaly_fast",
            "started_at",
            "expires_at",
            "submitted_at",
        ]


def _order_questions_and_options(attempt: Attempt):
    """Sắp xếp câu hỏi và phương án theo thứ tự cố định đã lưu trong Attempt."""
    questions_qs = attempt.exam_version.questions.prefetch_related("options").all()
    q_map = {q.id: q for q in questions_qs}

    ordered_ids = attempt.question_order or list(q_map.keys())
    ordered_questions = [q_map[qid] for qid in ordered_ids if qid in q_map]
    # Đề phòng trường hợp thiếu id trong question_order
    seen = {q.id for q in ordered_questions}
    for q in questions_qs:
        if q.id not in seen:
            ordered_questions.append(q)

    return ordered_questions


def _serialize_options_for_question(question, option_orders: dict) -> list[dict]:
    opts = list(question.options.all())
    opt_map = {opt.id: opt for opt in opts}
    order_list = option_orders.get(str(question.id)) or []

    ordered_opts = [opt_map[oid] for oid in order_list if oid in opt_map]
    seen = {o.id for o in ordered_opts}
    for opt in opts:
        if opt.id not in seen:
            ordered_opts.append(opt)

    return [
        {
            "id": opt.id,
            "label": opt.label,
            "content": opt.content,
            "order_index": idx + 1,
            "original_order_index": opt.order_index,
        }
        for idx, opt in enumerate(ordered_opts)
    ]


def build_attempt_detail_payload(attempt: Attempt) -> dict:
    """Xây dựng payload chi tiết cho màn hình làm bài (ẩn đáp án đúng khi đang làm)."""
    ordered_questions = _order_questions_and_options(attempt)
    answers_map = {ans.question_id: ans for ans in attempt.answers.all()}
    option_orders = attempt.option_orders or {}
    is_finished = attempt.status != AttemptStatus.IN_PROGRESS

    questions_payload = []
    for idx, q in enumerate(ordered_questions, start=1):
        ans = answers_map.get(q.id)
        reveal_practice_checked = (
            attempt.mode == AttemptMode.PRACTICE and ans is not None and ans.is_correct is not None
        )
        should_reveal = is_finished or reveal_practice_checked

        q_data = {
            "id": q.id,
            "display_index": idx,
            "order_index": q.order_index,
            "content": q.content,
            "question_type": q.question_type,
            "options": _serialize_options_for_question(q, option_orders),
            "selected_answer": ans.selected_answer if ans else "",
            "selected_payload": ans.selected_payload if ans else {},
            "is_flagged": ans.is_flagged if ans else False,
            "is_correct": ans.is_correct if (ans and should_reveal) else None,
            "correct_answer": q.correct_answer if should_reveal else None,
            "explanation": q.explanation if should_reveal else None,
        }
        questions_payload.append(q_data)

    return {
        "id": str(attempt.id),
        "exam": {
            "id": str(attempt.exam.id),
            "title": attempt.exam.title,
            "subject": attempt.exam.subject,
            "grade": attempt.exam.grade,
            "duration_minutes": attempt.exam.duration_minutes,
            "shuffle_questions": attempt.exam.shuffle_questions,
            "shuffle_options": attempt.exam.shuffle_options,
            "show_answer_immediately": attempt.exam.show_answer_immediately,
        },
        "mode": attempt.mode,
        "status": attempt.status,
        "total_questions": attempt.total_questions or len(ordered_questions),
        "started_at": attempt.started_at,
        "expires_at": attempt.expires_at,
        "submitted_at": attempt.submitted_at,
        "last_synced_at": attempt.last_synced_at,
        "questions": questions_payload,
    }


def build_attempt_result_payload(attempt: Attempt) -> dict:
    """Xây dựng payload chi tiết cho màn hình kết quả sau khi nộp bài."""
    ordered_questions = _order_questions_and_options(attempt)
    answers_map = {ans.question_id: ans for ans in attempt.answers.all()}
    option_orders = attempt.option_orders or {}

    questions_payload = []
    for idx, q in enumerate(ordered_questions, start=1):
        ans = answers_map.get(q.id)
        questions_payload.append(
            {
                "id": q.id,
                "display_index": idx,
                "order_index": q.order_index,
                "content": q.content,
                "question_type": q.question_type,
                "options": _serialize_options_for_question(q, option_orders),
                "selected_answer": ans.selected_answer if ans else "",
                "selected_payload": ans.selected_payload if ans else {},
                "is_flagged": ans.is_flagged if ans else False,
                "is_correct": ans.is_correct if ans else False,
                "earned_points": ans.earned_points if ans else 0.0,
                "correct_answer": q.correct_answer,
                "explanation": q.explanation,
            }
        )

    return {
        "id": str(attempt.id),
        "exam": {
            "id": str(attempt.exam.id),
            "title": attempt.exam.title,
            "subject": attempt.exam.subject,
            "grade": attempt.exam.grade,
            "duration_minutes": attempt.exam.duration_minutes,
            "attempt_count": attempt.exam.attempt_count,
            "average_score": attempt.exam.average_score,
        },
        "mode": attempt.mode,
        "status": attempt.status,
        "score": attempt.score,
        "correct_count": attempt.correct_count,
        "wrong_count": attempt.wrong_count,
        "unanswered_count": attempt.unanswered_count,
        "total_questions": attempt.total_questions,
        "time_spent_seconds": attempt.time_spent_seconds,
        "is_anomaly_fast": attempt.is_anomaly_fast,
        "started_at": attempt.started_at,
        "expires_at": attempt.expires_at,
        "submitted_at": attempt.submitted_at,
        "questions": questions_payload,
    }
