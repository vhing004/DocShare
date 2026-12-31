import logging

from celery import shared_task

from apps.attempts.services.regrade import regrade_exam_attempts

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=2, default_retry_delay=30)
def regrade_exam_attempts_task(
    self,
    exam_id: str,
    changes: list[dict],
    triggered_by_id: int | None = None,
) -> dict:
    """Task nền (queue low) chấm lại các lượt thi sau khi tác giả sửa đáp án đúng."""
    try:
        return regrade_exam_attempts(
            exam_id=exam_id,
            changes=changes,
            triggered_by_id=triggered_by_id,
        )
    except Exception as exc:
        logger.exception("Lỗi regrade_exam_attempts_task cho exam=%s: %s", exam_id, exc)
        raise self.retry(exc=exc) from exc
