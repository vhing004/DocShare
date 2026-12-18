import io
from unittest.mock import MagicMock, patch

import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework import status
from rest_framework.test import APIClient

from apps.documents.models import (
    AccessType,
    Document,
    DocumentVersion,
    DocumentVisibility,
    FileAccess,
)
from apps.documents.services import MIME_PDF

User = get_user_model()

UPLOAD_URL = "/api/documents/"
MINE_URL = "/api/documents/mine/"


def make_pdf(content: bytes = b"test content") -> SimpleUploadedFile:
    return SimpleUploadedFile(
        "test.pdf",
        b"%PDF-1.4\n" + content + b"\n%%EOF",
        content_type="application/pdf",
    )


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def users(db):
    owner = User.objects.create_user(
        email="owner@test.com",
        password="Password123!",
        is_email_verified=True,
    )
    other = User.objects.create_user(
        email="other@test.com",
        password="Password123!",
        is_email_verified=True,
    )
    unverified = User.objects.create_user(
        email="noverify@test.com",
        password="Password123!",
        is_email_verified=False,
    )
    return owner, other, unverified


@pytest.fixture
def public_doc(db, users):
    owner = users[0]
    return Document.objects.create(
        owner=owner,
        title="Tài liệu công khai",
        visibility=DocumentVisibility.PUBLIC,
        file_path=f"{owner.id}/pub.pdf",
        original_filename="pub.pdf",
        file_size=1024,
        mime_type=MIME_PDF,
        sha256_hash="a" * 64,
    )


@pytest.fixture
def private_doc(db, users):
    owner = users[0]
    return Document.objects.create(
        owner=owner,
        title="Tài liệu riêng tư",
        visibility=DocumentVisibility.PRIVATE,
        file_path=f"{owner.id}/priv.pdf",
        original_filename="priv.pdf",
        file_size=1024,
        mime_type=MIME_PDF,
        sha256_hash="b" * 64,
    )


# ---------------------------------------------------------------------------
# Patch helper: giả lập StorageService.upload_file và get_presigned_url
# ---------------------------------------------------------------------------
def _mock_upload(mocker_or_patcher, sha256="c" * 64):
    """Giả lập upload_file trả về metadata giả."""
    return {
        "file_path": f"1/{sha256[:8]}.pdf",
        "original_filename": "test.pdf",
        "file_size": 512,
        "mime_type": MIME_PDF,
        "sha256_hash": sha256,
    }


SIGNED_URL = "http://minio:9000/presigned"


@pytest.mark.django_db
class TestDocumentListView:
    def test_list_only_public(self, api_client, public_doc, private_doc):
        resp = api_client.get(UPLOAD_URL)
        assert resp.status_code == status.HTTP_200_OK
        ids = [d["id"] for d in resp.data["results"]]
        assert public_doc.id in ids
        assert private_doc.id not in ids

    def test_filter_by_subject(self, api_client, db, users):
        owner = users[0]
        Document.objects.create(
            owner=owner,
            title="Toán",
            visibility=DocumentVisibility.PUBLIC,
            subject="math",
            file_path="1/m.pdf",
            original_filename="m.pdf",
            file_size=100,
            mime_type=MIME_PDF,
            sha256_hash="d" * 64,
        )
        Document.objects.create(
            owner=owner,
            title="Lý",
            visibility=DocumentVisibility.PUBLIC,
            subject="physics",
            file_path="1/p.pdf",
            original_filename="p.pdf",
            file_size=100,
            mime_type=MIME_PDF,
            sha256_hash="e" * 64,
        )
        resp = api_client.get(UPLOAD_URL, {"subject": "math"})
        assert resp.status_code == status.HTTP_200_OK
        for doc in resp.data["results"]:
            assert doc["subject"] == "math"

    def test_filter_by_owner_only_returns_public_of_author(
        self, api_client, users, public_doc, private_doc
    ):
        owner, other, _ = users
        link_only_doc = Document.objects.create(
            owner=owner,
            title="Chỉ có liên kết",
            visibility=DocumentVisibility.LINK_ONLY,
            file_path=f"{owner.id}/link.pdf",
            original_filename="link.pdf",
            file_size=1024,
            mime_type=MIME_PDF,
            sha256_hash="f" * 64,
        )
        other_public_doc = Document.objects.create(
            owner=other,
            title="Công khai của tác giả khác",
            visibility=DocumentVisibility.PUBLIC,
            file_path=f"{other.id}/other.pdf",
            original_filename="other.pdf",
            file_size=1024,
            mime_type=MIME_PDF,
            sha256_hash="1" * 64,
        )

        resp = api_client.get(UPLOAD_URL, {"owner": owner.id})
        assert resp.status_code == status.HTTP_200_OK
        ids = [d["id"] for d in resp.data["results"]]
        assert public_doc.id in ids
        assert private_doc.id not in ids
        assert link_only_doc.id not in ids
        assert other_public_doc.id not in ids

    def test_filter_by_invalid_owner_returns_empty(self, api_client, public_doc):
        for bad_owner in ("abc", "0", "-5"):
            resp = api_client.get(UPLOAD_URL, {"owner": bad_owner})
            assert resp.status_code == status.HTTP_200_OK
            assert resp.data["count"] == 0
            assert resp.data["results"] == []


