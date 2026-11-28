# DocShare — Nền Tảng Học Tập & Luyện Thi Trắc Nghiệm

Nền tảng cho học sinh, sinh viên và giáo viên:
- Tải đề trắc nghiệm (PDF/DOCX) → hệ thống phân tích thành bộ câu hỏi → làm bài online
- AI giải thích câu hỏi có kiểm soát chi phí
- Kho tài liệu chia sẻ với 3 mức bảo mật

---

## Bộ Công Nghệ

| Lớp | Công nghệ |
|---|---|
| Backend | Django 5.1 + DRF (Python 3.12) |
| Database | PostgreSQL 16 |
| Cache / Queue | Redis 7 + Celery 5.4 |
| Frontend | Next.js 14 + TypeScript + Tailwind + Shadcn/ui |
| File storage | MinIO (dev) → Cloudflare R2 (prod) |
| AI | LiteLLM → Gemini Flash / Pro |

---

## Khởi Động Dev

### Yêu cầu
- Docker Desktop ≥ 4.x
- Git

### Các bước

```bash
# 1. Clone repo
git clone <repo-url> docshare
cd docshare

# 2. Copy file env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local

# 3. Build và khởi động tất cả services
docker compose up --build

# 4. Lần đầu: migrate DB và tạo superuser
docker compose exec api python manage.py migrate
docker compose exec api python manage.py createsuperuser

# 5. Tạo MinIO buckets (lần đầu)
# Vào http://localhost:9001 (minioadmin / minioadmin123)
# Tạo 2 buckets: private-uploads (private), public-assets (public)
```

### Địa chỉ sau khi chạy

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| Django API | http://localhost:8000/api/ |
| Django Admin | http://localhost:8000/admin/ |
| MinIO Console | http://localhost:9001 |
| API Health | http://localhost:8000/api/health/ |

---

## Cấu Trúc Thư Mục

```
docshare/
├── backend/              Django project
│   ├── config/           Settings, URL, Celery
│   ├── apps/
│   │   ├── core/         Base models, health check
│   │   ├── accounts/     Tài khoản + phân quyền
│   │   ├── documents/    Kho tài liệu
│   │   ├── exams/        Ngân hàng đề
│   │   ├── imports/      Nhập đề từ file
│   │   ├── attempts/     Làm bài + chấm điểm
│   │   ├── ai/           AI giải thích + hạn mức
│   │   ├── moderation/   Kiểm duyệt + báo cáo
│   │   └── notifications/Thông báo hệ thống
│   └── requirements/
├── frontend/             Next.js project
│   ├── app/              App Router
│   ├── components/       UI components
│   ├── lib/              API client, utils
│   └── types/            TypeScript types
├── docs/                 Tài liệu dự án
│   ├── PROJECT_PLAN.md
│   ├── quyet-dinh-cong-nghe.md
│   └── plans/
└── docker-compose.yml
```

---

## Lệnh Thường Dùng

```bash
# Tạo migration mới
docker compose exec api python manage.py makemigrations

# Chạy migration
docker compose exec api python manage.py migrate

# Chạy tests backend
docker compose exec api pytest

# Xem log Celery worker
docker compose logs -f worker

# Vào shell Django
docker compose exec api python manage.py shell

# Vào shell PostgreSQL
docker compose exec db psql -U docshare
```

---

## Biến Môi Trường Quan Trọng

Xem `backend/.env.example` và `frontend/.env.example` để biết tất cả biến cần thiết.

**Bắt buộc điền trước khi chạy:**
- `SECRET_KEY` — tạo bằng `python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"`
- `GEMINI_API_KEY` — lấy tại https://aistudio.google.com/

---

## Tài Liệu Dự Án

- [Đặc tả](./PROJECT.md)
- [Quyết định công nghệ](./docs/quyet-dinh-cong-nghe.md)
- [Kế hoạch tổng](./docs/PROJECT_PLAN.md)
- [Plans từng bước](./docs/plans/)
