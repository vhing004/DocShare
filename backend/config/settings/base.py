from datetime import timedelta
from pathlib import Path

from celery.schedules import crontab
from decouple import Csv, config

# ==============================================================================
# ĐƯỜNG DẪN GỐC
# ==============================================================================
BASE_DIR = Path(__file__).resolve().parent.parent.parent

# ==============================================================================
# BẢO MẬT CƠ BẢN
# ==============================================================================
SECRET_KEY = config("SECRET_KEY")
DEBUG = config("DEBUG", default=False, cast=bool)
ALLOWED_HOSTS = config("ALLOWED_HOSTS", default="localhost,127.0.0.1", cast=Csv())

# ==============================================================================
# ỨNG DỤNG
# ==============================================================================
DJANGO_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.sites",
    "django.contrib.postgres",  # unaccent, pg_trgm cho tìm kiếm tiếng Việt
]

THIRD_PARTY_APPS = [
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "django_celery_results",
    "allauth",
    "allauth.account",
    "allauth.socialaccount",
    "allauth.socialaccount.providers.google",
]

LOCAL_APPS = [
    "apps.core",
    "apps.accounts",
    "apps.documents",
    "apps.imports",
    "apps.exams",
    "apps.attempts",
    "apps.moderation",
    "apps.notifications",
    "apps.ai",
]

AUTH_USER_MODEL = "accounts.User"

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",  # phải đặt trước CommonMiddleware
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "allauth.account.middleware.AccountMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# ==============================================================================
# CƠ SỞ DỮ LIỆU (PostgreSQL)
# ==============================================================================
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": config("DB_NAME", default="docshare"),
        "USER": config("DB_USER", default="docshare"),
        "PASSWORD": config("DB_PASSWORD", default="docshare_dev"),
        "HOST": config("DB_HOST", default="localhost"),
        "PORT": config("DB_PORT", default="5432"),
        "OPTIONS": {
            "connect_timeout": 10,
        },
        "TEST": {
            "NAME": "docshare_test",
        },
    }
}

# ==============================================================================
# XÁC THỰC MẬT KHẨU
# ==============================================================================
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 8},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# ==============================================================================
# QUỐC TẾ HOÁ
# ==============================================================================
LANGUAGE_CODE = "vi"
TIME_ZONE = "Asia/Ho_Chi_Minh"
USE_I18N = True
USE_TZ = True

# ==============================================================================
# FILE TĨNH VÀ MEDIA
# ==============================================================================
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# ==============================================================================
# DJANGO REST FRAMEWORK
# ==============================================================================
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
    ],
    # Rate limiting: điều chỉnh theo vai trò ở từng view
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": "30/min",
        "user": "120/min",
        # Custom scopes (dùng trong từng view)
        "login": "5/min",
        "register": "3/min",
        "upload": "10/hour",
        "ai_request": "10/min",
        "report": "10/hour",
    },
}

# ==============================================================================
# JWT
# ==============================================================================
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
    "AUTH_COOKIE": "refresh_token",  # refresh token trong HttpOnly cookie
    "AUTH_COOKIE_HTTP_ONLY": True,
    "AUTH_COOKIE_SECURE": not DEBUG,
    "AUTH_COOKIE_SAMESITE": "Lax",
}

# ==============================================================================
# CORS
# ==============================================================================
CORS_ALLOWED_ORIGINS = config(
    "CORS_ALLOWED_ORIGINS",
    default="http://localhost:3000",
    cast=Csv(),
)
CORS_ALLOW_CREDENTIALS = True  # cho phép cookie (refresh token)

# ==============================================================================
# REDIS & CACHE
# ==============================================================================
REDIS_URL = config("REDIS_URL", default="redis://localhost:6379/0")

CACHES = {
    "default": {
        "BACKEND": "django_redis.cache.RedisCache",
        "LOCATION": REDIS_URL,
        "OPTIONS": {
            "CLIENT_CLASS": "django_redis.client.DefaultClient",
            "IGNORE_EXCEPTIONS": True,  # cache lỗi không crash app
        },
        "TIMEOUT": 300,  # 5 phút mặc định
        "KEY_PREFIX": "docshare",
    }
}

# ==============================================================================
# CELERY
# ==============================================================================
CELERY_BROKER_URL = config("CELERY_BROKER_URL", default=REDIS_URL)
CELERY_RESULT_BACKEND = "django-db"  # lưu kết quả task vào PostgreSQL
CELERY_CACHE_BACKEND = "default"
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_TIMEZONE = "Asia/Ho_Chi_Minh"
CELERY_TASK_TRACK_STARTED = True
CELERY_TASK_TIME_LIMIT = 300  # hard limit 5 phút
CELERY_TASK_SOFT_TIME_LIMIT = 270  # soft limit 4.5 phút — task có thể dọn dẹp
CELERY_TASK_MAX_RETRIES = 3
CELERY_TASK_DEFAULT_RETRY_DELAY = 60  # thử lại sau 60 giây
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True
CELERY_BEAT_SCHEDULE = {
    "cleanup-temp-files-daily": {
        "task": "apps.documents.tasks.cleanup_temp_files_task",
        "schedule": crontab(hour=3, minute=0),
    },
}

