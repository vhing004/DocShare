from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from apps.accounts.models import LoginHistory, User, UserProfile


class UserProfileSerializer(serializers.ModelSerializer):
    """Serializer thông tin hồ sơ mở rộng."""

    class Meta:
        model = UserProfile
        fields = [
            "bio",
            "school",
            "grade",
            "interested_subjects",
            "privacy_settings",
        ]


class UserSerializer(serializers.ModelSerializer):
    """Serializer đầy đủ thông tin tài khoản của chính người dùng."""

    profile = UserProfileSerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "display_name",
            "avatar_url",
            "role",
            "is_email_verified",
            "created_at",
            "updated_at",
            "profile",
        ]
        read_only_fields = fields


class PublicUserSerializer(serializers.ModelSerializer):
    """Serializer thông tin công khai của người dùng khác (tôn trọng cài đặt riêng tư)."""

    bio = serializers.SerializerMethodField()
    school = serializers.SerializerMethodField()
    grade = serializers.SerializerMethodField()
    interested_subjects = serializers.SerializerMethodField()
    is_private = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "display_name",
            "avatar_url",
            "role",
            "is_email_verified",
            "created_at",
            "is_private",
            "bio",
            "school",
            "grade",
            "interested_subjects",
        ]

    def _is_hidden(self, obj: User) -> bool:
        request = self.context.get("request")
        if request and request.user.is_authenticated and request.user.pk == obj.pk:
            return False
        profile = getattr(obj, "profile", None)
        if not profile:
            return False
        return profile.privacy_settings.get("profile_visibility") == "private"

    def get_is_private(self, obj: User) -> bool:
        return self._is_hidden(obj)

    def get_bio(self, obj: User) -> str:
        if self._is_hidden(obj):
            return ""
        return getattr(getattr(obj, "profile", None), "bio", "")

    def get_school(self, obj: User) -> str:
        if self._is_hidden(obj):
            return ""
        return getattr(getattr(obj, "profile", None), "school", "")

    def get_grade(self, obj: User) -> str:
        if self._is_hidden(obj):
            return ""
        return getattr(getattr(obj, "profile", None), "grade", "")

    def get_interested_subjects(self, obj: User) -> list[str]:
        if self._is_hidden(obj):
            return []
        return getattr(getattr(obj, "profile", None), "interested_subjects", [])


class RegisterSerializer(serializers.Serializer):
    """Đăng ký tài khoản mới bằng email và mật khẩu."""

    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    password_confirm = serializers.CharField(write_only=True)
    display_name = serializers.CharField(max_length=100, required=False, allow_blank=True)

    def validate_email(self, value: str) -> str:
        email = value.strip().lower()
        if User.objects.filter(email=email).exists():
            raise serializers.ValidationError("Email này đã được đăng ký.")
        return email

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value

    def validate(self, attrs: dict) -> dict:
        if attrs["password"] != attrs["password_confirm"]:
            raise serializers.ValidationError({"password_confirm": "Mật khẩu xác nhận không khớp."})
        return attrs

    def create(self, validated_data: dict) -> User:
        validated_data.pop("password_confirm")
        return User.objects.create_user(
            email=validated_data["email"],
            password=validated_data["password"],
            display_name=validated_data.get("display_name", "").strip(),
        )


class LoginSerializer(serializers.Serializer):
    """Đăng nhập bằng email và mật khẩu."""

    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs: dict) -> dict:
        email = attrs["email"].strip().lower()
        password = attrs["password"]
        request = self.context.get("request")

        user = authenticate(request=request, username=email, password=password)
        if not user:
            raise serializers.ValidationError("Email hoặc mật khẩu không chính xác.")
        if not user.is_active:
            raise serializers.ValidationError("Tài khoản đã bị vô hiệu hóa.")

        attrs["user"] = user
        return attrs


class GoogleAuthSerializer(serializers.Serializer):
    """Nhận Google ID Token (credential) từ frontend."""

    credential = serializers.CharField()


class VerifyEmailSerializer(serializers.Serializer):
    """Xác thực email từ uid và token."""

    uid = serializers.CharField()
    token = serializers.CharField()


class ForgotPasswordSerializer(serializers.Serializer):
    """Yêu cầu gửi email đặt lại mật khẩu."""

    email = serializers.EmailField()


