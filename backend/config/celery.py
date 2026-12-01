import os

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")

app = Celery("docshare")

# Đọc config từ Django settings, namespace CELERY_ để tránh xung đột
app.config_from_object("django.conf:settings", namespace="CELERY")

# Tự động tìm tasks.py trong mọi app được cài đặt
app.autodiscover_tasks()

# Task routing: 3 mức priority
# high  → email xác thực, thông báo quan trọng
# default → xử lý file, gọi AI
# low   → chấm lại bài hàng loạt, thống kê
app.conf.task_routes = {
    "apps.accounts.tasks.*": {"queue": "high"},
    "apps.notifications.tasks.*": {"queue": "high"},
    "apps.documents.tasks.*": {"queue": "default"},
    "apps.imports.tasks.*": {"queue": "default"},
    "apps.ai.tasks.*": {"queue": "default"},
    "apps.attempts.tasks.*": {"queue": "low"},
}


@app.task(bind=True, ignore_result=True)
def debug_task(self):
    """Task test: celery -A config.celery call config.celery.debug_task"""
    print(f"Request: {self.request!r}")
