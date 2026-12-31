import logging
from datetime import timedelta
from uuid import UUID

from django.conf import settings
from django.contrib.contenttypes.models import ContentType
from django.core.cache import cache
from django.db import transaction
from django.db.models import Count, Min, Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.accounts.models import ROLE_HIERARCHY, User, UserRole
from apps.accounts.services import revoke_all_user_tokens
from apps.attempts.models import Attempt, AttemptStatus
from apps.documents.models import Document, DocumentVisibility
from apps.exams.models import Exam, ExamReviewStatus, ExamStatus, Question
from apps.moderation.models import (
    AdminLog,
    Report,
    ReportReason,
    ReportStatus,
    ReportTargetType,
    Warning,
    WarningSeverity,
)

logger = logging.getLogger(__name__)

FEATURED_EXAMS_CACHE_KEY = "exams:featured:v1"
ACTIVE_REPORT_STATUSES = [ReportStatus.PENDING, ReportStatus.REVIEWING]


def _invalidate_featured_exams_cache() -> None:
    """Xóa cache đề thi nổi bật khi đề bị ẩn hoặc khôi phục."""
    try:
        cache.delete(FEATURED_EXAMS_CACHE_KEY)
    except Exception:
        logger.warning("Không thể xóa cache featured exams", exc_info=True)


def _record_admin_log(
    *,
    actor: User | None,
    action: str,
    target_type: str = "",
    target_id: str = "",
    target_repr: str = "",
    details: dict | None = None,
    ip_address: str | None = None,
) -> AdminLog:
    """Ghi nhận một dòng nhật ký quản trị bất biến."""
    return AdminLog.objects.create(
        actor=actor,
        action=action,
        target_type=target_type,
        target_id=str(target_id),
        target_repr=target_repr[:255],
        details=details or {},
        ip_address=ip_address,
    )


def resolve_report_target(
    target_type: str, target_id: str
) -> tuple[ContentType, str, object, User | None]:
    """
    Ánh xạ (target_type, target_id) sang (ContentType, object_id, instance, owner).
    Ném ValidationError nếu loại đối tượng không hợp lệ hoặc không tồn tại.
    """
    raw_id = str(target_id).strip()
    if not raw_id:
        raise ValidationError({"target_id": "ID đối tượng không hợp lệ."})

    if target_type == ReportTargetType.DOCUMENT:
        try:
            pk = int(raw_id)
        except ValueError as exc:
            raise ValidationError({"target_id": "ID tài liệu phải là số nguyên."}) from exc
        obj = Document.objects.select_related("owner").filter(pk=pk).first()
        if obj is None:
            raise ValidationError({"target_id": "Không tìm thấy tài liệu cần báo cáo."})
        return ContentType.objects.get_for_model(Document), str(obj.pk), obj, obj.owner

    if target_type == ReportTargetType.EXAM:
        try:
            uid = UUID(raw_id)
        except ValueError as exc:
            raise ValidationError({"target_id": "ID đề thi phải là UUID hợp lệ."}) from exc
        obj = Exam.objects.select_related("owner").filter(pk=uid).first()
        if obj is None:
            raise ValidationError({"target_id": "Không tìm thấy đề thi cần báo cáo."})
        return ContentType.objects.get_for_model(Exam), str(obj.pk), obj, obj.owner

    if target_type == ReportTargetType.QUESTION:
        try:
            pk = int(raw_id)
        except ValueError as exc:
            raise ValidationError({"target_id": "ID câu hỏi phải là số nguyên."}) from exc
        obj = Question.objects.select_related("exam_version__exam__owner").filter(pk=pk).first()
        if obj is None:
            raise ValidationError({"target_id": "Không tìm thấy câu hỏi cần báo cáo."})
        owner = obj.exam_version.exam.owner
        return ContentType.objects.get_for_model(Question), str(obj.pk), obj, owner

    if target_type == ReportTargetType.USER:
        try:
            pk = int(raw_id)
        except ValueError as exc:
            raise ValidationError({"target_id": "ID người dùng phải là số nguyên."}) from exc
        obj = User.objects.filter(pk=pk).first()
        if obj is None:
            raise ValidationError({"target_id": "Không tìm thấy người dùng cần báo cáo."})
        return ContentType.objects.get_for_model(User), str(obj.pk), obj, obj

    raise ValidationError({"target_type": "Loại đối tượng báo cáo không hợp lệ."})


