from django.urls import path

from apps.accounts.views import (
    ChangePasswordView,
    CookieTokenRefreshView,
    DeleteAccountView,
    ForgotPasswordView,
    GoogleAuthView,
    LoginHistoryView,
    LoginView,
    LogoutAllView,
    LogoutView,
    MeView,
    PublicUserDetailView,
    RegisterView,
    ResendVerificationView,
    ResetPasswordView,
    VerifyEmailView,
)

auth_urlpatterns = [
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("token/refresh/", CookieTokenRefreshView.as_view(), name="auth-token-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("logout-all/", LogoutAllView.as_view(), name="auth-logout-all"),
    path("google/", GoogleAuthView.as_view(), name="auth-google"),
    path("verify-email/", VerifyEmailView.as_view(), name="auth-verify-email"),
    path("resend-verification/", ResendVerificationView.as_view(), name="auth-resend-verification"),
    path("password/forgot/", ForgotPasswordView.as_view(), name="auth-forgot-password"),
    path("password/reset/", ResetPasswordView.as_view(), name="auth-reset-password"),
    path("password/change/", ChangePasswordView.as_view(), name="auth-change-password"),
]

user_urlpatterns = [
    path("me/", MeView.as_view(), name="user-me"),
    path("me/delete-account/", DeleteAccountView.as_view(), name="user-delete-account"),
    path("me/login-history/", LoginHistoryView.as_view(), name="user-login-history"),
    path("<int:user_id>/", PublicUserDetailView.as_view(), name="user-public-detail"),
]
