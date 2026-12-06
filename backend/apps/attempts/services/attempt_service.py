import random
from datetime import timedelta

from django.db import transaction
from django.db.models import Avg, Count
from django.utils import timezone

from apps.attempts.models import Attempt, AttemptAnswer, AttemptMode, AttemptStatus
from apps.attempts.services.grading import grade_question
from apps.exams.models import Exam, ExamStatus


class AttemptValidationError(Exception):
    """Lỗi nghiệp vụ khi thao tác với lượt làm bài."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def start_attempt(
    *,
    user,
    exam: Exam,
    mode: str = AttemptMode.PRACTICE,
    resume: bool = True,
) -> tuple[Attempt, bool]:
    """Khởi tạo lượt làm bài mới hoặc tiếp tục lượt đang làm dở nếu có."""
    if exam.status != ExamStatus.PUBLISHED:
        raise AttemptValidationError("Đề thi chưa được xuất bản nên chưa thể làm bài.")

    exam_version = (
        exam.versions.filter(version_number=exam.current_version).first()
        or exam.versions.order_by("-version_number").first()
    )
    if exam_version is None:
        raise AttemptValidationError("Đề thi chưa có phiên bản nội dung hợp lệ.")

    questions = list(
        exam_version.questions.prefetch_related("options").order_by("order_index", "id")
    )
    if not questions:
        raise AttemptValidationError("Đề thi chưa có câu hỏi nào.")

    if resume:
        existing = (
            Attempt.objects.filter(
                user=user,
                exam=exam,
                mode=mode,
                status=AttemptStatus.IN_PROGRESS,
            )
            .order_by("-created_at")
            .first()
        )
        if existing is not None:
            existing = expire_if_needed(existing)
            if existing.status == AttemptStatus.IN_PROGRESS:
                return existing, False

    question_ids = [q.id for q in questions]
    if exam.shuffle_questions:
        random.shuffle(question_ids)

    option_orders: dict[str, list[int]] = {}
    for q in questions:
        opt_ids = [opt.id for opt in q.options.all()]
        if exam.shuffle_options:
            random.shuffle(opt_ids)
        option_orders[str(q.id)] = opt_ids

    expires_at = None
    if mode == AttemptMode.EXAM and exam.duration_minutes > 0:
        expires_at = timezone.now() + timedelta(minutes=exam.duration_minutes)

    attempt = Attempt.objects.create(
        user=user,
        exam=exam,
        exam_version=exam_version,
        mode=mode,
        status=AttemptStatus.IN_PROGRESS,
        question_order=question_ids,
        option_orders=option_orders,
        expires_at=expires_at,
        total_questions=len(questions),
    )
    return attempt, True


def expire_if_needed(attempt: Attempt) -> Attempt:
    """Tự động nộp và đánh dấu hết giờ nếu lượt thi thử đã quá hạn (kèm 15s grace period)."""
    if (
        attempt.status == AttemptStatus.IN_PROGRESS
        and attempt.mode == AttemptMode.EXAM
        and attempt.expires_at is not None
        and timezone.now() > attempt.expires_at + timedelta(seconds=15)
    ):
        return submit_attempt(attempt, force_expired=True)
    return attempt


def sync_attempt_answers(attempt: Attempt, answers_data: list[dict]) -> Attempt:
    """Đồng bộ hàng loạt câu trả lời và đánh dấu xem lại từ client."""
    attempt = expire_if_needed(attempt)
    if attempt.status != AttemptStatus.IN_PROGRESS:
        raise AttemptValidationError("Lượt làm bài đã kết thúc, không thể lưu thêm đáp án.")

    valid_question_ids = set(attempt.exam_version.questions.values_list("id", flat=True))
    now = timezone.now()

    with transaction.atomic():
        for item in answers_data:
            qid = item["question_id"]
            if qid not in valid_question_ids:
                continue
            selected_answer = (item.get("selected_answer") or "").strip()
            selected_payload = item.get("selected_payload") or {}
            is_flagged = bool(item.get("is_flagged", False))

            AttemptAnswer.objects.update_or_create(
                attempt=attempt,
                question_id=qid,
                defaults={
                    "selected_answer": selected_answer,
                    "selected_payload": selected_payload,
                    "is_flagged": is_flagged,
                    "answered_at": now if (selected_answer or selected_payload) else None,
                },
            )

        attempt.last_synced_at = now
        attempt.save(update_fields=["last_synced_at", "updated_at"])

    return attempt


def check_single_question(
    *,
    attempt: Attempt,
    question_id: int,
    selected_answer: str,
    selected_payload: dict | None = None,
) -> dict:
    """Kiểm tra đáp án ngay cho 1 câu hỏi (chỉ áp dụng ở chế độ Luyện tập)."""
    attempt = expire_if_needed(attempt)
    if attempt.status != AttemptStatus.IN_PROGRESS:
        raise AttemptValidationError("Lượt làm bài đã kết thúc.")
    if attempt.mode != AttemptMode.PRACTICE:
        raise AttemptValidationError("Chỉ chế độ Luyện tập mới hỗ trợ kiểm tra đáp án ngay.")

    question = attempt.exam_version.questions.filter(id=question_id).first()
    if question is None:
        raise AttemptValidationError("Câu hỏi không thuộc phiên bản đề thi này.")

    cleaned_answer = (selected_answer or "").strip()
    payload = selected_payload or {}
    grade_res = grade_question(
        question_type=question.question_type,
        correct_answer=question.correct_answer,
        selected_answer=cleaned_answer,
        selected_payload=payload,
    )

    now = timezone.now()
    AttemptAnswer.objects.update_or_create(
        attempt=attempt,
        question=question,
        defaults={
            "selected_answer": cleaned_answer,
            "selected_payload": payload,
            "is_correct": grade_res.is_correct,
            "earned_points": grade_res.earned_points,
            "answered_at": now if (cleaned_answer or payload) else None,
        },
    )

    return {
        "question_id": question.id,
        "selected_answer": cleaned_answer,
        "is_correct": grade_res.is_correct,
        "earned_points": grade_res.earned_points,
        "correct_answer": question.correct_answer,
        "explanation": question.explanation,
    }


def submit_attempt(attempt: Attempt, force_expired: bool = False) -> Attempt:
    """Nộp bài, chấm điểm toàn bộ câu hỏi và cập nhật thống kê đề thi (idempotent)."""
    with transaction.atomic():
        locked = (
            Attempt.objects.select_for_update()
            .select_related("exam", "exam_version")
            .get(pk=attempt.pk)
        )
        if locked.status != AttemptStatus.IN_PROGRESS:
            return locked

        questions = list(locked.exam_version.questions.all())
        existing_answers = {ans.question_id: ans for ans in locked.answers.all()}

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
                if ans is not None:
                    ans.is_correct = False
                    ans.earned_points = 0.0
                    answers_to_update.append(ans)
                continue

            res = grade_question(
                question_type=q.question_type,
                correct_answer=q.correct_answer,
                selected_answer=ans.selected_answer,
                selected_payload=ans.selected_payload,
            )
            ans.is_correct = res.is_correct
            ans.earned_points = res.earned_points
            answers_to_update.append(ans)

            total_points += res.earned_points
            if res.is_correct:
                correct_count += 1
            else:
                wrong_count += 1

        if answers_to_update:
            AttemptAnswer.objects.bulk_update(
                answers_to_update,
                ["is_correct", "earned_points", "updated_at"],
            )

        now = timezone.now()
        elapsed = max(0, int((now - locked.started_at).total_seconds()))
        if force_expired and locked.expires_at is not None:
            max_seconds = max(0, int((locked.expires_at - locked.started_at).total_seconds()))
            elapsed = min(elapsed, max_seconds)

        total_q = len(questions)
        score = round((total_points / total_q) * 10, 2) if total_q > 0 else 0.0
        is_anomaly_fast = bool(
            locked.mode == AttemptMode.EXAM and total_q >= 5 and elapsed < total_q * 2
        )

        locked.status = AttemptStatus.EXPIRED if force_expired else AttemptStatus.SUBMITTED
        locked.submitted_at = now
        locked.time_spent_seconds = elapsed
        locked.score = score
        locked.correct_count = correct_count
        locked.wrong_count = wrong_count
        locked.unanswered_count = unanswered_count
        locked.total_questions = total_q
        locked.is_anomaly_fast = is_anomaly_fast
        locked.save(
            update_fields=[
                "status",
                "submitted_at",
                "time_spent_seconds",
                "score",
                "correct_count",
                "wrong_count",
                "unanswered_count",
                "total_questions",
                "is_anomaly_fast",
                "updated_at",
            ]
        )

        stats = Attempt.objects.filter(
            exam=locked.exam,
            status__in=[AttemptStatus.SUBMITTED, AttemptStatus.EXPIRED],
        ).aggregate(cnt=Count("id"), avg=Avg("score"))

        Exam.objects.filter(pk=locked.exam_id).update(
            attempt_count=stats["cnt"] or 0,
            average_score=round(stats["avg"], 2) if stats["avg"] is not None else None,
        )

        return locked
