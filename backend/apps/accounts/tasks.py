import logging

from celery import shared_task
from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

logger = logging.getLogger(__name__)


def _build_user_token_params(user) -> tuple[str, str]:
    """Tạo cặp uid và token xác thực an toàn cho user."""
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    return uid, token


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def send_verification_email_task(self, user_id: int) -> bool:
    """Gửi email chứa liên kết xác thực tài khoản."""
    from apps.accounts.models import User

    try:
        user = User.objects.get(pk=user_id, is_active=True)
    except User.DoesNotExist:
        logger.warning("Không tìm thấy user_id=%s để gửi email xác thực", user_id)
        return False

    if user.is_email_verified:
        return True

    uid, token = _build_user_token_params(user)
    verify_url = f"{settings.FRONTEND_URL.rstrip('/')}/verify-email?uid={uid}&token={token}"
    subject = f"{settings.EMAIL_SUBJECT_PREFIX}Xác thực địa chỉ email"
    message = (
        f"Xin chào {user.display_name or user.email},\n\n"
        f"Vui lòng nhấn vào liên kết sau để xác thực email của bạn trên DocShare:\n"
        f"{verify_url}\n\n"
        f"Nếu bạn không thực hiện đăng ký này, hãy bỏ qua email này."
    )

    try:
        send_mail(subject, message, settings.DEFAULT_FROM_EMAIL, [user.email], fail_silently=False)
        return True
    except Exception as exc:
        logger.exception("Lỗi gửi email xác thực cho user_id=%s", user_id)
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def send_password_reset_email_task(self, user_id: int) -> bool:
    """Gửi email chứa liên kết đặt lại mật khẩu."""
    from apps.accounts.models import User

    try:
        user = User.objects.get(pk=user_id, is_active=True)
    except User.DoesNotExist:
        logger.warning("Không tìm thấy user_id=%s để gửi email reset password", user_id)
        return False

    uid, token = _build_user_token_params(user)
    reset_url = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?uid={uid}&token={token}"
    subject = f"{settings.EMAIL_SUBJECT_PREFIX}Đặt lại mật khẩu"
    message = (
        f"Xin chào {user.display_name or user.email},\n\n"
        f"Bạn đã yêu cầu đặt lại mật khẩu. Nhấn vào liên kết sau để tiếp tục:\n"
        f"{reset_url}\n\n"
        f"Liên kết chỉ có hiệu lực một lần. Nếu bạn không yêu cầu, hãy bỏ qua email này."
    )

    try:
        send_mail(subject, message, settings.DEFAULT_FROM_EMAIL, [user.email], fail_silently=False)
        return True
    except Exception as exc:
        logger.exception("Lỗi gửi email reset password cho user_id=%s", user_id)
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=2, default_retry_delay=30)
def send_suspicious_login_alert_task(self, user_id: int, ip_address: str, user_agent: str) -> bool:
    """Gửi cảnh báo khi phát hiện đăng nhập từ địa chỉ IP lạ."""
    from apps.accounts.models import User

    try:
        user = User.objects.get(pk=user_id, is_active=True)
    except User.DoesNotExist:
        return False

    subject = f"{settings.EMAIL_SUBJECT_PREFIX}Cảnh báo đăng nhập mới"
    message = (
        f"Xin chào {user.display_name or user.email},\n\n"
        f"Hệ thống vừa ghi nhận một lượt đăng nhập từ thiết bị/IP mới:\n"
        f"- IP: {ip_address or 'Không xác định'}\n"
        f"- Thiết bị: {user_agent or 'Không xác định'}\n\n"
        f"Nếu không phải bạn, hãy đổi mật khẩu và đăng xuất khỏi tất cả thiết bị ngay."
    )

    try:
        send_mail(subject, message, settings.DEFAULT_FROM_EMAIL, [user.email], fail_silently=False)
        return True
    except Exception as exc:
        logger.exception("Lỗi gửi email cảnh báo đăng nhập cho user_id=%s", user_id)
        raise self.retry(exc=exc)
