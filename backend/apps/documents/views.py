import hashlib
import logging

from django.core.cache import cache
from django.db import transaction
from django.db.models import F, Max, Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsEmailVerified
from apps.exams.services.search import search_documents_queryset
from apps.moderation.services import has_active_publish_restriction

from .models import AccessType, Document, DocumentVersion, DocumentVisibility, FileAccess
from .permissions import CanDownloadDocument, CanViewDocument, IsDocumentOwner
from .serializers import (
    DocumentDetailSerializer,
    DocumentListSerializer,
    DocumentUpdateSerializer,
    DocumentUploadSerializer,
    DocumentVersionSerializer,
    DocumentVersionUploadSerializer,
)
from .services import MIME_PDF, DuplicateDetectionService, StorageService
from .tasks import extract_pdf_metadata_task

logger = logging.getLogger(__name__)


def _enqueue_pdf_metadata(document_id: int, mime_type: str) -> None:
    """Đẩy task trích xuất số trang PDF sau khi transaction DB commit thành công."""
    if mime_type != MIME_PDF:
        return

    def _dispatch() -> None:
        try:
            extract_pdf_metadata_task.delay(document_id)
        except Exception:
            logger.warning(
                "Không thể đẩy task extract_pdf_metadata cho document_id=%s",
                document_id,
                exc_info=True,
            )

    transaction.on_commit(_dispatch)


def _get_client_ip(request) -> str | None:
    """Lấy địa chỉ IP thực của client từ header hoặc META."""
    x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if x_forwarded_for:
        return x_forwarded_for.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


DOCUMENT_VIEW_DEDUP_TTL_SECONDS = 60


def _should_record_document_view(document_id: int, request) -> bool:
    """Chống đếm trùng lượt xem khi tải lại liên tiếp hoặc React Strict Mode double-fetch."""
    if request.user and request.user.is_authenticated:
        viewer_key = f"user:{request.user.id}"
    else:
        ip = _get_client_ip(request) or "unknown"
        ua = request.META.get("HTTP_USER_AGENT", "")
        digest = hashlib.sha256(f"{ip}|{ua}".encode()).hexdigest()[:16]
        viewer_key = f"anon:{digest}"
    cache_key = f"doc:view:{document_id}:{viewer_key}"
    return bool(cache.add(cache_key, 1, timeout=DOCUMENT_VIEW_DEDUP_TTL_SECONDS))


def _record_file_access(document: Document, request, access_type: str) -> None:
    """Ghi nhận lượt xem hoặc tải về vào bảng FileAccess."""
    user = request.user if request.user and request.user.is_authenticated else None
    FileAccess.objects.create(
        document=document,
        user=user,
        access_type=access_type,
        ip_address=_get_client_ip(request),
        user_agent=request.META.get("HTTP_USER_AGENT", "")[:500],
    )


def _apply_document_filters(queryset, params):
    """Áp dụng các bộ lọc owner, subject, grade, search dùng chung cho danh sách tài liệu."""
    owner = params.get("owner")
    if owner is not None and owner != "":
        try:
            owner_id = int(owner)
        except (TypeError, ValueError):
            return queryset.none()
        if owner_id <= 0:
            return queryset.none()
        queryset = queryset.filter(owner_id=owner_id)

    subject = params.get("subject")
    if subject:
        queryset = queryset.filter(subject=subject)

    grade = params.get("grade")
    if grade:
        queryset = queryset.filter(grade=grade)

    search = params.get("search", "").strip()
    if search:
        queryset = search_documents_queryset(queryset, search)
    return queryset


