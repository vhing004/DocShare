from dataclasses import dataclass

from django.db import transaction

from apps.documents.models import DocumentVisibility
from apps.exams.models import Exam, ExamOption, ExamReviewStatus, ExamStatus, ExamVersion, Question
from apps.imports.models import ConfidenceLevel, ImportSession, ImportStatus


class PublishValidationError(Exception):
    """Lỗi điều kiện khi xuất bản phiên nhập đề thành đề thi."""

    def __init__(self, message: str, errors: list[str] | None = None):
        super().__init__(message)
        self.message = message
        self.errors = errors or [message]


@dataclass
class PublishExamConfig:
    """Cấu hình đề thi khi xuất bản từ ImportSession."""

    title: str
    description: str
    subject: str
    grade: str
    year: int | None
    difficulty: str
    duration_minutes: int
    visibility: str
    shuffle_questions: bool
    shuffle_options: bool
    show_answer_immediately: bool
    request_public_review: bool = False


def publish_import_session(session: ImportSession, user, config: PublishExamConfig) -> Exam:
    """Kiểm tra điều kiện chất lượng và xuất bản ImportSession thành Exam chính thức."""
    if session.status != ImportStatus.COMPLETED:
        raise PublishValidationError("Phiên nhập đề chưa hoàn tất phân tích nên chưa thể xuất bản.")

    if session.published_exam_id is not None:
        raise PublishValidationError("Phiên nhập đề này đã được xuất bản thành đề thi trước đó.")

    active_questions = list(
        session.questions.filter(is_skipped=False)
        .prefetch_related("options")
        .order_by("order_index", "id")
    )
    if not active_questions:
        raise PublishValidationError(
            "Cần ít nhất 1 câu hỏi hợp lệ (không bị bỏ qua) để xuất bản đề thi."
        )

    validation_errors: list[str] = []
    red_indices: list[int] = []
    missing_answer_indices: list[int] = []
    invalid_content_indices: list[int] = []

    for idx, q in enumerate(active_questions, start=1):
        if not q.content.strip():
            invalid_content_indices.append(idx)
        non_empty_opts = [opt for opt in q.options.all() if opt.content.strip()]
        if len(non_empty_opts) < 2:
            invalid_content_indices.append(idx)

        valid_labels = {opt.label.upper() for opt in non_empty_opts}
        if len(valid_labels) != len(non_empty_opts):
            validation_errors.append(f"Câu {idx} có nhãn phương án trùng nhau.")
        if not q.correct_answer or q.correct_answer.upper() not in valid_labels:
            missing_answer_indices.append(idx)

        if q.confidence_level == ConfidenceLevel.LOW:
            red_indices.append(idx)

    if invalid_content_indices:
        unique_nums = ", ".join(str(n) for n in sorted(set(invalid_content_indices))[:10])
        validation_errors.append(
            f"Các câu chưa đủ nội dung hoặc ít hơn 2 phương án hợp lệ: câu {unique_nums}."
        )

    if missing_answer_indices:
        unique_nums = ", ".join(str(n) for n in sorted(set(missing_answer_indices))[:10])
        validation_errors.append(f"Các câu chưa có đáp án đúng hợp lệ: câu {unique_nums}.")

    is_staff = getattr(user, "role", None) in ("admin", "moderator")
    wants_public = config.request_public_review or config.visibility == DocumentVisibility.PUBLIC

    if wants_public and red_indices:
        unique_nums = ", ".join(str(n) for n in sorted(set(red_indices))[:10])
        validation_errors.append(
            f"Đề công khai không được còn câu mức Đỏ (cần sửa hoặc bỏ qua câu {unique_nums})."
        )

    if validation_errors:
        raise PublishValidationError(
            "Đề thi chưa đạt điều kiện xuất bản.",
            errors=validation_errors,
        )

    if is_staff and config.visibility == DocumentVisibility.PUBLIC:
        actual_visibility = DocumentVisibility.PUBLIC
        review_status = ExamReviewStatus.APPROVED
    elif wants_public:
        # Đề mới của user mặc định là private (lưu trữ) và chờ admin duyệt trước khi công khai
        actual_visibility = DocumentVisibility.PRIVATE
        review_status = ExamReviewStatus.PENDING_REVIEW
    else:
        actual_visibility = config.visibility
        review_status = ExamReviewStatus.NONE

    with transaction.atomic():
        exam = Exam.objects.create(
            owner=user,
            title=config.title.strip(),
            description=config.description.strip(),
            subject=config.subject,
            grade=config.grade,
            year=config.year,
            difficulty=config.difficulty,
            duration_minutes=config.duration_minutes,
            visibility=actual_visibility,
            status=ExamStatus.PUBLISHED,
            review_status=review_status,
            shuffle_questions=config.shuffle_questions,
            shuffle_options=config.shuffle_options,
            show_answer_immediately=config.show_answer_immediately,
            question_count=len(active_questions),
            current_version=1,
        )
        version = ExamVersion.objects.create(
            exam=exam,
            version_number=1,
            change_note="Xuất bản từ phiên nhập đề",
        )

        for order_idx, pq in enumerate(active_questions, start=1):
            question = Question.objects.create(
                exam_version=version,
                order_index=order_idx,
                content=pq.content.strip(),
                question_type=pq.question_type,
                correct_answer=pq.correct_answer.upper(),
                explanation=pq.explanation.strip(),
                source_page=pq.source_page,
            )
            options_to_create = []
            for opt_idx, opt in enumerate(pq.options.order_by("order_index"), start=1):
                if not opt.content.strip():
                    continue
                options_to_create.append(
                    ExamOption(
                        question=question,
                        label=opt.label.upper(),
                        content=opt.content.strip(),
                        is_correct=(opt.label.upper() == question.correct_answer),
                        order_index=opt_idx,
                    )
                )
            ExamOption.objects.bulk_create(options_to_create)

        session.published_exam = exam
        session.save(update_fields=["published_exam", "updated_at"])

    if review_status == ExamReviewStatus.PENDING_REVIEW:
        from apps.notifications.models import NotificationType
        from apps.notifications.services import notify_moderators

        notify_moderators(
            notification_type=NotificationType.EXAM_REVIEW_PENDING,
            title="Có đề thi mới chờ duyệt công khai",
            message=f"Đề thi '{exam.title}' đang chờ quản trị viên kiểm duyệt.",
            target_url="/admin?tab=exams",
            metadata={"exam_id": str(exam.id)},
        )

    return exam
