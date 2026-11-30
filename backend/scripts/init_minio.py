"""Script tự động khởi tạo các bucket cần thiết trên MinIO/S3.

Có thể chạy trực tiếp từ host:
    python backend/scripts/init_minio.py
Hoặc chạy trong container API:
    docker compose exec api python scripts/init_minio.py
"""

import os
import sys

import boto3
from botocore.client import Config
from botocore.exceptions import ClientError


def get_s3_client():
    # Ưu tiên endpoint truyền vào hoặc biến môi trường
    endpoint = os.environ.get("MINIO_ENDPOINT")
    # Nếu chạy trên host ngoài Docker và MINIO_ENDPOINT trỏ về 'http://minio:9000',
    # tự động chuyển sang 'http://localhost:9000'
    if not endpoint or "minio:9000" in endpoint:
        # Kiểm tra xem có đang chạy trong docker không
        if not os.path.exists("/.dockerenv"):
            endpoint = "http://localhost:9000"
        else:
            endpoint = endpoint or "http://minio:9000"

    access_key = os.environ.get("MINIO_ACCESS_KEY", "minioadmin")
    secret_key = os.environ.get("MINIO_SECRET_KEY", "minioadmin123")

    print(f"[*] Đang kết nối tới MinIO tại: {endpoint}")

    return boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        config=Config(signature_version="s3v4"),
        region_name="us-east-1",
        verify=False,
    )


def init_buckets():
    buckets = [
        os.environ.get("MINIO_BUCKET_PRIVATE", "private-uploads"),
        os.environ.get("MINIO_BUCKET_PUBLIC", "public-assets"),
        os.environ.get("MINIO_BUCKET_TEMP", "temp-processing"),
    ]

    try:
        s3 = get_s3_client()
        existing_buckets = [b["Name"] for b in s3.list_buckets().get("Buckets", [])]
        print(f"[*] Các bucket hiện có: {existing_buckets}")

        for bucket in buckets:
            if bucket in existing_buckets:
                print(f"  [✓] Bucket '{bucket}' đã tồn tại.")
            else:
                print(f"  [+] Đang tạo bucket '{bucket}'...")
                s3.create_bucket(Bucket=bucket)
                print(f"  [✓] Đã tạo thành công bucket '{bucket}'.")

        print("[✓] Hoàn thành khởi tạo tất cả MinIO buckets!")
        return True

    except ClientError as e:
        print(f"[!] Lỗi kết nối MinIO Client: {e}", file=sys.stderr)
        return False
    except Exception as e:
        print(f"[!] Lỗi: {e}", file=sys.stderr)
        return False


if __name__ == "__main__":
    success = init_buckets()
    sys.exit(0 if success else 1)
