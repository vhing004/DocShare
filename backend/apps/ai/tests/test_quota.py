from decimal import Decimal

import pytest
from django.core.cache import cache

from apps.accounts.models import User, UserRole
from apps.ai.services.quota import (
    check_global_budget,
    check_user_quota,
    get_daily_token_limit_for_user,
    get_global_budget_used_today,
    get_user_tokens_used_today,
    record_global_budget_usage,
    record_user_token_usage,
)


@pytest.mark.django_db
class TestAIQuotaService:
    def setup_method(self):
        cache.clear()

    def test_daily_token_limit_by_role_and_verification(self):
        unverified = User.objects.create_user(
            email="unverified@example.com",
            password="Password123!",
            role=UserRole.MEMBER,
            is_email_verified=False,
        )
        member = User.objects.create_user(
            email="member@example.com",
            password="Password123!",
            role=UserRole.MEMBER,
            is_email_verified=True,
        )
        contributor = User.objects.create_user(
            email="contrib@example.com",
            password="Password123!",
            role=UserRole.CONTRIBUTOR,
            is_email_verified=True,
        )
        admin = User.objects.create_user(
            email="admin@example.com",
            password="Password123!",
            role=UserRole.ADMIN,
            is_email_verified=True,
        )

        assert get_daily_token_limit_for_user(unverified) == 0
        assert get_daily_token_limit_for_user(member) == 50_000
        assert get_daily_token_limit_for_user(contributor) == 100_000
        assert get_daily_token_limit_for_user(admin) == 300_000

    def test_user_quota_tracking_and_limit_enforcement(self, settings):
        settings.LIMITS = {**settings.LIMITS, "AI_DAILY_TOKENS_MEMBER": 1000}
        user = User.objects.create_user(
            email="quota@example.com",
            password="Password123!",
            role=UserRole.MEMBER,
            is_email_verified=True,
        )

        allowed, used, limit = check_user_quota(user)
        assert allowed is True
        assert used == 0
        assert limit == 1000

        record_user_token_usage(user.id, 600)
        assert get_user_tokens_used_today(user.id) == 600
        assert check_user_quota(user)[0] is True

        record_user_token_usage(user.id, 400)
        allowed, used, limit = check_user_quota(user)
        assert allowed is False
        assert used == 1000
        assert limit == 1000

    def test_global_daily_budget_hard_limit(self, settings):
        settings.AI_BUDGET_ALERT_THRESHOLD_USD = 5.0
        settings.AI_BUDGET_HARD_LIMIT_USD = 10.0

        assert check_global_budget()[0] is True
        record_global_budget_usage(Decimal("6.50"))
        assert get_global_budget_used_today() == Decimal("6.500000")
        assert check_global_budget()[0] is True

        record_global_budget_usage(Decimal("3.50"))
        allowed, used_usd, hard_limit = check_global_budget()
        assert allowed is False
        assert used_usd == Decimal("10.000000")
        assert hard_limit == Decimal("10.0")
