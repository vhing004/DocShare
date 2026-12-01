import hashlib
import uuid
import zipfile
from urllib.parse import quote

import boto3
import filetype
from botocore.client import Config
from botocore.exceptions import ClientError
from django.conf import settings
from rest_framework.exceptions import ValidationError

from .models import Document

MIME_PDF = "application/pdf"
MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

ALLOWED_MIME_EXTENSIONS = {
    MIME_PDF: "pdf",
    MIME_DOCX: "docx",
}


class StorageService:
    """Dịch vụ quản lý lưu trữ file trên MinIO (S3-compatible)."""

    @staticmethod
    def _get_s3_client(endpoint_url: str | None = None):
        """Khởi tạo boto3 S3 client."""
        return boto3.client(
            "s3",
            endpoint_url=endpoint_url or settings.AWS_S3_ENDPOINT_URL,
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            config=Config(signature_version="s3v4"),
            region_name=getattr(settings, "AWS_S3_REGION_NAME", "us-east-1"),
            verify=getattr(settings, "AWS_S3_VERIFY", False),
        )

    @staticmethod
    def _get_file_size(file_obj) -> int:
        """Lấy kích thước file an toàn (bytes)."""
        if hasattr(file_obj, "size") and file_obj.size is not None:
            return int(file_obj.size)
        current_pos = file_obj.tell()
        file_obj.seek(0, 2)
        size = file_obj.tell()
        file_obj.seek(current_pos)
        return size

    @staticmethod
    def _is_valid_docx_zip(file_obj) -> bool:
        """Kiểm tra file ZIP có đúng cấu trúc OOXML DOCX hay không."""
        current_pos = file_obj.tell()
        try:
            file_obj.seek(0)
            if not zipfile.is_zipfile(file_obj):
                return False
            file_obj.seek(0)
            with zipfile.ZipFile(file_obj, "r") as zf:
                names = set(zf.namelist())
                return "[Content_Types].xml" in names and "word/document.xml" in names
        except (zipfile.BadZipFile, OSError):
            return False
        finally:
            file_obj.seek(current_pos)

    @classmethod
    def validate_file(cls, file_obj) -> tuple[str, int]:
        """
        Kiểm tra MIME type thực (qua magic bytes) và giới hạn dung lượng.
        Trả về (mime_type, file_size) nếu hợp lệ, hoặc raise ValidationError.
        """
        file_size = cls._get_file_size(file_obj)
        if file_size <= 0:
            raise ValidationError("File tải lên đang rỗng.")

        file_obj.seek(0)
        header = file_obj.read(4096)
        file_obj.seek(0)

        kind = filetype.guess(header)
        if kind is None:
            raise ValidationError("Không thể xác định định dạng file. Chỉ hỗ trợ PDF và DOCX.")

        mime_type = kind.mime
        # File DOCX thực chất là container ZIP — cần kiểm tra cấu trúc bên trong
        if mime_type == "application/zip" and cls._is_valid_docx_zip(file_obj):
            mime_type = MIME_DOCX

        if mime_type not in ALLOWED_MIME_EXTENSIONS:
            raise ValidationError(
                f"Định dạng file '{mime_type}' không được hỗ trợ. Chỉ chấp nhận PDF hoặc DOCX."
            )

        limits = getattr(settings, "LIMITS", {})
        if mime_type == MIME_PDF:
            max_mb = limits.get("MAX_UPLOAD_SIZE_MB", 50)
            if file_size > max_mb * 1024 * 1024:
                raise ValidationError(f"File PDF vượt quá giới hạn cho phép ({max_mb} MB).")
        elif mime_type == MIME_DOCX:
            max_mb = limits.get("MAX_DOCX_SIZE_MB", 10)
            if file_size > max_mb * 1024 * 1024:
                raise ValidationError(f"File DOCX vượt quá giới hạn cho phép ({max_mb} MB).")

        return mime_type, file_size

    @staticmethod
    def calculate_sha256(file_obj) -> str:
        """Tính mã hash SHA-256 của file theo từng chunk để tiết kiệm RAM."""
        hasher = hashlib.sha256()
        file_obj.seek(0)
        while chunk := file_obj.read(65536):
            hasher.update(chunk)
        file_obj.seek(0)
        return hasher.hexdigest()

    @classmethod
    def upload_file(
        cls,
        file_obj,
        user_id: int | str,
        original_filename: str,
        bucket: str | None = None,
    ) -> dict:
        """
        Validate, tính SHA-256 và tải file lên MinIO với key ngẫu nhiên.
        """
        mime_type, file_size = cls.validate_file(file_obj)
        sha256_hash = cls.calculate_sha256(file_obj)

        ext = ALLOWED_MIME_EXTENSIONS[mime_type]
        minio_key = f"{user_id}/{uuid.uuid4().hex}.{ext}"
        target_bucket = bucket or settings.STORAGE_BUCKET_PRIVATE

        client = cls._get_s3_client()
        file_obj.seek(0)
        client.upload_fileobj(
            file_obj,
            target_bucket,
            minio_key,
            ExtraArgs={"ContentType": mime_type},
        )
        file_obj.seek(0)

        return {
            "file_path": minio_key,
            "original_filename": original_filename,
            "file_size": file_size,
            "mime_type": mime_type,
            "sha256_hash": sha256_hash,
        }

    @classmethod
    def get_presigned_url(
        cls,
        file_path: str,
        bucket: str | None = None,
        ttl_seconds: int = 3600,
        disposition: str = "inline",
        filename: str | None = None,
    ) -> str:
        """
        Tạo Presigned URL có thời hạn để xem inline hoặc tải về.
        """
        target_bucket = bucket or settings.STORAGE_BUCKET_PRIVATE
        public_endpoint = getattr(settings, "MINIO_PUBLIC_ENDPOINT", None)
        client = cls._get_s3_client(endpoint_url=public_endpoint)

        params: dict = {
            "Bucket": target_bucket,
            "Key": file_path,
        }

        if filename:
            encoded_name = quote(filename)
            disp_type = "attachment" if disposition == "download" else "inline"
            params["ResponseContentDisposition"] = f"{disp_type}; filename*=UTF-8''{encoded_name}"
        elif disposition == "download":
            params["ResponseContentDisposition"] = "attachment"

        return client.generate_presigned_url(
            "get_object",
            Params=params,
            ExpiresIn=ttl_seconds,
        )

    @classmethod
    def download_file_bytes(cls, file_path: str, bucket: str | None = None) -> bytes:
        """Tải toàn bộ nội dung file từ MinIO về dạng bytes."""
        target_bucket = bucket or settings.STORAGE_BUCKET_PRIVATE
        client = cls._get_s3_client()
        response = client.get_object(Bucket=target_bucket, Key=file_path)
        body = response["Body"]
        try:
            return body.read()
        finally:
            body.close()

    @classmethod
    def delete_file(cls, file_path: str, bucket: str | None = None) -> bool:
        """Xóa file khỏi MinIO bucket. Trả về True nếu thành công."""
        target_bucket = bucket or settings.STORAGE_BUCKET_PRIVATE
        client = cls._get_s3_client()
        try:
            client.delete_object(Bucket=target_bucket, Key=file_path)
            return True
        except ClientError:
            return False


class DuplicateDetectionService:
    """Dịch vụ phát hiện tài liệu trùng lặp thông qua mã hash SHA-256."""

    @staticmethod
    def find_duplicate(sha256_hash: str, user=None) -> Document | None:
        """
        Tìm tài liệu đang tồn tại (chưa xóa mềm) có cùng SHA-256 hash.
        Nếu truyền user, chỉ tìm trong phạm vi tài liệu của user đó.
        """
        qs = Document.objects.filter(sha256_hash=sha256_hash)
        if user is not None:
            qs = qs.filter(owner=user)
        return qs.first()