@transaction.atomic
def create_report_and_check_autohide(
    *,
    reporter: User,
    target_type: str,
    target_id: str,
    reason: str,
    description: str = "",
    ip_address: str | None = None,
) -> tuple[Report, bool]:
    """
    Tạo báo cáo vi phạm và kiểm tra ngưỡng tự ẩn nội dung.
    Trả về (report, auto_hidden_now).
    """
    content_type, normalized_id, target_obj, owner = resolve_report_target(target_type, target_id)

    if owner is not None and owner.pk == reporter.pk:
        raise ValidationError("Bạn không thể tự báo cáo nội dung hoặc tài khoản của chính mình.")

    already_reported = Report.objects.filter(
        reporter=reporter,
        content_type=content_type,
        object_id=normalized_id,
        status__in=ACTIVE_REPORT_STATUSES,
    ).exists()
    if already_reported:
        raise ValidationError("Bạn đã báo cáo đối tượng này và báo cáo đang chờ xử lý.")

    report = Report.objects.create(
        reporter=reporter,
        content_type=content_type,
        object_id=normalized_id,
        target_type=target_type,
        reason=reason,
        description=description.strip(),
        status=ReportStatus.PENDING,
        priority=1,
    )

    active_qs = Report.objects.filter(
        content_type=content_type,
        object_id=normalized_id,
        status__in=ACTIVE_REPORT_STATUSES,
    )
    active_count = active_qs.count()
    active_qs.update(priority=min(active_count, 100))

    threshold = int(settings.LIMITS.get("AUTO_HIDE_REPORT_COUNT", 5))
    auto_hidden_now = False

    if active_count >= threshold and target_type in (
        ReportTargetType.DOCUMENT,
        ReportTargetType.EXAM,
    ):
        current_visibility = getattr(target_obj, "visibility", DocumentVisibility.PRIVATE)
        if current_visibility != DocumentVisibility.PRIVATE:
            report.auto_hidden_triggered = True
            report.previous_visibility = current_visibility
            report.save(
                update_fields=["auto_hidden_triggered", "previous_visibility", "updated_at"]
            )

            target_obj.visibility = DocumentVisibility.PRIVATE
            target_obj.save(update_fields=["visibility", "updated_at"])
            auto_hidden_now = True

            if target_type == ReportTargetType.EXAM:
                _invalidate_featured_exams_cache()

            _record_admin_log(
                actor=None,
                action="report.auto_hide",
                target_type=target_type,
                target_id=normalized_id,
                target_repr=str(target_obj),
                details={
                    "active_report_count": active_count,
                    "threshold": threshold,
                    "previous_visibility": current_visibility,
                    "trigger_report_id": report.pk,
                },
                ip_address=ip_address,
            )

    from apps.notifications.models import NotificationType
    from apps.notifications.services import create_notification, notify_moderators

    notify_moderators(
        notification_type=NotificationType.REPORT_NEW,
        title=f"Báo cáo mới ({report.get_target_type_display()})",
        message=f"Lý do: {report.get_reason_display()}. {description.strip()[:120]}".strip(),
        target_url="/admin?tab=reports",
        metadata={"report_id": report.pk, "target_type": target_type, "reason": reason},
    )

    if owner is not None and (
        reason == ReportReason.MISLEADING or target_type == ReportTargetType.QUESTION
    ):
        exam_id = (
            str(target_obj.exam_version.exam_id)
            if target_type == ReportTargetType.QUESTION
            and getattr(target_obj, "exam_version", None)
            else str(target_obj.pk)
            if target_type == ReportTargetType.EXAM
            else ""
        )
        target_edit_url = f"/exams/{exam_id}/edit" if exam_id else "/exams/mine"
        title = (
            "Có góp ý báo lỗi đáp án trên đề thi của bạn"
            if reason == ReportReason.MISLEADING
            else "Có báo lỗi câu hỏi trên đề thi của bạn"
        )
        create_notification(
            recipient=owner,
            notification_type=NotificationType.ANSWER_FEEDBACK,
            title=title,
            message=description.strip()
            or f"Người dùng đã báo lỗi câu hỏi ({report.get_reason_display()}).",
            target_url=target_edit_url,
            metadata={"report_id": report.pk, "exam_id": exam_id, "target_type": target_type},
        )

    return report, auto_hidden_now


