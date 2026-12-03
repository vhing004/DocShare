from django.apps import AppConfig


class ImportsConfig(AppConfig):
    """Cấu hình app imports (nhập đề thi từ PDF/DOCX)."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.imports"
    verbose_name = "Nhập đề thi"
