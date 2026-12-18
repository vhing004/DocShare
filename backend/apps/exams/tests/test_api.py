import pytest
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient

from apps.documents.models import DocumentVisibility, Grade, Subject
from apps.exams.models import Exam, ExamStatus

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

    # Owner không được tự đổi visibility sang public khi chưa được Admin duyệt
    blocked_patch = client.patch(
        f"/api/exams/{private_exam.id}/",
        {"visibility": "public"},
        format="json",
    )
    assert blocked_patch.status_code == status.HTTP_400_BAD_REQUEST

    # Owner đổi visibility private -> link_only và cập nhật tiêu đề
    patch_res = client.patch(
        f"/api/exams/{private_exam.id}/",
        {"visibility": "link_only", "title": "Đề Đã Chia Sẻ"},
        format="json",
    )
    assert patch_res.status_code == status.HTTP_200_OK
    private_exam.refresh_from_db()
    assert private_exam.visibility == DocumentVisibility.LINK_ONLY
    assert private_exam.title == "Đề Đã Chia Sẻ"

    # Người khác không được PATCH/DELETE
    client.force_authenticate(user=other)
    assert (
        client.patch(
            f"/api/exams/{private_exam.id}/",
            {"visibility": "private"},
            format="json",
        ).status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert client.delete(f"/api/exams/{private_exam.id}/").status_code == status.HTTP_403_FORBIDDEN

    # Owner xóa mềm thành công
    client.force_authenticate(user=owner)
    assert client.delete(f"/api/exams/{private_exam.id}/").status_code == status.HTTP_204_NO_CONTENT
    assert not Exam.objects.filter(id=private_exam.id).exists()


@pytest.mark.django_db
def test_exam_library_filter_by_owner():
    owner = User.objects.create_user(
        email="author_exam@example.com", password="Password123!", display_name="Vinh"
    )
    other = User.objects.create_user(
        email="other_author@example.com", password="Password123!", display_name="Linh"
    )

    pub_exam = Exam.objects.create(
        owner=owner,
        title="Đề Vinh Công Khai",
        subject=Subject.MATH,
        grade=Grade.GRADE_12,
        visibility=DocumentVisibility.PUBLIC,
        status=ExamStatus.PUBLISHED,
        question_count=10,
    )
    Exam.objects.create(
        owner=owner,
        title="Đề Vinh Nháp",
        subject=Subject.MATH,
        grade=Grade.GRADE_12,
        visibility=DocumentVisibility.PUBLIC,
        status=ExamStatus.DRAFT,
        question_count=10,
    )
    Exam.objects.create(
        owner=owner,
        title="Đề Vinh Riêng Tư",
        subject=Subject.MATH,
        grade=Grade.GRADE_12,
        visibility=DocumentVisibility.PRIVATE,
        status=ExamStatus.PUBLISHED,
        question_count=10,
    )
    Exam.objects.create(
        owner=other,
        title="Đề Linh Công Khai",
        subject=Subject.MATH,
        grade=Grade.GRADE_12,
        visibility=DocumentVisibility.PUBLIC,
        status=ExamStatus.PUBLISHED,
        question_count=10,
    )

    client = APIClient()
    res = client.get("/api/exams/", {"owner": owner.id})
    assert res.status_code == status.HTTP_200_OK
    ids = [item["id"] for item in res.data["results"]]
    assert ids == [str(pub_exam.id)]

    for bad_owner in ("abc", "0", "-1"):
        bad_res = client.get("/api/exams/", {"owner": bad_owner})
        assert bad_res.status_code == status.HTTP_200_OK
        assert bad_res.data["count"] == 0
        assert bad_res.data["results"] == []
