from rest_framework.permissions import BasePermission


class IsImportOwner(BasePermission):
    """Chỉ cho phép chủ sở hữu phiên nhập đề truy cập hoặc xóa."""

    message = "Bạn không có quyền truy cập phiên nhập đề này."

    def has_object_permission(self, request, view, obj) -> bool:
        return bool(
            request.user and request.user.is_authenticated and obj.user_id == request.user.id
        )