@pytest.mark.django_db
class TestDocumentUploadView:
    @patch("apps.documents.views.StorageService.get_presigned_url", return_value=SIGNED_URL)
    @patch("apps.documents.views.StorageService.upload_file")
    def test_upload_success(self, mock_upload, mock_presign, api_client, users):
        mock_upload.return_value = _mock_upload(None)
        owner = users[0]
        api_client.force_authenticate(user=owner)

        resp = api_client.post(
            UPLOAD_URL,
            {"file": make_pdf(), "title": "Test Upload", "visibility": "private"},
            format="multipart",
        )
        assert resp.status_code == status.HTTP_201_CREATED
        assert resp.data["title"] == "Test Upload"
        assert resp.data.get("duplicate") is None
        assert DocumentVersion.objects.filter(document_id=resp.data["id"]).count() == 1

    def test_upload_unverified_user_forbidden(self, api_client, users):
        _, _, unverified = users
        api_client.force_authenticate(user=unverified)
        resp = api_client.post(
            UPLOAD_URL,
            {"file": make_pdf(), "title": "Test"},
            format="multipart",
        )
        # Authenticated nhưng chưa verify email → IsEmailVerified trả 403
        assert resp.status_code == status.HTTP_403_FORBIDDEN

    def test_upload_anonymous_forbidden(self, api_client):
        resp = api_client.post(
            UPLOAD_URL,
            {"file": make_pdf(), "title": "Test"},
            format="multipart",
        )
        # DRF trả 401 Unauthorized cho anonymous user khi dùng IsAuthenticated
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED

    def test_upload_invalid_mime_returns_400(self, api_client, users):
        owner = users[0]
        api_client.force_authenticate(user=owner)
        fake = SimpleUploadedFile("evil.pdf", b"not a real pdf at all", content_type="text/plain")
        resp = api_client.post(UPLOAD_URL, {"file": fake, "title": "Evil"}, format="multipart")
        assert resp.status_code == status.HTTP_400_BAD_REQUEST

    @patch("apps.documents.views.StorageService.get_presigned_url", return_value=SIGNED_URL)
    @patch("apps.documents.views.StorageService.upload_file")
    @patch("apps.documents.views.StorageService.calculate_sha256")
    def test_upload_duplicate_returns_200(
        self, mock_hash, mock_upload, mock_presign, api_client, users, public_doc
    ):
        owner = users[0]
        api_client.force_authenticate(user=owner)
        # SHA-256 khớp với public_doc
        mock_hash.return_value = "a" * 64
        resp = api_client.post(
            UPLOAD_URL,
            {"file": make_pdf(), "title": "Trùng"},
            format="multipart",
        )
        assert resp.status_code == status.HTTP_200_OK
        assert resp.data["duplicate"] is True
        assert resp.data["document"]["id"] == public_doc.id
        mock_upload.assert_not_called()


