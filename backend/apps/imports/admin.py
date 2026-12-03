from django.contrib import admin

from .models import ImportLog, ImportSession, ParsedQuestion, QuestionOption


class QuestionOptionInline(admin.TabularInline):
    """Hiển thị các phương án ngay trong trang sửa câu hỏi."""

    model = QuestionOption
    extra = 0


@admin.register(ImportSession)
class ImportSessionAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "user",
        "file_classification",
        "status",
        "progress_percent",
        "total_questions",
        "green_count",
        "yellow_count",
        "red_count",
        "created_at",
    )
    list_filter = ("status", "file_classification", "subject", "grade")
    search_fields = ("title", "source_filename", "user__email")
    readonly_fields = ("id", "created_at", "updated_at")


@admin.register(ParsedQuestion)
class ParsedQuestionAdmin(admin.ModelAdmin):
    list_display = (
        "session",
        "order_index",
        "question_number",
        "correct_answer",
        "answer_source",
        "confidence_level",
        "confidence_score",
    )
    list_filter = ("confidence_level", "answer_source", "is_skipped")
    search_fields = ("content",)
    inlines = [QuestionOptionInline]


@admin.register(ImportLog)
class ImportLogAdmin(admin.ModelAdmin):
    list_display = ("session", "step", "level", "message", "created_at")
    list_filter = ("step", "level")
