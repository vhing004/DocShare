from django.apps import AppConfig


class AccountsConfig(AppConfig):
    """Cấu hình app accounts và đăng ký signals."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.accounts"
    verbose_name = "Tài khoản & Phân quyền"

    def ready(self) -> None:
        from django.db.models.signals import post_save

        from apps.accounts.models import User, UserProfile

        def create_user_profile(sender, instance: User, created: bool, **kwargs) -> None:
            """Tự động tạo UserProfile khi tạo mới User."""
            if created:
                UserProfile.objects.get_or_create(user=instance)

        post_save.connect(create_user_profile, sender=User, weak=False)
