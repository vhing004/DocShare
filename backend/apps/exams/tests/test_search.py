import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APIClient

from apps.documents.models import DocumentVisibility, Grade, Subject
from apps.exams.models import Exam, ExamDifficulty, ExamStatus, ExamVersion, Question
from apps.exams.services.search import expand_abbreviations, normalize_vietnamese_query

User = get_user_model()


def test_normalize_vietnamese_query():
    assert normalize_vietnamese_query("  Đề thi   Toán 12  ") == "de thi toan 12"
    assert normalize_vietnamese_query("ĐẠI HỌC Quốc Gia") == "dai hoc quoc gia"
    assert normalize_vietnamese_query("") == ""


def test_expand_abbreviations():
    assert expand_abbreviations("de thpt qg") == [
        "de thpt qg",
        "de trung hoc pho thong quoc gia",
    ]
    assert expand_abbreviations("toan 12") == ["toan 12"]


@pytest.fixture
def sample_exams(db):
    owner = User.objects.create_user(
        email="library_owner@example.com",
        password="Password123!",
        display_name="Thầy Minh",
    )

    exam_math = Exam.objects.create(
        owner=owner,
        title="Đề thi thử Toán 12 - Đạo hàm và Ứng dụng",
        description="Tuyển tập câu hỏi hay môn Toán lớp 12",
        subject=Subject.MATH,
        grade=Grade.GRADE_12,
        year=2025,
        difficulty=ExamDifficulty.HARD,
        visibility=DocumentVisibility.PUBLIC,
        status=ExamStatus.PUBLISHED,
        question_count=2,
        attempt_count=50,
        average_score=8.5,
    )
    v_math = ExamVersion.objects.create(exam=exam_math, version_number=1)
    Question.objects.create(
        exam_version=v_math,
        order_index=1,
        content="Tìm giá trị cực đại của hàm số bậc ba y = x^3 - 3x + 2",
        correct_answer="A",
        explanation="Tính y' = 3x^2 - 3 = 0 suy ra x = -1 là điểm cực đại.",
    )

    exam_phys = Exam.objects.create(
        owner=owner,
        title="Đề kiểm tra Trung học phổ thông Quốc gia Vật lý",
        description="Dao động cơ và sóng cơ học cơ bản",
        subject=Subject.PHYSICS,
        grade=Grade.GRADE_12,
        year=2024,
        difficulty=ExamDifficulty.MEDIUM,
        visibility=DocumentVisibility.PUBLIC,
        status=ExamStatus.PUBLISHED,
        question_count=1,
        attempt_count=120,
        average_score=7.2,
    )
    v_phys = ExamVersion.objects.create(exam=exam_phys, version_number=1)
    Question.objects.create(
        exam_version=v_phys,
        order_index=1,
        content="Một con lắc lò xo dao động điều hòa với chu kỳ T = 2s",
        correct_answer="B",
        explanation="",
    )

    exam_math_related = Exam.objects.create(
        owner=owner,
        title="Đề ôn tập Hình học không gian Toán 12",
        description="Khối đa diện và thể tích",
        subject=Subject.MATH,
        grade=Grade.GRADE_12,
        year=2025,
        difficulty=ExamDifficulty.EASY,
        visibility=DocumentVisibility.PUBLIC,
        status=ExamStatus.PUBLISHED,
        question_count=1,
        attempt_count=10,
        average_score=9.0,
    )

    # Không xuất hiện trong thư viện công khai
    Exam.objects.create(
        owner=owner,
        title="Đề Toán 12 Riêng Tư",
        subject=Subject.MATH,
        grade=Grade.GRADE_12,
        visibility=DocumentVisibility.PRIVATE,
        status=ExamStatus.PUBLISHED,
        question_count=5,
    )
    Exam.objects.create(
        owner=owner,
        title="Đề Toán 12 Link Only",
        subject=Subject.MATH,
        grade=Grade.GRADE_12,
        visibility=DocumentVisibility.LINK_ONLY,
        status=ExamStatus.PUBLISHED,
        question_count=5,
    )
    Exam.objects.create(
        owner=owner,
        title="Đề Toán 12 Nháp",
        subject=Subject.MATH,
        grade=Grade.GRADE_12,
        visibility=DocumentVisibility.PUBLIC,
        status=ExamStatus.DRAFT,
        question_count=5,
    )
    Exam.objects.create(
        owner=owner,
        title="Đề Toán 12 Rỗng",
        subject=Subject.MATH,
        grade=Grade.GRADE_12,
        visibility=DocumentVisibility.PUBLIC,
        status=ExamStatus.PUBLISHED,
        question_count=0,
    )

    return {
        "math": exam_math,
        "phys": exam_phys,
        "math_related": exam_math_related,
    }


