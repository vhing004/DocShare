import logging
from collections import Counter
from pathlib import Path

from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.permissions import IsEmailVerified
from apps.documents.models import Grade, Subject
from apps.documents.services import StorageService
from apps.exams.serializers import ExamDetailSerializer
from apps.imports.models import (
    AnswerSource,
    ConfidenceLevel,
    FileClassification,
    ImportSession,
    ImportStatus,
    ParsedQuestion,
    QuestionOption,
)
from apps.imports.permissions import IsImportOwner
from apps.imports.serializers import (
    ImportSessionCreateSerializer,
    ImportSessionDetailSerializer,
    ImportSessionListSerializer,
    ParsedQuestionSerializer,
    ParsedQuestionWriteSerializer,
    PublishExamSerializer,
    QuestionReorderSerializer,
)
from apps.imports.services.publish import (
    PublishExamConfig,
    PublishValidationError,
    publish_import_session,
)
from apps.imports.services.review import (
    recalculate_question_confidence,
    render_docx_preview_html,
    resequence_session_questions,
    sync_session_counts,
)
from apps.imports.tasks import process_import_session_task

logger = logging.getLogger(__name__)


def _enqueue_import_task(session_id: str) -> None:
    """Đẩy task phân tích đề sang Celery sau khi transaction DB commit."""

    def _dispatch() -> None:
        try:
            process_import_session_task.delay(session_id)
        except Exception:
            logger.warning(
                "Không thể đẩy task process_import_session_task cho session_id=%s",
                session_id,
                exc_info=True,
            )

    transaction.on_commit(_dispatch)


