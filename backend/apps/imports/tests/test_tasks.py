import io
from unittest.mock import patch

import docx
import pytest
from django.contrib.auth import get_user_model

from apps.documents.services import MIME_DOCX, MIME_PDF
from apps.imports.models import FileClassification, ImportSession, ImportStatus
from apps.imports.services.extractors import ScannedPDFError
from apps.imports.tasks import process_import_session_task

User = get_user_model()


def _create_sample_docx_bytes() -> bytes:
    doc = docx.Document()
    doc.add_paragraph("Câu 1. Thủ đô của Việt Nam là gì?")
    doc.add_paragraph("A. Hà Nội")
    doc.add_paragraph("B. TP. Hồ Chí Minh")
    doc.add_paragraph("C. Đà Nẵng")
    doc.add_paragraph("D. Cần Thơ")
    doc.add_paragraph("BẢNG ĐÁP ÁN")
    doc.add_paragraph("1-A")
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


@pytest.mark.django_db
def test_process_import_session_task_docx_success():
    """Pipeline xử lý thành công file DOCX, lưu ParsedQuestion, QuestionOption và ImportLog."""
    user = User.objects.create_user(email="u1@example.com", username="u1", password="Password123!")
    session = ImportSession.objects.create(
        user=user,
        title="Đề Địa Lý",
        source_file_path=f"imports/{user.id}/dia.docx",
        source_filename="dia.docx",
        source_mime_type=MIME_DOCX,
        source_file_size=1024,
    )
    docx_bytes = _create_sample_docx_bytes()

    with patch("apps.imports.tasks.StorageService.download_file_bytes", return_value=docx_bytes):
        res = process_import_session_task(str(session.id))

    session.refresh_from_db()
    assert res["status"] == "completed"
    assert session.status == ImportStatus.COMPLETED
    assert session.progress_percent == 100
    assert session.file_classification == FileClassification.DOCX
    assert session.total_questions == 1
    assert session.green_count == 1
    assert session.questions.count() == 1
    q = session.questions.first()
    assert q.correct_answer == "A"
    assert q.options.filter(is_correct=True).count() == 1
    assert session.logs.filter(step="done").exists()


@pytest.mark.django_db
def test_process_import_session_task_scanned_pdf():
    """Khi gặp ScannedPDFError, task đánh dấu pdf_scanned và status=failed kèm thông báo rõ."""
    user = User.objects.create_user(email="u2@example.com", username="u2", password="Password123!")
    session = ImportSession.objects.create(
        user=user,
        title="Đề Scan",
        source_file_path=f"imports/{user.id}/scan.pdf",
        source_filename="scan.pdf",
        source_mime_type=MIME_PDF,
        source_file_size=2048,
    )

    with (
        patch("apps.imports.tasks.StorageService.download_file_bytes", return_value=b"%PDF-1.4"),
        patch(
            "apps.imports.tasks.extract_pdf",
            side_effect=ScannedPDFError("PDF bản quét chưa hỗ trợ OCR"),
        ),
    ):
        res = process_import_session_task(str(session.id))

    session.refresh_from_db()
    assert res["status"] == "failed"
    assert session.status == ImportStatus.FAILED
    assert session.file_classification == FileClassification.PDF_SCANNED
    assert "OCR" in session.error_message
    assert session.logs.filter(level="error").exists()


@pytest.mark.django_db
def test_process_import_session_task_no_questions_fails():
    """File DOCX không có câu hỏi trắc nghiệm nào phải thất bại với thông báo rõ ràng."""
    user = User.objects.create_user(email="u3@example.com", username="u3", password="Password123!")
    session = ImportSession.objects.create(
        user=user,
        title="Đề Rỗng",
        source_file_path=f"imports/{user.id}/empty.docx",
        source_filename="empty.docx",
        source_mime_type=MIME_DOCX,
        source_file_size=1024,
    )
    doc = docx.Document()
    doc.add_paragraph("Đây chỉ là một đoạn văn bình thường không có câu hỏi.")
    buf = io.BytesIO()
    doc.save(buf)

    with patch(
        "apps.imports.tasks.StorageService.download_file_bytes", return_value=buf.getvalue()
    ):
        res = process_import_session_task(str(session.id))

    session.refresh_from_db()
    assert res["status"] == "failed"
    assert session.status == ImportStatus.FAILED
    assert "Không nhận diện được câu hỏi" in session.error_message
