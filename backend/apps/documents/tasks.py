import io
import logging
from datetime import timedelta

import pdfplumber
from botocore.exceptions import BotoCoreError, ClientError
from celery import shared_task
from django.conf import settings
from django.utils import timezone

from .models import Document
from .services import MIME_PDF, StorageService

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def extract_pdf_metadata_task(self, document_id: int) -> bool:
    """
    Trích xuất số trang PDF từ MinIO bằng pdfplumber và lưu vào Document.page_count.
    Thumbnail ảnh PDF được defer sang Bước 4 theo giả định kỹ thuật Bước 3.
    """
    doc = Document.objects.filter(pk=document_id).first()
    if not doc:
        logger.warning("Không tìm thấy document_id=%s để trích xuất metadata", document_id)
        return False

    if doc.mime_type != MIME_PDF:
        return False

    try:
        raw_bytes = StorageService.download_file_bytes(doc.file_path)
    except (ClientError, BotoCoreError, OSError) as exc:
        logger.exception("Lỗi tải file MinIO cho document_id=%s", document_id)
        raise self.retry(exc=exc)

    try:
        with pdfplumber.open(io.BytesIO(raw_bytes)) as pdf:
            page_count = len(pdf.pages)
    except Exception:
        logger.warning("Không thể đọc cấu trúc PDF cho document_id=%s", document_id, exc_info=True)
        return False

    Document.objects.filter(pk=doc.pk).update(page_count=page_count, updated_at=timezone.now())
    return True


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def verify_document_hash_task(self, document_id: int) -> bool:
    """
    Tính lại SHA-256 của file đang lưu trên MinIO để kiểm tra toàn vẹn dữ liệu.
    """
    doc = Document.objects.filter(pk=document_id).first()
    if not doc:
        logger.warning("Không tìm thấy document_id=%s để kiểm tra hash", document_id)
        return False

    try:
        raw_bytes = StorageService.download_file_bytes(doc.file_path)
    except (ClientError, BotoCoreError, OSError) as exc:
        logger.exception("Lỗi tải file MinIO khi kiểm tra hash document_id=%s", document_id)
        raise self.retry(exc=exc)

    computed_hash = StorageService.calculate_sha256(io.BytesIO(raw_bytes))

    if not doc.sha256_hash:
        Document.objects.filter(pk=doc.pk).update(
            sha256_hash=computed_hash, updated_at=timezone.now()
        )
        return True

    if computed_hash != doc.sha256_hash:
        logger.error(
            "Sai lệch SHA-256 cho document_id=%s (db=%s, minio=%s)",
            document_id,
            doc.sha256_hash,
            computed_hash,
        )
        return False

    return True


@shared_task(bind=True, max_retries=2, default_retry_delay=60)
def cleanup_temp_files_task(self) -> int:
    """
    Xóa các file tạm trên bucket temp-processing đã quá thời gian lưu trữ (TTL 24 giờ).
    """
    bucket = getattr(settings, "STORAGE_BUCKET_TEMP", "temp-processing")
    ttl_hours = getattr(settings, "STORAGE_TEMP_TTL_HOURS", 24)
    cutoff = timezone.now() - timedelta(hours=ttl_hours)

    client = StorageService._get_s3_client()
    deleted_count = 0

    try:
        paginator = client.get_paginator("list_objects_v2")
        for page in paginator.paginate(Bucket=bucket):
            expired_keys = [
                {"Key": obj["Key"]}
                for obj in page.get("Contents", [])
                if obj["LastModified"] < cutoff
            ]
            # S3 delete_objects hỗ trợ tối đa 1000 keys mỗi lần gọi
            for i in range(0, len(expired_keys), 1000):
                batch = expired_keys[i : i + 1000]
                resp = client.delete_objects(Bucket=bucket, Delete={"Objects": batch})
                errors = resp.get("Errors", [])
                if errors:
                    logger.warning("Lỗi xóa một số file tạm trên %s: %s", bucket, errors)
                deleted_count += len(resp.get("Deleted", []))
    except (ClientError, BotoCoreError, OSError) as exc:
        logger.exception("Lỗi dọn dẹp bucket tạm %s", bucket)
        raise self.retry(exc=exc)

    logger.info(
        "Đã dọn dẹp %s file tạm quá %s giờ trên bucket %s", deleted_count, ttl_hours, bucket
    )
    return deleted_count
