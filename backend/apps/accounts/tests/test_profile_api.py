import pytest
from django.core.cache import cache
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import User


@pytest.mark.django_db
class TestProfileAPI:
    """Kiểm tra API hồ sơ cá nhân, riêng tư, đổi mật khẩu và xóa tài khoản."""

    def setup_method(self):
        cache.clear()
        self.client = APIClient()
        self.user = User.objects.create_user(
            email="profile@example.com",
            password="StrongPassword123!",
            display_name="Minh Anh",
            is_email_verified=True,
        )
        self.client.force_authenticate(user=self.user)

    def test_get_and_update_me(self):
        res = self.client.patch(
            reverse("user-me"),
            {
                "display_name": "Minh Anh 12A1",
                "bio": "Ôn thi THPT Quốc gia",
                "school": "THPT Chu Văn An",
                "grade": "Lớp 12",
                "interested_subjects": ["Toán", "Vật lý"],
                "privacy_settings": {"profile_visibility": "private"},
            },
            format="json",
        )

        assert res.status_code == 200
        assert res.data["display_name"] == "Minh Anh 12A1"
        assert res.data["profile"]["school"] == "THPT Chu Văn An"
        assert res.data["profile"]["privacy_settings"]["profile_visibility"] == "private"

        # Người khác xem trang cá nhân khi đặt private -> ẩn thông tin chi tiết
        anon_client = APIClient()
        pub_res = anon_client.get(reverse("user-public-detail", kwargs={"user_id": self.user.pk}))
        assert pub_res.status_code == 200
        assert pub_res.data["is_private"] is True
        assert pub_res.data["bio"] == ""
        assert pub_res.data["school"] == ""

    def test_change_password(self):
        res = self.client.post(
            reverse("auth-change-password"),
            {
                "current_password": "StrongPassword123!",
                "new_password": "EvenStrongerPassword999!",
                "new_password_confirm": "EvenStrongerPassword999!",
            },
            format="json",
        )

        assert res.status_code == 200
        assert "access" in res.data
        self.user.refresh_from_db()
        assert self.user.check_password("EvenStrongerPassword999!") is True

    def test_delete_account_anonymize(self):
        res = self.client.delete(
            reverse("user-delete-account"),
            {"password": "StrongPassword123!", "mode": "anonymize"},
            format="json",
        )

        assert res.status_code == 200
        self.user.refresh_from_db()
        assert self.user.is_active is False
        assert self.user.is_anonymized is True
        assert self.user.email.endswith("@anonymized.local")
