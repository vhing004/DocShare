from django.urls import path

from .views import (
    DocumentDetailView,
    DocumentDownloadView,
    DocumentListCreateView,
    DocumentVersionListCreateView,
    MyDocumentsView,
)

urlpatterns = [
    # Danh sách công khai + tải lên tài liệu mới
    path("", DocumentListCreateView.as_view(), name="document-list-create"),
    # Tài liệu của tôi
    path("mine/", MyDocumentsView.as_view(), name="document-mine"),
    # Chi tiết / sửa / xóa
    path("<int:pk>/", DocumentDetailView.as_view(), name="document-detail"),
    # Tải xuống (Presigned URL)
    path("<int:pk>/download/", DocumentDownloadView.as_view(), name="document-download"),
    # Phiên bản tài liệu
    path("<int:pk>/versions/", DocumentVersionListCreateView.as_view(), name="document-versions"),
]
