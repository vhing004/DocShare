from types import SimpleNamespace

import pytest
from rest_framework.test import APIRequestFactory

from apps.accounts.models import User, UserRole
from apps.accounts.permissions import (
    IsAdminRole,
    IsContributorOrAbove,
    IsEmailVerified,
    IsMemberOrAbove,
    IsModeratorOrAbove,
    IsOwnerOrModerator,
)


@pytest.mark.django_db
class TestAccountPermissions:
    """Kiểm tra các lớp phân quyền 5 vai trò và xác thực email."""

    def setup_method(self):
        self.factory = APIRequestFactory()

    def test_is_email_verified_permission(self):
        perm = IsEmailVerified()
        unverified = User.objects.create_user(email="u1@example.com", password="StrongPassword123!")
        verified = User.objects.create_user(
            email="u2@example.com", password="StrongPassword123!", is_email_verified=True
        )

        req1 = self.factory.get("/")
        req1.user = unverified
        assert perm.has_permission(req1, None) is False

        req2 = self.factory.get("/")
        req2.user = verified
        assert perm.has_permission(req2, None) is True

    def test_role_permissions(self):
        member = User.objects.create_user(email="m@example.com", password="StrongPassword123!")
        contributor = User.objects.create_user(
            email="c@example.com", password="StrongPassword123!", role=UserRole.CONTRIBUTOR
        )
        moderator = User.objects.create_user(
            email="mod@example.com", password="StrongPassword123!", role=UserRole.MODERATOR
        )
        admin = User.objects.create_user(
            email="a@example.com", password="StrongPassword123!", role=UserRole.ADMIN
        )

        req = self.factory.get("/")

        req.user = member
        assert IsMemberOrAbove().has_permission(req, None) is True
        assert IsContributorOrAbove().has_permission(req, None) is False

        req.user = contributor
        assert IsContributorOrAbove().has_permission(req, None) is True
        assert IsModeratorOrAbove().has_permission(req, None) is False

        req.user = moderator
        assert IsModeratorOrAbove().has_permission(req, None) is True
        assert IsAdminRole().has_permission(req, None) is False

        req.user = admin
        assert IsAdminRole().has_permission(req, None) is True

    def test_is_owner_or_moderator(self):
        perm = IsOwnerOrModerator()
        owner = User.objects.create_user(email="o@example.com", password="StrongPassword123!")
        other = User.objects.create_user(email="x@example.com", password="StrongPassword123!")
        mod = User.objects.create_user(
            email="mod@example.com", password="StrongPassword123!", role=UserRole.MODERATOR
        )

        obj = SimpleNamespace(user=owner)
        req = self.factory.patch("/")

        req.user = owner
        assert perm.has_object_permission(req, None, obj) is True

        req.user = other
        assert perm.has_object_permission(req, None, obj) is False

        req.user = mod
        assert perm.has_object_permission(req, None, obj) is True
