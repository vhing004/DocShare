from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.attempts.models import Attempt, AttemptStatus
from apps.attempts.permissions import IsAttemptOwner
from apps.attempts.serializers import (
    AttemptBatchSyncSerializer,
    AttemptListSerializer,
    CheckQuestionSerializer,
    StartAttemptSerializer,
    build_attempt_detail_payload,
    build_attempt_result_payload,
)
from apps.attempts.services.attempt_service import (
    AttemptValidationError,
    check_single_question,
    expire_if_needed,
    start_attempt,
    submit_attempt,
    sync_attempt_answers,
)
from apps.exams.models import Exam
from apps.exams.permissions import CanViewExam


class StartAttemptView(APIView):
    """POST /api/attempts/ — Bắt đầu hoặc tiếp tục một lượt làm bài."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = StartAttemptSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        exam = get_object_or_404(
            Exam.objects.select_related("owner"),
            pk=serializer.validated_data["exam_id"],
        )
        # Kiểm tra quyền xem đề thi (public, link_only, hoặc owner/moderator)
        perm = CanViewExam()
        if not perm.has_object_permission(request, self, exam):
            return Response(
                {"detail": "Bạn không có quyền làm đề thi này."},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            attempt, created = start_attempt(
                user=request.user,
                exam=exam,
                mode=serializer.validated_data["mode"],
                resume=serializer.validated_data["resume"],
            )
        except AttemptValidationError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)

        attempt = (
            Attempt.objects.select_related("exam", "exam_version")
            .prefetch_related("answers")
            .get(pk=attempt.pk)
        )
        payload = build_attempt_detail_payload(attempt)
        payload["resumed"] = not created
        return Response(
            payload,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class MyAttemptListView(generics.ListAPIView):
    """GET /api/attempts/mine/ — Danh sách lịch sử làm bài của người dùng hiện tại."""

    permission_classes = [IsAuthenticated]
    serializer_class = AttemptListSerializer

    def get_queryset(self):
        qs = Attempt.objects.filter(user=self.request.user).select_related("exam")
        exam_id = self.request.query_params.get("exam")
        mode = self.request.query_params.get("mode")
        attempt_status = self.request.query_params.get("status")

        if exam_id:
            qs = qs.filter(exam_id=exam_id)
        if mode:
            qs = qs.filter(mode=mode)
        if attempt_status:
            qs = qs.filter(status=attempt_status)
        return qs


class AttemptDetailView(APIView):
    """GET /api/attempts/<id>/ — Lấy thông tin chi tiết lượt làm bài."""

    permission_classes = [IsAuthenticated, IsAttemptOwner]

    def get(self, request, pk):
        attempt = get_object_or_404(
            Attempt.objects.select_related("exam", "exam_version"),
            pk=pk,
        )
        self.check_object_permissions(request, attempt)
        attempt = expire_if_needed(attempt)
        attempt = (
            Attempt.objects.select_related("exam", "exam_version")
            .prefetch_related("answers")
            .get(pk=attempt.pk)
        )
        return Response(build_attempt_detail_payload(attempt), status=status.HTTP_200_OK)


class AttemptAnswersSyncView(APIView):
    """PATCH /api/attempts/<id>/answers/ — Đồng bộ hàng loạt câu trả lời (auto-save/offline)."""

    permission_classes = [IsAuthenticated, IsAttemptOwner]

    def patch(self, request, pk):
        attempt = get_object_or_404(
            Attempt.objects.select_related("exam", "exam_version"),
            pk=pk,
        )
        self.check_object_permissions(request, attempt)

        serializer = AttemptBatchSyncSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            attempt = sync_attempt_answers(attempt, serializer.validated_data["answers"])
        except AttemptValidationError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)

        return Response(
            {
                "id": str(attempt.id),
                "status": attempt.status,
                "last_synced_at": attempt.last_synced_at,
                "synced_count": len(serializer.validated_data["answers"]),
            },
            status=status.HTTP_200_OK,
        )


class AttemptCheckQuestionView(APIView):
    """POST /api/attempts/<id>/check-question/ — Kiểm tra đáp án 1 câu ở chế độ Luyện tập."""

    permission_classes = [IsAuthenticated, IsAttemptOwner]

    def post(self, request, pk):
        attempt = get_object_or_404(
            Attempt.objects.select_related("exam", "exam_version"),
            pk=pk,
        )
        self.check_object_permissions(request, attempt)

        serializer = CheckQuestionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            result = check_single_question(
                attempt=attempt,
                question_id=serializer.validated_data["question_id"],
                selected_answer=serializer.validated_data["selected_answer"],
                selected_payload=serializer.validated_data.get("selected_payload"),
            )
        except AttemptValidationError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)

        return Response(result, status=status.HTTP_200_OK)


class AttemptSubmitView(APIView):
    """POST /api/attempts/<id>/submit/ — Nộp bài và chấm điểm toàn bộ."""

    permission_classes = [IsAuthenticated, IsAttemptOwner]

    def post(self, request, pk):
        attempt = get_object_or_404(
            Attempt.objects.select_related("exam", "exam_version"),
            pk=pk,
        )
        self.check_object_permissions(request, attempt)

        attempt = submit_attempt(attempt)
        return Response(AttemptListSerializer(attempt).data, status=status.HTTP_200_OK)


class AttemptResultView(APIView):
    """GET /api/attempts/<id>/result/ — Xem kết quả chi tiết sau khi nộp bài."""

    permission_classes = [IsAuthenticated, IsAttemptOwner]

    def get(self, request, pk):
        attempt = get_object_or_404(
            Attempt.objects.select_related("exam", "exam_version"),
            pk=pk,
        )
        self.check_object_permissions(request, attempt)
        attempt = expire_if_needed(attempt)

        if attempt.status == AttemptStatus.IN_PROGRESS:
            return Response(
                {"detail": "Lượt làm bài chưa được nộp nên chưa có kết quả."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        attempt = (
            Attempt.objects.select_related("exam", "exam_version")
            .prefetch_related("answers")
            .get(pk=attempt.pk)
        )
        return Response(build_attempt_result_payload(attempt), status=status.HTTP_200_OK)