@pytest.mark.django_db
class TestDocumentDetailView:
    @patch("apps.documents.views.StorageService.get_presigned_url", return_value=SIGNED_URL)
    def test_public_document_accessible_by_anonymous(self, mock_presign, api_client, public_doc):
        resp = api_client.get(f"/api/documents/{public_doc.id}/")
        assert resp.status_code == status.HTTP_200_OK
        assert resp.data["view_url"] == SIGNED_URL

    @patch("apps.documents.views.StorageService.get_presigned_url", return_value=SIGNED_URL)
    def test_private_document_forbidden_for_other(
        self, mock_presign, api_client, users, private_doc
    ):
        _, other, _ = users
        api_client.force_authenticate(user=other)
        resp = api_client.get(f"/api/documents/{private_doc.id}/")
        # Authenticated user nhưng không có quyền xem document private
        assert resp.status_code == status.HTTP_403_FORBIDDEN

    @patch("apps.documents.views.StorageService.get_presigned_url", return_value=SIGNED_URL)
    def test_private_document_accessible_by_owner(
        self, mock_presign, api_client, users, private_doc
    ):
        owner = users[0]
        api_client.force_authenticate(user=owner)
        resp = api_client.get(f"/api/documents/{private_doc.id}/")
        assert resp.status_code == status.HTTP_200_OK

    @patch("apps.documents.views.StorageService.get_presigned_url", return_value=SIGNED_URL)
    def test_view_increments_view_count(self, mock_presign, api_client, public_doc):
        cache.clear()
        api_client.get(f"/api/documents/{public_doc.id}/")
        public_doc.refresh_from_db()
        assert public_doc.view_count == 1

    @patch("apps.documents.views.StorageService.get_presigned_url", return_value=SIGNED_URL)
    def test_view_deduplicates_repeated_requests_for_anonymous_and_user(
        self, mock_presign, api_client, users, public_doc
    ):
        cache.clear()
        # Khách mở 2 lần liên tiếp -> chỉ tính 1 lượt xem và 1 FileAccess
        api_client.get(f"/api/documents/{public_doc.id}/")
        api_client.get(f"/api/documents/{public_doc.id}/")
        public_doc.refresh_from_db()
        assert public_doc.view_count == 1
        assert (
            FileAccess.objects.filter(document=public_doc, access_type=AccessType.VIEW).count() == 1
        )

        # Người dùng đăng nhập mở 2 lần liên tiếp -> tính thêm 1 lượt xem
        _, other, _ = users
        api_client.force_authenticate(user=other)
        api_client.get(f"/api/documents/{public_doc.id}/")
        api_client.get(f"/api/documents/{public_doc.id}/")
        public_doc.refresh_from_db()
        assert public_doc.view_count == 2
        assert (
            FileAccess.objects.filter(document=public_doc, access_type=AccessType.VIEW).count() == 2
        )

    def test_update_by_owner_succeeds(self, api_client, users, private_doc):
        owner = users[0]
        api_client.force_authenticate(user=owner)
        resp = api_client.patch(
            f"/api/documents/{private_doc.id}/",
            {"title": "Tiêu đề mới", "visibility": "link_only"},
            format="json",
        )
        assert resp.status_code == status.HTTP_200_OK
        private_doc.refresh_from_db()
        assert private_doc.title == "Tiêu đề mới"
        assert private_doc.visibility == DocumentVisibility.LINK_ONLY

    def test_update_by_other_forbidden(self, api_client, users, private_doc):
        _, other, _ = users
        api_client.force_authenticate(user=other)
        resp = api_client.patch(
            f"/api/documents/{private_doc.id}/",
            {"title": "Hack"},
            format="json",
        )
        # Authenticated user nhưng không phải owner → 403
        assert resp.status_code == status.HTTP_403_FORBIDDEN

    def test_soft_delete_by_owner(self, api_client, users, private_doc):
        owner = users[0]
        api_client.force_authenticate(user=owner)
        resp = api_client.delete(f"/api/documents/{private_doc.id}/")
        assert resp.status_code == status.HTTP_204_NO_CONTENT
        private_doc.refresh_from_db()
        assert private_doc.is_deleted is True


