from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.models import UserRole
from apps.ai.serializers import ExplainQuestionRequestSerializer
from apps.ai.services.explainer import AIExplainError, explain_question_for_user
from apps.ai.services.quota import get_quota_status
from apps.attempts.models import Attempt, AttemptAnswer, AttemptMode, AttemptStatus
from apps.documents.models import DocumentVisibility
from apps.exams.models import Question


def _can_user_explain_question(user, question: Question, attempt_id=None) -> tuple[bool, str]:
    """
    Kiểm tra quyền xem lời giải AI để không lộ đáp án khi chưa làm xong:
    - Nếu truyền attempt_id: phải là chủ lượt làm bài; đề thi thử phải đã nộp/hết giờ;
      chế độ luyện tập phải đã bấm kiểm tra câu đó.
    - Nếu không truyền attempt_id: chỉ cho phép chủ đề, moderator/admin,
      hoặc user đã nộp ít nhất 1 lượt làm bài thuộc phiên bản đề công khai.
    """
    exam = question.exam_version.exam

    if attempt_id is not None:
        attempt = (
            Attempt.objects.filter(id=attempt_id, user=user)
            .only("id", "user_id", "exam_version_id", "mode", "status")
            .first()
        )
        if attempt is None:
            return False, "Không tìm thấy lượt làm bài hợp lệ."
        if attempt.exam_version_id != question.exam_version_id:
            return False, "Câu hỏi không thuộc lượt làm bài này."
        if attempt.status in (AttemptStatus.SUBMITTED, AttemptStatus.EXPIRED):
            return True, ""
        if attempt.mode == AttemptMode.PRACTICE:
            answer = (
                AttemptAnswer.objects.filter(attempt=attempt, question=question)
                .only("is_correct")
                .first()
            )
            if answer is not None and answer.is_correct is not None:
                return True, ""
            return False, "Vui lòng kiểm tra đáp án trước khi xem lời giải AI."
        return False, "Vui lòng nộp bài trước khi xem lời giải AI."

    # Không có attempt_id
    if exam.owner_id == user.id or user.has_min_role(UserRole.MODERATOR):
        return True, ""

    if exam.visibility == DocumentVisibility.PUBLIC:
        has_completed_attempt = Attempt.objects.filter(
            user=user,
            exam_version_id=question.exam_version_id,
            status__in=[AttemptStatus.SUBMITTED, AttemptStatus.EXPIRED],
        ).exists()
        if has_completed_attempt:
            return True, ""

    return False, "Bạn cần nộp bài hoặc kiểm tra câu hỏi trước khi xem lời giải AI."


class ExplainQuestionView(APIView):
    """POST /api/ai/explain-question/ — Giải thích câu hỏi bằng cache 3 tầng & LiteLLM."""

    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "ai_request"

    def post(self, request):
        serializer = ExplainQuestionRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        question_id = serializer.validated_data["question_id"]
        attempt_id = serializer.validated_data.get("attempt_id")

        question = get_object_or_404(
            Question.objects.select_related("exam_version__exam").prefetch_related("options"),
            pk=question_id,
        )

        allowed, reason = _can_user_explain_question(request.user, question, attempt_id=attempt_id)
        if not allowed:
            return Response(
                {"code": "AI_FORBIDDEN", "detail": reason},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            result = explain_question_for_user(request.user, question)
        except AIExplainError as exc:
            return Response(
                {"code": exc.code, "detail": exc.message},
                status=exc.http_status,
            )

        return Response(
            {
                "question_id": result.question_id,
                "explanation": result.explanation,
                "source": result.source,
                "model": result.model,
                "cache_hit": result.cache_hit,
                "quota": result.quota,
            },
            status=status.HTTP_200_OK,
        )


class AIQuotaView(APIView):
    """GET /api/ai/quota/ — Xem hạn mức token AI còn lại trong ngày của người dùng."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(get_quota_status(request.user), status=status.HTTP_200_OK)
