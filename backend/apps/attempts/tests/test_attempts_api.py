from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.attempts.models import Attempt, AttemptMode, AttemptStatus
from apps.documents.models import DocumentVisibility, Grade, Subject
from apps.exams.models import Exam, ExamOption, ExamStatus, ExamVersion, Question

User = get_user_model()


def _create_sample_exam(owner, visibility=DocumentVisibility.PUBLIC, duration_minutes=45):
    exam = Exam.objects.create(
        owner=owner,
        title="Đề thi thử Toán THPT",
        subject=Subject.MATH,
        grade=Grade.GRADE_12,
        duration_minutes=duration_minutes,
        visibility=visibility,
        status=ExamStatus.PUBLISHED,
        question_count=3,
    )
    version = ExamVersion.objects.create(exam=exam, version_number=1, change_note="v1")

    q1 = Question.objects.create(
        exam_version=version,
        order_index=1,
        content="1 + 1 = ?",
        correct_answer="B",
        explanation="1 cộng 1 bằng 2",
    )
    ExamOption.objects.create(question=q1, label="A", content="1", order_index=1)
    ExamOption.objects.create(question=q1, label="B", content="2", is_correct=True, order_index=2)
    ExamOption.objects.create(question=q1, label="C", content="3", order_index=3)
    ExamOption.objects.create(question=q1, label="D", content="4", order_index=4)

    q2 = Question.objects.create(
        exam_version=version,
        order_index=2,
        content="2 * 3 = ?",
        correct_answer="C",
        explanation="2 nhân 3 bằng 6",
    )
    ExamOption.objects.create(question=q2, label="A", content="4", order_index=1)
    ExamOption.objects.create(question=q2, label="B", content="5", order_index=2)
    ExamOption.objects.create(question=q2, label="C", content="6", is_correct=True, order_index=3)
    ExamOption.objects.create(question=q2, label="D", content="7", order_index=4)

    q3 = Question.objects.create(
        exam_version=version,
        order_index=3,
        content="5 - 2 = ?",
        correct_answer="A",
        explanation="5 trừ 2 bằng 3",
    )
    ExamOption.objects.create(question=q3, label="A", content="3", is_correct=True, order_index=1)
    ExamOption.objects.create(question=q3, label="B", content="2", order_index=2)

    return exam, [q1, q2, q3]


@pytest.mark.django_db
def test_practice_attempt_flow_and_permissions():
    owner = User.objects.create_user(
        email="owner_att@example.com", password="Password123!", display_name="Owner"
    )
    student = User.objects.create_user(
        email="student_att@example.com", password="Password123!", display_name="Student"
    )
    stranger = User.objects.create_user(
        email="stranger_att@example.com", password="Password123!", display_name="Stranger"
    )

    exam, questions = _create_sample_exam(owner)
    private_exam, _ = _create_sample_exam(owner, visibility=DocumentVisibility.PRIVATE)

    client = APIClient()
    # Chưa đăng nhập bị chặn
    assert (
        client.post("/api/attempts/", {"exam_id": str(exam.id)}, format="json").status_code
        == status.HTTP_401_UNAUTHORIZED
    )

    client.force_authenticate(user=student)
    # Không làm được đề private của người khác
    assert (
        client.post("/api/attempts/", {"exam_id": str(private_exam.id)}, format="json").status_code
        == status.HTTP_403_FORBIDDEN
    )

    # Bắt đầu làm bài chế độ practice
    start_res = client.post(
        "/api/attempts/",
        {"exam_id": str(exam.id), "mode": AttemptMode.PRACTICE},
        format="json",
    )
    assert start_res.status_code == status.HTTP_201_CREATED
    attempt_id = start_res.data["id"]
    assert start_res.data["resumed"] is False
    assert len(start_res.data["questions"]) == 3
    # Ẩn đáp án đúng và lời giải khi chưa check/nộp
    assert start_res.data["questions"][0]["correct_answer"] is None
    assert start_res.data["questions"][0]["explanation"] is None

    # Resume lại lượt đang làm dở
    resume_res = client.post(
        "/api/attempts/",
        {"exam_id": str(exam.id), "mode": AttemptMode.PRACTICE, "resume": True},
        format="json",
    )
    assert resume_res.status_code == status.HTTP_200_OK
    assert resume_res.data["id"] == attempt_id
    assert resume_res.data["resumed"] is True

    # Người khác không được xem attempt
    client.force_authenticate(user=stranger)
    assert client.get(f"/api/attempts/{attempt_id}/").status_code == status.HTTP_403_FORBIDDEN

    client.force_authenticate(user=student)
    # Check 1 câu ngay trong chế độ Luyện tập
    check_res = client.post(
        f"/api/attempts/{attempt_id}/check-question/",
        {"question_id": questions[0].id, "selected_answer": "B"},
        format="json",
    )
    assert check_res.status_code == status.HTTP_200_OK
    assert check_res.data["is_correct"] is True
    assert check_res.data["correct_answer"] == "B"
    assert check_res.data["explanation"] == "1 cộng 1 bằng 2"

    # Đồng bộ batch đáp án (câu 2 sai, câu 3 bỏ trống nhưng flag xem lại)
    sync_res = client.patch(
        f"/api/attempts/{attempt_id}/answers/",
        {
            "answers": [
                {"question_id": questions[1].id, "selected_answer": "A", "is_flagged": False},
                {"question_id": questions[2].id, "selected_answer": "", "is_flagged": True},
            ]
        },
        format="json",
    )
    assert sync_res.status_code == status.HTTP_200_OK
    assert sync_res.data["synced_count"] == 2

    # Chưa nộp bài không xem được result
    assert (
        client.get(f"/api/attempts/{attempt_id}/result/").status_code == status.HTTP_400_BAD_REQUEST
    )

    # Nộp bài
    submit_res = client.post(f"/api/attempts/{attempt_id}/submit/")
    assert submit_res.status_code == status.HTTP_200_OK
    assert submit_res.data["status"] == AttemptStatus.SUBMITTED
    assert submit_res.data["correct_count"] == 1
    assert submit_res.data["wrong_count"] == 1
    assert submit_res.data["unanswered_count"] == 1
    assert submit_res.data["score"] == 3.33

    # Nộp lại lần 2 vẫn idempotent
    submit_again = client.post(f"/api/attempts/{attempt_id}/submit/")
    assert submit_again.status_code == status.HTTP_200_OK
    assert submit_again.data["score"] == 3.33

    # Không thể sync thêm đáp án sau khi đã nộp
    sync_after = client.patch(
        f"/api/attempts/{attempt_id}/answers/",
        {"answers": [{"question_id": questions[2].id, "selected_answer": "A"}]},
        format="json",
    )
    assert sync_after.status_code == status.HTTP_400_BAD_REQUEST

    # Xem kết quả chi tiết
    result_res = client.get(f"/api/attempts/{attempt_id}/result/")
    assert result_res.status_code == status.HTTP_200_OK
    assert result_res.data["exam"]["attempt_count"] == 1
    assert result_res.data["exam"]["average_score"] == 3.33
    assert result_res.data["questions"][0]["correct_answer"] == "B"

    # Kiểm tra lịch sử làm bài của tôi
    mine_res = client.get("/api/attempts/mine/")
    assert mine_res.status_code == status.HTTP_200_OK
    assert mine_res.data["count"] == 1


@pytest.mark.django_db
def test_exam_mode_check_blocked_and_auto_expire():
    owner = User.objects.create_user(
        email="owner_exp@example.com", password="Password123!", display_name="Owner"
    )
    student = User.objects.create_user(
        email="student_exp@example.com", password="Password123!", display_name="Student"
    )
    exam, questions = _create_sample_exam(owner, duration_minutes=30)

    client = APIClient()
    client.force_authenticate(user=student)

    start_res = client.post(
        "/api/attempts/",
        {"exam_id": str(exam.id), "mode": AttemptMode.EXAM},
        format="json",
    )
    assert start_res.status_code == status.HTTP_201_CREATED
    attempt_id = start_res.data["id"]

    # Chế độ Thi thử không được check câu hỏi trước khi nộp
    check_res = client.post(
        f"/api/attempts/{attempt_id}/check-question/",
        {"question_id": questions[0].id, "selected_answer": "B"},
        format="json",
    )
    assert check_res.status_code == status.HTTP_400_BAD_REQUEST

    # Lưu 2 câu đúng
    client.patch(
        f"/api/attempts/{attempt_id}/answers/",
        {
            "answers": [
                {"question_id": questions[0].id, "selected_answer": "B"},
                {"question_id": questions[1].id, "selected_answer": "C"},
            ]
        },
        format="json",
    )

    # Giả lập hết giờ quá 15s grace period
    Attempt.objects.filter(pk=attempt_id).update(expires_at=timezone.now() - timedelta(seconds=30))

    # Khi GET detail, hệ thống tự động nộp và đánh dấu EXPIRED
    detail_res = client.get(f"/api/attempts/{attempt_id}/")
    assert detail_res.status_code == status.HTTP_200_OK
    assert detail_res.data["status"] == AttemptStatus.EXPIRED

    result_res = client.get(f"/api/attempts/{attempt_id}/result/")
    assert result_res.status_code == status.HTTP_200_OK
    assert result_res.data["correct_count"] == 2
    assert result_res.data["score"] == 6.67
