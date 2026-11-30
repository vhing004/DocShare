from unittest.mock import patch

import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIRequestFactory

from apps.documents.models import Document, DocumentVisibility
from apps.documents.permissions import (
    CanDownloadDocument,
    CanViewDocument,
    IsDocumentOwner,
)
from apps.documents.serializers import DocumentDetailSerializer, DocumentUploadSerializer
from apps.documents.services import MIME_PDF

User = get_user_model()


@pytest.fixture
def users(db):
    owner = User.objects.create_user(email="owner@example.com", password="Password123!")
    other = User.objects.create_user(email="other@example.com", password="Password123!")
    return owner, other


def _make_request(user):
    factory = APIRequestFactory()
    request = factory.get("/")
    request.user = user
    return request


@pytest.mark.django_db
class TestDocumentPermissions:
    def _make_doc(self, owner, visibility):
        return Document.objects.create(
            owner=owner,
            title=f"Doc {visibility}",
            visibility=visibility,
            file_path="1/doc.pdf",
            original_filename="doc.pdf",
            file_size=1024,
            mime_type=MIME_PDF,
            sha256_hash="0" * 64,
        )

    def test_is_document_owner(self, users):
        owner, other = users
        doc = self._make_doc(owner, DocumentVisibility.PUBLIC)
        perm = IsDocumentOwner()

        assert perm.has_object_permission(_make_request(owner), None, doc) is True
        assert perm.has_object_permission(_make_request(other), None, doc) is False
        assert perm.has_object_permission(_make_request(AnonymousUser()), None, doc) is False

    def test_can_view_public_and_link_only(self, users):
        owner, other = users
        perm = CanViewDocument()

        for vis in (DocumentVisibility.PUBLIC, DocumentVisibility.LINK_ONLY):
            doc = self._make_doc(owner, vis)
            assert perm.has_object_permission(_make_request(owner), None, doc) is True
            assert perm.has_object_permission(_make_request(other), None, doc) is True
            assert perm.has_object_permission(_make_request(AnonymousUser()), None, doc) is True

    def test_can_view_private(self, users):
        owner, other = users
        doc = self._make_doc(owner, DocumentVisibility.PRIVATE)
        perm = CanViewDocument()
        dl_perm = CanDownloadDocument()

        assert perm.has_object_permission(_make_request(owner), None, doc) is True
        assert perm.has_object_permission(_make_request(other), None, doc) is False
        assert perm.has_object_permission(_make_request(AnonymousUser()), None, doc) is False
        assert dl_perm.has_object_permission(_make_request(other), None, doc) is False


@pytest.mark.django_db
class TestDocumentSerializers:
    def test_upload_serializer_valid_pdf(self):
        uploaded = SimpleUploadedFile(
            "test.pdf",
            b"%PDF-1.4\nhello world\n%%EOF",
            content_type="application/pdf",
        )
        serializer = DocumentUploadSerializer(data={"file": uploaded, "title": "Tài liệu Test"})
        assert serializer.is_valid(), serializer.errors

    def test_upload_serializer_invalid_mime(self):
        fake = SimpleUploadedFile(
            "fake.pdf",
            b"not really a pdf",
            content_type="application/pdf",
        )
        serializer = DocumentUploadSerializer(data={"file": fake})
        assert serializer.is_valid() is False
        assert "file" in serializer.errors

    @patch("apps.documents.services.StorageService.get_presigned_url")
    def test_detail_serializer_includes_view_url_and_is_owner(self, mock_presign, users):
        owner, other = users
        mock_presign.return_value = "http://localhost:9000/signed"
        doc = Document.objects.create(
            owner=owner,
            title="Test Detail",
            visibility=DocumentVisibility.PUBLIC,
            file_path="1/test.pdf",
            original_filename="test.pdf",
            file_size=500,
            mime_type=MIME_PDF,
            sha256_hash="1" * 64,
        )

        # Với owner
        s_owner = DocumentDetailSerializer(doc, context={"request": _make_request(owner)})
        assert s_owner.data["view_url"] == "http://localhost:9000/signed"
        assert s_owner.data["is_owner"] is True

        # Với user khác
        s_other = DocumentDetailSerializer(doc, context={"request": _make_request(other)})
        assert s_other.data["is_owner"] is False
