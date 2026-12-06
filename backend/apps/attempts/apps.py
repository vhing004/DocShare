from django.apps import AppConfig


class AttemptsConfig(AppConfig):
    """Cấu hình app quản lý lượt làm bài và chấm điểm."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.attempts"
    verbose_name = "Làm bài & Chấm điểm"
