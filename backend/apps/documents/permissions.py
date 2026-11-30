from rest_framework.permissions import BasePermission

from .models import DocumentVisibility


class IsDocumentOwner(BasePermission):
    """Chỉ chủ sở hữu tài liệu mới được phép chỉnh sửa, xóa hoặc thêm phiên bản."""

    message = "Bạn không có quyền chỉnh sửa tài liệu này."

    def has_object_permission(self, request, view, obj) -> bool:
        return bool(
            request.user and request.user.is_authenticated and obj.owner_id == request.user.id
        )


class CanViewDocument(BasePermission):
    """
    Kiểm tra quyền xem tài liệu theo 3 mức hiển thị:
    - public: mọi người (kể cả chưa đăng nhập)
    - link_only: mọi người có liên kết
    - private: chỉ chủ sở hữu
    """

    message = "Bạn không có quyền xem tài liệu này."

    def has_object_permission(self, request, view, obj) -> bool:
        if obj.visibility in (DocumentVisibility.PUBLIC, DocumentVisibility.LINK_ONLY):
            return True
        if obj.visibility == DocumentVisibility.PRIVATE:
            return bool(
                request.user and request.user.is_authenticated and obj.owner_id == request.user.id
            )
        return False


class CanDownloadDocument(CanViewDocument):
    """Kiểm tra quyền tải xuống tài liệu."""

    message = "Bạn không có quyền tải xuống tài liệu này."
