from django.contrib.auth import get_user_model

from apps.notifications.models import Notification

User = get_user_model()


def create_notification(
    recipient,
    notification_type: str,
    title: str,
    message: str,
    target_url: str = "",
    metadata: dict | None = None,
) -> Notification | None:
    """Tạo một thông báo cho người dùng cụ thể."""
    if not recipient or not getattr(recipient, "pk", None):
        return None
    return Notification.objects.create(
        recipient=recipient,
        notification_type=notification_type,
        title=title[:200],
        message=message,
        target_url=target_url[:500],
        metadata=metadata or {},
    )


def notify_moderators(
    notification_type: str,
    title: str,
    message: str,
    target_url: str = "",
    metadata: dict | None = None,
) -> int:
    """Gửi thông báo đồng loạt tới tất cả Admin và Moderator đang hoạt động."""
    mods = list(User.objects.filter(role__in=("admin", "moderator"), is_active=True).only("id"))
    if not mods:
        return 0
    objs = [
        Notification(
            recipient=mod,
            notification_type=notification_type,
            title=title[:200],
            message=message,
            target_url=target_url[:500],
            metadata=metadata or {},
        )
        for mod in mods
    ]
    Notification.objects.bulk_create(objs)
    return len(objs)
