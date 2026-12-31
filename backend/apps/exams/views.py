import logging

from django.contrib.postgres.search import TrigramSimilarity
from django.core.cache import cache
from django.db import transaction
from django.db.models import Case, Exists, F, IntegerField, OuterRef, Q, Value, When
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.documents.models import DocumentVisibility
from apps.exams.models import (
    Exam,
    ExamOption,
    ExamReviewStatus,
    ExamStatus,
    ExamVersion,
    Question,
    QuestionComment,
)
from apps.exams.permissions import CanViewExam, IsExamOwner
from apps.exams.serializers import (
    ExamDetailSerializer,
    ExamEditorSaveSerializer,
    ExamListSerializer,
    ExamUpdateSerializer,
    QuestionCommentCreateSerializer,
    QuestionCommentReplySerializer,
    QuestionCommentSerializer,
    QuestionEditorSerializer,
)
from apps.exams.services.search import (
    ImmutableUnaccent,
    normalize_vietnamese_query,
    search_public_exams,
)

logger = logging.getLogger(__name__)

FEATURED_EXAMS_CACHE_KEY = "exams:featured:v1"
FEATURED_EXAMS_CACHE_TTL = 300  # 5 phút


class ExamLibraryPagination(PageNumberPagination):
    """Phân trang 12 đề/trang cho giao diện lưới 3 cột của thư viện đề."""

    page_size = 12
    page_size_query_param = "page_size"
    max_page_size = 48


def _public_exams_base_queryset():
    """QuerySet gốc chỉ gồm đề công khai, đã xuất bản và có ít nhất 1 câu hỏi."""
    return Exam.objects.filter(
        visibility=DocumentVisibility.PUBLIC,
        status=ExamStatus.PUBLISHED,
        question_count__gt=0,
    ).select_related("owner")


