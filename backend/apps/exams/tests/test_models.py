import pytest
from django.contrib.auth import get_user_model

from apps.documents.models import DocumentVisibility, Grade, Subject
from apps.exams.models import Exam, ExamDifficulty, ExamOption, ExamStatus, ExamVersion, Question
from apps.imports.models import ImportSession

User = get_user_model()


@pytest.mark.django_db
class TestExamModels:
    def test_create_exam_version_questions_and_soft_delete(self):
        user = User.objects.create_user(
            email="teacher@example.com",
            password="Password123!",
            display_name="Giáo viên",
        )
        exam = Exam.objects.create(
            owner=user,
            title="Đề kiểm tra Toán 10",
            subject=Subject.MATH,
            grade=Grade.GRADE_10,
            difficulty=ExamDifficulty.MEDIUM,
            duration_minutes=45,
            visibility=DocumentVisibility.PUBLIC,
            status=ExamStatus.PUBLISHED,
            question_count=1,
        )
        version = ExamVersion.objects.create(
            exam=exam, version_number=1, change_note="Xuất bản lần đầu"
        )
        question = Question.objects.create(
            exam_version=version,
            order_index=1,
            content="Giá trị của 2 + 3 bằng bao nhiêu?",
            correct_answer="B",
            explanation="2 + 3 = 5",
            source_page=1,
        )
        opt_a = ExamOption.objects.create(question=question, label="A", content="4", order_index=1)
        opt_b = ExamOption.objects.create(
            question=question, label="B", content="5", is_correct=True, order_index=2
        )

        assert exam.versions.count() == 1
        assert version.questions.count() == 1
        assert question.options.count() == 2
        assert opt_a.is_correct is False
        assert opt_b.is_correct is True
        assert str(exam) == "Đề kiểm tra Toán 10 (v1)"

        # Kiểm tra liên kết từ ImportSession
        session = ImportSession.objects.create(
            user=user,
            title="Phiên nhập Toán 10",
            source_file_path="imports/1/test.pdf",
            source_filename="test.pdf",
            source_mime_type="application/pdf",
            source_file_size=1024,
            published_exam=exam,
        )
        assert session.published_exam == exam
        assert exam.source_import_sessions.count() == 1

        # Kiểm tra xóa mềm Exam
        exam.delete()
        assert Exam.objects.count() == 0
        assert Exam.objects.with_deleted().count() == 1
