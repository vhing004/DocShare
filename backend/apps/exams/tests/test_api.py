import pytest
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient

from apps.documents.models import DocumentVisibility, Grade, Subject
from apps.exams.models import Exam

User = get_user_model()


@pytest.mark.django_db
def test_my_exams_and_exam_detail_permissions():
    owner = User.objects.create_user(
        email="owner_exam@example.com", password="Password123!", display_name="Owner"
    )
    other = User.objects.create_user(
        email="other_exam@example.com", password="Password123!", display_name="Other"
    )

    public_exam = Exam.objects.create(
        owner=owner,
        title="Đề Công Khai",
        subject=Subject.MATH,
        grade=Grade.GRADE_12,
        visibility=DocumentVisibility.PUBLIC,
        question_count=10,
    )
    private_exam = Exam.objects.create(
        owner=owner,
        title="Đề Riêng Tư",
        subject=Subject.MATH,
        grade=Grade.GRADE_12,
        visibility=DocumentVisibility.PRIVATE,
        question_count=5,
    )

    client = APIClient()
    # Guest xem được public, bị chặn private
    assert client.get(f"/api/exams/{public_exam.id}/").status_code == status.HTTP_200_OK
    assert client.get(f"/api/exams/{private_exam.id}/").status_code == status.HTTP_401_UNAUTHORIZED

    # User khác bị chặn private (403)
    client.force_authenticate(user=other)
    assert client.get(f"/api/exams/{private_exam.id}/").status_code == status.HTTP_403_FORBIDDEN

    # Owner xem được /api/exams/mine/ và private_exam
    client.force_authenticate(user=owner)
    mine_res = client.get("/api/exams/mine/")
    assert mine_res.status_code == status.HTTP_200_OK
    assert mine_res.data["count"] == 2
    detail_res = client.get(f"/api/exams/{private_exam.id}/")
    assert detail_res.status_code == status.HTTP_200_OK
    assert detail_res.data["is_owner"] is True