@transaction.atomic
def issue_warning(
    *,
    user: User,
    issued_by: User | None,
    severity: str,
    reason: str,
    report: Report | None = None,
    duration_days: int | None = None,
    ip_address: str | None = None,
) -> Warning:
    """Tạo cảnh cáo/xử phạt và thực thi khóa tài khoản nếu ở mức ban."""
    expires_at = None
    if severity == WarningSeverity.TEMP_BAN:
        days = duration_days if duration_days and duration_days > 0 else 7
        expires_at = timezone.now() + timedelta(days=days)
    elif severity == WarningSeverity.RESTRICT_PUBLISH and duration_days and duration_days > 0:
        expires_at = timezone.now() + timedelta(days=duration_days)

    warning = Warning.objects.create(
        user=user,
        issued_by=issued_by,
        report=report,
        severity=severity,
        reason=reason.strip(),
        expires_at=expires_at,
        is_active=True,
    )

    if severity in (WarningSeverity.TEMP_BAN, WarningSeverity.PERMANENT_BAN):
        if user.is_active:
            user.is_active = False
            user.save(update_fields=["is_active"])
        revoke_all_user_tokens(user)

    _record_admin_log(
        actor=issued_by,
        action="warning.issue",
        target_type=ReportTargetType.USER,
        target_id=str(user.pk),
        target_repr=user.email,
        details={
            "warning_id": warning.pk,
            "severity": severity,
            "reason": warning.reason,
            "expires_at": expires_at.isoformat() if expires_at else None,
            "report_id": report.pk if report else None,
        },
        ip_address=ip_address,
    )
    return warning


