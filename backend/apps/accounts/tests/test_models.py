import pytest

from apps.accounts.models import User, UserProfile, UserRole


@pytest.mark.django_db
class TestAccountModels:
    """Kiểm tra User, UserProfile signal và phân cấp vai trò."""

    def test_create_user_auto_generates_username_and_profile(self):
        user = User.objects.create_user(email="HocSinh@Example.com", password="StrongPassword123!")

        assert user.email == "hocsinh@example.com"
        assert user.username.startswith("hocsinh")
        assert user.role == UserRole.MEMBER
        assert user.is_email_verified is False
        assert UserProfile.objects.filter(user=user).exists()

    def test_create_superuser_sets_admin_and_verified(self):
        admin = User.objects.create_superuser(
            email="admin@docshare.vn", password="AdminPassword123!"
        )

        assert admin.is_staff is True
        assert admin.is_superuser is True
        assert admin.is_email_verified is True
        assert admin.role == UserRole.ADMIN

    def test_role_hierarchy(self):
        member = User.objects.create_user(email="m@example.com", password="StrongPassword123!")
        contributor = User.objects.create_user(
            email="c@example.com", password="StrongPassword123!", role=UserRole.CONTRIBUTOR
        )
        moderator = User.objects.create_user(
            email="mod@example.com", password="StrongPassword123!", role=UserRole.MODERATOR
        )

        assert member.has_min_role(UserRole.GUEST) is True
        assert member.has_min_role(UserRole.MEMBER) is True
        assert member.has_min_role(UserRole.CONTRIBUTOR) is False

        assert contributor.has_min_role(UserRole.CONTRIBUTOR) is True
        assert contributor.has_min_role(UserRole.MODERATOR) is False

        assert moderator.has_min_role(UserRole.CONTRIBUTOR) is True
        assert moderator.has_min_role(UserRole.ADMIN) is False
