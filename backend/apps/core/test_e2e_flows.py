import io
from unittest.mock import patch

import docx
import pytest
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from apps.documents.models import Document, DocumentVisibility
from apps.exams.models import Exam, ExamDifficulty, ExamOption, ExamStatus, ExamVersion, Question
from apps.imports.tasks import process_import_session_task

User = get_user_model()


def _make_sample_docx() -> bytes:
    doc = docx.Document()
    doc.add_paragraph("Câu 1. Số nào là số nguyên tố?")
    doc.add_paragraph("A. 4")
    doc.add_paragraph("B. 5")
    doc.add_paragraph("C. 6")
    doc.add_paragraph("D. 8")
    doc.add_paragraph("BẢNG ĐÁP ÁN")
    doc.add_paragraph("1-B")
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


@pytest.mark.django_db
def test_e2e_flow_1_auth_session_and_refresh_expiry():
    """Luồng 1: Đăng nhập -> truy cập route riêng tư -> refresh -> hết phiên trả 401."""
    User.objects.create_user(
        email="e2e_auth@example.com",
        username="e2e_auth",
        password="Password123!",
        is_email_verified=True,
    )
    client = APIClient()

    # Đăng nhập
    login_res = client.post(
        "/api/auth/login/",
        {"email": "e2e_auth@example.com", "password": "Password123!"},
        format="json",
    )
    assert login_res.status_code == 200
    access = login_res.data["access"]

    # Gọi route riêng tư thành công
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    me_res = client.get("/api/users/me/")
    assert me_res.status_code == 200
    assert me_res.data["email"] == "e2e_auth@example.com"

    # Refresh token hợp lệ từ cookie
    refresh_res = client.post("/api/auth/token/refresh/")
    assert refresh_res.status_code == 200
    assert "access" in refresh_res.data

    # Đăng xuất (blacklist refresh & xóa cookie) -> refresh lại phải bị từ chối 401
    logout_res = client.post("/api/auth/logout/")
    assert logout_res.status_code == 200

    client.cookies.clear()
    expired_refresh = client.post("/api/auth/token/refresh/")
    assert expired_refresh.status_code == 401


@pytest.mark.django_db
def test_e2e_flow_2_import_review_edit_and_publish():
    """Luồng 2: Upload DOCX -> xử lý -> xem lại & sửa câu -> xuất bản đề thi."""
    user = User.objects.create_user(
        email="e2e_import@example.com",
        username="e2e_import",
        password="Password123!",
        is_email_verified=True,
    )
    client = APIClient()
    client.force_authenticate(user=user)

    docx_bytes = _make_sample_docx()
    uploaded = SimpleUploadedFile(
        "de_test.docx",
        docx_bytes,
        content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )

    with (
        patch(
            "apps.imports.views.StorageService.upload_file",
            return_value={
                "file_path": f"imports/{user.id}/de_test.docx",
                "original_filename": "de_test.docx",
                "mime_type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                "file_size": len(docx_bytes),
            },
        ),
        patch("apps.imports.views._enqueue_import_task"),
    ):
        create_res = client.post(
            "/api/imports/",
            {"file": uploaded, "title": "Đề E2E Toán"},
            format="multipart",
        )
    assert create_res.status_code == 201
    session_id = create_res.data["id"]

    with patch("apps.imports.tasks.StorageService.download_file_bytes", return_value=docx_bytes):
        task_res = process_import_session_task(session_id)
    assert task_res["status"] == "completed"

    # Xem danh sách câu hỏi và chỉnh sửa nội dung câu 1
    q_list = client.get(f"/api/imports/{session_id}/questions/")
    assert q_list.status_code == 200
    qid = q_list.data["results"][0]["id"]

    patch_res = client.patch(
        f"/api/imports/{session_id}/questions/{qid}/",
        {"content": "Số nào sau đây là số nguyên tố? (đã duyệt)"},
        format="json",
    )
    assert patch_res.status_code == 200

    # Xuất bản đề
    pub_res = client.post(
        f"/api/imports/{session_id}/publish/",
        {
            "title": "Đề E2E Toán Đã Xuất Bản",
            "subject": "math",
            "grade": "grade_12",
            "difficulty": "medium",
            "duration_minutes": 30,
            "visibility": "public",
            "shuffle_questions": False,
            "shuffle_options": False,
            "show_answer_immediately": False,
        },
        format="json",
    )
    assert pub_res.status_code == 201
    assert pub_res.data["visibility"] == "private"
    assert pub_res.data["review_status"] == "pending_review"

    # Admin duyệt công khai đề thi
    admin_user = User.objects.create_user(
        email="e2e_admin_review@example.com",
        username="e2e_admin_review",
        password="Password123!",
        role="admin",
        is_email_verified=True,
    )
    client.force_authenticate(user=admin_user)
    approve_res = client.post(
        f"/api/moderation/exams/{pub_res.data['id']}/review/",
        {"decision": "approve"},
        format="json",
    )
    assert approve_res.status_code == 200
    assert approve_res.data["visibility"] == "public"

    # Kiểm tra đề xuất hiện trong thư viện công khai
    list_res = client.get("/api/exams/")
    assert list_res.status_code == 200
    titles = [item["title"] for item in list_res.data["results"]]
    assert "Đề E2E Toán Đã Xuất Bản" in titles