class ImportSessionListCreateView(generics.ListCreateAPIView):
    """
    GET  /api/imports/ — Danh sách phiên nhập đề của user hiện tại.
    POST /api/imports/ — Upload file đề (và file đáp án tùy chọn) để tạo phiên nhập đề mới.
    """

    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [ScopedRateThrottle]

    def get_throttles(self):
        if self.request.method == "POST":
            self.throttle_scope = "upload"
            return super().get_throttles()
        return []

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsAuthenticated(), IsEmailVerified()]
        return [IsAuthenticated()]

    def get_serializer_class(self):
        if self.request.method == "POST":
            return ImportSessionCreateSerializer
        return ImportSessionListSerializer

    def get_queryset(self):
        return ImportSession.objects.filter(user=self.request.user)

    def create(self, request, *args, **kwargs):
        max_concurrent = int(
            getattr(settings, "LIMITS", {}).get("MAX_CONCURRENT_IMPORTS_PER_USER", 3)
        )
        active_count = ImportSession.objects.filter(
            user=request.user,
            status__in=[ImportStatus.PENDING, ImportStatus.PROCESSING],
        ).count()
        if active_count >= max_concurrent:
            return Response(
                {
                    "detail": (
                        f"Bạn đang có {active_count} phiên nhập đề đang xử lý "
                        f"(tối đa {max_concurrent}). Vui lòng chờ hoàn tất."
                    )
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        serializer = ImportSessionCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        validated = serializer.validated_data

        source_file = validated["file"]
        answer_file = validated.get("answer_file")
        title = (validated.get("title") or "").strip() or Path(source_file.name).stem[:255]

        # Upload file đề lên MinIO private-uploads/imports/{user_id}/{uuid}.{ext}
        source_meta = StorageService.upload_file(
            file_obj=source_file,
            user_id=f"imports/{request.user.id}",
            original_filename=source_file.name,
        )

        answer_meta: dict | None = None
        if answer_file is not None:
            try:
                answer_meta = StorageService.upload_file(
                    file_obj=answer_file,
                    user_id=f"imports/{request.user.id}",
                    original_filename=answer_file.name,
                )
            except Exception:
                # Dọn file đề đã upload nếu file đáp án lỗi
                StorageService.delete_file(source_meta["file_path"])
                raise

        with transaction.atomic():
            session = ImportSession.objects.create(
                user=request.user,
                title=title,
                subject=validated.get("subject", Subject.OTHER),
                grade=validated.get("grade", Grade.OTHER),
                year=validated.get("year"),
                source_file_path=source_meta["file_path"],
                source_filename=source_meta["original_filename"],
                source_mime_type=source_meta["mime_type"],
                source_file_size=source_meta["file_size"],
                answer_file_path=answer_meta["file_path"] if answer_meta else "",
                answer_filename=answer_meta["original_filename"] if answer_meta else "",
            )
            _enqueue_import_task(str(session.id))

        output = ImportSessionDetailSerializer(session, context={"request": request})
        return Response(output.data, status=status.HTTP_201_CREATED)


class ImportSessionDetailView(generics.RetrieveDestroyAPIView):
    """
    GET    /api/imports/<id>/ — Chi tiết phiên nhập đề, tiến độ, logs và presigned URL.
    DELETE /api/imports/<id>/ — Xóa phiên nhập đề và dọn file MinIO liên quan.
    """

    permission_classes = [IsAuthenticated, IsImportOwner]
    serializer_class = ImportSessionDetailSerializer
    queryset = ImportSession.objects.prefetch_related("logs")

    def perform_destroy(self, instance: ImportSession) -> None:
        if instance.source_file_path:
            StorageService.delete_file(instance.source_file_path)
        if instance.answer_file_path:
            StorageService.delete_file(instance.answer_file_path)
        instance.delete()


class ImportSessionQuestionsView(generics.ListCreateAPIView):
    """
    GET  /api/imports/<id>/questions/ — Danh sách câu hỏi đã phân tích của phiên nhập đề.
    POST /api/imports/<id>/questions/ — Thêm câu hỏi mới trong lúc xem lại & chỉnh sửa.
    """

    permission_classes = [IsAuthenticated, IsImportOwner]
    serializer_class = ParsedQuestionSerializer
    parser_classes = [JSONParser]

    def _get_session(self) -> ImportSession:
        session = get_object_or_404(ImportSession, pk=self.kwargs["pk"])
        self.check_object_permissions(self.request, session)
        return session

    def get_queryset(self):
        session = self._get_session()
        queryset = ParsedQuestion.objects.filter(session=session).prefetch_related("options")
        level = self.request.query_params.get("confidence_level")
        if level in {ConfidenceLevel.HIGH, ConfidenceLevel.MEDIUM, ConfidenceLevel.LOW}:
            queryset = queryset.filter(confidence_level=level)
        return queryset

    def create(self, request, *args, **kwargs):
        session = self._get_session()
        if session.status != ImportStatus.COMPLETED:
            return Response(
                {"detail": "Chỉ có thể chỉnh sửa khi phiên nhập đề đã phân tích xong."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ParsedQuestionWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        options_data = data.get("options")
        if options_data is None:
            options_data = [
                {"label": "A", "content": ""},
                {"label": "B", "content": ""},
                {"label": "C", "content": ""},
                {"label": "D", "content": ""},
            ]

        correct_answer = data.get("correct_answer", "")
        with transaction.atomic():
            after_id = data.get("after_question_id")
            if after_id:
                anchor = get_object_or_404(ParsedQuestion, pk=after_id, session=session)
                insert_order = anchor.order_index + 1
                ParsedQuestion.objects.filter(
                    session=session, order_index__gte=insert_order
                ).update(order_index=models_f_add("order_index", 1))
            else:
                last_q = session.questions.order_by("-order_index").first()
                insert_order = (last_q.order_index + 1) if last_q else 1

            question = ParsedQuestion.objects.create(
                session=session,
                order_index=insert_order,
                question_number=insert_order,
                content=data.get("content", ""),
                explanation=data.get("explanation", ""),
                correct_answer=correct_answer,
                answer_source=AnswerSource.INLINE_FORMAT if correct_answer else AnswerSource.NONE,
                source_page=data.get("source_page"),
                is_skipped=data.get("is_skipped", False),
            )
            QuestionOption.objects.bulk_create(
                [
                    QuestionOption(
                        question=question,
                        label=opt["label"],
                        content=opt.get("content", ""),
                        is_correct=(opt["label"] == correct_answer),
                        order_index=idx,
                    )
                    for idx, opt in enumerate(options_data, start=1)
                ]
            )
            resequence_session_questions(session)
            recalculate_question_confidence(question)
            sync_session_counts(session)

        question.refresh_from_db()
        return Response(ParsedQuestionSerializer(question).data, status=status.HTTP_201_CREATED)


def models_f_add(field_name: str, delta: int):
    from django.db.models import F

    return F(field_name) + delta


class ImportSessionPreviewHtmlView(APIView):
    """GET /api/imports/<id>/preview-html/ — Trả về HTML xem trước cho file DOCX gốc."""

    permission_classes = [IsAuthenticated, IsImportOwner]

    def get(self, request, pk):
        session = get_object_or_404(ImportSession, pk=pk)
        self.check_object_permissions(request, session)

        if session.file_classification != FileClassification.DOCX:
            return Response(
                {"detail": "Chỉ hỗ trợ xem trước HTML cho tệp DOCX."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        file_bytes = StorageService.download_file_bytes(session.source_file_path)
        preview_html = render_docx_preview_html(file_bytes)
        return Response({"html": preview_html})


class ParsedQuestionDetailView(APIView):
    """
    PATCH  /api/imports/<id>/questions/<qid>/ — Cập nhật nội dung, phương án, đáp án, trạng thái bỏ qua.
    DELETE /api/imports/<id>/questions/<qid>/ — Xóa câu hỏi khỏi phiên nhập đề.
    """

    permission_classes = [IsAuthenticated, IsImportOwner]
    parser_classes = [JSONParser]

    def _get_session_and_question(self, request, pk, qid) -> tuple[ImportSession, ParsedQuestion]:
        session = get_object_or_404(ImportSession, pk=pk)
        self.check_object_permissions(request, session)
        if session.status != ImportStatus.COMPLETED:
            raise ValueError("Chỉ có thể chỉnh sửa khi phiên nhập đề đã phân tích xong.")
        question = get_object_or_404(ParsedQuestion, pk=qid, session=session)
        return session, question

    def patch(self, request, pk, qid):
        try:
            session, question = self._get_session_and_question(request, pk, qid)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        serializer = ParsedQuestionWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        with transaction.atomic():
            if "content" in data:
                question.content = data["content"]
            if "explanation" in data:
                question.explanation = data["explanation"]
            if "is_skipped" in data:
                question.is_skipped = data["is_skipped"]
            if "source_page" in data:
                question.source_page = data["source_page"]

            if "correct_answer" in data:
                question.correct_answer = data["correct_answer"]
                if data["correct_answer"] and question.answer_source == AnswerSource.NONE:
                    question.answer_source = AnswerSource.INLINE_FORMAT
                elif not data["correct_answer"]:
                    question.answer_source = AnswerSource.NONE

            question.save()

            if "options" in data:
                question.options.all().delete()
                QuestionOption.objects.bulk_create(
                    [
                        QuestionOption(
                            question=question,
                            label=opt["label"],
                            content=opt.get("content", ""),
                            is_correct=(opt["label"] == question.correct_answer),
                            order_index=idx,
                        )
                        for idx, opt in enumerate(data["options"], start=1)
                    ]
                )
            elif "correct_answer" in data:
                for opt in question.options.all():
                    should_correct = opt.label.upper() == question.correct_answer
                    if opt.is_correct != should_correct:
                        opt.is_correct = should_correct
                        opt.save(update_fields=["is_correct", "updated_at"])

            recalculate_question_confidence(question)
            sync_session_counts(session)

        question.refresh_from_db()
        return Response(ParsedQuestionSerializer(question).data)

    def delete(self, request, pk, qid):
        try:
            session, question = self._get_session_and_question(request, pk, qid)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            question.delete()
            resequence_session_questions(session)
            sync_session_counts(session)

        return Response(status=status.HTTP_204_NO_CONTENT)


class ParsedQuestionMergeNextView(APIView):
    """POST /api/imports/<id>/questions/<qid>/merge-next/ — Gộp câu hiện tại với câu kế tiếp."""

    permission_classes = [IsAuthenticated, IsImportOwner]

    def post(self, request, pk, qid):
        session = get_object_or_404(ImportSession, pk=pk)
        self.check_object_permissions(request, session)
        if session.status != ImportStatus.COMPLETED:
            return Response(
                {"detail": "Chỉ có thể chỉnh sửa khi phiên nhập đề đã phân tích xong."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        current_q = get_object_or_404(ParsedQuestion, pk=qid, session=session)
        next_q = (
            session.questions.filter(order_index__gt=current_q.order_index)
            .order_by("order_index", "id")
            .first()
        )
        if next_q is None:
            return Response(
                {"detail": "Không có câu hỏi kế tiếp để gộp."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            merged_content = "\n".join(
                part for part in [current_q.content.strip(), next_q.content.strip()] if part
            )
            current_q.content = merged_content

            if next_q.explanation.strip():
                current_q.explanation = "\n".join(
                    part
                    for part in [current_q.explanation.strip(), next_q.explanation.strip()]
                    if part
                )

            current_options = list(current_q.options.order_by("order_index"))
            next_options = list(next_q.options.order_by("order_index"))
            if next_options:
                if not current_q.correct_answer and next_q.correct_answer:
                    current_q.correct_answer = next_q.correct_answer
                    current_q.answer_source = next_q.answer_source

                if len(current_options) < 2 or (
                    len(current_options) < len(next_options)
                    and {o.label.upper() for o in current_options}.issubset(
                        {o.label.upper() for o in next_options}
                    )
                ):
                    current_q.options.all().delete()
                    QuestionOption.objects.bulk_create(
                        [
                            QuestionOption(
                                question=current_q,
                                label=opt.label,
                                content=opt.content,
                                is_correct=(opt.label.upper() == current_q.correct_answer),
                                order_index=idx,
                            )
                            for idx, opt in enumerate(next_options, start=1)
                        ]
                    )
                else:
                    existing_labels = {o.label.upper() for o in current_options}
                    next_order = len(current_options) + 1
                    extra_options = []
                    for opt in next_options:
                        if opt.label.upper() not in existing_labels:
                            extra_options.append(
                                QuestionOption(
                                    question=current_q,
                                    label=opt.label,
                                    content=opt.content,
                                    is_correct=(opt.label.upper() == current_q.correct_answer),
                                    order_index=next_order,
                                )
                            )
                            next_order += 1
                    if extra_options:
                        QuestionOption.objects.bulk_create(extra_options)

            current_q.save()
            next_q.delete()
            resequence_session_questions(session)
            recalculate_question_confidence(current_q)
            sync_session_counts(session)

        current_q.refresh_from_db()
        return Response(ParsedQuestionSerializer(current_q).data)


class ParsedQuestionReorderView(APIView):
    """POST /api/imports/<id>/questions/reorder/ — Sắp xếp lại thứ tự câu hỏi."""

    permission_classes = [IsAuthenticated, IsImportOwner]
    parser_classes = [JSONParser]

    def post(self, request, pk):
        session = get_object_or_404(ImportSession, pk=pk)
        self.check_object_permissions(request, session)
        if session.status != ImportStatus.COMPLETED:
            return Response(
                {"detail": "Chỉ có thể chỉnh sửa khi phiên nhập đề đã phân tích xong."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = QuestionReorderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ordered_ids = serializer.validated_data["question_ids"]

        existing_qs = list(session.questions.all())
        existing_ids = {q.id for q in existing_qs}
        if len(ordered_ids) != len(existing_ids) or set(ordered_ids) != existing_ids:
            return Response(
                {"detail": "Danh sách question_ids không khớp với các câu hỏi hiện có của phiên."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        q_map = {q.id: q for q in existing_qs}
        to_update = []
        for idx, qid in enumerate(ordered_ids, start=1):
            q = q_map[qid]
            if q.order_index != idx:
                q.order_index = idx
                to_update.append(q)

        if to_update:
            ParsedQuestion.objects.bulk_update(to_update, ["order_index"])

        updated_qs = session.questions.prefetch_related("options").order_by("order_index")
        return Response(ParsedQuestionSerializer(updated_qs, many=True).data)


class ImportSessionPublishView(APIView):
    """POST /api/imports/<id>/publish/ — Xuất bản phiên nhập đề thành Exam chính thức."""

    permission_classes = [IsAuthenticated, IsEmailVerified, IsImportOwner]
    parser_classes = [JSONParser]

    def post(self, request, pk):
        session = get_object_or_404(ImportSession, pk=pk)
        self.check_object_permissions(request, session)

        serializer = PublishExamSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if data.get("visibility", "private") != "private" or data.get("request_public_review"):
            from rest_framework.exceptions import PermissionDenied

            from apps.moderation.services import has_active_publish_restriction

            if has_active_publish_restriction(request.user):
                raise PermissionDenied(
                    "Tài khoản của bạn đang bị hạn chế xuất bản đề thi công khai."
                )

        config = PublishExamConfig(
            title=data["title"],
            description=data.get("description", ""),
            subject=data["subject"],
            grade=data["grade"],
            year=data.get("year"),
            difficulty=data["difficulty"],
            duration_minutes=data["duration_minutes"],
            visibility=data["visibility"],
            shuffle_questions=data["shuffle_questions"],
            shuffle_options=data["shuffle_options"],
            show_answer_immediately=data["show_answer_immediately"],
            request_public_review=data.get("request_public_review", False),
        )

        try:
            exam = publish_import_session(session=session, user=request.user, config=config)
        except PublishValidationError as exc:
            return Response(
                {"detail": exc.message, "errors": exc.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        output = ExamDetailSerializer(exam, context={"request": request})
        return Response(output.data, status=status.HTTP_201_CREATED)


class ImportSessionAnswerFileView(APIView):
    """
    POST /api/imports/<uuid:pk>/answer-file/ — Tải thêm file đáp án (PDF/DOCX) ở màn hình review.
    Hỗ trợ dry_run=true để xem trước số câu khớp trước khi áp dụng (fill_missing hoặc overwrite).
    """

    permission_classes = [IsAuthenticated, IsImportOwner]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, pk):
        session = get_object_or_404(ImportSession, pk=pk)
        self.check_object_permissions(request, session)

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

        mode = (request.data.get("mode") or "fill_missing").strip().lower()
        if mode not in ("fill_missing", "overwrite"):
            mode = "fill_missing"
        dry_run = str(request.data.get("dry_run", "false")).strip().lower() in ("1", "true", "yes")

        from apps.imports.tasks import _extract_external_answers

        answer_bytes = answer_file.read()
        answer_file.seek(0)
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

        questions = list(
            session.questions.filter(is_skipped=False)
            .prefetch_related("options")
            .order_by("order_index", "id")
        )

        numbers = Counter(q.question_number or idx for idx, q in enumerate(questions, 1))
        duplicates = sorted(n for n in answers_map if numbers[n] > 1)
        if duplicates:
            labels = ", ".join(map(str, duplicates))
            return Response(
                {"detail": f"Đề có số câu trùng ({labels}). Hãy chọn đáp án cho từng câu."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        matched = []
        fill_missing_count = 0
        overwrite_count = 0

        for idx, q in enumerate(questions, start=1):
            q_num = q.question_number or idx
            new_ans = answers_map.get(q_num)
            if not new_ans:
                continue
            current_ans = (q.correct_answer or "").strip().upper()
            will_update = (not current_ans) or (mode == "overwrite" and current_ans != new_ans)
            if (
                will_update
                and sum(
                    1
                    for opt in q.options.all()
                    if opt.label.upper() == new_ans and opt.content.strip()
                )
                != 1
            ):
                return Response(
                    {"detail": f"Câu {q_num} không có duy nhất một phương án {new_ans} hợp lệ."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if not current_ans:
                fill_missing_count += 1
            elif current_ans != new_ans:
                overwrite_count += 1
            matched.append((q, q_num, current_ans, new_ans, will_update))

        preview = [
            {
                "question_id": q.id,
                "question_number": q_num,
                "current_answer": current_ans,
                "new_answer": new_ans,
                "will_update": will_update,
            }
            for (q, q_num, current_ans, new_ans, will_update) in matched[:20]
        ]

        if dry_run:
            return Response(
                {
                    "dry_run": True,
                    "extracted_total": len(answers_map),
                    "matched_count": len(matched),
                    "fill_missing_count": fill_missing_count,
                    "overwrite_count": overwrite_count,
                    "preview": preview,
                }
            )

        answer_meta = StorageService.upload_file(
            file_obj=answer_file,
            user_id=f"imports/{request.user.id}",
            original_filename=answer_file.name,
        )
        old_answer_path = session.answer_file_path

        updated_count = 0
        with transaction.atomic():
            for q, _q_num, _current_ans, new_ans, will_update in matched:
                if not will_update:
                    continue
                q.correct_answer = new_ans
                q.answer_source = AnswerSource.ANSWER_FILE
                q.save(update_fields=["correct_answer", "answer_source", "updated_at"])
                for opt in q.options.all():
                    should_correct = opt.label.upper() == new_ans
                    if opt.is_correct != should_correct:
                        opt.is_correct = should_correct
                        opt.save(update_fields=["is_correct", "updated_at"])
                recalculate_question_confidence(q)
                updated_count += 1

            session.answer_file_path = answer_meta["file_path"]
            session.answer_filename = answer_meta["original_filename"]
            session.save(update_fields=["answer_file_path", "answer_filename", "updated_at"])
            sync_session_counts(session)

        if old_answer_path and old_answer_path != session.answer_file_path:
            try:
                StorageService.delete_file(old_answer_path)
            except Exception:
                logger.warning("Không thể xóa file đáp án cũ %s", old_answer_path)

        return Response(
            {
                "dry_run": False,
                "extracted_total": len(answers_map),
                "matched_count": len(matched),
                "updated_count": updated_count,
                "answer_filename": session.answer_filename,
            }
        )
