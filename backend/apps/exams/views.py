import logging

from django.contrib.postgres.search import TrigramSimilarity
from django.core.cache import cache
from django.db.models import Case, Exists, F, IntegerField, OuterRef, Q, Value, When
from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.documents.models import DocumentVisibility
from apps.exams.models import Exam, ExamStatus, Question
from apps.exams.permissions import CanViewExam, IsExamOwner
from apps.exams.serializers import ExamDetailSerializer, ExamListSerializer, ExamUpdateSerializer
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
        return Exam.objects.filter(owner=self.request.user).select_related("owner")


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
