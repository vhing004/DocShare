from django.apps import AppConfig


class ModerationConfig(AppConfig):
    """Cấu hình app kiểm duyệt và báo cáo vi phạm."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.moderation"
    verbose_name = "Kiểm duyệt & Báo cáo"
