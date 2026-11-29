import logging

from django.conf import settings
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import LoginHistory, User
from apps.accounts.serializers import (
    ChangePasswordSerializer,
    DeleteAccountSerializer,
    ForgotPasswordSerializer,
    GoogleAuthSerializer,
    LoginHistorySerializer,
    LoginSerializer,
    PublicUserSerializer,
    RegisterSerializer,
    ResetPasswordSerializer,
    UpdateMeSerializer,
    UserSerializer,
    VerifyEmailSerializer,
)
from apps.accounts.services import (
    GoogleAuthError,
    clear_refresh_cookie,
    deactivate_or_anonymize_user,
    decode_uid_and_verify_token,
    get_or_create_google_user,
    issue_jwt_tokens,
    record_login_history,
    revoke_all_user_tokens,
    set_refresh_cookie,
    verify_google_id_token,
)
from apps.accounts.tasks import send_password_reset_email_task, send_verification_email_task

logger = logging.getLogger(__name__)


def _enqueue_task(task, *args) -> None:
    """Đẩy task vào Celery an toàn (không làm hỏng request nếu broker tạm lỗi)."""
    try:
        task.delay(*args)
    except Exception:
        logger.warning("Không thể gửi task %s vào Celery", getattr(task, "name", task))


class RegisterView(APIView):
    """POST /api/auth/register/ — Đăng ký tài khoản mới và gửi email xác thực."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "register"

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        _enqueue_task(send_verification_email_task, user.pk)

        tokens = issue_jwt_tokens(user)
        response = Response(
            {
                "access": tokens["access"],
                "user": UserSerializer(user).data,
                "message": "Đăng ký thành công. Vui lòng kiểm tra email để xác thực tài khoản.",
            },
            status=status.HTTP_201_CREATED,
        )
        set_refresh_cookie(response, tokens["refresh"])
        return response


class LoginView(APIView):
    """POST /api/auth/login/ — Đăng nhập email/mật khẩu, trả access token + cookie refresh."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]

        record_login_history(user, request, LoginHistory.LoginMethod.EMAIL)
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])

        tokens = issue_jwt_tokens(user)
        response = Response(
            {
                "access": tokens["access"],
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )
        set_refresh_cookie(response, tokens["refresh"])
        return response


class CookieTokenRefreshView(APIView):
    """POST /api/auth/token/refresh/ — Đổi refresh_token trong HttpOnly cookie lấy access mới."""

    permission_classes = [AllowAny]

    def post(self, request):
        cookie_name = settings.SIMPLE_JWT.get("AUTH_COOKIE", "refresh_token")
        raw_refresh = request.COOKIES.get(cookie_name) or request.data.get("refresh")

        if not raw_refresh:
            return Response(
                {"detail": "Không tìm thấy refresh token."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        try:
            refresh = RefreshToken(raw_refresh)
            user_id = refresh.get("user_id")
            user = User.objects.filter(pk=user_id, is_active=True).first()
            if not user:
                return Response(
                    {"detail": "Tài khoản không hợp lệ hoặc đã bị khóa."},
                    status=status.HTTP_401_UNAUTHORIZED,
                )

            access_token = str(refresh.access_token)

            # Rotate refresh token nếu bật ROTATE_REFRESH_TOKENS
            new_refresh_str = None
            if settings.SIMPLE_JWT.get("ROTATE_REFRESH_TOKENS", False):
                if settings.SIMPLE_JWT.get("BLACKLIST_AFTER_ROTATION", False):
                    try:
                        refresh.blacklist()
                    except AttributeError:
                        pass
                new_refresh = RefreshToken.for_user(user)
                access_token = str(new_refresh.access_token)
                new_refresh_str = str(new_refresh)

            response = Response({"access": access_token}, status=status.HTTP_200_OK)
            if new_refresh_str:
                set_refresh_cookie(response, new_refresh_str)
            return response
        except TokenError:
            response = Response(
                {"detail": "Phiên đăng nhập đã hết hạn hoặc không hợp lệ."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            clear_refresh_cookie(response)
            return response


class LogoutView(APIView):
    """POST /api/auth/logout/ — Blacklist refresh token hiện tại và xóa cookie."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        cookie_name = settings.SIMPLE_JWT.get("AUTH_COOKIE", "refresh_token")
        raw_refresh = request.COOKIES.get(cookie_name) or request.data.get("refresh")

        if raw_refresh:
            try:
                token = RefreshToken(raw_refresh)
                token.blacklist()
            except TokenError:
                pass

        response = Response({"message": "Đã đăng xuất thành công."}, status=status.HTTP_200_OK)
        clear_refresh_cookie(response)
        return response


class LogoutAllView(APIView):
    """POST /api/auth/logout-all/ — Thu hồi toàn bộ phiên đăng nhập trên mọi thiết bị."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        revoked_count = revoke_all_user_tokens(request.user)
        response = Response(
            {
                "message": "Đã đăng xuất khỏi tất cả thiết bị.",
                "revoked_sessions": revoked_count,
            },
            status=status.HTTP_200_OK,
        )
        clear_refresh_cookie(response)
        return response


class GoogleAuthView(APIView):
    """POST /api/auth/google/ — Đăng nhập nhanh bằng Google ID Token."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        serializer = GoogleAuthSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            payload = verify_google_id_token(serializer.validated_data["credential"])
            user = get_or_create_google_user(payload)
        except GoogleAuthError as exc:
            return Response({"detail": exc.message}, status=exc.status_code)

        record_login_history(user, request, LoginHistory.LoginMethod.GOOGLE)
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])

        tokens = issue_jwt_tokens(user)
        response = Response(
            {
                "access": tokens["access"],
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )
        set_refresh_cookie(response, tokens["refresh"])
        return response


class VerifyEmailView(APIView):
    """POST /api/auth/verify-email/ — Xác thực địa chỉ email từ liên kết."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = VerifyEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = decode_uid_and_verify_token(
            serializer.validated_data["uid"],
            serializer.validated_data["token"],
        )
        if not user:
            return Response(
                {"detail": "Liên kết xác thực không hợp lệ hoặc đã hết hạn."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not user.is_email_verified:
            user.is_email_verified = True
            user.email_verified_at = timezone.now()
            user.save(update_fields=["is_email_verified", "email_verified_at"])

        return Response({"message": "Xác thực email thành công."}, status=status.HTTP_200_OK)


class ResendVerificationView(APIView):
    """POST /api/auth/resend-verification/ — Gửi lại email xác thực."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "register"

    def post(self, request):
        if request.user.is_email_verified:
            return Response(
                {"message": "Email của bạn đã được xác thực trước đó."},
                status=status.HTTP_200_OK,
            )

        _enqueue_task(send_verification_email_task, request.user.pk)
        return Response(
            {"message": "Đã gửi lại email xác thực. Vui lòng kiểm tra hộp thư."},
            status=status.HTTP_200_OK,
        )


class ForgotPasswordView(APIView):
    """POST /api/auth/password/forgot/ — Gửi email đặt lại mật khẩu."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "register"

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()

        user = User.objects.filter(email=email, is_active=True).first()
        if user:
            _enqueue_task(send_password_reset_email_task, user.pk)

        # Luôn trả 200 để tránh dò tìm email tồn tại trong hệ thống
        return Response(
            {"message": "Nếu email tồn tại, liên kết đặt lại mật khẩu đã được gửi."},
            status=status.HTTP_200_OK,
        )


class ResetPasswordView(APIView):
    """POST /api/auth/password/reset/ — Đặt lại mật khẩu mới bằng token."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = decode_uid_and_verify_token(
            serializer.validated_data["uid"],
            serializer.validated_data["token"],
        )
        if not user:
            return Response(
                {"detail": "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        revoke_all_user_tokens(user)

        return Response(
            {"message": "Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại."},
            status=status.HTTP_200_OK,
        )


class ChangePasswordView(APIView):
    """POST /api/auth/password/change/ — Đổi mật khẩu khi đang đăng nhập."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)

        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        revoke_all_user_tokens(request.user)

        # Cấp phiên mới cho thiết bị hiện tại để không bị văng ngay lập tức
        tokens = issue_jwt_tokens(request.user)
        response = Response(
            {
                "access": tokens["access"],
                "message": "Đổi mật khẩu thành công.",
            },
            status=status.HTTP_200_OK,
        )
        set_refresh_cookie(response, tokens["refresh"])
        return response


class MeView(APIView):
    """GET / PATCH /api/users/me/ — Xem và cập nhật hồ sơ cá nhân."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data, status=status.HTTP_200_OK)

    def patch(self, request):
        serializer = UpdateMeSerializer(instance=request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSerializer(user).data, status=status.HTTP_200_OK)


class DeleteAccountView(APIView):
    """DELETE /api/users/me/delete-account/ — Yêu cầu xóa hoặc ẩn danh tài khoản."""

    permission_classes = [IsAuthenticated]

    def delete(self, request):
        serializer = DeleteAccountSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)

        mode = serializer.validated_data["mode"]
        deactivate_or_anonymize_user(request.user, mode=mode)

        response = Response(
            {"message": "Tài khoản đã được xử lý theo yêu cầu."},
            status=status.HTTP_200_OK,
        )
        clear_refresh_cookie(response)
        return response


class LoginHistoryView(APIView):
    """GET /api/users/me/login-history/ — Xem 20 lượt đăng nhập gần nhất."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        histories = LoginHistory.objects.filter(user=request.user)[:20]
        return Response(
            LoginHistorySerializer(histories, many=True).data, status=status.HTTP_200_OK
        )


class PublicUserDetailView(APIView):
    """GET /api/users/<id>/ — Xem trang cá nhân công khai."""

    permission_classes = [AllowAny]

    def get(self, request, user_id: int):
        user = get_object_or_404(User.objects.select_related("profile"), pk=user_id, is_active=True)
        return Response(
            PublicUserSerializer(user, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )
