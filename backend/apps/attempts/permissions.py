from rest_framework.permissions import BasePermission


class IsAttemptOwner(BasePermission):
    """Chỉ người tạo lượt làm bài mới có quyền truy cập và thao tác."""

    def has_object_permission(self, request, view, obj) -> bool:
        return bool(
            request.user and request.user.is_authenticated and obj.user_id == request.user.id
        )
