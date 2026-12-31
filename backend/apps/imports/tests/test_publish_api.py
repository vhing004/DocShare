import pytest
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient

from apps.documents.models import DocumentVisibility, Grade, Subject
from apps.exams.models import Exam, ExamDifficulty
from apps.imports.models import (
    ConfidenceLevel,
    FileClassification,
    ImportSession,
    ImportStatus,
    ParsedQuestion,
    QuestionOption,
)

User = get_user_model()


@pytest.mark.django_db
def test_publish_import_session_blocks_public_with_red_questions_and_succeeds_after_fix():
    user = User.objects.create_user(
        email="publisher@example.com",
        password="Password123!",
        display_name="Publisher",
        is_email_verified=True,
    )
    session = ImportSession.objects.create(
        user=user,
        title="Đề thi thử Lý 12",
        subject=Subject.PHYSICS,
        grade=Grade.GRADE_12,
        source_file_path="imports/1/ly12.pdf",
        source_filename="ly12.pdf",
        source_mime_type="application/pdf",
        source_file_size=4096,
        file_classification=FileClassification.PDF_TEXT,
        status=ImportStatus.COMPLETED,
        progress_percent=100,
        total_questions=2,
        green_count=1,
        red_count=1,
    )

    q1 = ParsedQuestion.objects.create(
        session=session,
        order_index=1,
        content="Công thức tính chu kỳ dao động điều hòa của con lắc đơn là gì?",
        correct_answer="A",
        confidence_score=1.0,
        confidence_level=ConfidenceLevel.HIGH,
        source_page=1,
    )
    for idx, lbl in enumerate(["A", "B", "C", "D"], start=1):
        QuestionOption.objects.create(
            question=q1,
            label=lbl,
            content=f"Đáp án {lbl}",
            is_correct=(lbl == "A"),
            order_index=idx,
        )

    q2 = ParsedQuestion.objects.create(
        session=session,
        order_index=2,
        content="Câu bị lỗi chưa có đáp án",
        correct_answer="",
        confidence_score=0.35,
        confidence_level=ConfidenceLevel.LOW,
        source_page=2,
    )
    for idx, lbl in enumerate(["A", "B", "C", "D"], start=1):
        QuestionOption.objects.create(
            question=q2, label=lbl, content=f"Phương án {lbl}", order_index=idx
        )

    client = APIClient()
    client.force_authenticate(user=user)

    payload = {
        "title": "Đề thi thử Vật lý 12",
        "description": "Đề chuẩn năm 2026",
        "subject": Subject.PHYSICS,
        "grade": Grade.GRADE_12,
        "year": 2026,
        "difficulty": ExamDifficulty.MEDIUM,
        "duration_minutes": 50,
        "visibility": DocumentVisibility.PUBLIC,
        "shuffle_questions": True,
        "shuffle_options": False,
        "show_answer_immediately": False,
    }

    # 1. Thử publish public khi còn câu Đỏ & thiếu đáp án -> bị chặn 400
    fail_res = client.post(f"/api/imports/{session.id}/publish/", data=payload, format="json")
    assert fail_res.status_code == status.HTTP_400_BAD_REQUEST
    assert len(fail_res.data["errors"]) >= 1

    # 2. Đánh dấu bỏ qua câu Đỏ -> chỉ còn 1 câu Xanh hợp lệ
    q2.is_skipped = True
    q2.save(update_fields=["is_skipped"])

    duplicate = QuestionOption.objects.create(
        question=q1, order_index=5, label="a", content="Phương án khác"
    )
    invalid = client.post(f"/api/imports/{session.id}/publish/", data=payload, format="json")
    assert invalid.status_code == status.HTTP_400_BAD_REQUEST
    assert "trùng" in invalid.data["errors"][0]
    duplicate.delete()

    ok_res = client.post(f"/api/imports/{session.id}/publish/", data=payload, format="json")
    assert ok_res.status_code == status.HTTP_201_CREATED
    assert ok_res.data["title"] == "Đề thi thử Vật lý 12"
    assert ok_res.data["question_count"] == 1
    assert ok_res.data["visibility"] == DocumentVisibility.PRIVATE
    assert ok_res.data["review_status"] == "pending_review"

    session.refresh_from_db()
    assert session.published_exam_id is not None
    exam = Exam.objects.get(id=session.published_exam_id)
    assert exam.versions.count() == 1
    assert exam.versions.first().questions.count() == 1

    # 3. Publish lại lần 2 -> bị chặn 400
    dup_res = client.post(f"/api/imports/{session.id}/publish/", data=payload, format="json")
    assert dup_res.status_code == status.HTTP_400_BAD_REQUEST
