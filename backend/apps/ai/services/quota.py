import logging
from decimal import Decimal

from django.conf import settings
from django.core.cache import cache
from django.utils import timezone

from apps.accounts.models import UserRole

logger = logging.getLogger(__name__)

REDIS_COUNTER_TTL_SECONDS = 60 * 60 * 48  # giữ counter 48 giờ


def _today_key() -> str:
    return timezone.localdate().isoformat()


def get_user_daily_quota_key(user_id: int, date_str: str | None = None) -> str:
    return f"ai:quota:user:{user_id}:{date_str or _today_key()}"


def get_global_daily_budget_key(date_str: str | None = None) -> str:
    return f"ai:budget:daily:{date_str or _today_key()}"


def get_daily_token_limit_for_user(user) -> int:
    """Lấy hạn mức token mỗi ngày theo vai trò và trạng thái xác thực email."""
    limits = settings.LIMITS
    if not getattr(user, "is_authenticated", False):
        return 0
    if not getattr(user, "is_email_verified", False):
        return int(limits.get("AI_DAILY_TOKENS_NEW_USER", 0))

    role = getattr(user, "role", UserRole.GUEST)
    if role in (UserRole.ADMIN, UserRole.MODERATOR):
        return int(limits.get("AI_DAILY_TOKENS_TEACHER", 300_000))
    if role == UserRole.CONTRIBUTOR:
        return int(limits.get("AI_DAILY_TOKENS_CONTRIBUTOR", 100_000))
    if role == UserRole.MEMBER:
        return int(limits.get("AI_DAILY_TOKENS_MEMBER", 50_000))
    return int(limits.get("AI_DAILY_TOKENS_NEW_USER", 0))


def get_user_tokens_used_today(user_id: int) -> int:
    """Đọc số token người dùng đã tiêu thụ hôm nay từ Redis."""
    value = cache.get(get_user_daily_quota_key(user_id))
    try:
        return int(value or 0)
    except (TypeError, ValueError):
        return 0


def get_global_budget_used_today() -> Decimal:
    """Đọc tổng chi phí AI ước tính trong ngày (USD) từ Redis."""
    value = cache.get(get_global_daily_budget_key())
    if value is None:
        return Decimal("0")
    try:
        return Decimal(str(value))
    except Exception:
        return Decimal("0")


def get_quota_status(user) -> dict:
    """Trả về thông tin hạn mức AI hiện tại của người dùng."""
    daily_limit = get_daily_token_limit_for_user(user)
    used_today = get_user_tokens_used_today(user.id) if user.is_authenticated else 0
    remaining = max(0, daily_limit - used_today)
    return {
        "daily_limit": daily_limit,
        "used_today": used_today,
        "remaining": remaining,
        "is_email_verified": bool(getattr(user, "is_email_verified", False)),
    }


def check_user_quota(user) -> tuple[bool, int, int]:
    """Kiểm tra người dùng còn hạn mức token hôm nay không."""
    daily_limit = get_daily_token_limit_for_user(user)
    used_today = get_user_tokens_used_today(user.id)
    if daily_limit <= 0 or used_today >= daily_limit:
        return False, used_today, daily_limit
    return True, used_today, daily_limit


def check_global_budget() -> tuple[bool, Decimal, Decimal]:
    """Kiểm tra chi phí ngày toàn hệ thống có chạm hard limit chưa."""
    used_usd = get_global_budget_used_today()
    hard_limit = Decimal(str(settings.AI_BUDGET_HARD_LIMIT_USD))
    alert_threshold = Decimal(str(settings.AI_BUDGET_ALERT_THRESHOLD_USD))

    if used_usd >= hard_limit:
        return False, used_usd, hard_limit
    if used_usd >= alert_threshold:
        logger.warning(
            "Chi phí AI trong ngày (%.4f USD) đã vượt ngưỡng cảnh báo (%.2f USD).",
            used_usd,
            alert_threshold,
        )
    return True, used_usd, hard_limit


def record_user_token_usage(user_id: int, total_tokens: int) -> int:
    """Cộng dồn số token user đã sử dụng trong ngày."""
    if total_tokens <= 0:
        return get_user_tokens_used_today(user_id)
    key = get_user_daily_quota_key(user_id)
    current = get_user_tokens_used_today(user_id)
    updated = current + int(total_tokens)
    cache.set(key, updated, timeout=REDIS_COUNTER_TTL_SECONDS)
    return updated


def record_global_budget_usage(cost_usd: Decimal) -> Decimal:
    """Cộng dồn chi phí ước tính toàn hệ thống trong ngày (USD)."""
    if cost_usd <= 0:
        return get_global_budget_used_today()
    key = get_global_daily_budget_key()
    current = get_global_budget_used_today()
    updated = (current + cost_usd).quantize(Decimal("0.000001"))
    cache.set(key, str(updated), timeout=REDIS_COUNTER_TTL_SECONDS)
    return updated