# ==============================================================================
# FILE STORAGE (MinIO / S3-compatible)
# ==============================================================================
AWS_ACCESS_KEY_ID = config("MINIO_ACCESS_KEY", default="minioadmin")
AWS_SECRET_ACCESS_KEY = config("MINIO_SECRET_KEY", default="minioadmin123")
AWS_S3_ENDPOINT_URL = config("MINIO_ENDPOINT", default="http://localhost:9000")
MINIO_PUBLIC_ENDPOINT = config("MINIO_PUBLIC_ENDPOINT", default="") or AWS_S3_ENDPOINT_URL
AWS_S3_REGION_NAME = "us-east-1"
AWS_DEFAULT_ACL = None
AWS_S3_FILE_OVERWRITE = False
AWS_QUERYSTRING_AUTH = True  # bắt buộc — presigned URL cho file riêng tư
AWS_QUERYSTRING_EXPIRE = 3600  # presigned URL hết hạn sau 1 giờ
AWS_S3_VERIFY = False  # tắt SSL verification cho MinIO local

# Tên bucket (cấu hình tập trung)
STORAGE_BUCKET_PRIVATE = config("MINIO_BUCKET_PRIVATE", default="private-uploads")
STORAGE_BUCKET_PUBLIC = config("MINIO_BUCKET_PUBLIC", default="public-assets")
STORAGE_BUCKET_TEMP = config("MINIO_BUCKET_TEMP", default="temp-processing")
STORAGE_TEMP_TTL_HOURS = 24  # file tạm tự xóa sau 24 giờ

# ==============================================================================
# AI PROVIDER (LiteLLM)
# ==============================================================================
AI_DEFAULT_MODEL = config("AI_DEFAULT_MODEL", default="gemini/gemini-1.5-flash")
AI_COMPLEX_MODEL = config("AI_COMPLEX_MODEL", default="gemini/gemini-1.5-pro")
AI_API_KEY = config("GEMINI_API_KEY", default="")
AI_MAX_INPUT_TOKENS = 4000
AI_MAX_OUTPUT_TOKENS = 2000
AI_EXPLANATION_CACHE_TTL = 60 * 60 * 24 * 30  # cache lời giải 30 ngày
AI_BUDGET_ALERT_THRESHOLD_USD = 10.0  # cảnh báo khi vượt 10 USD/ngày
AI_BUDGET_HARD_LIMIT_USD = 20.0  # dừng khẩn cấp khi vượt 20 USD/ngày

# ==============================================================================
# GIỚI HẠN HỆ THỐNG (tập trung — không hardcode rải rác)
# ==============================================================================
LIMITS = {
    # Upload file
    "MAX_UPLOAD_SIZE_MB": config("MAX_UPLOAD_SIZE_MB", default=50, cast=int),
    "MAX_PDF_PAGES": config("MAX_PDF_PAGES", default=50, cast=int),
    "MAX_DOCX_SIZE_MB": config("MAX_DOCX_SIZE_MB", default=10, cast=int),
    "MAX_CONCURRENT_IMPORTS_PER_USER": config("MAX_CONCURRENT_IMPORTS", default=3, cast=int),
    # AI quota (token units mỗi ngày)
    "AI_DAILY_TOKENS_NEW_USER": config("AI_DAILY_TOKENS_NEW_USER", default=0, cast=int),
    "AI_DAILY_TOKENS_MEMBER": config("AI_DAILY_TOKENS_MEMBER", default=50_000, cast=int),
    "AI_DAILY_TOKENS_CONTRIBUTOR": config("AI_DAILY_TOKENS_CONTRIBUTOR", default=100_000, cast=int),
    "AI_DAILY_TOKENS_TEACHER": config("AI_DAILY_TOKENS_TEACHER", default=300_000, cast=int),
    # Độ tin cậy phân tích đề
    "CONFIDENCE_GREEN_THRESHOLD": 0.8,  # >= 0.8: xanh — tin cậy cao
    "CONFIDENCE_YELLOW_THRESHOLD": 0.5,  # >= 0.5: vàng — cần xem lại
    # < 0.5: đỏ — có vấn đề, bắt buộc sửa
    # Báo cáo vi phạm
    "AUTO_HIDE_REPORT_COUNT": 5,  # tự ẩn khi >= 5 báo cáo
}

# ==============================================================================
# EMAIL
# ==============================================================================
DEFAULT_FROM_EMAIL = config("DEFAULT_FROM_EMAIL", default="noreply@docshare.dev")
EMAIL_SUBJECT_PREFIX = "[DocShare] "

# ==============================================================================
# DJANGO-ALLAUTH & GOOGLE OAUTH2
# ==============================================================================
AUTHENTICATION_BACKENDS = [
    "django.contrib.auth.backends.ModelBackend",
    "allauth.account.auth_backends.AuthenticationBackend",
]
ACCOUNT_EMAIL_REQUIRED = True
ACCOUNT_EMAIL_VERIFICATION = "mandatory"
ACCOUNT_AUTHENTICATION_METHOD = "email"
ACCOUNT_USERNAME_REQUIRED = False
SOCIALACCOUNT_PROVIDERS = {
    "google": {
        "SCOPE": ["profile", "email"],
        "AUTH_PARAMS": {"access_type": "online"},
    }
}
SITE_ID = 1

GOOGLE_OAUTH_CLIENT_ID = config("GOOGLE_OAUTH_CLIENT_ID", default="")
FRONTEND_URL = config("FRONTEND_URL", default="http://localhost:3000")
