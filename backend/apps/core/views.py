import redis as redis_lib
from django.conf import settings
from django.db import connection
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@api_view(["GET"])
@permission_classes([AllowAny])
def health_check(request):
    """
    Kiểm tra trạng thái toàn hệ thống.

    GET /api/health/
    Response: {"status": "ok"|"degraded", "db": "ok"|"error: ...", "redis": "ok"|"error: ...", "celery": "ok"|"..."}
    """
    result = {
        "status": "ok",
        "db": "ok",
        "redis": "ok",
        "celery": "ok",
    }

    # Kiểm tra PostgreSQL
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
    except Exception as e:
        result["db"] = f"error: {e}"
        result["status"] = "degraded"

    # Kiểm tra Redis
    try:
        r = redis_lib.from_url(settings.REDIS_URL, socket_connect_timeout=2)
        r.ping()
    except Exception as e:
        result["redis"] = f"error: {e}"
        result["status"] = "degraded"

    # Kiểm tra Celery workers (timeout ngắn, không block lâu)
    try:
        from config.celery import app as celery_app

        inspect = celery_app.control.inspect(timeout=1.5)
        workers = inspect.ping()
        if not workers:
            result["celery"] = "no workers running"
        # Không đánh dấu degraded khi worker chưa start — có thể đang khởi động
    except Exception as e:
        result["celery"] = f"error: {e}"

    status_code = 200 if result["status"] == "ok" else 503
    return Response(result, status=status_code)