def _parse_bool_param(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in ("1", "true", "yes")


class ExamLibraryListView(generics.ListAPIView):
    """
    GET /api/exams/ — Thư viện đề thi công khai.
    Hỗ trợ lọc (subject, grade, difficulty, year, has_explanation),
    tìm kiếm tiếng Việt (q/search, in_questions) và sắp xếp (sort).
    """

    permission_classes = [AllowAny]
    serializer_class = ExamListSerializer
    pagination_class = ExamLibraryPagination

    def get_queryset(self):
        params = self.request.query_params
        qs = _public_exams_base_queryset()

        owner_raw = params.get("owner")
        if owner_raw is not None and owner_raw != "":
            try:
                owner_id = int(owner_raw)
            except (TypeError, ValueError):
                return qs.none()
            if owner_id <= 0:
                return qs.none()
            qs = qs.filter(owner_id=owner_id)

        subject = params.get("subject", "").strip()
        if subject:
            qs = qs.filter(subject=subject)

        grade = params.get("grade", "").strip()
        if grade:
            qs = qs.filter(grade=grade)

        difficulty = params.get("difficulty", "").strip()
        if difficulty:
            qs = qs.filter(difficulty=difficulty)

        year_raw = params.get("year", "").strip()
        if year_raw.isdigit():
            qs = qs.filter(year=int(year_raw))

        if _parse_bool_param(params.get("has_explanation"), default=False):
            has_exp_subquery = Question.objects.filter(
                exam_version__exam=OuterRef("pk"),
                exam_version__version_number=OuterRef("current_version"),
            ).exclude(explanation="")
            qs = qs.filter(Exists(has_exp_subquery))

        raw_query = (params.get("q") or params.get("search") or "").strip()
        include_questions = _parse_bool_param(params.get("in_questions"), default=True)
        has_search = bool(normalize_vietnamese_query(raw_query))

        if has_search:
            qs = search_public_exams(qs, raw_query, include_questions=include_questions)

        sort = params.get("sort", "").strip()
        if not sort:
            sort = "relevance" if has_search else "newest"

        if sort == "relevance" and has_search:
            return qs.order_by("-search_rank", "-attempt_count", "-created_at")
        if sort == "popular":
            return qs.order_by("-attempt_count", "-created_at")
        if sort == "top_rated":
            return qs.order_by(
                F("average_score").desc(nulls_last=True),
                "-attempt_count",
                "-created_at",
            )
        return qs.order_by("-created_at")


class FeaturedExamListView(APIView):
    """GET /api/exams/featured/ — Danh sách tối đa 6 đề thi nổi bật cho trang chủ."""

    permission_classes = [AllowAny]

    def get(self, request):
        try:
            cached = cache.get(FEATURED_EXAMS_CACHE_KEY)
            if cached is not None:
                return Response(cached)
        except Exception:
            logger.warning("Không thể đọc cache featured exams", exc_info=True)

        exams = list(_public_exams_base_queryset().order_by("-attempt_count", "-created_at")[:6])
        data = ExamListSerializer(exams, many=True, context={"request": request}).data

        try:
            cache.set(FEATURED_EXAMS_CACHE_KEY, data, timeout=FEATURED_EXAMS_CACHE_TTL)
        except Exception:
            logger.warning("Không thể ghi cache featured exams", exc_info=True)

        return Response(data)


class ExamSuggestionView(APIView):
    """GET /api/exams/suggestions/?q=... — Gợi ý nhanh tiêu đề đề thi khi gõ."""

    permission_classes = [AllowAny]

    def get(self, request):
        raw_query = (request.query_params.get("q") or "").strip()
        normalized_q = normalize_vietnamese_query(raw_query)
        if len(normalized_q) < 2:
            return Response([])

        qs = (
            _public_exams_base_queryset()
            .annotate(
                title_unaccent=ImmutableUnaccent("title"),
                title_sim=TrigramSimilarity(ImmutableUnaccent("title"), normalized_q),
            )
            .filter(Q(title_unaccent__icontains=normalized_q) | Q(title_sim__gte=0.18))
            .order_by("-title_sim", "-attempt_count")
            .values("id", "title", "subject", "grade", "question_count")[:8]
        )
        results = [{**row, "id": str(row["id"])} for row in qs]
        return Response(results)


class RelatedExamListView(APIView):
    """GET /api/exams/<uuid:pk>/related/ — Tối đa 4 đề thi liên quan cùng môn/lớp."""

    permission_classes = [CanViewExam]

    def get(self, request, pk):
        exam = get_object_or_404(Exam.objects.select_related("owner"), pk=pk)
        self.check_object_permissions(request, exam)

        related_qs = (
            _public_exams_base_queryset()
            .exclude(pk=exam.pk)
            .filter(subject=exam.subject)
            .annotate(
                same_grade=Case(
                    When(grade=exam.grade, then=Value(1)),
                    default=Value(0),
                    output_field=IntegerField(),
                )
            )
            .order_by("-same_grade", "-attempt_count", "-created_at")[:4]
        )
        data = ExamListSerializer(related_qs, many=True, context={"request": request}).data
        return Response(data)


class MyExamListView(generics.ListAPIView):
    """GET /api/exams/mine/ — Danh sách đề thi do người dùng hiện tại tạo."""

    permission_classes = [IsAuthenticated]
    serializer_class = ExamListSerializer

    def get_queryset(self):
        qs = Exam.objects.filter(owner=self.request.user).select_related("owner")
        visibility = self.request.query_params.get("visibility", "").strip()
        if visibility:
            qs = qs.filter(visibility=visibility)
        review_status = self.request.query_params.get("review_status", "").strip()
        if review_status:
            qs = qs.filter(review_status=review_status)
        return qs


class ExamSubmitReviewView(APIView):
    """POST /api/exams/<uuid:pk>/submit-review/ — Gửi (hoặc hủy) yêu cầu duyệt công khai."""

    permission_classes = [IsAuthenticated, IsExamOwner]

    def post(self, request, pk):
        exam = get_object_or_404(Exam.objects.select_related("owner"), pk=pk)
        self.check_object_permissions(request, exam)

        action = (request.data.get("action") or "submit").strip()
        if action == "cancel":
            if exam.review_status == ExamReviewStatus.PENDING_REVIEW:
                exam.review_status = ExamReviewStatus.NONE
                exam.save(update_fields=["review_status", "updated_at"])
            return Response(ExamDetailSerializer(exam, context={"request": request}).data)

        if exam.question_count <= 0:
            return Response(
                {"detail": "Đề thi chưa có câu hỏi nên chưa thể gửi duyệt công khai."},
                status=400,
            )

        from apps.moderation.services import has_active_publish_restriction

        if has_active_publish_restriction(request.user):
            return Response(
                {"detail": "Tài khoản của bạn đang bị hạn chế đăng đề thi công khai."},
                status=403,
            )

        exam.review_status = ExamReviewStatus.PENDING_REVIEW
        exam.review_note = ""
        exam.save(update_fields=["review_status", "review_note", "updated_at"])

        from apps.notifications.models import NotificationType
        from apps.notifications.services import notify_moderators

        notify_moderators(
            notification_type=NotificationType.EXAM_REVIEW_PENDING,
            title="Có đề thi mới chờ duyệt công khai",
            message=f"Đề thi '{exam.title}' đang chờ quản trị viên kiểm duyệt.",
            target_url="/admin?tab=exams",
            metadata={"exam_id": str(exam.id)},
        )
        return Response(ExamDetailSerializer(exam, context={"request": request}).data)


class ExamDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET    /api/exams/<id>/ — Chi tiết đề thi.
    PATCH  /api/exams/<id>/ — Cập nhật thông tin / chế độ hiển thị (chỉ chủ sở hữu).
    DELETE /api/exams/<id>/ — Xóa mềm đề thi (chỉ chủ sở hữu).
    """

    queryset = Exam.objects.select_related("owner")

    def get_permissions(self):
        if self.request.method in ("PATCH", "PUT", "DELETE"):
            return [IsAuthenticated(), IsExamOwner()]
        return [CanViewExam()]

    def get_serializer_class(self):
        if self.request.method in ("PATCH", "PUT"):
            return ExamUpdateSerializer
        return ExamDetailSerializer

    def _invalidate_featured_cache(self) -> None:
        try:
            cache.delete(FEATURED_EXAMS_CACHE_KEY)
        except Exception:
            logger.warning("Không thể xóa cache featured exams", exc_info=True)

    def perform_update(self, serializer):
        serializer.save()
        self._invalidate_featured_cache()

    def perform_destroy(self, instance):
        instance.delete()
        self._invalidate_featured_cache()


class ExamEditorView(APIView):
    """
    GET /api/exams/<uuid:pk>/editor/ — Lấy dữ liệu đề + câu hỏi để tác giả chỉnh sửa.
    PUT /api/exams/<uuid:pk>/editor/ — Lưu chỉnh sửa thành ExamVersion mới (bảo toàn lịch sử Attempt).
    """

    permission_classes = [IsAuthenticated, IsExamOwner]

    def _build_editor_payload(self, exam: Exam, request) -> dict:
        version = exam.versions.filter(version_number=exam.current_version).first()
        questions_qs = (
            version.questions.prefetch_related("options").order_by("order_index", "id")
            if version
            else Question.objects.none()
        )
        return {
            "exam": ExamDetailSerializer(exam, context={"request": request}).data,
            "version": exam.current_version,
            "questions": QuestionEditorSerializer(questions_qs, many=True).data,
        }

    def get(self, request, pk):
        exam = get_object_or_404(Exam.objects.select_related("owner"), pk=pk)
        self.check_object_permissions(request, exam)
        return Response(self._build_editor_payload(exam, request))

    def put(self, request, pk):
        exam = get_object_or_404(Exam.objects.select_related("owner"), pk=pk)
        self.check_object_permissions(request, exam)

        serializer = ExamEditorSaveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        regrade_requested = bool(data.get("regrade_previous_attempts", False))
        answer_changes: list[dict] = []

        with transaction.atomic():
            exam = Exam.objects.select_for_update().get(pk=exam.pk)
            old_version = exam.versions.filter(version_number=exam.current_version).first()
            previous = (
                list(
                    old_version.questions.prefetch_related("options").order_by("order_index", "id")
                )
                if old_version and regrade_requested
                else []
            )
            # Không suy đoán danh tính câu bằng số thứ tự. Từ chối cả lô nếu có thay đổi cấu trúc.
            eligible = bool(previous) and [q.pk for q in previous] == [
                q.get("id") for q in data["questions"]
            ]

            next_version_number = exam.current_version + 1
            new_version = ExamVersion.objects.create(
                exam=exam,
                version_number=next_version_number,
                change_note=data.get("change_note") or f"Cập nhật phiên bản v{next_version_number}",
            )

            questions_data = data["questions"]
            for order_idx, q_data in enumerate(questions_data, start=1):
                question = Question.objects.create(
                    exam_version=new_version,
                    order_index=order_idx,
                    content=q_data["content"],
                    question_type=q_data["question_type"],
                    correct_answer=q_data["correct_answer"],
                    explanation=q_data.get("explanation", "").strip(),
                    source_page=q_data.get("source_page"),
                )
                if eligible:
                    prev = previous[order_idx - 1]
                    options = [
                        (o["label"].strip().upper(), o["content"].strip())
                        for o in q_data["options"]
                        if o["content"].strip()
                    ]
                    if (
                        prev.content != question.content
                        or prev.question_type != question.question_type
                        or [(o.label, o.content) for o in prev.options.all()] != options
                    ):
                        eligible = False
                    elif prev.correct_answer != question.correct_answer:
                        answer_changes.append(
                            {
                                "question_id": prev.pk,
                                "replacement_id": question.pk,
                                "old_answer": prev.correct_answer,
                                "new_answer": question.correct_answer,
                            }
                        )

                options_to_create = []
                opt_idx = 0
                for opt in q_data["options"]:
                    opt_content = (opt.get("content") or "").strip()
                    if not opt_content:
                        continue
                    opt_idx += 1
                    label = opt["label"].strip().upper()
                    options_to_create.append(
                        ExamOption(
                            question=question,
                            label=label,
                            content=opt_content,
                            is_correct=(label == question.correct_answer),
                            order_index=opt_idx,
                        )
                    )
                ExamOption.objects.bulk_create(options_to_create)

            exam.title = data["title"]
            exam.description = data.get("description", "").strip()
            exam.subject = data["subject"]
            exam.grade = data["grade"]
            exam.year = data.get("year")
            exam.difficulty = data["difficulty"]
            exam.duration_minutes = data["duration_minutes"]
            exam.shuffle_questions = data["shuffle_questions"]
            exam.shuffle_options = data["shuffle_options"]
            exam.show_answer_immediately = data["show_answer_immediately"]
            exam.question_count = len(questions_data)
            exam.current_version = next_version_number
            exam.save()

            regrade_queued = False
            if eligible and answer_changes:
                from apps.attempts.tasks import regrade_exam_attempts_task

                exam_id_str = str(exam.id)
                actor_id = request.user.id
                changes_snapshot = list(answer_changes)
                transaction.on_commit(
                    lambda: regrade_exam_attempts_task.delay(
                        exam_id_str,
                        changes_snapshot,
                        actor_id,
                    )
                )
                regrade_queued = True

        try:
            cache.delete(FEATURED_EXAMS_CACHE_KEY)
        except Exception:
            logger.warning("Không thể xóa cache featured exams", exc_info=True)

        payload = self._build_editor_payload(exam, request)
        payload["regrade_queued"] = regrade_queued
        payload["answer_changes_count"] = len(answer_changes) if eligible else 0
        payload["regrade_blocked"] = regrade_requested and not eligible
        return Response(payload, status=status.HTTP_200_OK)


class ExamEditorAnswerFileView(APIView):
    """
    POST /api/exams/<uuid:pk>/editor/answer-file/ — Đọc và đối chiếu file đáp án (PDF/DOCX)
    với các câu hỏi hiện tại của đề thi (không tự tạo ExamVersion mới cho tới khi user bấm lưu).
    """

    permission_classes = [IsAuthenticated, IsExamOwner]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, pk):
        exam = get_object_or_404(Exam.objects.select_related("owner"), pk=pk)
        self.check_object_permissions(request, exam)

        answer_file = request.FILES.get("answer_file")
        if not answer_file:
            return Response(
                {"detail": "Vui lòng chọn tệp đáp án (PDF hoặc DOCX)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        lower_name = (answer_file.name or "").lower()
        if not (lower_name.endswith(".pdf") or lower_name.endswith(".docx")):
            return Response(
                {"detail": "Chỉ hỗ trợ tệp đáp án định dạng PDF hoặc DOCX."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        from apps.imports.tasks import _extract_external_answers

        answer_bytes = answer_file.read()
        try:
            answers_map = _extract_external_answers(answer_bytes, answer_file.name)
            conflicts = sorted(n for n, value in answers_map.items() if not value)
            if conflicts:
                numbers = ", ".join(map(str, conflicts))
                return Response(
                    {"detail": f"Tệp có đáp án mâu thuẫn ở câu {numbers}. Vui lòng kiểm tra lại."},
                    status=400,
                )
        except Exception as exc:
            logger.warning("Không thể trích xuất file đáp án %s: %s", answer_file.name, exc)
            return Response(
                {
                    "detail": "Không thể đọc nội dung từ tệp đáp án. Vui lòng kiểm tra lại định dạng."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        version = exam.versions.filter(version_number=exam.current_version).first()
        questions = list(version.questions.order_by("order_index", "id")) if version else []

        matched_answers: dict[str, str] = {}
        fill_missing_count = 0
        overwrite_count = 0
        for idx, q in enumerate(questions, start=1):
            new_ans = answers_map.get(idx)
            if not new_ans:
                continue
            matched_answers[str(idx)] = new_ans.upper()
            current_ans = (q.correct_answer or "").strip().upper()
            if not current_ans:
                fill_missing_count += 1
            elif current_ans != new_ans.upper():
                overwrite_count += 1

        return Response(
            {
                "extracted_total": len(answers_map),
                "matched_count": len(matched_answers),
                "fill_missing_count": fill_missing_count,
                "overwrite_count": overwrite_count,
                "answers": {str(k): v.upper() for k, v in answers_map.items()},
                "matched_answers": matched_answers,
            }
        )


class ExamQuestionCommentsView(APIView):
    """
    GET  /api/exams/<uuid:pk>/comments/?question_order=N — Lấy bình luận giải thích theo câu hỏi.
    POST /api/exams/<uuid:pk>/comments/ — Gửi bình luận hoặc phản hồi (badge tác giả + thông báo).
    """

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsAuthenticated()]
        return [CanViewExam()]

    def get(self, request, pk):
        exam = get_object_or_404(Exam.objects.select_related("owner"), pk=pk)
        self.check_object_permissions(request, exam)

        qs = (
            QuestionComment.objects.filter(exam=exam, parent__isnull=True)
            .select_related("author")
            .prefetch_related("replies__author")
            .order_by("created_at")
        )
        question_order_raw = request.query_params.get("question_order", "").strip()
        if question_order_raw.isdigit():
            qs = qs.filter(question_order=int(question_order_raw))

        return Response(QuestionCommentSerializer(qs, many=True).data)

    def post(self, request, pk):
        exam = get_object_or_404(Exam.objects.select_related("owner"), pk=pk)
        # Kiểm tra quyền xem đề trước khi cho bình luận
        can_view = CanViewExam().has_object_permission(request, self, exam)
        if not can_view:
            return Response(
                {"detail": "Bạn không có quyền bình luận trên đề thi này."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = QuestionCommentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        parent = None
        parent_id = data.get("parent_id")
        if parent_id:
            parent = get_object_or_404(
                QuestionComment, pk=parent_id, exam=exam, parent__isnull=True
            )

        question = None
        if data.get("question_id"):
            question = Question.objects.filter(
                pk=data["question_id"], exam_version__exam=exam
            ).first()

        is_author = exam.owner_id == request.user.id
        comment = QuestionComment.objects.create(
            exam=exam,
            question_order=parent.question_order if parent else data["question_order"],
            question=question or (parent.question if parent else None),
            author=request.user,
            parent=parent,
            content=data["content"],
            is_author_reply=is_author,
        )

        from apps.notifications.models import NotificationType
        from apps.notifications.services import create_notification

        if parent is not None:
            if parent.author_id != request.user.id:
                create_notification(
                    recipient=parent.author,
                    notification_type=NotificationType.COMMENT_REPLY,
                    title=(
                        f"Tác giả đã trả lời câu {comment.question_order}"
                        if is_author
                        else f"Có phản hồi mới tại câu {comment.question_order}"
                    ),
                    message=comment.content[:180],
                    target_url=f"/exams/{exam.id}",
                    metadata={
                        "exam_id": str(exam.id),
                        "question_order": comment.question_order,
                        "comment_id": comment.id,
                    },
                )
        elif exam.owner_id != request.user.id:
            create_notification(
                recipient=exam.owner,
                notification_type=NotificationType.QUESTION_COMMENT,
                title=f"Có bình luận mới ở câu {comment.question_order} — {exam.title}",
                message=comment.content[:180],
                target_url=f"/exams/{exam.id}/edit",
                metadata={
                    "exam_id": str(exam.id),
                    "question_order": comment.question_order,
                    "comment_id": comment.id,
                },
            )

        if parent is not None:
            return Response(
                QuestionCommentReplySerializer(comment).data,
                status=status.HTTP_201_CREATED,
            )
        return Response(
            QuestionCommentSerializer(comment).data,
            status=status.HTTP_201_CREATED,
        )


class ExamQuestionCommentAuthorLikeView(APIView):
    """
    POST /api/exams/<uuid:pk>/comments/<int:comment_id>/author-like/ —
    Tác giả đề thi thích / bỏ thích bình luận của người dùng và gửi thông báo cho họ.
    """

    permission_classes = [IsAuthenticated, IsExamOwner]

    def post(self, request, pk, comment_id):
        exam = get_object_or_404(Exam.objects.select_related("owner"), pk=pk)
        self.check_object_permissions(request, exam)

        comment = get_object_or_404(
            QuestionComment.objects.select_related("author"),
            pk=comment_id,
            exam=exam,
        )

        comment.author_liked = not comment.author_liked
        comment.author_liked_at = timezone.now() if comment.author_liked else None
        comment.save(update_fields=["author_liked", "author_liked_at", "updated_at"])

        if comment.author_liked and comment.author_id != request.user.id:
            from apps.notifications.models import NotificationType
            from apps.notifications.services import create_notification

            create_notification(
                recipient=comment.author,
                notification_type=NotificationType.COMMENT_LIKE,
                title=f"Tác giả đã thích bình luận của bạn tại câu {comment.question_order}",
                message=comment.content[:180],
                target_url=f"/exams/{exam.id}",
                metadata={
                    "exam_id": str(exam.id),
                    "question_order": comment.question_order,
                    "comment_id": comment.id,
                },
            )

        return Response(
            {
                "id": comment.id,
                "author_liked": comment.author_liked,
                "author_liked_at": comment.author_liked_at,
            }
        )