@pytest.mark.django_db
class TestDocumentDownloadView:
    @patch("apps.documents.views.StorageService.get_presigned_url", return_value=SIGNED_URL)
    def test_download_public_anonymous(self, mock_presign, api_client, public_doc):
        resp = api_client.get(f"/api/documents/{public_doc.id}/download/")
        assert resp.status_code == status.HTTP_200_OK
        assert resp.data["download_url"] == SIGNED_URL

    @patch("apps.documents.views.StorageService.get_presigned_url", return_value=SIGNED_URL)
    def test_download_increments_download_count(self, mock_presign, api_client, public_doc):
        api_client.get(f"/api/documents/{public_doc.id}/download/")
        public_doc.refresh_from_db()
        assert public_doc.download_count == 1

    def test_download_private_forbidden_for_other(self, api_client, users, private_doc):
        _, other, _ = users
        api_client.force_authenticate(user=other)
        resp = api_client.get(f"/api/documents/{private_doc.id}/download/")
        # Authenticated user nhưng không có quyền download document private
        assert resp.status_code == status.HTTP_403_FORBIDDEN


@pytest.mark.django_db
class TestDocumentVersionView:
    @patch("apps.documents.views.StorageService.get_presigned_url", return_value=SIGNED_URL)
    def test_list_versions_public_anonymous(self, mock_presign, api_client, public_doc):
        DocumentVersion.objects.create(
            document=public_doc,
            version_number=1,
            file_path=public_doc.file_path,
            original_filename="pub.pdf",
            file_size=1024,
            sha256_hash="a" * 64,
            uploaded_by=public_doc.owner,
        )
        resp = api_client.get(f"/api/documents/{public_doc.id}/versions/")
        assert resp.status_code == status.HTTP_200_OK
        assert len(resp.data["results"]) == 1

    @patch("apps.documents.views.StorageService.get_presigned_url", return_value=SIGNED_URL)
    @patch("apps.documents.views.StorageService.upload_file")
    def test_upload_version_by_owner(
        self, mock_upload, mock_presign, api_client, users, public_doc
    ):
        mock_upload.return_value = {
            "file_path": "1/v2.pdf",
            "original_filename": "v2.pdf",
            "file_size": 2048,
            "mime_type": MIME_PDF,
            "sha256_hash": "f" * 64,
        }
        # Tạo v1 trước
        DocumentVersion.objects.create(
            document=public_doc,
            version_number=1,
            file_path=public_doc.file_path,
            original_filename="pub.pdf",
            file_size=1024,
            sha256_hash="a" * 64,
            uploaded_by=public_doc.owner,
        )

        owner = users[0]
        api_client.force_authenticate(user=owner)
        resp = api_client.post(
            f"/api/documents/{public_doc.id}/versions/",
            {"file": make_pdf(b"version 2"), "change_note": "Cập nhật v2"},
            format="multipart",
        )
        assert resp.status_code == status.HTTP_201_CREATED
        assert resp.data["version_number"] == 2

    def test_upload_version_by_other_forbidden(self, api_client, users, public_doc):
        _, other, _ = users
        api_client.force_authenticate(user=other)
        resp = api_client.post(
            f"/api/documents/{public_doc.id}/versions/",
            {"file": make_pdf()},
            format="multipart",
        )
        # Authenticated user nhưng không phải owner → 403
        assert resp.status_code == status.HTTP_403_FORBIDDEN


@pytest.mark.django_db
class TestMyDocumentsView:
    @patch("apps.documents.views.StorageService.get_presigned_url", return_value=SIGNED_URL)
    def test_mine_returns_all_own_documents(
        self, mock_presign, api_client, users, public_doc, private_doc
    ):
        owner = users[0]
        api_client.force_authenticate(user=owner)
        resp = api_client.get(MINE_URL)
        assert resp.status_code == status.HTTP_200_OK
        ids = [d["id"] for d in resp.data["results"]]
        assert public_doc.id in ids
        assert private_doc.id in ids

    @patch("apps.documents.views.StorageService.get_presigned_url", return_value=SIGNED_URL)
    def test_mine_does_not_include_others_documents(
        self, mock_presign, api_client, users, private_doc
    ):
        _, other, _ = users
        api_client.force_authenticate(user=other)
        resp = api_client.get(MINE_URL)
        assert resp.status_code == status.HTTP_200_OK
        ids = [d["id"] for d in resp.data["results"]]
        assert private_doc.id not in ids
