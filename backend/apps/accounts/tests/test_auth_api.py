from unittest.mock import patch

import pytest
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from django.urls import reverse
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework.test import APIClient

from apps.accounts.models import LoginHistory, User


@pytest.mark.django_db
class TestAuthAPI:
    """Kiểm tra toàn bộ luồng Auth API (JWT, cookie, Google, email, password)."""

    def setup_method(self):
        cache.clear()
        self.client = APIClient()

    @patch("apps.accounts.views.send_verification_email_task.delay")
    def test_register_success_sets_cookie_and_enqueues_email(self, mock_delay):
        res = self.client.post(
            reverse("auth-register"),
            {
                "email": "newuser@example.com",
                "password": "StrongPassword123!",
                "password_confirm": "StrongPassword123!",
                "display_name": "Nguyễn Văn A",
            },
            format="json",
        )

        assert res.status_code == 201
        assert "access" in res.data
        assert res.data["user"]["email"] == "newuser@example.com"
        assert res.data["user"]["display_name"] == "Nguyễn Văn A"
        assert "refresh_token" in res.cookies
        mock_delay.assert_called_once()

    def test_login_and_suspicious_ip_detection(self):
        user = User.objects.create_user(
            email="student@example.com",
            password="StrongPassword123!",
            is_email_verified=True,
        )

        # Lần 1 từ IP 10.0.0.1
        res1 = self.client.post(
            reverse("auth-login"),
            {"email": "student@example.com", "password": "StrongPassword123!"},
            format="json",
            REMOTE_ADDR="10.0.0.1",
        )
        assert res1.status_code == 200
        assert "access" in res1.data
        assert "refresh_token" in res1.cookies

        # Lần 2 từ IP khác -> đánh dấu is_suspicious
        with patch("apps.accounts.services.send_suspicious_login_alert_task.delay") as mock_alert:
            res2 = self.client.post(
                reverse("auth-login"),
                {"email": "student@example.com", "password": "StrongPassword123!"},
                format="json",
                REMOTE_ADDR="203.0.113.5",
            )
            assert res2.status_code == 200
            mock_alert.assert_called_once()

        latest = LoginHistory.objects.filter(user=user).first()
        assert latest is not None
        assert latest.is_suspicious is True

    def test_cookie_refresh_and_logout(self):
        User.objects.create_user(email="r@example.com", password="StrongPassword123!")
        login_res = self.client.post(
            reverse("auth-login"),
            {"email": "r@example.com", "password": "StrongPassword123!"},
            format="json",
        )
        access = login_res.data["access"]

        # Refresh token từ cookie đã lưu trong APIClient
        refresh_res = self.client.post(reverse("auth-token-refresh"))
        assert refresh_res.status_code == 200
        assert "access" in refresh_res.data

        # Đăng xuất
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        logout_res = self.client.post(reverse("auth-logout"))
        assert logout_res.status_code == 200

        # Refresh sau khi logout phải bị từ chối
        refresh_after = self.client.post(reverse("auth-token-refresh"))
        assert refresh_after.status_code == 401

    def test_verify_email_flow(self):
        user = User.objects.create_user(email="v@example.com", password="StrongPassword123!")
        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)

        res = self.client.post(
            reverse("auth-verify-email"),
            {"uid": uid, "token": token},
            format="json",
        )
        assert res.status_code == 200

        user.refresh_from_db()
        assert user.is_email_verified is True

    def test_forgot_and_reset_password_flow(self):
        user = User.objects.create_user(email="fp@example.com", password="OldPassword123!")

        with patch("apps.accounts.views.send_password_reset_email_task.delay") as mock_delay:
            forgot_res = self.client.post(
                reverse("auth-forgot-password"),
                {"email": "fp@example.com"},
                format="json",
            )
            assert forgot_res.status_code == 200
            mock_delay.assert_called_once_with(user.pk)

        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)
        reset_res = self.client.post(
            reverse("auth-reset-password"),
            {
                "uid": uid,
                "token": token,
                "new_password": "NewPassword456!",
                "new_password_confirm": "NewPassword456!",
            },
            format="json",
        )
        assert reset_res.status_code == 200

        user.refresh_from_db()
        assert user.check_password("NewPassword456!") is True

    @patch("apps.accounts.views.verify_google_id_token")
    def test_google_login_creates_verified_user(self, mock_verify):
        mock_verify.return_value = {
            "email": "googleuser@gmail.com",
            "email_verified": "true",
            "name": "Google User",
            "picture": "https://example.com/avatar.png",
        }

        res = self.client.post(
            reverse("auth-google"),
            {"credential": "fake-google-id-token"},
            format="json",
        )

        assert res.status_code == 200
        assert "access" in res.data
        assert res.data["user"]["is_email_verified"] is True
        assert "refresh_token" in res.cookies
