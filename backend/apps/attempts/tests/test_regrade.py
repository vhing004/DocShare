from unittest.mock import patch

import pytest
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import User, UserRole
from apps.attempts.models import Attempt, AttemptAnswer, AttemptMode, AttemptStatus
from apps.attempts.services.regrade import regrade_exam_attempts
from apps.documents.models import DocumentVisibility
from apps.exams.models import Exam, ExamOption, ExamStatus, ExamVersion, Question
from apps.moderation.models import ReportReason, ReportTargetType
from apps.moderation.services import create_report_and_check_autohide
from apps.notifications.models import Notification, NotificationType


def _build_exam_for_regrade(owner: User):
    exam = Exam.objects.create(
        owner=owner,
        title="Đề kiểm thử chấm lại",
        visibility=DocumentVisibility.PUBLIC,
        status=ExamStatus.PUBLISHED,
        question_count=2,
        current_version=1,
    )
    version = ExamVersion.objects.create(exam=exam, version_number=1)
    q1 = Question.objects.create(
        exam_version=version,
        order_index=1,
        content="Câu 1 single choice",
        question_type="single_choice",
        correct_answer="A",
    )
    ExamOption.objects.create(
        question=q1, label="A", content="Opt A", is_correct=True, order_index=1
    )
    ExamOption.objects.create(
        question=q1, label="B", content="Opt B", is_correct=False, order_index=2
    )

    q2 = Question.objects.create(
        exam_version=version,
        order_index=2,
        content="Câu 2 fill blank",
        question_type="fill_blank",
        correct_answer="3.14",
    )
    return exam, version, q1, q2


def _corrected_version(exam, changes):
    old = exam.versions.get(version_number=exam.current_version)
    exam.current_version += 1
    exam.save()
    new = ExamVersion.objects.create(exam=exam, version_number=exam.current_version)
    for q in old.questions.all():
        change = next((item for item in changes if item["order_index"] == q.order_index), None)
        copy = Question.objects.create(
            exam_version=new,
            question_type=q.question_type,
            order_index=q.order_index,
            content=q.content,
            correct_answer=change["new_answer"] if change else q.correct_answer,
        )
        for opt in q.options.all():
            ExamOption.objects.create(
                question=copy,
                label=opt.label,
                content=opt.content,
                order_index=opt.order_index,
                is_correct=opt.label == copy.correct_answer,
            )
        if change:
            change.update(question_id=q.pk, replacement_id=copy.pk)
    return changes