@pytest.mark.django_db
def test_public_exam_library_filters_and_sorting(sample_exams):
    client = APIClient()

    # Chỉ trả về 3 đề public + published + question_count > 0
    res = client.get("/api/exams/")
    assert res.status_code == status.HTTP_200_OK
    assert res.data["count"] == 3

    # Lọc môn Toán + has_explanation=true -> chỉ ra exam_math
    res_exp = client.get("/api/exams/?subject=math&has_explanation=true")
    assert res_exp.status_code == status.HTTP_200_OK
    assert res_exp.data["count"] == 1
    assert res_exp.data["results"][0]["id"] == str(sample_exams["math"].id)

    # Lọc theo năm + độ khó
    res_filter = client.get("/api/exams/?year=2024&difficulty=medium")
    assert res_filter.status_code == status.HTTP_200_OK
    assert res_filter.data["count"] == 1
    assert res_filter.data["results"][0]["id"] == str(sample_exams["phys"].id)

    # Sắp xếp popular -> phys (120) đứng đầu
    res_pop = client.get("/api/exams/?sort=popular")
    assert res_pop.status_code == status.HTTP_200_OK
    assert res_pop.data["results"][0]["id"] == str(sample_exams["phys"].id)

    # Sắp xếp top_rated -> math_related (9.0) đứng đầu
    res_top = client.get("/api/exams/?sort=top_rated")
    assert res_top.status_code == status.HTTP_200_OK
    assert res_top.data["results"][0]["id"] == str(sample_exams["math_related"].id)


@pytest.mark.django_db
def test_vietnamese_unaccent_abbreviation_and_question_search(sample_exams):
    client = APIClient()

    # Tìm không dấu
    res_unaccent = client.get("/api/exams/?q=toan 12 dao ham")
    assert res_unaccent.status_code == status.HTTP_200_OK
    ids = [item["id"] for item in res_unaccent.data["results"]]
    assert str(sample_exams["math"].id) in ids

    # Tìm bằng từ viết tắt 'thpt qg'
    res_abbr = client.get("/api/exams/?q=thpt qg")
    assert res_abbr.status_code == status.HTTP_200_OK
    ids_abbr = [item["id"] for item in res_abbr.data["results"]]
    assert str(sample_exams["phys"].id) in ids_abbr

    # Tìm theo nội dung câu hỏi
    res_question = client.get("/api/exams/?q=con lac lo xo dao dong dieu hoa")
    assert res_question.status_code == status.HTTP_200_OK
    ids_q = [item["id"] for item in res_question.data["results"]]
    assert str(sample_exams["phys"].id) in ids_q


@pytest.mark.django_db
def test_featured_suggestions_and_related_exams(sample_exams):
    cache.clear()
    client = APIClient()

    res_feat = client.get("/api/exams/featured/")
    assert res_feat.status_code == status.HTTP_200_OK
    assert len(res_feat.data) == 3
    assert res_feat.data[0]["id"] == str(sample_exams["phys"].id)

    res_sug = client.get("/api/exams/suggestions/?q=dao ham")
    assert res_sug.status_code == status.HTTP_200_OK
    assert len(res_sug.data) >= 1
    assert any(item["id"] == str(sample_exams["math"].id) for item in res_sug.data)

    res_rel = client.get(f"/api/exams/{sample_exams['math'].id}/related/")
    assert res_rel.status_code == status.HTTP_200_OK
    rel_ids = [item["id"] for item in res_rel.data]
    assert str(sample_exams["math_related"].id) in rel_ids
    assert str(sample_exams["math"].id) not in rel_ids
