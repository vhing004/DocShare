from rest_framework.permissions import BasePermission

from apps.accounts.models import UserRole


class IsEmailVerified(BasePermission):
    """Chỉ cho phép tài khoản đã xác thực email (theo PROJECT.md mục 5.2)."""

    message = "Tài khoản cần xác thực email để thực hiện thao tác này."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(user and user.is_authenticated and user.is_email_verified)


class HasMinRole(BasePermission):
    """Base permission kiểm tra vai trò tối thiểu của người dùng."""

    min_role: str = UserRole.MEMBER
    message = "Bạn không có đủ quyền để thực hiện thao tác này."

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not user or not user.is_authenticated:
            return False
        return user.has_min_role(self.min_role)


class IsMemberOrAbove(HasMinRole):
    """Yêu cầu vai trò từ Thành viên trở lên."""

    min_role = UserRole.MEMBER


class IsContributorOrAbove(HasMinRole):
    """Yêu cầu vai trò từ Giáo viên / Người đóng góp uy tín trở lên."""

    min_role = UserRole.CONTRIBUTOR


class IsModeratorOrAbove(HasMinRole):
    """Yêu cầu vai trò từ Kiểm duyệt viên trở lên."""

    min_role = UserRole.MODERATOR


class IsAdminRole(HasMinRole):
    """Yêu cầu vai trò Quản trị viên."""

    min_role = UserRole.ADMIN


class IsOwnerOrModerator(BasePermission):
    """Cho phép chủ sở hữu đối tượng hoặc Kiểm duyệt viên / Quản trị viên."""

    message = "Chỉ chủ sở hữu hoặc kiểm duyệt viên mới có quyền thao tác."

    def has_object_permission(self, request, view, obj) -> bool:
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.has_min_role(UserRole.MODERATOR):
            return True

        owner = getattr(obj, "user", None) or getattr(obj, "created_by", None) or obj
        return owner == user
