import io

import pytest
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from docx import Document as DocxDocument
from rest_framework import status
from rest_framework.test import APIClient

from apps.imports.models import (
    ConfidenceLevel,
    FileClassification,
    ImportSession,
    ImportStatus,
    ParsedQuestion,
    QuestionOption,
)

User = get_user_model()


def _create_completed_session(user, file_classification=FileClassification.PDF_TEXT):
    session = ImportSession.objects.create(
        user=user,
        title="Đề Toán thử nghiệm",
        source_file_path="imports/1/sample.pdf",
        source_filename="sample.pdf",
        source_mime_type="application/pdf",
        source_file_size=2048,
        file_classification=file_classification,
        status=ImportStatus.COMPLETED,
        progress_percent=100,
        total_questions=2,
        green_count=0,
        yellow_count=0,
        red_count=2,
    )
    q1 = ParsedQuestion.objects.create(
        session=session,
        order_index=1,
        question_number=1,
        content="Ngắn",
        correct_answer="",
        confidence_score=0.1,
        confidence_level=ConfidenceLevel.LOW,
        source_page=1,
    )
    QuestionOption.objects.create(question=q1, label="A", content="1", order_index=1)
    QuestionOption.objects.create(question=q1, label="B", content="2", order_index=2)

    q2 = ParsedQuestion.objects.create(
        session=session,
        order_index=2,
        question_number=2,
        content="Phần tiếp theo của câu hỏi số 1 với đủ 4 phương án rõ ràng?",
        correct_answer="C",
        confidence_score=0.4,
        confidence_level=ConfidenceLevel.LOW,
        source_page=1,
    )
    for idx, (lbl, txt) in enumerate([("A", "10"), ("B", "20"), ("C", "30"), ("D", "40")], start=1):
        QuestionOption.objects.create(
            question=q2, label=lbl, content=txt, is_correct=(lbl == "C"), order_index=idx
        )
    return session, q1, q2


@pytest.mark.django_db
def test_answer_file_uses_source_number_and_rejects_ambiguous_updates():
    user = User.objects.create_user(email="answer-file@example.com", is_email_verified=True)
    session, q1, q2 = _create_completed_session(user)
    client = APIClient()
    client.force_authenticate(user=user)

    def upload(*rows, dry_run=False):
        doc = DocxDocument()
        for row in rows:
            doc.add_paragraph(row)
        stream = io.BytesIO()
        doc.save(stream)
        return client.post(
            f"/api/imports/{session.id}/answer-file/",
            {
                "answer_file": SimpleUploadedFile("answers.docx", stream.getvalue()),
                "mode": "overwrite",
                "dry_run": dry_run,
            },
            format="multipart",
        )

    q1.question_number = 9
    q1.save()
    preview = upload("1-B 2-C", dry_run=True)
    assert preview.status_code == 200
    assert [row["question_id"] for row in preview.data["preview"]] == [q2.pk]
    conflict = upload("9-A", "9-B")
    assert conflict.status_code == 400 and "mâu thuẫn" in conflict.data["detail"]
    invalid = upload("9-D")
    assert invalid.status_code == 400 and "phương án" in invalid.data["detail"]
    q2.question_number = 9
    q2.save()
    duplicate = upload("9-B")
    assert duplicate.status_code == 400 and "trùng" in duplicate.data["detail"]
    q1.refresh_from_db()
    q2.refresh_from_db()
    assert (q1.correct_answer, q2.correct_answer) == ("", "C")


@pytest.mark.django_db
def test_patch_question_recalculates_confidence_and_syncs_session_counts():
    user = User.objects.create_user(
        email="reviewer@example.com", password="Password123!", display_name="Reviewer"
    )
    session, q1, _ = _create_completed_session(user)

    client = APIClient()
    client.force_authenticate(user=user)

    res = client.patch(
        f"/api/imports/{session.id}/questions/{q1.id}/",
        data={
            "content": "Tính tổng của hai số tự nhiên 15 và 25 bằng bao nhiêu?",
            "correct_answer": "B",
            "explanation": "15 + 25 = 40",
            "options": [
                {"label": "A", "content": "30"},
                {"label": "B", "content": "40"},
                {"label": "C", "content": "50"},
                {"label": "D", "content": "60"},
            ],
        },
        format="json",
    )

    assert res.status_code == status.HTTP_200_OK
    assert res.data["confidence_level"] == ConfidenceLevel.HIGH
    assert res.data["correct_answer"] == "B"
    assert len(res.data["options"]) == 4
    assert res.data["options"][1]["is_correct"] is True

    session.refresh_from_db()
    assert session.green_count == 1
    assert session.red_count == 1


@pytest.mark.django_db
def test_create_merge_reorder_and_delete_questions():
    user = User.objects.create_user(
        email="editor@example.com", password="Password123!", display_name="Editor"
    )
    session, q1, q2 = _create_completed_session(user)

    client = APIClient()
    client.force_authenticate(user=user)

    # 1. Gộp q1 với q2
    merge_res = client.post(f"/api/imports/{session.id}/questions/{q1.id}/merge-next/")
    assert merge_res.status_code == status.HTTP_200_OK
    assert "Phần tiếp theo của câu hỏi số 1" in merge_res.data["content"]
    assert len(merge_res.data["options"]) == 4
    assert ParsedQuestion.objects.filter(session=session).count() == 1

    # 2. Thêm câu mới
    create_res = client.post(
        f"/api/imports/{session.id}/questions/",
        data={
            "content": "Câu hỏi mới thêm vào sau câu đầu tiên có nội dung đầy đủ?",
            "correct_answer": "A",
            "options": [
                {"label": "A", "content": "Đúng"},
                {"label": "B", "content": "Sai"},
                {"label": "C", "content": "Khác"},
                {"label": "D", "content": "Không rõ"},
            ],
        },
        format="json",
    )
    assert create_res.status_code == status.HTTP_201_CREATED
    new_q_id = create_res.data["id"]

    # 3. Đảo thứ tự
    reorder_res = client.post(
        f"/api/imports/{session.id}/questions/reorder/",
        data={"question_ids": [new_q_id, q1.id]},
        format="json",
    )
    assert reorder_res.status_code == status.HTTP_200_OK
    assert [item["id"] for item in reorder_res.data] == [new_q_id, q1.id]

    # 4. Xóa câu mới
    del_res = client.delete(f"/api/imports/{session.id}/questions/{new_q_id}/")
    assert del_res.status_code == status.HTTP_204_NO_CONTENT
    q1.refresh_from_db()
    assert q1.order_index == 1


@pytest.mark.django_db
def test_docx_preview_html_escapes_scripts(monkeypatch):
    user = User.objects.create_user(
        email="docx@example.com", password="Password123!", display_name="DocxUser"
    )
    session, _, _ = _create_completed_session(user, file_classification=FileClassification.DOCX)

    doc = DocxDocument()
    p = doc.add_paragraph()
    run = p.add_run("Câu 1: <script>alert(1)</script>")
    run.bold = True
    buf = io.BytesIO()
    doc.save(buf)

    monkeypatch.setattr(
        "apps.imports.views.StorageService.download_file_bytes",
        lambda _path: buf.getvalue(),
    )

    client = APIClient()
    client.force_authenticate(user=user)
    res = client.get(f"/api/imports/{session.id}/preview-html/")
    assert res.status_code == status.HTTP_200_OK
    assert "<script>" not in res.data["html"]
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in res.data["html"]
    assert "<strong>" in res.data["html"]