@pytest.mark.django_db
def test_e2e_flow_3_attempt_sync_submit_and_result():
    """Luồng 3: Bắt đầu làm bài -> đồng bộ đáp án -> nộp bài -> xem kết quả."""
    owner = User.objects.create_user(
        email="e2e_exam_owner@example.com",
        username="e2e_exam_owner",
        password="Password123!",
        is_email_verified=True,
    )
    student = User.objects.create_user(
        email="e2e_student@example.com",
        username="e2e_student",
        password="Password123!",
        is_email_verified=True,
    )
    exam = Exam.objects.create(
        owner=owner,
        title="Đề Seed E2E",
        subject="math",
        grade="grade_12",
        difficulty=ExamDifficulty.EASY,
        duration_minutes=15,
        visibility=DocumentVisibility.PUBLIC,
        status=ExamStatus.PUBLISHED,
        question_count=1,
        current_version=1,
    )
    version = ExamVersion.objects.create(
        exam=exam,
        version_number=1,
    )
    question = Question.objects.create(
        exam_version=version,
        order_index=1,
        content="1 + 1 = ?",
        correct_answer="B",
    )
    ExamOption.objects.create(
        question=question, label="A", content="1", is_correct=False, order_index=1
    )
    ExamOption.objects.create(
        question=question, label="B", content="2", is_correct=True, order_index=2
    )

    client = APIClient()
    client.force_authenticate(user=student)

    start_res = client.post(
        "/api/attempts/",
        {"exam_id": str(exam.id), "mode": "practice"},
        format="json",
    )
    assert start_res.status_code == 201
    attempt_id = start_res.data["id"]

    sync_res = client.patch(
        f"/api/attempts/{attempt_id}/answers/",
        {"answers": [{"question_id": question.id, "selected_answer": "B"}]},
        format="json",
    )
    assert sync_res.status_code == 200

    submit_res = client.post(f"/api/attempts/{attempt_id}/submit/")
    assert submit_res.status_code == 200

    result_res = client.get(f"/api/attempts/{attempt_id}/result/")
    assert result_res.status_code == 200
    assert float(result_res.data["score"]) == 10.0
    assert result_res.data["correct_count"] == 1


@pytest.mark.django_db
def test_e2e_flow_4_and_p1_3_document_visibility_permissions():
    """Luồng 4 & P1.3: Xác minh phân quyền public / link_only / private cho owner, other, anon."""
    owner = User.objects.create_user(
        email="doc_owner@example.com",
        username="doc_owner",
        password="Password123!",
        is_email_verified=True,
    )
    other = User.objects.create_user(
        email="doc_other@example.com",
        username="doc_other",
        password="Password123!",
        is_email_verified=True,
    )

    def _create_doc(title: str, visibility: str, suffix: str) -> Document:
        return Document.objects.create(
            owner=owner,
            title=title,
            visibility=visibility,
            file_path=f"documents/{owner.id}/{suffix}.pdf",
            original_filename=f"{suffix}.pdf",
            file_size=1024,
            mime_type="application/pdf",
            sha256_hash=suffix.ljust(64, "0"),
        )

    pub_doc = _create_doc("Tài liệu Public", DocumentVisibility.PUBLIC, "pub")
    link_doc = _create_doc("Tài liệu Link Only", DocumentVisibility.LINK_ONLY, "link")
    priv_doc = _create_doc("Tài liệu Private", DocumentVisibility.PRIVATE, "priv")

    with (
        patch(
            "apps.documents.serializers.StorageService.get_presigned_url",
            side_effect=lambda **kwargs: f"https://minio.local/signed/{kwargs['file_path']}",
        ),
        patch(
            "apps.documents.views.StorageService.get_presigned_url",
            side_effect=lambda **kwargs: f"https://minio.local/download/{kwargs['file_path']}",
        ),
    ):
        anon_client = APIClient()
        other_client = APIClient()
        other_client.force_authenticate(user=other)
        owner_client = APIClient()
        owner_client.force_authenticate(user=owner)

        # 1. Danh sách công khai chỉ hiện public
        pub_list = anon_client.get("/api/documents/")
        assert pub_list.status_code == 200
        pub_ids = {item["id"] for item in pub_list.data["results"]}
        assert pub_doc.id in pub_ids
        assert link_doc.id not in pub_ids
        assert priv_doc.id not in pub_ids

        # 2. Tài liệu của tôi chỉ trả cho chủ sở hữu
        assert anon_client.get("/api/documents/mine/").status_code == 401
        mine_other = other_client.get("/api/documents/mine/")
        assert mine_other.status_code == 200
        assert mine_other.data["count"] == 0
        mine_owner = owner_client.get("/api/documents/mine/")
        assert mine_owner.status_code == 200
        assert mine_owner.data["count"] == 3

        # 3. Private: chỉ owner xem, tải và sửa được; other & anon bị chặn và không lộ URL ký
        for unauthorized in (anon_client, other_client):
            res_detail = unauthorized.get(f"/api/documents/{priv_doc.id}/")
            assert res_detail.status_code in (401, 403)
            assert "minio.local" not in str(res_detail.data)

            res_dl = unauthorized.get(f"/api/documents/{priv_doc.id}/download/")
            assert res_dl.status_code in (401, 403)
            assert "minio.local" not in str(res_dl.data)

            res_vers = unauthorized.get(f"/api/documents/{priv_doc.id}/versions/")
            assert res_vers.status_code in (401, 403)

        assert owner_client.get(f"/api/documents/{priv_doc.id}/").status_code == 200
        assert owner_client.get(f"/api/documents/{priv_doc.id}/download/").status_code == 200

        # 4. Link-only: other/anon xem & tải được khi biết ID
        assert anon_client.get(f"/api/documents/{link_doc.id}/").status_code == 200
        assert other_client.get(f"/api/documents/{link_doc.id}/download/").status_code == 200

        # 5. Người khác không thể sửa/xóa tài liệu công khai của owner
        assert (
            other_client.patch(
                f"/api/documents/{pub_doc.id}/", {"title": "Sửa trái phép"}, format="json"
            ).status_code
            == 403
        )
        assert other_client.delete(f"/api/documents/{pub_doc.id}/").status_code == 403


@pytest.mark.django_db
def test_e2e_flow_5_report_and_moderation_queue():
    """Luồng 5: Báo cáo nội dung -> hàng đợi kiểm duyệt -> xử lý trên dữ liệu test cô lập."""
    owner = User.objects.create_user(
        email="mod_owner@example.com",
        username="mod_owner",
        password="Password123!",
        is_email_verified=True,
    )
    reporter = User.objects.create_user(
        email="mod_reporter@example.com",
        username="mod_reporter",
        password="Password123!",
        is_email_verified=True,
    )
    moderator = User.objects.create_user(
        email="mod_staff@example.com",
        username="mod_staff",
        password="Password123!",
        role="moderator",
        is_email_verified=True,
    )
    exam = Exam.objects.create(
        owner=owner,
        title="Đề Test Kiểm Duyệt",
        subject="other",
        grade="other",
        visibility=DocumentVisibility.PUBLIC,
        status=ExamStatus.PUBLISHED,
    )

    rep_client = APIClient()
    rep_client.force_authenticate(user=reporter)
    rep_res = rep_client.post(
        "/api/reports/",
        {
            "target_type": "exam",
            "target_id": str(exam.id),
            "reason": "misleading",
            "description": "Đáp án câu 1 chưa chính xác (dữ liệu test).",
        },
        format="json",
    )
    assert rep_res.status_code == 201
    report_id = rep_res.data["report"]["id"]

    mod_client = APIClient()
    mod_client.force_authenticate(user=moderator)
    queue_res = mod_client.get("/api/moderation/reports/")
    assert queue_res.status_code == 200
    assert any(item["id"] == report_id for item in queue_res.data["results"])

    proc_res = mod_client.post(
        f"/api/moderation/reports/{report_id}/process/",
        {"decision": "dismiss", "resolution_note": "Đã kiểm tra trong môi trường test."},
        format="json",
    )
    assert proc_res.status_code == 200
    dismissed_res = mod_client.get("/api/moderation/reports/?status=dismissed")
    assert dismissed_res.status_code == 200
    assert any(item["id"] == report_id for item in dismissed_res.data["results"])
