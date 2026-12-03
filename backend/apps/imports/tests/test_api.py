import io
from unittest.mock import patch

import docx
import pytest
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from apps.documents.services import MIME_DOCX
from apps.imports.models import (
    ConfidenceLevel,
    ImportSession,
    ImportStatus,
    ParsedQuestion,
    QuestionOption,
)

User = get_user_model()


def _make_docx_uploaded_file(name: str = "de-thi.docx") -> SimpleUploadedFile:
    doc = docx.Document()
    doc.add_paragraph("Câu 1. Một cộng một bằng mấy?")
    doc.add_paragraph("A. 1")
    doc.add_paragraph("B. 2")
    buf = io.BytesIO()
    doc.save(buf)
    return SimpleUploadedFile(name, buf.getvalue(), content_type=MIME_DOCX)


@pytest.mark.django_db
def test_upload_import_session_requires_verified_email():
    """User chưa xác thực email không được phép upload đề thi."""
    user = User.objects.create_user(
        email="unverified@example.com",
        username="unverified",
        password="Password123!",
        is_email_verified=False,
    )
    client = APIClient()
    client.force_authenticate(user=user)

    res = client.post("/api/imports/", {"file": _make_docx_uploaded_file()}, format="multipart")
    assert res.status_code == 403


@pytest.mark.django_db
def test_upload_import_session_success_and_enqueue(django_capture_on_commit_callbacks):
    """Upload file DOCX hợp lệ tạo ImportSession và enqueue Celery task sau commit."""
    user = User.objects.create_user(
        email="verified@example.com",
        username="verified",
        password="Password123!",
        is_email_verified=True,
    )
    client = APIClient()
    client.force_authenticate(user=user)

    upload_meta = {
        "file_path": f"imports/{user.id}/abc.docx",
        "original_filename": "de-thi.docx",
        "file_size": 1024,
        "mime_type": MIME_DOCX,
        "sha256_hash": "deadbeef",
    }

    with (
        patch("apps.imports.views.StorageService.upload_file", return_value=upload_meta),
        patch(
            "apps.imports.serializers.StorageService.get_presigned_url",
            return_value="https://minio/url",
        ),
        patch("apps.imports.views.process_import_session_task.delay") as mock_delay,
    ):
        with django_capture_on_commit_callbacks(execute=True):
            res = client.post(
                "/api/imports/",
                {"file": _make_docx_uploaded_file(), "title": "Đề Toán 12"},
                format="multipart",
            )

    assert res.status_code == 201
    assert res.data["title"] == "Đề Toán 12"
    assert res.data["status"] == ImportStatus.PENDING
    assert res.data["source_file_url"] == "https://minio/url"
    mock_delay.assert_called_once()


@pytest.mark.django_db
def test_upload_import_session_concurrent_limit():
    """Chặn tạo thêm session khi user đã có 3 session đang pending/processing."""
    user = User.objects.create_user(
        email="busy@example.com",
        username="busy",
        password="Password123!",
        is_email_verified=True,
    )
    for idx in range(3):
        ImportSession.objects.create(
            user=user,
            title=f"Session {idx}",
            source_file_path=f"imports/{user.id}/{idx}.docx",
            source_filename=f"{idx}.docx",
            source_mime_type=MIME_DOCX,
            source_file_size=100,
            status=ImportStatus.PROCESSING,
        )

    client = APIClient()
    client.force_authenticate(user=user)
    res = client.post("/api/imports/", {"file": _make_docx_uploaded_file()}, format="multipart")
    assert res.status_code == 429


@pytest.mark.django_db
def test_import_session_owner_isolation_questions_filter_and_delete():
    """Chỉ chủ sở hữu được xem/lọc câu hỏi/xóa session; người khác nhận 403."""
    owner = User.objects.create_user(
        email="owner@example.com", username="owner", password="Password123!", is_email_verified=True
    )
    other = User.objects.create_user(
        email="other@example.com", username="other", password="Password123!", is_email_verified=True
    )
    session = ImportSession.objects.create(
        user=owner,
        title="Đề Hóa",
        source_file_path=f"imports/{owner.id}/hoa.docx",
        source_filename="hoa.docx",
        source_mime_type=MIME_DOCX,
        source_file_size=500,
        status=ImportStatus.COMPLETED,
    )
    q1 = ParsedQuestion.objects.create(
        session=session,
        order_index=1,
        question_number=1,
        content="Câu hỏi dễ?",
        confidence_score=0.95,
        confidence_level=ConfidenceLevel.HIGH,
    )
    QuestionOption.objects.create(
        question=q1, label="A", content="Đáp án A", is_correct=True, order_index=1
    )
    ParsedQuestion.objects.create(
        session=session,
        order_index=2,
        question_number=2,
        content="Câu lỗi",
        confidence_score=0.30,
        confidence_level=ConfidenceLevel.LOW,
    )

    other_client = APIClient()
    other_client.force_authenticate(user=other)
    assert other_client.get(f"/api/imports/{session.id}/").status_code == 403
    assert other_client.get(f"/api/imports/{session.id}/questions/").status_code == 403
    assert other_client.delete(f"/api/imports/{session.id}/").status_code == 403

    owner_client = APIClient()
    owner_client.force_authenticate(user=owner)

    list_res = owner_client.get("/api/imports/")
    assert list_res.status_code == 200
    assert list_res.data["count"] == 1

    q_res = owner_client.get(f"/api/imports/{session.id}/questions/?confidence_level=low")
    assert q_res.status_code == 200
    assert len(q_res.data["results"]) == 1
    assert q_res.data["results"][0]["confidence_level"] == ConfidenceLevel.LOW

    with patch("apps.imports.views.StorageService.delete_file") as mock_del:
        del_res = owner_client.delete(f"/api/imports/{session.id}/")
    assert del_res.status_code == 204
    mock_del.assert_called_once_with(f"imports/{owner.id}/hoa.docx")
    assert not ImportSession.objects.filter(pk=session.id).exists()
