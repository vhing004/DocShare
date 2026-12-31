import logging
import time

from botocore.exceptions import BotoCoreError, ClientError
from celery import shared_task
from django.db import transaction

from apps.documents.services import MIME_DOCX, MIME_PDF, StorageService
from apps.imports.models import (
    ConfidenceLevel,
    FileClassification,
    ImportLog,
    ImportLogLevel,
    ImportSession,
    ImportStatus,
    ParsedQuestion,
    QuestionOption,
)
from apps.imports.services.extractors import (
    InvalidFileError,
    ScannedPDFError,
    UnsupportedFormatError,
    extract_docx,
    extract_pdf,
)
from apps.imports.services.parser import (
    AnswerMatcher,
    extract_answer_pairs_from_lines,
    extract_answer_pairs_from_tables,
    merge_answers,
    parse_extracted_document,
)
from apps.imports.services.scorer import score_question

logger = logging.getLogger(__name__)

# Các giai đoạn xử lý pipeline để chẩn đoán lỗi ổn định
STAGE_VALIDATION = "validation"
STAGE_STORAGE = "storage"
STAGE_EXTRACTION = "extraction"
STAGE_PARSING = "question_parsing"
STAGE_MATCHING = "answer_matching"
STAGE_SAVING = "saving"


class NoQuestionsFoundError(InvalidFileError):
    """Không tìm thấy câu hỏi trắc nghiệm nào trong tài liệu."""

    error_code = "NO_QUESTIONS_FOUND"


class TransientStorageError(Exception):
    """Lỗi tạm thời khi truy xuất tệp từ bộ lưu trữ."""

    error_code = "TRANSIENT_STORAGE_ERROR"


def _log(session: ImportSession, step: str, message: str, level: str = ImportLogLevel.INFO) -> None:
    """Ghi một dòng nhật ký vào ImportLog."""
    ImportLog.objects.create(session=session, step=step, level=level, message=message)


def _record_failure(
    session: ImportSession,
    *,
    error_code: str,
    stage: str,
    user_message: str,
    retryable: bool = False,
    file_classification: str | None = None,
) -> dict:
    """Lưu thông tin lỗi chuẩn hóa, không chứa dữ liệu nội bộ hay traceback."""
    meta = dict(session.raw_metadata) if isinstance(session.raw_metadata, dict) else {}
    meta["error"] = {
        "code": error_code,
        "stage": stage,
        "retryable": retryable,
    }
    session.raw_metadata = meta
    session.status = ImportStatus.FAILED
    session.error_message = user_message

    update_fields = ["status", "error_message", "raw_metadata", "updated_at"]
    if file_classification is not None:
        session.file_classification = file_classification
        update_fields.append("file_classification")

    session.save(update_fields=update_fields)
    _log(session, stage, user_message, level=ImportLogLevel.ERROR)
    return {
        "status": "failed",
        "reason": error_code.lower(),
        "error_code": error_code,
        "stage": stage,
    }


def _download_source_or_answer(file_path: str) -> bytes:
    """Đọc bytes từ object storage và chuẩn hóa lỗi kết nối tạm thời."""
    try:
        return StorageService.download_file_bytes(file_path)
    except (ConnectionError, TimeoutError, OSError, BotoCoreError, ClientError) as exc:
        raise TransientStorageError(
            "Không thể đọc tệp từ bộ lưu trữ do lỗi kết nối tạm thời. Vui lòng thử lại sau."
        ) from exc


def _extract_external_answers(answer_bytes: bytes, answer_filename: str) -> dict[int, str]:
    """Trích xuất đáp án từ tệp đáp án riêng (PDF hoặc DOCX)."""
    lower_name = (answer_filename or "").lower()
    if lower_name.endswith(".pdf"):
        doc = extract_pdf(answer_bytes)
    else:
        doc = extract_docx(answer_bytes)
    return merge_answers(
        extract_answer_pairs_from_tables(doc.tables), extract_answer_pairs_from_lines(doc.all_lines)
    )


