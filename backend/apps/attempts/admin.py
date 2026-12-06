from django.contrib import admin

from apps.attempts.models import Attempt, AttemptAnswer


@admin.register(Attempt)
class AttemptAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "exam",
        "mode",
        "status",
        "score",
        "correct_count",
        "total_questions",
        "started_at",
        "submitted_at",
    )
    list_filter = ("mode", "status", "is_anomaly_fast")
    search_fields = ("user__email", "exam__title")


@admin.register(AttemptAnswer)
class AttemptAnswerAdmin(admin.ModelAdmin):
    list_display = (
        "attempt",
        "question",
        "selected_answer",
        "is_flagged",
        "is_correct",
        "earned_points",
    )
    list_filter = ("is_flagged", "is_correct")
