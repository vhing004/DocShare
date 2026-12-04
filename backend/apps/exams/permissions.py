from rest_framework.permissions import BasePermission


class IsExamOwner(BasePermission):
    """Chỉ chủ sở hữu đề thi mới có quyền chỉnh sửa/xóa."""

    def has_object_permission(self, request, view, obj) -> bool:
        return bool(
            request.user and request.user.is_authenticated and obj.owner_id == request.user.id
        )


class CanViewExam(BasePermission):
    """
    Kiểm tra quyền xem chi tiết đề thi:
    - public / link_only: cho phép mọi người xem (kể cả chưa đăng nhập).
    - private: chỉ chủ sở hữu hoặc moderator/admin.
    """

    def has_object_permission(self, request, view, obj) -> bool:
        if obj.visibility in ("public", "link_only"):
            return True
        if not request.user or not request.user.is_authenticated:
            return False
        if obj.owner_id == request.user.id:
            return True
        return bool(
            hasattr(request.user, "has_min_role") and request.user.has_min_role("moderator")
        )
