import uuid

from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models

from apps.core.models import TimeStampedModel


class UserRole(models.TextChoices):
    """5 vai trò người dùng theo đặc tả PROJECT.md mục 2.1."""

    GUEST = "guest", "Khách"
    MEMBER = "member", "Thành viên"
    CONTRIBUTOR = "contributor", "Người đóng góp uy tín"
    MODERATOR = "moderator", "Kiểm duyệt viên"
    ADMIN = "admin", "Quản trị viên"


# Thứ tự phân cấp vai trò để kiểm tra quyền tối thiểu
ROLE_HIERARCHY: dict[str, int] = {
    UserRole.GUEST: 0,
    UserRole.MEMBER: 1,
    UserRole.CONTRIBUTOR: 2,
    UserRole.MODERATOR: 3,
    UserRole.ADMIN: 4,
}


def default_privacy_settings() -> dict:
    """Cài đặt riêng tư mặc định cho hồ sơ mới."""
    return {
        "profile_visibility": "public",  # public | private
        "email_notifications": True,
    }


class UserManager(BaseUserManager):
    """Manager tùy chỉnh dùng email làm định danh chính."""

    use_in_migrations = True

    def _generate_unique_username(self, email: str) -> str:
        """Tạo username duy nhất từ prefix email."""
        prefix = email.split("@", 1)[0][:30] or "user"
        # Chỉ giữ ký tự hợp lệ
        clean_prefix = "".join(ch for ch in prefix if ch.isalnum() or ch in "._-") or "user"
        candidate = clean_prefix
        while self.model.objects.filter(username=candidate).exists():
            candidate = f"{clean_prefix[:20]}_{uuid.uuid4().hex[:6]}"
        return candidate

    def create_user(self, email: str, password: str | None = None, **extra_fields):
        """Tạo tài khoản thành viên thường."""
        if not email:
            raise ValueError("Email là bắt buộc.")
        email = self.normalize_email(email).lower()
        if not extra_fields.get("username"):
            extra_fields["username"] = self._generate_unique_username(email)
        if not extra_fields.get("display_name"):
            extra_fields["display_name"] = extra_fields["username"]

        user = self.model(email=email, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email: str, password: str | None = None, **extra_fields):
        """Tạo tài khoản quản trị viên."""
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        extra_fields.setdefault("is_email_verified", True)
        extra_fields.setdefault("role", UserRole.ADMIN)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser phải có is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser phải có is_superuser=True.")

        return self.create_user(email, password, **extra_fields)


class User(AbstractUser, TimeStampedModel):
    """Custom User model dùng email để đăng nhập."""

    email = models.EmailField(unique=True, db_index=True)
    username = models.CharField(max_length=150, unique=True)
    display_name = models.CharField(max_length=100, blank=True)
    avatar_url = models.URLField(max_length=500, null=True, blank=True)
    role = models.CharField(
        max_length=20,
        choices=UserRole.choices,
        default=UserRole.MEMBER,
        db_index=True,
    )
    is_email_verified = models.BooleanField(default=False)
    email_verified_at = models.DateTimeField(null=True, blank=True)
    is_anonymized = models.BooleanField(default=False)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []

    class Meta:
        db_table = "accounts_user"
        verbose_name = "Người dùng"
        verbose_name_plural = "Người dùng"

    def __str__(self) -> str:
        return self.email

    @property
    def role_level(self) -> int:
        """Trả về cấp bậc số của vai trò hiện tại."""
        return ROLE_HIERARCHY.get(self.role, 0)

    def has_min_role(self, min_role: str) -> bool:
        """Kiểm tra người dùng có đạt vai trò tối thiểu hay không."""
        if self.is_superuser:
            return True
        return self.role_level >= ROLE_HIERARCHY.get(min_role, 99)


class UserProfile(TimeStampedModel):
    """Hồ sơ cá nhân mở rộng của người dùng."""

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="profile")
    bio = models.TextField(max_length=500, blank=True)
    school = models.CharField(max_length=150, blank=True)
    grade = models.CharField(max_length=50, blank=True)
    interested_subjects = models.JSONField(default=list, blank=True)
    privacy_settings = models.JSONField(default=default_privacy_settings, blank=True)

    class Meta:
        db_table = "accounts_user_profile"
        verbose_name = "Hồ sơ người dùng"
        verbose_name_plural = "Hồ sơ người dùng"

    def __str__(self) -> str:
        return f"Hồ sơ: {self.user.email}"


class LoginHistory(TimeStampedModel):
    """Lịch sử đăng nhập phục vụ kiểm soát phiên và cảnh báo bất thường."""

    class LoginMethod(models.TextChoices):
        EMAIL = "email", "Email"
        GOOGLE = "google", "Google"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="login_history")
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=500, blank=True)
    login_method = models.CharField(
        max_length=20,
        choices=LoginMethod.choices,
        default=LoginMethod.EMAIL,
    )
    is_suspicious = models.BooleanField(default=False)

    class Meta:
        db_table = "accounts_login_history"
        ordering = ["-created_at"]
        verbose_name = "Lịch sử đăng nhập"
        verbose_name_plural = "Lịch sử đăng nhập"

    def __str__(self) -> str:
        return f"{self.user.email} ({self.login_method}) - {self.ip_address}"
