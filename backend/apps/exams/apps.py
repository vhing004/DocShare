from django.apps import AppConfig


class ExamsConfig(AppConfig):
    """Cấu hình app quản lý đề thi và câu hỏi đã xuất bản."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.exams"
    verbose_name = "Đề thi"