class ResetPasswordSerializer(serializers.Serializer):
    """Đặt lại mật khẩu mới từ uid + token."""

    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=8)
    new_password_confirm = serializers.CharField(write_only=True)

    def validate_new_password(self, value: str) -> str:
        validate_password(value)
        return value

    def validate(self, attrs: dict) -> dict:
        if attrs["new_password"] != attrs["new_password_confirm"]:
            raise serializers.ValidationError(
                {"new_password_confirm": "Mật khẩu xác nhận không khớp."}
            )
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    """Đổi mật khẩu khi đang đăng nhập."""

    current_password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    new_password = serializers.CharField(write_only=True, min_length=8)
    new_password_confirm = serializers.CharField(write_only=True)

    def validate_new_password(self, value: str) -> str:
        user = self.context["request"].user
        validate_password(value, user=user)
        return value

    def validate(self, attrs: dict) -> dict:
        user = self.context["request"].user
        if user.has_usable_password():
            current = attrs.get("current_password") or ""
            if not user.check_password(current):
                raise serializers.ValidationError(
                    {"current_password": "Mật khẩu hiện tại không đúng."}
                )

        if attrs["new_password"] != attrs["new_password_confirm"]:
            raise serializers.ValidationError(
                {"new_password_confirm": "Mật khẩu xác nhận không khớp."}
            )
        return attrs


class UpdateMeSerializer(serializers.Serializer):
    """Cập nhật thông tin User và UserProfile cùng lúc."""

    display_name = serializers.CharField(max_length=100, required=False, allow_blank=True)
    avatar_url = serializers.URLField(
        max_length=500, required=False, allow_null=True, allow_blank=True
    )
    bio = serializers.CharField(max_length=500, required=False, allow_blank=True)
    school = serializers.CharField(max_length=150, required=False, allow_blank=True)
    grade = serializers.CharField(max_length=50, required=False, allow_blank=True)
    interested_subjects = serializers.ListField(
        child=serializers.CharField(max_length=50),
        max_length=20,
        required=False,
    )
    privacy_settings = serializers.DictField(required=False)

    def validate_privacy_settings(self, value: dict) -> dict:
        allowed_visibility = {"public", "private"}
        visibility = value.get("profile_visibility")
        if visibility is not None and visibility not in allowed_visibility:
            raise serializers.ValidationError(
                "profile_visibility chỉ nhận 'public' hoặc 'private'."
            )
        return value

    def update(self, instance: User, validated_data: dict) -> User:
        user_fields = []
        for field in ("display_name", "avatar_url"):
            if field in validated_data:
                val = validated_data[field]
                if field == "avatar_url" and val == "":
                    val = None
                setattr(instance, field, val)
                user_fields.append(field)
        if user_fields:
            instance.save(update_fields=user_fields)

        profile, _ = UserProfile.objects.get_or_create(user=instance)
        profile_fields = []
        for field in ("bio", "school", "grade", "interested_subjects"):
            if field in validated_data:
                setattr(profile, field, validated_data[field])
                profile_fields.append(field)
        if "privacy_settings" in validated_data:
            merged = {**profile.privacy_settings, **validated_data["privacy_settings"]}
            profile.privacy_settings = merged
            profile_fields.append("privacy_settings")
        if profile_fields:
            profile.save(update_fields=profile_fields)

        instance.refresh_from_db()
        return instance


class DeleteAccountSerializer(serializers.Serializer):
    """Xác nhận xóa / ẩn danh tài khoản."""

    password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    mode = serializers.ChoiceField(choices=["anonymize", "delete"], default="anonymize")

    def validate(self, attrs: dict) -> dict:
        user = self.context["request"].user
        if user.has_usable_password():
            if not user.check_password(attrs.get("password") or ""):
                raise serializers.ValidationError({"password": "Mật khẩu xác nhận không đúng."})
        return attrs


class LoginHistorySerializer(serializers.ModelSerializer):
    """Serializer lịch sử đăng nhập."""

    class Meta:
        model = LoginHistory
        fields = ["id", "ip_address", "user_agent", "login_method", "is_suspicious", "created_at"]
        read_only_fields = fields