@pytest.mark.django_db
class TestRegradeService:
    def setup_method(self):
        self.owner = User.objects.create_user(
            email="regrade_owner@example.com",
            password="Password123!",
            role=UserRole.CONTRIBUTOR,
            is_email_verified=True,
        )
        self.student1 = User.objects.create_user(
            email="regrade_s1@example.com",
            password="Password123!",
            role=UserRole.MEMBER,
            is_email_verified=True,
        )
        self.student2 = User.objects.create_user(
            email="regrade_s2@example.com",
            password="Password123!",
            role=UserRole.MEMBER,
            is_email_verified=True,
        )

    def test_regrade_updates_scores_notifies_only_changed_and_is_idempotent(self):
        exam, version, q1, q2 = _build_exam_for_regrade(self.owner)

        # Student 1 chọn B (trước sai, sau đúng) & 3.14 (giữ đúng) -> điểm tăng 5.0 -> 10.0
        att1 = Attempt.objects.create(
            user=self.student1,
            exam=exam,
            exam_version=version,
            mode=AttemptMode.EXAM,
            status=AttemptStatus.SUBMITTED,
            score=5.0,
            correct_count=1,
            wrong_count=1,
            total_questions=2,
        )
        AttemptAnswer.objects.create(
            attempt=att1, question=q1, selected_answer="B", is_correct=False, earned_points=0.0
        )
        AttemptAnswer.objects.create(
            attempt=att1, question=q2, selected_answer="3.14", is_correct=True, earned_points=1.0
        )

        # Student 2 bỏ trống cả 2 câu -> điểm vẫn 0.0, không nhận thông báo
        att2 = Attempt.objects.create(
            user=self.student2,
            exam=exam,
            exam_version=version,
            mode=AttemptMode.EXAM,
            status=AttemptStatus.SUBMITTED,
            score=0.0,
            correct_count=0,
            wrong_count=0,
            unanswered_count=2,
            total_questions=2,
        )

        changes = [
            {
                "order_index": 1,
                "question_type": "single_choice",
                "old_answer": "A",
                "new_answer": "B",
            }
        ]
        _corrected_version(exam, changes)
        summary = regrade_exam_attempts(exam.id, changes, triggered_by_id=self.owner.id)
        assert summary["regraded_attempts"] == 2
        assert summary["score_changed_count"] == 1
        assert summary["notified_count"] == 1
        assert summary["questions_synced"] == 1

        att1.refresh_from_db()
        att2.refresh_from_db()
        q1.refresh_from_db()
        exam.refresh_from_db()

        assert att1.score == 10.0
        assert att1.correct_count == 2
        assert att1.wrong_count == 0
        assert att2.score == 0.0
        assert q1.correct_answer == "B"
        assert q1.options.get(label="B").is_correct is True
        assert q1.options.get(label="A").is_correct is False
        assert exam.average_score == 5.0

        assert (
            Notification.objects.filter(
                recipient=self.student1,
                notification_type=NotificationType.REGRADE_RESULT,
            ).count()
            == 1
        )
        assert (
            Notification.objects.filter(
                recipient=self.student2,
                notification_type=NotificationType.REGRADE_RESULT,
            ).count()
            == 0
        )

        # Chạy lại lần 2 phải idempotent: không đổi điểm, không gửi thêm notification
        summary2 = regrade_exam_attempts(exam.id, changes, triggered_by_id=self.owner.id)
        assert summary2["score_changed_count"] == 0
        assert summary2["notified_count"] == 0
        assert (
            Notification.objects.filter(
                recipient=self.student1,
                notification_type=NotificationType.REGRADE_RESULT,
            ).count()
            == 1
        )

    def test_regrade_supports_multiple_choice_and_true_false_group(self):
        exam = Exam.objects.create(
            owner=self.owner,
            title="Đề nhiều loại câu hỏi",
            visibility=DocumentVisibility.PUBLIC,
            status=ExamStatus.PUBLISHED,
            question_count=2,
            current_version=1,
        )
        version = ExamVersion.objects.create(exam=exam, version_number=1)
        q_mc = Question.objects.create(
            exam_version=version,
            order_index=1,
            content="Câu nhiều đáp án",
            question_type="multiple_choice",
            correct_answer="AC",
        )
        q_tf = Question.objects.create(
            exam_version=version,
            order_index=2,
            content="Câu đúng sai",
            question_type="true_false_group",
            correct_answer="T,F,T,F",
        )
        att = Attempt.objects.create(
            user=self.student1,
            exam=exam,
            exam_version=version,
            mode=AttemptMode.EXAM,
            status=AttemptStatus.SUBMITTED,
            score=0.0,
            correct_count=0,
            wrong_count=2,
            total_questions=2,
        )
        AttemptAnswer.objects.create(
            attempt=att, question=q_mc, selected_answer="A, B", is_correct=False, earned_points=0.0
        )
        AttemptAnswer.objects.create(
            attempt=att,
            question=q_tf,
            selected_answer="T,F,T,T",
            is_correct=False,
            earned_points=0.5,
        )

        summary = regrade_exam_attempts(
            exam.id,
            _corrected_version(
                exam,
                [
                    {
                        "order_index": 1,
                        "question_type": "multiple_choice",
                        "old_answer": "AC",
                        "new_answer": "AB",
                    },
                    {
                        "order_index": 2,
                        "question_type": "true_false_group",
                        "old_answer": "T,F,T,F",
                        "new_answer": "T,F,T,T",
                    },
                ],
            ),
        )
        assert summary["score_changed_count"] == 1
        att.refresh_from_db()
        assert att.score == 10.0
        assert att.correct_count == 2

    def test_question_report_notifies_exam_owner_for_any_reason(self):
        exam, _, q1, _ = _build_exam_for_regrade(self.owner)
        create_report_and_check_autohide(
            reporter=self.student1,
            target_type=ReportTargetType.QUESTION,
            target_id=str(q1.id),
            reason=ReportReason.OTHER,
            description="Đề bị mờ không đọc được phương án.",
        )
        notif = Notification.objects.filter(
            recipient=self.owner,
            notification_type=NotificationType.ANSWER_FEEDBACK,
        ).first()
        assert notif is not None
        assert notif.target_url == f"/exams/{exam.id}/edit"

    @pytest.mark.parametrize(
        "change",
        ["answer", "content", "options", "delete", "move", "missing_id", "duplicate_label"],
    )
    def test_regrade_editor_guards(self, change, django_capture_on_commit_callbacks):
        exam, version, q1, q2 = _build_exam_for_regrade(self.owner)
        q2.question_type = "single_choice"
        q2.correct_answer = "B"
        q2.save()
        for opt in q1.options.all():
            ExamOption.objects.create(
                question=q2,
                label=opt.label,
                content=opt.content,
                order_index=opt.order_index,
                is_correct=opt.label == "B",
            )
        att = Attempt.objects.create(
            user=self.student1,
            exam=exam,
            exam_version=version,
            status=AttemptStatus.SUBMITTED,
            score=10,
            correct_count=2,
            total_questions=2,
        )
        for q in (q1, q2):
            AttemptAnswer.objects.create(
                attempt=att,
                question=q,
                selected_answer=q.correct_answer,
                is_correct=True,
                earned_points=1,
            )
        client = APIClient()
        client.force_authenticate(user=self.owner)
        url = reverse("exam-editor", kwargs={"pk": exam.id})
        questions = client.get(url).json()["questions"]
        questions[0]["correct_answer"] = "B"
        if change == "content":
            questions[0]["content"] = "Câu thay thế"
        if change == "options":
            questions[0]["options"][1]["content"] = "Đáp án khác"
        if change == "delete":
            questions.pop(0)
        if change == "move":
            questions.reverse()
        if change == "missing_id":
            del questions[0]["id"]
        if change == "duplicate_label":
            questions[0]["options"][0]["label"] = "b"
        payload = {"title": exam.title, "questions": questions, "regrade_previous_attempts": True}
        with (
            patch(
                "apps.attempts.tasks.regrade_exam_attempts_task.delay",
                side_effect=regrade_exam_attempts,
            ) as delay,
            django_capture_on_commit_callbacks(execute=True),
        ):
            res = client.put(url, payload, format="json")
        if change == "duplicate_label":
            assert res.status_code == 400
            delay.assert_not_called()
            exam.refresh_from_db()
            assert exam.current_version == 1
            return
        assert res.status_code == 200, res.data
        safe = change == "answer"
        assert res.data["version"] == 2
        assert res.data["regrade_queued"] == safe
        assert res.data["regrade_blocked"] != safe
        assert delay.call_count == int(safe)
        att.refresh_from_db()
        q1.refresh_from_db()
        assert att.score == (5 if safe else 10)
        assert q1.correct_answer == ("B" if safe else "A")
        assert Notification.objects.filter(
            notification_type=NotificationType.REGRADE_RESULT
        ).count() == int(safe)

    def test_legacy_job_and_stale_versions_are_ignored(self):
        exam, _, q1, _ = _build_exam_for_regrade(self.owner)
        legacy = {
            "order_index": 1,
            "question_type": "single_choice",
            "old_answer": "A",
            "new_answer": "B",
        }
        changes = _corrected_version(exam, [legacy.copy()])
        assert regrade_exam_attempts(exam.pk, [legacy])["questions_synced"] == 0
        _corrected_version(exam, [])
        assert regrade_exam_attempts(exam.pk, changes)["questions_synced"] == 0
        q1.refresh_from_db()
        assert q1.correct_answer == "A"