@transaction.atomic
def process_report(
    *,
    report: Report,
    actor: User,
    decision: str,
    resolution_note: str = "",
    delete_content: bool = False,
    warning_severity: str | None = None,
    warning_days: int | None = None,
    ip_address: str | None = None,
) -> dict:
    """
    Xử lý báo cáo vi phạm (và gom đóng toàn bộ báo cáo đang mở cùng đối tượng).
    decision: 'resolve' (vi phạm) | 'dismiss' (không vi phạm) | 'feedback_author' (góp ý đáp án cho tác giả).
    """
    if report.status not in ACTIVE_REPORT_STATUSES:
        raise ValidationError("Báo cáo này đã được xử lý trước đó.")

    if decision not in ("resolve", "dismiss", "feedback_author"):
        raise ValidationError(
            {"decision": "Quyết định phải là 'resolve', 'dismiss' hoặc 'feedback_author'."}
        )

    now = timezone.now()
    sibling_reports = list(
        Report.objects.select_for_update().filter(
            content_type=report.content_type,
            object_id=report.object_id,
            status__in=ACTIVE_REPORT_STATUSES,
        )
    )

    try:
        _, _, target_obj, owner = resolve_report_target(report.target_type, report.object_id)
    except ValidationError:
        target_obj, owner = None, None

    new_status = (
        ReportStatus.RESOLVED
        if decision in ("resolve", "feedback_author")
        else ReportStatus.DISMISSED
    )
    restored = False
    hidden = False
    issued_warning = None

    if decision == "dismiss":
        # Nếu đối tượng từng bị auto-hide, khôi phục về mức hiển thị ban đầu
        auto_hidden_report = (
            Report.objects.filter(
                content_type=report.content_type,
                object_id=report.object_id,
                auto_hidden_triggered=True,
            )
            .exclude(previous_visibility="")
            .order_by("-created_at")
            .first()
        )
        if (
            auto_hidden_report
            and target_obj is not None
            and report.target_type in (ReportTargetType.DOCUMENT, ReportTargetType.EXAM)
            and getattr(target_obj, "visibility", None) == DocumentVisibility.PRIVATE
        ):
            target_obj.visibility = auto_hidden_report.previous_visibility
            target_obj.save(update_fields=["visibility", "updated_at"])
            restored = True
            if report.target_type == ReportTargetType.EXAM:
                _invalidate_featured_exams_cache()

            _record_admin_log(
                actor=actor,
                action="content.restore",
                target_type=report.target_type,
                target_id=report.object_id,
                target_repr=str(target_obj),
                details={
                    "restored_visibility": auto_hidden_report.previous_visibility,
                    "report_id": report.pk,
                },
                ip_address=ip_address,
            )
    elif decision == "feedback_author":
        # Chuyển báo cáo thành góp ý riêng để tác giả xem và sửa đáp án/câu hỏi
        if owner is not None:
            from apps.notifications.models import NotificationType
            from apps.notifications.services import create_notification

            exam_id = (
                str(target_obj.exam_version.exam_id)
                if report.target_type == ReportTargetType.QUESTION
                and getattr(target_obj, "exam_version", None)
                else str(target_obj.pk)
                if report.target_type == ReportTargetType.EXAM and target_obj is not None
                else ""
            )
            create_notification(
                recipient=owner,
                notification_type=NotificationType.ANSWER_FEEDBACK,
                title="Quản trị viên chuyển góp ý đáp án cho bạn",
                message=resolution_note.strip()
                or report.description
                or "Vui lòng kiểm tra và cập nhật lại đáp án/nội dung câu hỏi.",
                target_url=f"/exams/{exam_id}/edit" if exam_id else "/exams/mine",
                metadata={"report_id": report.pk, "exam_id": exam_id},
            )
    else:
        # Quyết định vi phạm: xóa mềm nếu yêu cầu (vi phạm bảo mật/nghiêm trọng) hoặc ẩn nội dung
        if delete_content and target_obj is not None and hasattr(target_obj, "delete"):
            target_obj.delete()
            hidden = True
            if report.target_type == ReportTargetType.EXAM:
                _invalidate_featured_exams_cache()
        elif (
            target_obj is not None
            and report.target_type in (ReportTargetType.DOCUMENT, ReportTargetType.EXAM)
            and getattr(target_obj, "visibility", DocumentVisibility.PRIVATE)
            != DocumentVisibility.PRIVATE
        ):
            if not report.previous_visibility:
                report.previous_visibility = target_obj.visibility
            target_obj.visibility = DocumentVisibility.PRIVATE
            target_obj.save(update_fields=["visibility", "updated_at"])

        if owner is not None:
            from apps.notifications.models import NotificationType
            from apps.notifications.services import create_notification

            create_notification(
                recipient=owner,
                notification_type=NotificationType.MODERATION_ACTION,
                title="Nội dung của bạn đã bị xử lý do vi phạm",
                message=resolution_note.strip()
                or "Nội dung đã bị ẩn hoặc gỡ do vi phạm quy định/bảo mật.",
                target_url="/exams/mine",
                metadata={"report_id": report.pk, "deleted": delete_content},
            )
            hidden = True
            if report.target_type == ReportTargetType.EXAM:
                _invalidate_featured_exams_cache()

        if warning_severity and owner is not None and owner.pk != actor.pk:
            issued_warning = issue_warning(
                user=owner,
                issued_by=actor,
                severity=warning_severity,
                reason=resolution_note or f"Vi phạm qua báo cáo #{report.pk} ({report.reason})",
                report=report,
                duration_days=warning_days,
                ip_address=ip_address,
            )

    for item in sibling_reports:
        item.status = new_status
        item.resolved_by = actor
        item.resolved_at = now
        item.resolution_note = resolution_note.strip()
        item.save(
            update_fields=[
                "status",
                "resolved_by",
                "resolved_at",
                "resolution_note",
                "previous_visibility",
                "updated_at",
            ]
        )

    _record_admin_log(
        actor=actor,
        action=f"report.{decision}",
        target_type=report.target_type,
        target_id=report.object_id,
        target_repr=str(target_obj)
        if target_obj is not None
        else f"{report.target_type}:{report.object_id}",
        details={
            "report_id": report.pk,
            "closed_count": len(sibling_reports),
            "resolution_note": resolution_note.strip(),
            "hidden": hidden,
            "restored": restored,
            "warning_id": issued_warning.pk if issued_warning else None,
        },
        ip_address=ip_address,
    )

    return {
        "report": report,
        "closed_count": len(sibling_reports),
        "hidden": hidden,
        "restored": restored,
        "warning": issued_warning,
    }


