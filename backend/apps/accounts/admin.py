from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from apps.accounts.models import LoginHistory, User, UserProfile


class UserProfileInline(admin.StackedInline):
    """Hiển thị hồ sơ ngay trong trang chi tiết User ở Django Admin."""

    model = UserProfile
    can_delete = False
    verbose_name_plural = "Hồ sơ cá nhân"


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    """Quản trị User với vai trò và trạng thái xác thực email."""

    inlines = [UserProfileInline]
    list_display = (
        "email",
        "display_name",
        "role",
        "is_email_verified",
        "is_active",
        "is_anonymized",
        "created_at",
    )
    list_filter = ("role", "is_email_verified", "is_active", "is_anonymized")
    search_fields = ("email", "username", "display_name")
    ordering = ("-created_at",)

    fieldsets = (
        (None, {"fields": ("email", "username", "password")}),
        ("Thông tin hiển thị", {"fields": ("display_name", "avatar_url")}),
        (
            "Phân quyền & Xác thực",
            {"fields": ("role", "is_email_verified", "email_verified_at", "is_anonymized")},
        ),
        (
            "Quyền hệ thống",
            {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")},
        ),
        ("Mốc thời gian", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": ("email", "display_name", "role", "password1", "password2"),
            },
        ),
    )


@admin.register(LoginHistory)
class LoginHistoryAdmin(admin.ModelAdmin):
    """Theo dõi lịch sử đăng nhập trong admin."""

    list_display = ("user", "login_method", "ip_address", "is_suspicious", "created_at")
    list_filter = ("login_method", "is_suspicious")
    search_fields = ("user__email", "ip_address")
    readonly_fields = (
        "user",
        "ip_address",
        "user_agent",
        "login_method",
        "is_suspicious",
        "created_at",
    )