class DocumentListCreateView(generics.ListCreateAPIView):
    """
    GET /api/documents/  — Danh sách tài liệu công khai (hỗ trợ lọc).
    POST /api/documents/ — Tải lên tài liệu mới (yêu cầu đã xác thực email).
    """

    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsAuthenticated(), IsEmailVerified()]
        return [AllowAny()]

    def get_serializer_class(self):
        if self.request.method == "POST":
            return DocumentUploadSerializer
        return DocumentListSerializer

    def get_queryset(self):
        qs = Document.objects.filter(visibility=DocumentVisibility.PUBLIC).select_related("owner")
        return _apply_document_filters(qs, self.request.query_params)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        visibility = serializer.validated_data.get("visibility", DocumentVisibility.PRIVATE)
        if visibility != DocumentVisibility.PRIVATE and has_active_publish_restriction(
            request.user
        ):
            raise PermissionDenied("Tài khoản của bạn đang bị hạn chế đăng tài liệu công khai.")

        uploaded_file = serializer.validated_data["file"]
        sha256_hash = StorageService.calculate_sha256(uploaded_file)

        # Kiểm tra trùng lặp trong kho của chính user
        duplicate = DuplicateDetectionService.find_duplicate(sha256_hash, user=request.user)
        if duplicate:
            return Response(
                {
                    "duplicate": True,
                    "detail": "Tài liệu này đã tồn tại trong kho của bạn.",
                    "document": DocumentDetailSerializer(
                        duplicate, context={"request": request}
                    ).data,
                },
                status=status.HTTP_200_OK,
            )

        upload_meta = StorageService.upload_file(
            uploaded_file,
            user_id=request.user.id,
            original_filename=uploaded_file.name,
        )

        raw_title = serializer.validated_data.get("title", "").strip()
        title = raw_title or uploaded_file.name.rsplit(".", 1)[0][:255]

        with transaction.atomic():
            doc = Document.objects.create(
                owner=request.user,
                title=title,
                description=serializer.validated_data.get("description", ""),
                subject=serializer.validated_data.get("subject", "other"),
                grade=serializer.validated_data.get("grade", "other"),
                visibility=serializer.validated_data.get("visibility", DocumentVisibility.PRIVATE),
                file_path=upload_meta["file_path"],
                original_filename=upload_meta["original_filename"],
                file_size=upload_meta["file_size"],
                mime_type=upload_meta["mime_type"],
                sha256_hash=upload_meta["sha256_hash"],
            )
            DocumentVersion.objects.create(
                document=doc,
                version_number=1,
                file_path=upload_meta["file_path"],
                original_filename=upload_meta["original_filename"],
                file_size=upload_meta["file_size"],
                sha256_hash=upload_meta["sha256_hash"],
                change_note="Phiên bản đầu tiên",
                uploaded_by=request.user,
            )
            _enqueue_pdf_metadata(doc.id, doc.mime_type)

        return Response(
            DocumentDetailSerializer(doc, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class MyDocumentsView(generics.ListAPIView):
    """GET /api/documents/mine/ — Danh sách tài liệu của user hiện tại."""

    permission_classes = [IsAuthenticated]
    serializer_class = DocumentListSerializer

    def get_queryset(self):
        qs = Document.objects.filter(owner=self.request.user).select_related("owner")
        visibility = self.request.query_params.get("visibility")
        if visibility:
            qs = qs.filter(visibility=visibility)
        return _apply_document_filters(qs, self.request.query_params)


class DocumentDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET /api/documents/<id>/    — Chi tiết tài liệu + view_url.
    PATCH /api/documents/<id>/  — Sửa metadata / mức hiển thị (chỉ owner).
    DELETE /api/documents/<id>/ — Xóa mềm tài liệu (chỉ owner).
    """

    queryset = Document.objects.select_related("owner")

    def get_permissions(self):
        if self.request.method in ("PATCH", "PUT", "DELETE"):
            return [IsDocumentOwner()]
        return [CanViewDocument()]

    def get_serializer_class(self):
        if self.request.method in ("PATCH", "PUT"):
            return DocumentUpdateSerializer
        return DocumentDetailSerializer

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        if _should_record_document_view(instance.pk, request):
            Document.objects.filter(pk=instance.pk).update(view_count=F("view_count") + 1)
            instance.refresh_from_db(fields=["view_count"])
            _record_file_access(instance, request, AccessType.VIEW)
        serializer = self.get_serializer(instance)
        return Response(serializer.data)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        detail = DocumentDetailSerializer(instance, context={"request": request})
        return Response(detail.data)


class DocumentDownloadView(APIView):
    """GET /api/documents/<id>/download/ — Lấy Presigned URL tải về và tăng lượt tải."""

    permission_classes = [CanDownloadDocument]

    def get(self, request, pk: int):
        doc = get_object_or_404(Document, pk=pk)
        self.check_object_permissions(request, doc)

        Document.objects.filter(pk=doc.pk).update(download_count=F("download_count") + 1)
        _record_file_access(doc, request, AccessType.DOWNLOAD)

        ttl = 3600
        download_url = StorageService.get_presigned_url(
            file_path=doc.file_path,
            ttl_seconds=ttl,
            disposition="download",
            filename=doc.original_filename,
        )
        return Response(
            {
                "download_url": download_url,
                "filename": doc.original_filename,
                "expires_in": ttl,
            }
        )


class DocumentVersionListCreateView(generics.ListCreateAPIView):
    """
    GET /api/documents/<id>/versions/  — Lịch sử các phiên bản của tài liệu.
    POST /api/documents/<id>/versions/ — Tải lên phiên bản mới (chỉ owner).
    """

    parser_classes = [MultiPartParser, FormParser]

    def _get_document(self) -> Document:
        return get_object_or_404(Document, pk=self.kwargs["pk"])

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsAuthenticated(), IsEmailVerified(), IsDocumentOwner()]
        return [CanViewDocument()]

    def get_serializer_class(self):
        if self.request.method == "POST":
            return DocumentVersionUploadSerializer
        return DocumentVersionSerializer

    def get_queryset(self):
        doc = self._get_document()
        self.check_object_permissions(self.request, doc)
        return doc.versions.select_related("uploaded_by")

    def create(self, request, *args, **kwargs):
        doc = self._get_document()
        self.check_object_permissions(request, doc)

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        uploaded_file = serializer.validated_data["file"]
        upload_meta = StorageService.upload_file(
            uploaded_file,
            user_id=request.user.id,
            original_filename=uploaded_file.name,
        )

        with transaction.atomic():
            max_ver = doc.versions.aggregate(Max("version_number"))["version_number__max"] or 0
            next_version = max_ver + 1

            version = DocumentVersion.objects.create(
                document=doc,
                version_number=next_version,
                file_path=upload_meta["file_path"],
                original_filename=upload_meta["original_filename"],
                file_size=upload_meta["file_size"],
                sha256_hash=upload_meta["sha256_hash"],
                change_note=serializer.validated_data.get("change_note", ""),
                uploaded_by=request.user,
            )

            doc.file_path = upload_meta["file_path"]
            doc.original_filename = upload_meta["original_filename"]
            doc.file_size = upload_meta["file_size"]
            doc.mime_type = upload_meta["mime_type"]
            doc.sha256_hash = upload_meta["sha256_hash"]
            doc.page_count = None
            doc.save(
                update_fields=[
                    "file_path",
                    "original_filename",
                    "file_size",
                    "mime_type",
                    "sha256_hash",
                    "page_count",
                    "updated_at",
                ]
            )
            _enqueue_pdf_metadata(doc.id, doc.mime_type)

        return Response(
            DocumentVersionSerializer(version, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )
