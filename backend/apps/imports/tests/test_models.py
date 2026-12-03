import pytest
from django.contrib.auth import get_user_model

from apps.documents.models import Grade, Subject
from apps.imports.models import (
    AnswerSource,
    ConfidenceLevel,
    FileClassification,
    ImportLog,
    ImportLogLevel,
    ImportSession,
    ImportStatus,
    ParsedQuestion,
    QuestionOption,
    QuestionType,
)

User = get_user_model()


@pytest.mark.django_db
def test_import_session_creation_and_defaults():
    """ImportSession khởi tạo đúng giá trị mặc định và UUID primary key."""
    user = User.objects.create_user(
        email="teacher@example.com",
        username="teacher1",
        password="Password123!",
    )
    session = ImportSession.objects.create(
        user=user,
        title="Đề thi thử THPT Toán 2026",
        subject=Subject.MATH,
        grade=Grade.GRADE_12,
        year=2026,
        source_file_path=f"imports/{user.id}/abc.pdf",
        source_filename="de-toan.pdf",
        source_mime_type="application/pdf",
        source_file_size=102400,
    )

    assert session.id is not None
    assert session.file_classification == FileClassification.PENDING
    assert session.status == ImportStatus.PENDING
    assert session.progress_percent == 0
    assert session.total_questions == 0
    assert session.raw_metadata == {}
    assert "Đề thi thử THPT Toán 2026" in str(session)


@pytest.mark.django_db
def test_parsed_question_options_and_logs_ordering():
    """ParsedQuestion, QuestionOption và ImportLog lưu và sắp xếp đúng thứ tự."""
    user = User.objects.create_user(
        email="student@example.com",
        username="student1",
        password="Password123!",
    )
    session = ImportSession.objects.create(
        user=user,
        title="Đề Lý 11",
        source_file_path=f"imports/{user.id}/ly.docx",
        source_filename="ly.docx",
        source_mime_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        source_file_size=20480,
    )

    q = ParsedQuestion.objects.create(
        session=session,
        order_index=1,
        question_number=1,
        content="Đơn vị của lực là gì?",
        question_type=QuestionType.SINGLE_CHOICE,
        correct_answer="A",
        answer_source=AnswerSource.ANSWER_TABLE,
        confidence_score=0.95,
        confidence_level=ConfidenceLevel.HIGH,
        confidence_reasons=["Có đủ 4 phương án sạch", "Có đáp án từ bảng cuối đề"],
    )
    QuestionOption.objects.create(question=q, label="B", content="Joule (J)", order_index=2)
    QuestionOption.objects.create(
        question=q, label="A", content="Newton (N)", is_correct=True, order_index=1
    )

    ImportLog.objects.create(
        session=session,
        step="extract",
        level=ImportLogLevel.INFO,
        message="Đã trích xuất 10 đoạn văn",
    )

    options = list(q.options.all())
    assert [opt.label for opt in options] == ["A", "B"]
    assert options[0].is_correct is True
    assert session.questions.count() == 1
    assert session.logs.count() == 1
