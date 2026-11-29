import json
import logging
import urllib.error
import urllib.parse
import urllib.request
import uuid

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.utils import timezone
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import LoginHistory, User, UserProfile
from apps.accounts.tasks import send_suspicious_login_alert_task

logger = logging.getLogger(__name__)


class GoogleAuthError(Exception):
    """Lỗi khi xác thực Google OAuth2."""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def get_client_ip(request) -> str | None:
    """Lấy IP thực của client từ header X-Forwarded-For hoặc REMOTE_ADDR."""
    x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if x_forwarded_for:
        return x_forwarded_for.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def record_login_history(user: User, request, login_method: str) -> LoginHistory:
    """Ghi nhận lịch sử đăng nhập và phát hiện IP lạ so với 10 lần gần nhất."""
    ip_address = get_client_ip(request)
    user_agent = (request.META.get("HTTP_USER_AGENT") or "")[:500]

    recent_ips = list(
        LoginHistory.objects.filter(user=user)
        .exclude(ip_address__isnull=True)
        .values_list("ip_address", flat=True)[:10]
    )
    is_suspicious = bool(recent_ips and ip_address and ip_address not in recent_ips)

    history = LoginHistory.objects.create(
        user=user,
        ip_address=ip_address,
        user_agent=user_agent,
        login_method=login_method,
        is_suspicious=is_suspicious,
    )

    if is_suspicious:
        try:
            send_suspicious_login_alert_task.delay(user.pk, ip_address or "", user_agent)
        except Exception:
            logger.warning("Không thể đẩy task cảnh báo đăng nhập vào Celery")

    return history


def issue_jwt_tokens(user: User) -> dict[str, str]:
    """Tạo cặp JWT access & refresh token cho user."""
    refresh = RefreshToken.for_user(user)
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
    }


def set_refresh_cookie(response, refresh_token: str) -> None:
    """Gắn refresh token vào HttpOnly cookie theo cấu hình SIMPLE_JWT."""
    jwt_conf = settings.SIMPLE_JWT
    max_age = int(jwt_conf["REFRESH_TOKEN_LIFETIME"].total_seconds())
    response.set_cookie(
        key=jwt_conf.get("AUTH_COOKIE", "refresh_token"),
        value=refresh_token,
        max_age=max_age,
        httponly=jwt_conf.get("AUTH_COOKIE_HTTP_ONLY", True),
        secure=jwt_conf.get("AUTH_COOKIE_SECURE", not settings.DEBUG),
        samesite=jwt_conf.get("AUTH_COOKIE_SAMESITE", "Lax"),
        path="/api/auth/",
    )


def clear_refresh_cookie(response) -> None:
    """Xóa HttpOnly cookie chứa refresh token."""
    jwt_conf = settings.SIMPLE_JWT
    response.delete_cookie(
        key=jwt_conf.get("AUTH_COOKIE", "refresh_token"),
        path="/api/auth/",
        samesite=jwt_conf.get("AUTH_COOKIE_SAMESITE", "Lax"),
    )


def decode_uid_and_verify_token(uid: str, token: str) -> User | None:
    """Giải mã uid base64 và kiểm tra token hợp lệ."""
    try:
        user_id = force_str(urlsafe_base64_decode(uid))
        user = User.objects.get(pk=user_id, is_active=True)
    except (TypeError, ValueError, OverflowError, User.DoesNotExist):
        return None

    if not default_token_generator.check_token(user, token):
        return None
    return user


def revoke_all_user_tokens(user: User) -> int:
    """Thu hồi (blacklist) toàn bộ refresh token đang còn hiệu lực của user."""
    tokens = OutstandingToken.objects.filter(user=user)
    revoked_count = 0
    for token in tokens:
        _, created = BlacklistedToken.objects.get_or_create(token=token)
        if created:
            revoked_count += 1
    return revoked_count


def verify_google_id_token(credential: str) -> dict:
    """Xác thực Google ID Token thông qua endpoint tokeninfo của Google."""
    client_id = getattr(settings, "GOOGLE_OAUTH_CLIENT_ID", "")
    if not client_id:
        raise GoogleAuthError(
            "Đăng nhập Google chưa được cấu hình trên máy chủ.",
            status_code=503,
        )

    query = urllib.parse.urlencode({"id_token": credential})
    url = f"https://oauth2.googleapis.com/tokeninfo?{query}"

    try:
        with urllib.request.urlopen(url, timeout=8) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raise GoogleAuthError(
            "Google token không hợp lệ hoặc đã hết hạn.", status_code=400
        ) from exc
    except Exception as exc:
        logger.exception("Lỗi kết nối Google tokeninfo")
        raise GoogleAuthError(
            "Không thể kết nối máy chủ Google để xác thực.", status_code=502
        ) from exc

    if payload.get("aud") != client_id:
        raise GoogleAuthError("Google token không khớp ứng dụng.", status_code=400)

    if payload.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise GoogleAuthError("Nguồn phát hành Google token không hợp lệ.", status_code=400)

    if not payload.get("email"):
        raise GoogleAuthError("Không lấy được email từ tài khoản Google.", status_code=400)

    return payload


def get_or_create_google_user(payload: dict) -> User:
    """Tìm hoặc tạo mới tài khoản từ dữ liệu Google đã xác thực."""
    email = payload["email"].strip().lower()
    email_verified = str(payload.get("email_verified", "")).lower() == "true"
    display_name = (payload.get("name") or "")[:100]
    avatar_url = payload.get("picture")

    user = User.objects.filter(email=email).first()
    if user:
        if not user.is_active:
            raise GoogleAuthError("Tài khoản đã bị vô hiệu hóa.", status_code=403)
        updated_fields: list[str] = []
        if email_verified and not user.is_email_verified:
            user.is_email_verified = True
            user.email_verified_at = timezone.now()
            updated_fields.extend(["is_email_verified", "email_verified_at"])
        if avatar_url and not user.avatar_url:
            user.avatar_url = avatar_url
            updated_fields.append("avatar_url")
        if updated_fields:
            user.save(update_fields=updated_fields)
        return user

    user = User.objects.create_user(
        email=email,
        password=None,
        display_name=display_name,
        avatar_url=avatar_url,
        is_email_verified=email_verified,
        email_verified_at=timezone.now() if email_verified else None,
    )
    return user


def deactivate_or_anonymize_user(user: User, mode: str = "anonymize") -> None:
    """Xóa mềm / ẩn danh tài khoản theo lựa chọn của người dùng."""
    revoke_all_user_tokens(user)

    profile, _ = UserProfile.objects.get_or_create(user=user)
    profile.bio = ""
    profile.school = ""
    profile.grade = ""
    profile.interested_subjects = []
    profile.privacy_settings = {"profile_visibility": "private", "email_notifications": False}
    profile.save()

    if mode == "anonymize":
        anon_suffix = uuid.uuid4().hex[:8]
        user.email = f"deleted_{user.pk}_{anon_suffix}@anonymized.local"
        user.username = f"deleted_{user.pk}_{anon_suffix}"
        user.display_name = "Người dùng ẩn danh"
        user.avatar_url = None
        user.is_anonymized = True

    user.is_active = False
    user.set_unusable_password()
    user.save()
