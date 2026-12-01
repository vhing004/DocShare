import hashlib
from datetime import timedelta
from unittest.mock import MagicMock, patch

import pytest
from botocore.exceptions import ClientError
from django.contrib.auth import get_user_model
from django.utils import timezone

from apps.documents.models import Document, DocumentVisibility
from apps.documents.services import MIME_DOCX, MIME_PDF
from apps.documents.tasks import (
    cleanup_temp_files_task,
    extract_pdf_metadata_task,
    verify_document_hash_task,
)

User = get_user_model()


def _build_minimal_pdf() -> bytes:
    """Tạo một file PDF 1 trang hợp lệ tối thiểu để kiểm thử pdfplumber."""
    objects = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n",
    ]
    header = b"%PDF-1.4\n"
    body = bytearray(header)
    offsets = [0]
    for obj in objects:
        offsets.append(len(body))
        body.extend(obj)

    xref_offset = len(body)
    body.extend(f"xref\n0 {len(offsets)}\n".encode())
    body.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        body.extend(f"{off:010d} 00000 n \n".encode())

    body.extend(
        f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n".encode()
    )
    return bytes(body)


@pytest.fixture
def owner(db):
    return User.objects.create_user(
        email="taskowner@docshare.local",
        password="Password123!",
        display_name="Task Owner",
        is_email_verified=True,
    )


@pytest.fixture
def pdf_doc(owner):
    raw = _build_minimal_pdf()
    return Document.objects.create(
        owner=owner,
        title="Đề thi mẫu PDF",
        visibility=DocumentVisibility.PUBLIC,
        file_path=f"{owner.id}/sample.pdf",
        original_filename="sample.pdf",
        file_size=len(raw),
        mime_type=MIME_PDF,
        sha256_hash=hashlib.sha256(raw).hexdigest(),
    )


@pytest.fixture
def docx_doc(owner):
    return Document.objects.create(
        owner=owner,
        title="Tài liệu DOCX",
        visibility=DocumentVisibility.PRIVATE,
        file_path=f"{owner.id}/sample.docx",
        original_filename="sample.docx",
        file_size=1024,
        mime_type=MIME_DOCX,
        sha256_hash="b" * 64,
    )


@pytest.mark.django_db
class TestExtractPdfMetadataTask:
    @patch("apps.documents.tasks.StorageService.download_file_bytes")
    def test_extracts_page_count_for_valid_pdf(self, mock_download, pdf_doc):
        mock_download.return_value = _build_minimal_pdf()

        result = extract_pdf_metadata_task(pdf_doc.id)

        assert result is True
        pdf_doc.refresh_from_db()
        assert pdf_doc.page_count == 1
        mock_download.assert_called_once_with(pdf_doc.file_path)

    @patch("apps.documents.tasks.StorageService.download_file_bytes")
    def test_skips_non_pdf_document(self, mock_download, docx_doc):
        result = extract_pdf_metadata_task(docx_doc.id)

        assert result is False
        mock_download.assert_not_called()

    def test_skips_missing_or_soft_deleted_document(self, pdf_doc):
        assert extract_pdf_metadata_task(999999) is False
        pdf_doc.delete()
        assert extract_pdf_metadata_task(pdf_doc.id) is False

    @patch("apps.documents.tasks.StorageService.download_file_bytes")
    def test_corrupted_pdf_returns_false_without_crash(self, mock_download, pdf_doc):
        mock_download.return_value = b"%PDF-1.4 corrupted data"

        result = extract_pdf_metadata_task(pdf_doc.id)

        assert result is False
        pdf_doc.refresh_from_db()
        assert pdf_doc.page_count is None

    @patch("apps.documents.tasks.StorageService.download_file_bytes")
    def test_minio_error_triggers_retry(self, mock_download, pdf_doc):
        mock_download.side_effect = ClientError(
            {"Error": {"Code": "500", "Message": "MinIO error"}}, "GetObject"
        )
        with patch.object(
            extract_pdf_metadata_task, "retry", side_effect=RuntimeError("retried")
        ) as mock_retry:
            with pytest.raises(RuntimeError, match="retried"):
                extract_pdf_metadata_task(pdf_doc.id)
            mock_retry.assert_called_once()


@pytest.mark.django_db
class TestVerifyDocumentHashTask:
    @patch("apps.documents.tasks.StorageService.download_file_bytes")
    def test_matching_hash_returns_true(self, mock_download, pdf_doc):
        mock_download.return_value = _build_minimal_pdf()

        assert verify_document_hash_task(pdf_doc.id) is True

    @patch("apps.documents.tasks.StorageService.download_file_bytes")
    def test_empty_hash_in_db_gets_updated(self, mock_download, pdf_doc):
        raw = _build_minimal_pdf()
        expected = hashlib.sha256(raw).hexdigest()
        Document.objects.filter(pk=pdf_doc.pk).update(sha256_hash="")
        mock_download.return_value = raw

        assert verify_document_hash_task(pdf_doc.id) is True
        pdf_doc.refresh_from_db()
        assert pdf_doc.sha256_hash == expected

    @patch("apps.documents.tasks.StorageService.download_file_bytes")
    def test_mismatched_hash_returns_false(self, mock_download, pdf_doc):
        mock_download.return_value = b"tampered content"

        assert verify_document_hash_task(pdf_doc.id) is False


@pytest.mark.django_db
class TestCleanupTempFilesTask:
    @patch("apps.documents.tasks.StorageService._get_s3_client")
    def test_deletes_only_expired_temp_objects(self, mock_get_client):
        now = timezone.now()
        mock_client = MagicMock()
        mock_paginator = MagicMock()
        mock_paginator.paginate.return_value = [
            {
                "Contents": [
                    {"Key": "old-1.pdf", "LastModified": now - timedelta(hours=25)},
                    {"Key": "fresh-1.pdf", "LastModified": now - timedelta(hours=2)},
                ]
            }
        ]
        mock_client.get_paginator.return_value = mock_paginator
        mock_client.delete_objects.return_value = {"Deleted": [{"Key": "old-1.pdf"}]}
        mock_get_client.return_value = mock_client

        deleted = cleanup_temp_files_task()

        assert deleted == 1
        mock_client.delete_objects.assert_called_once_with(
            Bucket="temp-processing",
            Delete={"Objects": [{"Key": "old-1.pdf"}]},
        )

    @patch("apps.documents.tasks.StorageService._get_s3_client")
    def test_empty_bucket_returns_zero(self, mock_get_client):
        mock_client = MagicMock()
        mock_paginator = MagicMock()
        mock_paginator.paginate.return_value = [{}]
        mock_client.get_paginator.return_value = mock_paginator
        mock_get_client.return_value = mock_client

        deleted = cleanup_temp_files_task()

        assert deleted == 0
        mock_client.delete_objects.assert_not_called()