def has_active_publish_restriction(user: User) -> bool:
    """Kiểm tra người dùng có đang bị hạn chế đăng tài liệu / xuất bản đề không."""
    if not user or not user.is_authenticated:
        return False
    now = timezone.now()
    return (
        Warning.objects.filter(
            user=user,
            is_active=True,
            severity=WarningSeverity.RESTRICT_PUBLISH,
        )
        .filter(Q(expires_at__isnull=True) | Q(expires_at__gt=now))
        .exists()
    )


def get_moderation_stats() -> dict:
    """Thống kê tổng quan phục vụ quản trị tối thiểu."""
    now = timezone.now()
    seven_days_ago = now - timedelta(days=7)
    attempts = Attempt.objects.aggregate(
        total_attempts=Count("id"),
        in_progress_attempts=Count("id", filter=Q(status=AttemptStatus.IN_PROGRESS)),
        finished_attempts=Count(
            "id", filter=Q(status__in=[AttemptStatus.SUBMITTED, AttemptStatus.EXPIRED])
        ),
    )
    active_reports = Report.objects.filter(status__in=ACTIVE_REPORT_STATUSES).aggregate(
        pending_reports=Count("id"),
        oldest_report_at=Min("created_at"),
        auto_hidden_reports=Count("id", filter=Q(auto_hidden_triggered=True)),
    )
    return {
        **active_reports,
        "resolved_reports_7d": Report.objects.filter(
            status__in=[ReportStatus.RESOLVED, ReportStatus.DISMISSED],
            resolved_at__gte=seven_days_ago,
        ).count(),
        "active_warnings": Warning.objects.filter(
            Q(expires_at__isnull=True) | Q(expires_at__gt=now), is_active=True
        ).count(),
        "total_users": User.objects.filter(is_active=True).count(),
        "public_documents": Document.objects.filter(visibility=DocumentVisibility.PUBLIC).count(),
        "public_exams": Exam.objects.filter(
            visibility=DocumentVisibility.PUBLIC,
            status=ExamStatus.PUBLISHED,
        ).count(),
        "pending_exams": Exam.objects.filter(review_status=ExamReviewStatus.PENDING_REVIEW).count(),
        "as_of": now.isoformat(),
        **attempts,
    }


@transaction.atomic
def update_user_role(
    *,
    actor: User,
    target_user: User,
    new_role: str,
    ip_address: str | None = None,
) -> User:
    """Thay đổi vai trò của người dùng (chỉ dành cho Admin)."""
    if actor.pk == target_user.pk:
        raise ValidationError("Bạn không thể tự thay đổi vai trò của chính mình.")
    if new_role not in UserRole.values:
        raise ValidationError({"role": "Vai trò không hợp lệ."})

    old_role = target_user.role
    if old_role == new_role:
        return target_user

    target_user.role = new_role
    target_user.save(update_fields=["role", "updated_at"])

    # Nếu bị hạ quyền, thu hồi các phiên refresh token cũ để áp dụng quyền mới ngay
    if ROLE_HIERARCHY.get(new_role, 0) < ROLE_HIERARCHY.get(old_role, 0):
        revoke_all_user_tokens(target_user)

    _record_admin_log(
        actor=actor,
        action="user.role_change",
        target_type=ReportTargetType.USER,
        target_id=str(target_user.pk),
        target_repr=target_user.email,
        details={"old_role": old_role, "new_role": new_role},
        ip_address=ip_address,
    )
    return target_user


@transaction.atomic
def update_user_active_status(
    *,
    actor: User,
    target_user: User,
    is_active: bool,
    reason: str = "",
    ip_address: str | None = None,
) -> User:
    """Khóa hoặc mở khóa tài khoản người dùng (chỉ dành cho Admin)."""
    if actor.pk == target_user.pk:
        raise ValidationError("Bạn không thể tự khóa tài khoản của chính mình.")

    if target_user.is_active == is_active:
        return target_user

    target_user.is_active = is_active
    target_user.save(update_fields=["is_active", "updated_at"])

    if not is_active:
        revoke_all_user_tokens(target_user)

    _record_admin_log(
        actor=actor,
        action="user.ban" if not is_active else "user.unban",
        target_type=ReportTargetType.USER,
        target_id=str(target_user.pk),
        target_repr=target_user.email,
        details={"is_active": is_active, "reason": reason.strip()},
        ip_address=ip_address,
    )
    return target_user
