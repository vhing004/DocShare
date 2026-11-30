import pytest
from django.contrib.auth import get_user_model
from django.db import IntegrityError

from apps.documents.models import (
    AccessType,
    Document,
    DocumentVersion,
    DocumentVisibility,
    FileAccess,
    Grade,
    Subject,
)

User = get_user_model()


@pytest.fixture
def test_user(db):
    """Tạo user kiểm thử."""
    return User.objects.create_user(
        email="docuser@example.com",
        password="TestPassword123!",
        display_name="Nguyễn Văn A",
    )


@pytest.fixture
def sample_document(db, test_user):
    """Tạo document mẫu."""
    return Document.objects.create(
        owner=test_user,
        title="Đề thi thử THPT Quốc Gia Toán 2026",
        description="Đề thi thử môn Toán có đáp án chi tiết",
        subject=Subject.MATH,
        grade=Grade.GRADE_12,
        visibility=DocumentVisibility.PUBLIC,
        file_path="uploads/user1/test-doc.pdf",
        original_filename="de-toan-2026.pdf",
        file_size=1024 * 500,  # 500 KB
        mime_type="application/pdf",
        sha256_hash="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        page_count=8,
    )


@pytest.mark.django_db
class TestDocumentModel:
    def test_create_document_success(self, sample_document, test_user):
        """Kiểm tra tạo document thành công và các thuộc tính."""
        assert sample_document.id is not None
        assert sample_document.owner == test_user
        assert sample_document.title == "Đề thi thử THPT Quốc Gia Toán 2026"
        assert sample_document.is_public is True
        assert sample_document.is_private is False
        assert sample_document.is_link_only is False
        assert sample_document.view_count == 0
        assert sample_document.download_count == 0
        assert str(sample_document) == "Đề thi thử THPT Quốc Gia Toán 2026 (Công khai)"

    def test_visibility_properties(self, db, test_user):
        """Kiểm tra các properties theo mức hiển thị."""
        doc_private = Document.objects.create(
            owner=test_user,
            title="Tài liệu riêng tư",
            visibility=DocumentVisibility.PRIVATE,
            file_path="uploads/private.pdf",
            original_filename="private.pdf",
            file_size=1024,
            mime_type="application/pdf",
            sha256_hash="hash1",
        )
        assert doc_private.is_private is True
        assert doc_private.is_public is False
        assert doc_private.is_link_only is False

        doc_link = Document.objects.create(
            owner=test_user,
            title="Tài liệu chia sẻ qua link",
            visibility=DocumentVisibility.LINK_ONLY,
            file_path="uploads/link.pdf",
            original_filename="link.pdf",
            file_size=1024,
            mime_type="application/pdf",
            sha256_hash="hash2",
        )
        assert doc_link.is_link_only is True
        assert doc_link.is_public is False
        assert doc_link.is_private is False

    def test_soft_delete_and_restore(self, sample_document):
        """Kiểm tra tính năng xóa mềm và khôi phục."""
        doc_id = sample_document.id

        # Ban đầu tài liệu hiển thị bình thường
        assert Document.objects.filter(id=doc_id).exists() is True

        # Thực hiện xóa mềm
        sample_document.delete()
        assert sample_document.is_deleted is True
        assert sample_document.deleted_at is not None

        # Manager mặc định loại bỏ tài liệu đã xóa
        assert Document.objects.filter(id=doc_id).exists() is False
        # with_deleted() vẫn tìm thấy
        assert Document.objects.with_deleted().filter(id=doc_id).exists() is True

        # Khôi phục tài liệu
        sample_document.restore()
        assert sample_document.is_deleted is False
        assert sample_document.deleted_at is None
        assert Document.objects.filter(id=doc_id).exists() is True


@pytest.mark.django_db
class TestDocumentVersionModel:
    def test_create_version(self, sample_document, test_user):
        """Kiểm tra tạo phiên bản tài liệu."""
        version = DocumentVersion.objects.create(
            document=sample_document,
            version_number=1,
            file_path="uploads/user1/test-doc-v1.pdf",
            original_filename="de-toan-2026-v1.pdf",
            file_size=1024 * 500,
            sha256_hash="hash_v1",
            change_note="Phiên bản đầu tiên",
            uploaded_by=test_user,
        )
        assert version.id is not None
        assert version.document == sample_document
        assert version.version_number == 1
        assert "v1" in str(version)

    def test_duplicate_version_number_raises_error(self, sample_document, test_user):
        """Kiểm tra ràng buộc unique_together cho (document, version_number)."""
        DocumentVersion.objects.create(
            document=sample_document,
            version_number=1,
            file_path="uploads/user1/v1.pdf",
            original_filename="v1.pdf",
            file_size=1024,
            sha256_hash="hash_v1",
            uploaded_by=test_user,
        )

        with pytest.raises(IntegrityError):
            DocumentVersion.objects.create(
                document=sample_document,
                version_number=1,  # trùng version_number của cùng document
                file_path="uploads/user1/v1_duplicate.pdf",
                original_filename="v1_duplicate.pdf",
                file_size=1024,
                sha256_hash="hash_v1_dup",
                uploaded_by=test_user,
            )


@pytest.mark.django_db
class TestFileAccessModel:
    def test_create_file_access_log(self, sample_document, test_user):
        """Kiểm tra ghi nhật ký xem/tải tài liệu."""
        log = FileAccess.objects.create(
            document=sample_document,
            user=test_user,
            access_type=AccessType.VIEW,
            ip_address="127.0.0.1",
            user_agent="Mozilla/5.0 Test",
        )
        assert log.id is not None
        assert log.access_type == AccessType.VIEW
        assert test_user.email in str(log)

    def test_create_file_access_anonymous(self, sample_document):
        """Kiểm tra ghi nhật ký người dùng ẩn danh."""
        log = FileAccess.objects.create(
            document=sample_document,
            user=None,
            access_type=AccessType.DOWNLOAD,
            ip_address="192.168.1.100",
        )
        assert log.id is not None
        assert "Khách ẩn danh" in str(log)
