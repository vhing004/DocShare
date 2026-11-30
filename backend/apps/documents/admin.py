from django.contrib import admin

from .models import Document, DocumentVersion, FileAccess


@admin.register(Document)
class DocumentAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "owner",
        "subject",
        "grade",
        "visibility",
        "file_size",
        "view_count",
        "download_count",
        "is_deleted",
        "created_at",
    )
    list_filter = ("visibility", "subject", "grade", "is_deleted", "created_at")
    search_fields = ("title", "description", "original_filename", "owner__email")
    readonly_fields = (
        "file_path",
        "original_filename",
        "file_size",
        "mime_type",
        "sha256_hash",
        "view_count",
        "download_count",
        "created_at",
        "updated_at",
        "deleted_at",
    )


@admin.register(DocumentVersion)
class DocumentVersionAdmin(admin.ModelAdmin):
    list_display = (
        "document",
        "version_number",
        "original_filename",
        "file_size",
        "uploaded_by",
        "created_at",
    )
    list_filter = ("created_at",)
    search_fields = ("document__title", "original_filename", "uploaded_by__email")
    readonly_fields = (
        "file_path",
        "file_size",
        "sha256_hash",
        "created_at",
        "updated_at",
    )


@admin.register(FileAccess)
class FileAccessAdmin(admin.ModelAdmin):
    list_display = ("document", "user", "access_type", "ip_address", "created_at")
    list_filter = ("access_type", "created_at")
    search_fields = ("document__title", "user__email", "ip_address")
    readonly_fields = ("created_at", "updated_at")
