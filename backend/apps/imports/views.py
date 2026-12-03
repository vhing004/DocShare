import logging
from pathlib import Path

from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from apps.accounts.permissions import IsEmailVerified
from apps.documents.models import Grade, Subject
from apps.documents.services import StorageService
from apps.imports.models import ConfidenceLevel, ImportSession, ImportStatus, ParsedQuestion
from apps.imports.permissions import IsImportOwner
from apps.imports.serializers import (
    ImportSessionCreateSerializer,
    ImportSessionDetailSerializer,
    ImportSessionListSerializer,
    ParsedQuestionSerializer,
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


class ImportSessionQuestionsView(generics.ListAPIView):
    """
    GET /api/imports/<id>/questions/ — Danh sách câu hỏi đã phân tích của phiên nhập đề.
    Hỗ trợ lọc ?confidence_level=high|medium|low.
    """

    permission_classes = [IsAuthenticated, IsImportOwner]
    serializer_class = ParsedQuestionSerializer

    def get_queryset(self):
        session = get_object_or_404(ImportSession, pk=self.kwargs["pk"])
        self.check_object_permissions(self.request, session)

        queryset = ParsedQuestion.objects.filter(session=session).prefetch_related("options")
        level = self.request.query_params.get("confidence_level")
        if level in {ConfidenceLevel.HIGH, ConfidenceLevel.MEDIUM, ConfidenceLevel.LOW}:
            queryset = queryset.filter(confidence_level=level)
        return queryset
