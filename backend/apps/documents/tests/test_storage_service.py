import hashlib
import io
import zipfile
from unittest.mock import MagicMock, patch

import pytest
from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework.exceptions import ValidationError

from apps.documents.models import Document, DocumentVisibility
from apps.documents.services import (
    MIME_DOCX,
    MIME_PDF,
    DuplicateDetectionService,
    StorageService,
)

User = get_user_model()


def make_pdf_bytes(content: bytes = b"Hello PDF") -> io.BytesIO:
    """Tạo stream bytes có magic header PDF hợp lệ."""
    return io.BytesIO(b"%PDF-1.4\n" + content + b"\n%%EOF")


def make_docx_bytes() -> io.BytesIO:
    """Tạo stream bytes có cấu trúc ZIP DOCX tối thiểu hợp lệ."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("[Content_Types].xml", "<Types></Types>")
        zf.writestr("word/document.xml", "<w:document></w:document>")
    buf.seek(0)
    return buf


class TestStorageServiceValidation:
    def test_validate_valid_pdf(self):
        pdf_file = make_pdf_bytes()
        mime, size = StorageService.validate_file(pdf_file)
        assert mime == MIME_PDF
        assert size > 0

    def test_validate_valid_docx(self):
        docx_file = make_docx_bytes()
        mime, size = StorageService.validate_file(docx_file)
        assert mime == MIME_DOCX
        assert size > 0

    def test_validate_empty_file_raises_error(self):
        empty_file = io.BytesIO(b"")
        with pytest.raises(ValidationError, match="rỗng"):
            StorageService.validate_file(empty_file)

    def test_validate_fake_pdf_text_raises_error(self):
        fake_pdf = io.BytesIO(b"This is plain text, not a PDF")
        with pytest.raises(ValidationError):
            StorageService.validate_file(fake_pdf)

    def test_validate_plain_zip_not_docx_raises_error(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as zf:
            zf.writestr("readme.txt", "just a normal zip")
        buf.seek(0)
        with pytest.raises(ValidationError, match="không được hỗ trợ"):
            StorageService.validate_file(buf)

    @override_settings(LIMITS={"MAX_UPLOAD_SIZE_MB": 1, "MAX_DOCX_SIZE_MB": 1})
    def test_validate_file_exceeds_size_limit(self):
        # Tạo PDF > 1MB
        large_pdf = make_pdf_bytes(b"A" * (1024 * 1024 + 100))
        with pytest.raises(ValidationError, match="vượt quá giới hạn"):
            StorageService.validate_file(large_pdf)


class TestStorageServiceHashAndUpload:
    def test_calculate_sha256_and_reset_pointer(self):
        data = b"%PDF-1.4\nsome test content"
        expected_hash = hashlib.sha256(data).hexdigest()
        file_obj = io.BytesIO(data)
        file_obj.seek(5)  # Dịch chuyển con trỏ trước khi gọi

        result = StorageService.calculate_sha256(file_obj)
        assert result == expected_hash
        assert file_obj.tell() == 0

    @patch("apps.documents.services.StorageService._get_s3_client")
    def test_upload_file_success(self, mock_get_client):
        mock_client = MagicMock()
        mock_get_client.return_value = mock_client

        pdf_file = make_pdf_bytes(b"upload test")
        result = StorageService.upload_file(
            pdf_file,
            user_id=42,
            original_filename="de-thi.pdf",
        )

        assert result["file_path"].startswith("42/")
        assert result["file_path"].endswith(".pdf")
        assert result["original_filename"] == "de-thi.pdf"
        assert result["mime_type"] == MIME_PDF
        assert result["file_size"] > 0
        assert len(result["sha256_hash"]) == 64
        mock_client.upload_fileobj.assert_called_once()

    @patch("apps.documents.services.StorageService._get_s3_client")
    def test_get_presigned_url_inline_and_download(self, mock_get_client):
        mock_client = MagicMock()
        mock_client.generate_presigned_url.return_value = "http://minio:9000/signed-url"
        mock_get_client.return_value = mock_client

        url = StorageService.get_presigned_url(
            "42/abc.pdf",
            ttl_seconds=900,
            disposition="download",
            filename="tai-lieu.pdf",
        )
        assert url == "http://minio:9000/signed-url"
        mock_client.generate_presigned_url.assert_called_once()
        call_kwargs = mock_client.generate_presigned_url.call_args
        params = call_kwargs.kwargs["Params"]
        assert params["Key"] == "42/abc.pdf"
        assert "attachment;" in params["ResponseContentDisposition"]
        assert call_kwargs.kwargs["ExpiresIn"] == 900

    @patch("apps.documents.services.StorageService._get_s3_client")
    def test_delete_file_success(self, mock_get_client):
        mock_client = MagicMock()
        mock_get_client.return_value = mock_client

        ok = StorageService.delete_file("42/abc.pdf")
        assert ok is True
        mock_client.delete_object.assert_called_once()

    @patch("apps.documents.services.StorageService._get_s3_client")
    def test_upload_file_succeeds_when_boto3_closes_stream(self, mock_get_client):
        """Mô phỏng hành vi boto3 upload_fileobj tự đóng file stream sau khi upload."""
        mock_client = MagicMock()
        mock_client.upload_fileobj.side_effect = lambda file_obj, *_args, **_kwargs: (
            file_obj.close()
        )
        mock_get_client.return_value = mock_client

        pdf_stream = io.BytesIO(b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n")
        meta = StorageService.upload_file(pdf_stream, user_id=7, original_filename="test.pdf")

        assert meta["file_path"].startswith("7/")
        assert meta["mime_type"] == MIME_PDF


@pytest.mark.django_db
class TestDuplicateDetectionService:
    def test_find_duplicate_respects_user_and_soft_delete(self):
        user1 = User.objects.create_user(email="u1@example.com", password="Password123!")
        user2 = User.objects.create_user(email="u2@example.com", password="Password123!")

        doc = Document.objects.create(
            owner=user1,
            title="Doc 1",
            visibility=DocumentVisibility.PRIVATE,
            file_path="1/abc.pdf",
            original_filename="abc.pdf",
            file_size=100,
            mime_type=MIME_PDF,
            sha256_hash="a" * 64,
        )

        # Global search tìm thấy
        assert DuplicateDetectionService.find_duplicate("a" * 64) == doc
        # Search đúng user1 tìm thấy
        assert DuplicateDetectionService.find_duplicate("a" * 64, user=user1) == doc
        # Search user2 không tìm thấy
        assert DuplicateDetectionService.find_duplicate("a" * 64, user=user2) is None

        # Xóa mềm doc → không còn tìm thấy
        doc.delete()
        assert DuplicateDetectionService.find_duplicate("a" * 64) is None
