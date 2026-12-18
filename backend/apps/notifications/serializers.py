from rest_framework import serializers

from apps.notifications.models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    """Serializer hiển thị thông báo cho người dùng và admin."""

    class Meta:
        model = Notification
        fields = [
            "id",
            "notification_type",
            "title",
            "message",
            "target_url",
            "is_read",
            "metadata",
            "created_at",
        ]
