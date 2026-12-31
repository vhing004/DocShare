import logging
from uuid import UUID

from django.db import transaction
from django.db.models import Avg, Count

from apps.attempts.models import Attempt, AttemptAnswer, AttemptStatus
from apps.attempts.services.grading import grade_question
from apps.exams.models import Exam, ExamOption, Question
from apps.notifications.models import NotificationType
from apps.notifications.services import create_notification

logger = logging.getLogger(__name__)


def _same_question(old: Question, new: Question) -> bool:
    return (
        old.question_type == new.question_type
        and old.content == new.content
        and old.order_index == new.order_index
        and [(o.label, o.content) for o in old.options.all()]
        == [(o.label, o.content) for o in new.options.all()]
    )


@transaction.atomic
def regrade_exam_attempts(
    exam_id: str | UUID,
    changes: list[dict],
    triggered_by_id: int | None = None,
) -> dict:
    """Chỉ sửa khóa trên bản ngay trước, khi cặp ID và nội dung đều đã xác minh."""
    empty = dict(regraded_attempts=0, score_changed_count=0, notified_count=0, questions_synced=0)
    exam = Exam.objects.select_for_update().filter(pk=exam_id).first()
    if not exam or not changes or exam.current_version < 2:
        return empty
    previous = exam.versions.filter(version_number=exam.current_version - 1).first()
    latest = exam.versions.filter(version_number=exam.current_version).first()
    if not previous or not latest:
        return empty
    questions = list(previous.questions.prefetch_related("options"))
    replacements = list(latest.questions.prefetch_related("options"))
    if len(questions) != len(replacements) or not all(
        _same_question(old, new) for old, new in zip(questions, replacements, strict=True)
    ):
        return empty
    pairs = {(q.id, r.id): (q, r) for q, r in zip(questions, replacements, strict=True)}
    updates = {}
    for item in changes:
        pair = pairs.get((item.get("question_id"), item.get("replacement_id")))
        if not pair:
            return empty
        q, replacement = pair
        new_ans = replacement.correct_answer
        if (
            not new_ans
            or item.get("new_answer") != new_ans
            or q.correct_answer not in (item.get("old_answer"), new_ans)
        ):
            return empty
        if q.correct_answer != new_ans:
            updates[q] = new_ans
    if not updates:
        return empty
    questions_synced = 0
    for q, new_ans in updates.items():
        q.correct_answer = new_ans
        q.save(update_fields=["correct_answer", "updated_at"])
        if q.question_type == "single_choice":
            new_upper = new_ans.upper()
            ExamOption.objects.filter(question=q).update(is_correct=False)
            ExamOption.objects.filter(question=q, label__iexact=new_upper).update(is_correct=True)
        questions_synced += 1

    # 2. Chấm lại từng Attempt đã nộp / hết giờ
    attempts_qs = (
        Attempt.objects.filter(
            exam_id=exam.id,
            exam_version=previous,
            status__in=[AttemptStatus.SUBMITTED, AttemptStatus.EXPIRED],
        )
        .select_related("user", "exam_version")
        .order_by("id")
    )

    changed_indices = sorted(q.order_index for q in updates)
    regraded_attempts = 0
    score_changed_count = 0
    notified_count = 0

    for attempt in attempts_qs.iterator(chunk_size=100):
        with transaction.atomic():
            locked = Attempt.objects.select_for_update().get(pk=attempt.pk)
            existing_answers = {
                ans.question_id: ans for ans in AttemptAnswer.objects.filter(attempt=locked)
            }

            total_points = 0.0
            correct_count = 0
            wrong_count = 0
            unanswered_count = 0
            answers_to_update: list[AttemptAnswer] = []

            for q in questions:
                ans = existing_answers.get(q.id)
                has_choice = ans is not None and bool(
                    (ans.selected_answer and ans.selected_answer.strip()) or ans.selected_payload
                )
                if not has_choice:
                    unanswered_count += 1
                    continue

                res = grade_question(
                    question_type=q.question_type,
                    correct_answer=q.correct_answer,
                    selected_answer=ans.selected_answer,
                    selected_payload=ans.selected_payload,
                )
                if ans.is_correct != res.is_correct or ans.earned_points != res.earned_points:
                    ans.is_correct = res.is_correct
                    ans.earned_points = res.earned_points
                    answers_to_update.append(ans)

                total_points += res.earned_points
                if res.is_correct:
                    correct_count += 1
                else:
                    wrong_count += 1

            total_q = len(questions)
            new_score = round((total_points / total_q) * 10, 2) if total_q > 0 else 0.0
            old_score = locked.score if locked.score is not None else 0.0

            if answers_to_update:
                AttemptAnswer.objects.bulk_update(
                    answers_to_update,
                    ["is_correct", "earned_points", "updated_at"],
                )

            score_changed = (
                abs(new_score - old_score) >= 1e-6
                or locked.correct_count != correct_count
                or locked.wrong_count != wrong_count
                or locked.unanswered_count != unanswered_count
            )

            regraded_attempts += 1
            if score_changed:
                locked.score = new_score
                locked.correct_count = correct_count
                locked.wrong_count = wrong_count
                locked.unanswered_count = unanswered_count
                locked.total_questions = total_q
                locked.save(
                    update_fields=[
                        "score",
                        "correct_count",
                        "wrong_count",
                        "unanswered_count",
                        "total_questions",
                        "updated_at",
                    ]
                )
                score_changed_count += 1

                # Gửi thông báo cho thí sinh khi điểm số thực sự thay đổi
                if abs(new_score - old_score) >= 1e-6:
                    delta_str = ", ".join(f"Câu {idx}" for idx in changed_indices[:5])
                    if len(changed_indices) > 5:
                        delta_str += f" (+{len(changed_indices) - 5} câu)"
                    create_notification(
                        recipient=attempt.user,
                        notification_type=NotificationType.REGRADE_RESULT,
                        title=f"Cập nhật điểm đề thi: {exam.title}",
                        message=(
                            f"Đáp án ({delta_str}) vừa được cập nhật. "
                            f"Điểm của bạn thay đổi từ {old_score:.2f} → {new_score:.2f}."
                        ),
                        target_url=f"/attempt/{locked.id}/result",
                        metadata={
                            "exam_id": str(exam.id),
                            "attempt_id": str(locked.id),
                            "old_score": old_score,
                            "new_score": new_score,
                            "changed_questions": changed_indices,
                            "triggered_by_id": triggered_by_id,
                        },
                    )
                    notified_count += 1

    # 3. Cập nhật thống kê trung bình của đề thi
    stats = Attempt.objects.filter(
        exam_id=exam.id,
        status__in=[AttemptStatus.SUBMITTED, AttemptStatus.EXPIRED],
    ).aggregate(cnt=Count("id"), avg=Avg("score"))
    Exam.objects.filter(pk=exam.id).update(
        attempt_count=stats["cnt"] or 0,
        average_score=round(stats["avg"], 2) if stats["avg"] is not None else None,
    )

    summary = {
        "regraded_attempts": regraded_attempts,
        "score_changed_count": score_changed_count,
        "notified_count": notified_count,
        "questions_synced": questions_synced,
    }
    logger.info("Regrade hoàn tất cho exam=%s: %s", exam.id, summary)
    return summary
