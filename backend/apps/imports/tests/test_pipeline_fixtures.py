import io
from unittest.mock import patch

import docx
import pytest
from django.contrib.auth import get_user_model
from PIL import Image

from apps.documents.services import MIME_DOCX, MIME_PDF
from apps.imports.models import FileClassification, ImportSession, ImportStatus
from apps.imports.serializers import ImportSessionDetailSerializer, ImportSessionListSerializer
from apps.imports.services.extractors import (
    EncryptedFileError,
    FileLimitExceededError,
)
from apps.imports.tasks import process_import_session_task

User = get_user_model()


def _escape_pdf_text(text: str) -> str:
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def build_minimal_text_pdf(pages_items: list[list[tuple[int, int, str]]]) -> bytes:
    """
    Tạo PDF văn bản tối giản (ASCII) với tọa độ (x, y) cho từng dòng để test bố cục 1 hoặc 2 cột.
    """
    objects: list[bytes] = []
    # 1: Catalog, 2: Pages, 3: Font Helvetica
    objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")

    page_ids: list[int] = []
    next_id = 4
    page_entries: list[tuple[int, int, bytes]] = []

    for items in pages_items:
        content_lines = ["BT", "/F1 11 Tf"]
        for x, y, text in items:
            content_lines.append(f"1 0 0 1 {x} {y} Tm ({_escape_pdf_text(text)}) Tj")
        content_lines.append("ET")
        stream_data = "\n".join(content_lines).encode("latin-1")
        page_id = next_id
        content_id = next_id + 1
        next_id += 2
        page_ids.append(page_id)
        page_entries.append((page_id, content_id, stream_data))

    kids_str = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects.append(
        f"<< /Type /Pages /Kids [{kids_str}] /Count {len(page_ids)} >>".encode("latin-1")
    )
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")

    for page_id, content_id, stream_data in page_entries:
        objects.append(
            (
                f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] "
                f"/Resources << /Font << /F1 3 0 R >> >> /Contents {content_id} 0 R >>"
            ).encode("latin-1")
        )
        objects.append(
            b"<< /Length "
            + str(len(stream_data)).encode("latin-1")
            + b" >>\nstream\n"
            + stream_data
            + b"\nendstream"
        )

    buf = io.BytesIO()
    buf.write(b"%PDF-1.4\n")
    offsets = [0]
    for idx, body in enumerate(objects, start=1):
        offsets.append(buf.tell())
        buf.write(f"{idx} 0 obj\n".encode("latin-1"))
        buf.write(body)
        buf.write(b"\nendobj\n")

    xref_pos = buf.tell()
    buf.write(f"xref\n0 {len(objects) + 1}\n".encode("latin-1"))
    buf.write(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        buf.write(f"{off:010d} 00000 n \n".encode("latin-1"))
    buf.write(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode(
            "latin-1"
        )
    )
    return buf.getvalue()


def build_scanned_pdf_bytes() -> bytes:
    """Tạo PDF chỉ chứa ảnh (không có text layer) bằng Pillow."""
    img = Image.new("RGB", (400, 600), color="white")
    buf = io.BytesIO()
    img.save(buf, format="PDF")
    return buf.getvalue()


def build_docx_bytes(lines: list[str]) -> bytes:
    doc = docx.Document()
    for line in lines:
        doc.add_paragraph(line)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


@pytest.mark.django_db
def test_pipeline_single_column_pdf_and_separate_answer_file():
    """Fixture tổng hợp: PDF 1 cột + file đáp án DOCX riêng."""
    user = User.objects.create_user(email="f1@example.com", username="f1", password="Password123!")
    pdf_bytes = build_minimal_text_pdf(
        [
            [
                (50, 740, "Question 1. 2 + 2 = ?"),
                (50, 720, "A. 3"),
                (50, 700, "B. 4"),
                (50, 680, "C. 5"),
                (50, 660, "D. 6"),
                (50, 620, "Question 2. 3 x 3 = ?"),
                (50, 600, "A. 6"),
                (50, 580, "B. 8"),
                (50, 560, "C. 9"),
                (50, 540, "D. 12"),
            ]
        ]
    )
    answer_docx = build_docx_bytes(["1-B", "2-C"])

    session = ImportSession.objects.create(
        user=user,
        title="Fixture 1 cột",
        source_file_path=f"imports/{user.id}/single.pdf",
        source_filename="single.pdf",
        source_mime_type=MIME_PDF,
        source_file_size=len(pdf_bytes),
        answer_file_path=f"imports/{user.id}/ans.docx",
        answer_filename="ans.docx",
    )

    def _mock_download(path: str) -> bytes:
        return answer_docx if path.endswith("ans.docx") else pdf_bytes

    with patch("apps.imports.tasks.StorageService.download_file_bytes", side_effect=_mock_download):
        res = process_import_session_task(str(session.id))

    session.refresh_from_db()
    assert res["status"] == "completed"
    assert session.total_questions == 2
    assert list(session.questions.values_list("correct_answer", flat=True)) == ["B", "C"]


@pytest.mark.django_db
def test_pipeline_two_column_pdf_fixture():
    """Fixture tổng hợp: PDF 2 cột tách đúng cột trái trước cột phải."""
    user = User.objects.create_user(email="f2@example.com", username="f2", password="Password123!")
    pdf_bytes = build_minimal_text_pdf(
        [
            [
                # Cột trái (x=40..180)
                (40, 740, "Question 1. Left column question?"),
                (40, 720, "*A. One"),
                (40, 700, "B. Two"),
                (40, 680, "C. Three"),
                (40, 660, "D. Four"),
                # Cột phải (x=340..480)
                (340, 740, "Question 2. Right column question?"),
                (340, 720, "A. Alpha"),
                (340, 700, "B. Beta"),
                (340, 680, "C. Gamma"),
                (340, 660, "*D. Delta"),
            ]
        ]
    )
    session = ImportSession.objects.create(
        user=user,
        title="Fixture 2 cột",
        source_file_path=f"imports/{user.id}/two_col.pdf",
        source_filename="two_col.pdf",
        source_mime_type=MIME_PDF,
        source_file_size=len(pdf_bytes),
    )

    with patch("apps.imports.tasks.StorageService.download_file_bytes", return_value=pdf_bytes):
        res = process_import_session_task(str(session.id))

    session.refresh_from_db()
    assert res["status"] == "completed"
    assert session.total_questions == 2
    q1, q2 = list(session.questions.order_by("order_index"))
    assert "Left column" in q1.content
    assert "Right column" in q2.content
    assert q1.correct_answer == "A"
    assert q2.correct_answer == "D"


@pytest.mark.django_db
def test_pipeline_error_codes_and_no_internal_leak():
    """Kiểm tra mã lỗi ổn định, giai đoạn lỗi và không lộ chi tiết nội bộ."""
    user = User.objects.create_user(email="f3@example.com", username="f3", password="Password123!")

    # 1. File hỏng
    s_corrupt = ImportSession.objects.create(
        user=user,
        title="Hỏng",
        source_file_path=f"imports/{user.id}/bad.pdf",
        source_filename="bad.pdf",
        source_mime_type=MIME_PDF,
        source_file_size=12,
    )
    with patch("apps.imports.tasks.StorageService.download_file_bytes", return_value=b"not-a-pdf"):
        res = process_import_session_task(str(s_corrupt.id))
    s_corrupt.refresh_from_db()
    assert res["error_code"] == "CORRUPT_FILE"
    assert res["stage"] == "extraction"
    data = ImportSessionDetailSerializer(s_corrupt).data
    assert data["error_code"] == "CORRUPT_FILE"
    assert data["error_stage"] == "extraction"
    assert data["retryable"] is False

    # 2. PDF scan (ảnh)
    scanned_bytes = build_scanned_pdf_bytes()
    s_scan = ImportSession.objects.create(
        user=user,
        title="Scan",
        source_file_path=f"imports/{user.id}/scan.pdf",
        source_filename="scan.pdf",
        source_mime_type=MIME_PDF,
        source_file_size=len(scanned_bytes),
    )
    with patch("apps.imports.tasks.StorageService.download_file_bytes", return_value=scanned_bytes):
        res_scan = process_import_session_task(str(s_scan.id))
    s_scan.refresh_from_db()
    assert res_scan["error_code"] == "SCANNED_PDF_UNSUPPORTED"
    assert s_scan.file_classification == FileClassification.PDF_SCANNED

    # 3. File mã hóa mật khẩu
    s_enc = ImportSession.objects.create(
        user=user,
        title="Mã hóa",
        source_file_path=f"imports/{user.id}/enc.pdf",
        source_filename="enc.pdf",
        source_mime_type=MIME_PDF,
        source_file_size=100,
    )
    with (
        patch("apps.imports.tasks.StorageService.download_file_bytes", return_value=b"%PDF-1.4"),
        patch("apps.imports.tasks.extract_pdf", side_effect=EncryptedFileError("File có mật khẩu")),
    ):
        res_enc = process_import_session_task(str(s_enc.id))
    assert res_enc["error_code"] == "ENCRYPTED_FILE"

    # 4. Vượt giới hạn
    s_limit = ImportSession.objects.create(
        user=user,
        title="Quá trang",
        source_file_path=f"imports/{user.id}/limit.pdf",
        source_filename="limit.pdf",
        source_mime_type=MIME_PDF,
        source_file_size=100,
    )
    with (
        patch("apps.imports.tasks.StorageService.download_file_bytes", return_value=b"%PDF-1.4"),
        patch(
            "apps.imports.tasks.extract_pdf",
            side_effect=FileLimitExceededError("Vượt quá 50 trang"),
        ),
    ):
        res_limit = process_import_session_task(str(s_limit.id))
    assert res_limit["error_code"] == "LIMIT_EXCEEDED"

    # 5. Không tìm thấy câu hỏi
    no_q_docx = build_docx_bytes(["Tài liệu tham khảo không có câu hỏi trắc nghiệm."])
    s_noq = ImportSession.objects.create(
        user=user,
        title="Không có câu",
        source_file_path=f"imports/{user.id}/noq.docx",
        source_filename="noq.docx",
        source_mime_type=MIME_DOCX,
        source_file_size=len(no_q_docx),
    )
    with patch("apps.imports.tasks.StorageService.download_file_bytes", return_value=no_q_docx):
        res_noq = process_import_session_task(str(s_noq.id))
    assert res_noq["error_code"] == "NO_QUESTIONS_FOUND"
    assert res_noq["stage"] == "question_parsing"

    # 6. Lỗi storage tạm thời & không lộ internal path/traceback
    s_storage = ImportSession.objects.create(
        user=user,
        title="Storage lỗi",
        source_file_path=f"imports/{user.id}/st.docx",
        source_filename="st.docx",
        source_mime_type=MIME_DOCX,
        source_file_size=100,
    )
    with patch(
        "apps.imports.tasks.StorageService.download_file_bytes",
        side_effect=ConnectionError("http://minio:9000/private-uploads/secret-token-xyz"),
    ):
        res_st = process_import_session_task(str(s_storage.id))
    s_storage.refresh_from_db()
    assert res_st["error_code"] == "TRANSIENT_STORAGE_ERROR"
    assert res_st["stage"] == "storage"
    assert "minio:9000" not in s_storage.error_message
    assert "secret-token-xyz" not in s_storage.error_message
    for log_msg in s_storage.logs.values_list("message", flat=True):
        assert "minio:9000" not in log_msg
        assert "secret-token-xyz" not in log_msg

    list_data = ImportSessionListSerializer(s_storage).data
    assert list_data["error_code"] == "TRANSIENT_STORAGE_ERROR"
    assert list_data["error_stage"] == "storage"
    assert list_data["retryable"] is True


@pytest.mark.django_db
def test_pipeline_retry_does_not_duplicate_questions():
    """Chạy lại task sau khi thất bại không tạo trùng ParsedQuestion / QuestionOption."""
    user = User.objects.create_user(email="f4@example.com", username="f4", password="Password123!")
    docx_bytes = build_docx_bytes(
        [
            "Câu 1. Thủ đô của Pháp là gì?",
            "A. Paris",
            "B. Lyon",
            "C. Nice",
            "D. Marseille",
            "1-A",
        ]
    )
    session = ImportSession.objects.create(
        user=user,
        title="Retry idempotent",
        source_file_path=f"imports/{user.id}/retry.docx",
        source_filename="retry.docx",
        source_mime_type=MIME_DOCX,
        source_file_size=len(docx_bytes),
    )

    # Lần 1: lỗi storage tạm thời
    with patch(
        "apps.imports.tasks.StorageService.download_file_bytes",
        side_effect=TimeoutError("timeout"),
    ):
        r1 = process_import_session_task(str(session.id))
    assert r1["status"] == "failed"

    # Lần 2 & 3: thành công liên tiếp
    with patch("apps.imports.tasks.StorageService.download_file_bytes", return_value=docx_bytes):
        r2 = process_import_session_task(str(session.id))
        r3 = process_import_session_task(str(session.id))

    session.refresh_from_db()
    assert r2["status"] == "completed"
    assert r3["status"] == "completed"
    assert session.status == ImportStatus.COMPLETED
    assert session.total_questions == 1
    assert session.questions.count() == 1
    assert session.questions.first().options.count() == 4
    assert "error" not in session.raw_metadata