@shared_task(bind=True, max_retries=2)
def process_import_session_task(self, session_id: str) -> dict:
    """
    Pipeline xử lý nhập đề thi bất đồng bộ:
    tải file từ MinIO -> trích xuất -> tách câu -> ghép đáp án -> chấm tin cậy -> lưu DB.
    """
    start_ts = time.monotonic()
    try:
        session = ImportSession.objects.get(pk=session_id)
    except ImportSession.DoesNotExist:
        logger.warning("ImportSession %s không tồn tại.", session_id)
        return {"status": "not_found"}

    current_stage = STAGE_VALIDATION
    session.status = ImportStatus.PROCESSING
    session.progress_percent = 5
    session.error_message = ""
    session.save(update_fields=["status", "progress_percent", "error_message", "updated_at"])
    _log(session, STAGE_VALIDATION, f"Bắt đầu xử lý tệp '{session.source_filename}'.")

    try:
        # 1. Tải file gốc từ MinIO
        current_stage = STAGE_STORAGE
        if session.source_mime_type not in {MIME_PDF, MIME_DOCX}:
            current_stage = STAGE_VALIDATION
            raise UnsupportedFormatError(
                f"Định dạng file '{session.source_mime_type}' không được hỗ trợ."
            )

        source_bytes = _download_source_or_answer(session.source_file_path)
        session.progress_percent = 20
        session.save(update_fields=["progress_percent", "updated_at"])

        # 2. Phân loại & trích xuất văn bản
        current_stage = STAGE_EXTRACTION
        if session.source_mime_type == MIME_PDF:
            doc = extract_pdf(source_bytes)
            session.file_classification = FileClassification.PDF_TEXT
        else:
            doc = extract_docx(source_bytes)
            session.file_classification = FileClassification.DOCX

        session.total_pages = doc.total_pages
        session.progress_percent = 45
        session.save(
            update_fields=["file_classification", "total_pages", "progress_percent", "updated_at"]
        )
        _log(
            session,
            STAGE_EXTRACTION,
            f"Đã trích xuất {len(doc.all_lines)} dòng văn bản từ {doc.total_pages} trang.",
        )

        # 3. Tách cấu trúc câu hỏi & phương án
        current_stage = STAGE_PARSING
        parse_result = parse_extracted_document(doc)
        session.progress_percent = 65
        session.save(update_fields=["progress_percent", "updated_at"])
        _log(
            session,
            STAGE_PARSING,
            f"Nhận diện được {len(parse_result.questions)} câu hỏi trắc nghiệm.",
        )

        if not parse_result.questions:
            raise NoQuestionsFoundError(
                "Không nhận diện được câu hỏi trắc nghiệm nào trong tài liệu. "
                "Vui lòng kiểm tra định dạng đánh số câu (vd: 'Câu 1.', '1.') và phương án (A, B, C, D)."
            )

        # 4. Ghép đáp án
        current_stage = STAGE_MATCHING
        external_answers: dict[int, str] | None = None
        if session.answer_file_path:
            answer_bytes = _download_source_or_answer(session.answer_file_path)
            external_answers = _extract_external_answers(answer_bytes, session.answer_filename)
            _log(
                session,
                STAGE_MATCHING,
                f"Đã đọc {len(external_answers)} đáp án từ tệp đáp án riêng.",
            )

        warnings = AnswerMatcher.match(parse_result, external_answers=external_answers)
        for warning_msg in warnings:
            _log(session, STAGE_MATCHING, warning_msg, level=ImportLogLevel.WARNING)

        session.progress_percent = 80
        session.save(update_fields=["progress_percent", "updated_at"])

        # 5. Chấm điểm tin cậy và lưu DB (idempotent khi retry)
        current_stage = STAGE_SAVING
        green_count = 0
        yellow_count = 0
        red_count = 0

        with transaction.atomic():
            # Xóa dữ liệu cũ nếu task được chạy lại để tránh trùng câu hỏi
            session.questions.all().delete()

            for q_data in parse_result.questions:
                score, level, reasons = score_question(q_data)
                if level == ConfidenceLevel.HIGH:
                    green_count += 1
                elif level == ConfidenceLevel.MEDIUM:
                    yellow_count += 1
                else:
                    red_count += 1

                q_obj = ParsedQuestion.objects.create(
                    session=session,
                    order_index=q_data.order_index,
                    question_number=q_data.question_number,
                    content=q_data.content,
                    correct_answer=q_data.correct_answer,
                    answer_source=q_data.answer_source,
                    explanation=q_data.explanation,
                    source_page=q_data.source_page,
                    confidence_score=score,
                    confidence_level=level,
                    confidence_reasons=reasons,
                )
                option_objs = [
                    QuestionOption(
                        question=q_obj,
                        label=opt.label,
                        content=opt.content,
                        is_correct=(
                            bool(q_data.correct_answer)
                            and opt.label.upper() == q_data.correct_answer.upper()
                        ),
                        order_index=opt_idx,
                    )
                    for opt_idx, opt in enumerate(q_data.options, start=1)
                ]
                if option_objs:
                    QuestionOption.objects.bulk_create(option_objs)

            duration_ms = int((time.monotonic() - start_ts) * 1000)
            session.total_questions = len(parse_result.questions)
            session.green_count = green_count
            session.yellow_count = yellow_count
            session.red_count = red_count
            session.status = ImportStatus.COMPLETED
            session.progress_percent = 100
            session.raw_metadata = {
                "header_lines": parse_result.header_lines[:10],
                "warnings": warnings,
                "duration_ms": duration_ms,
            }
            session.save(
                update_fields=[
                    "total_questions",
                    "green_count",
                    "yellow_count",
                    "red_count",
                    "status",
                    "progress_percent",
                    "raw_metadata",
                    "updated_at",
                ]
            )

        _log(
            session,
            "done",
            f"Hoàn tất phân tích {session.total_questions} câu "
            f"(Xanh: {green_count}, Vàng: {yellow_count}, Đỏ: {red_count}).",
        )
        return {"status": "completed", "total_questions": session.total_questions}

    except ScannedPDFError as exc:
        return _record_failure(
            session,
            error_code=getattr(exc, "error_code", "SCANNED_PDF_UNSUPPORTED"),
            stage=current_stage,
            user_message=str(exc),
            retryable=False,
            file_classification=FileClassification.PDF_SCANNED,
        )

    except InvalidFileError as exc:
        classification = (
            FileClassification.INVALID
            if session.file_classification == FileClassification.PENDING
            else None
        )
        return _record_failure(
            session,
            error_code=getattr(exc, "error_code", "CORRUPT_FILE"),
            stage=current_stage,
            user_message=str(exc),
            retryable=False,
            file_classification=classification,
        )

    except TransientStorageError as exc:
        logger.warning(
            "Lỗi storage tạm thời ở ImportSession %s (stage=%s, retries=%s)",
            session_id,
            current_stage,
            getattr(self.request, "retries", 0),
            exc_info=True,
        )
        retries = getattr(self.request, "retries", 0)
        called_directly = getattr(self.request, "called_directly", True)
        if not called_directly and retries < self.max_retries:
            _log(
                session,
                current_stage,
                "Kết nối bộ lưu trữ tạm thời gián đoạn, hệ thống đang tự động thử lại.",
                level=ImportLogLevel.WARNING,
            )
            raise self.retry(exc=exc, countdown=2)

        return _record_failure(
            session,
            error_code=exc.error_code,
            stage=current_stage,
            user_message=str(exc),
            retryable=True,
        )

    except Exception:
        logger.exception(
            "Lỗi không mong đợi khi xử lý ImportSession %s (stage=%s)",
            session_id,
            current_stage,
        )
        return _record_failure(
            session,
            error_code="WORKER_ERROR",
            stage=current_stage,
            user_message="Đã xảy ra lỗi hệ thống khi phân tích đề thi. Vui lòng thử lại.",
            retryable=True,
        )
