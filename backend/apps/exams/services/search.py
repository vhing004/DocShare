import re
import unicodedata

from django.contrib.postgres.search import TrigramSimilarity
from django.db.models import (
    BooleanField,
    Case,
    Exists,
    F,
    FloatField,
    Func,
    OuterRef,
    Q,
    TextField,
    Value,
    When,
)

from apps.exams.models import Question

ABBREVIATION_MAP: dict[str, str] = {
    "thpt": "trung hoc pho thong",
    "thcs": "trung hoc co so",
    "qg": "quoc gia",
    "dh": "dai hoc",
    "hk1": "hoc ky 1",
    "hk2": "hoc ky 2",
    "gk": "giua ky",
    "ck": "cuoi ky",
    "gdcd": "giao duc cong dan",
    "khtn": "khoa hoc tu nhien",
    "khxh": "khoa hoc xa hoi",
    "tn": "trac nghiem",
}


class ImmutableUnaccent(Func):
    """Gọi hàm PostgreSQL immutable_unaccent(text) để tận dụng GIN index."""

    function = "immutable_unaccent"
    output_field = TextField()


def normalize_vietnamese_query(raw_query: str) -> str:
    """Chuẩn hóa chuỗi tìm kiếm: lowercase, bỏ dấu tiếng Việt, gộp khoảng trắng."""
    if not raw_query:
        return ""
    text = raw_query.strip().lower().replace("đ", "d")
    decomposed = unicodedata.normalize("NFKD", text)
    stripped = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", stripped).strip()


def expand_abbreviations(normalized_query: str) -> list[str]:
    """
    Sinh danh sách biến thể truy vấn (tối đa 2) bằng cách mở rộng từ viết tắt phổ biến.
    Ví dụ: 'de thpt qg' -> ['de thpt qg', 'de trung hoc pho thong quoc gia'].
    """
    if not normalized_query:
        return []

    tokens = normalized_query.split(" ")
    expanded_tokens = [ABBREVIATION_MAP.get(tok, tok) for tok in tokens]
    expanded = " ".join(expanded_tokens)

    if expanded != normalized_query:
        return [normalized_query, expanded]
    return [normalized_query]


def search_public_exams(queryset, raw_query: str, include_questions: bool = True):
    """
    Tìm kiếm đề thi công khai hỗ trợ:
    - Tiếng Việt không dấu (immutable_unaccent)
    - Sai chính tả nhẹ / gần đúng (pg_trgm TrigramSimilarity)
    - Mở rộng từ viết tắt thông dụng
    - Tìm theo nội dung câu hỏi thuộc phiên bản hiện tại (khi từ khóa đủ dài >= 8 ký tự)
    """
    normalized_q = normalize_vietnamese_query(raw_query)
    if not normalized_q:
        return queryset

    variants = expand_abbreviations(normalized_q)
    primary_q = variants[-1]  # Ưu tiên cụm đầy đủ nếu có mở rộng viết tắt

    queryset = queryset.annotate(
        title_unaccent=ImmutableUnaccent("title"),
        desc_unaccent=ImmutableUnaccent("description"),
        title_sim=TrigramSimilarity(ImmutableUnaccent("title"), primary_q),
        desc_sim=TrigramSimilarity(ImmutableUnaccent("description"), primary_q),
    )

    text_match_q = Q()
    exact_title_q = Q()
    for variant in variants:
        text_match_q |= Q(title_unaccent__icontains=variant) | Q(desc_unaccent__icontains=variant)
        exact_title_q |= Q(title_unaccent__icontains=variant)

    similarity_q = Q(title_sim__gte=0.15) | Q(desc_sim__gte=0.15)

    if include_questions and len(normalized_q) >= 8:
        question_subquery = (
            Question.objects.filter(
                exam_version__exam=OuterRef("pk"),
                exam_version__version_number=OuterRef("current_version"),
            )
            .annotate(
                content_unaccent=ImmutableUnaccent("content"),
                content_sim=TrigramSimilarity(ImmutableUnaccent("content"), normalized_q),
            )
            .filter(Q(content_unaccent__icontains=normalized_q) | Q(content_sim__gte=0.2))
        )
        queryset = queryset.annotate(matched_question=Exists(question_subquery))
        filter_q = text_match_q | similarity_q | Q(matched_question=True)
        question_bonus = Case(
            When(matched_question=True, then=Value(1.5)),
            default=Value(0.0),
            output_field=FloatField(),
        )
    else:
        queryset = queryset.annotate(matched_question=Value(False, output_field=BooleanField()))
        filter_q = text_match_q | similarity_q
        question_bonus = Value(0.0, output_field=FloatField())

    exact_bonus = Case(
        When(exact_title_q, then=Value(2.0)),
        default=Value(0.0),
        output_field=FloatField(),
    )

    return queryset.filter(filter_q).annotate(
        search_rank=(
            weighted_field("title_sim", 3.0)
            + weighted_field("desc_sim", 1.0)
            + exact_bonus
            + question_bonus
        )
    )


def weighted_field(field_name: str, weight: float):
    """Nhân F(field) với hệ số thực để tính điểm xếp hạng."""
    return F(field_name) * Value(weight, output_field=FloatField())


def search_documents_queryset(queryset, raw_query: str):
    """Nâng cấp tìm kiếm tài liệu bằng unaccent + pg_trgm (tái sử dụng cho kho tài liệu)."""
    normalized_q = normalize_vietnamese_query(raw_query)
    if not normalized_q:
        return queryset

    variants = expand_abbreviations(normalized_q)
    primary_q = variants[-1]

    queryset = queryset.annotate(
        title_unaccent=ImmutableUnaccent("title"),
        desc_unaccent=ImmutableUnaccent("description"),
        title_sim=TrigramSimilarity(ImmutableUnaccent("title"), primary_q),
    )

    match_q = Q(title_sim__gte=0.15)
    for variant in variants:
        match_q |= Q(title_unaccent__icontains=variant) | Q(desc_unaccent__icontains=variant)

    return queryset.filter(match_q)
