from django.contrib import admin

from apps.exams.models import Exam, ExamOption, ExamVersion, Question


@admin.register(Exam)
class ExamAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "owner",
        "subject",
        "grade",
        "visibility",
        "status",
        "question_count",
        "created_at",
    )
    list_filter = ("visibility", "status", "subject", "grade", "difficulty")
    search_fields = ("title", "owner__email")


@admin.register(ExamVersion)
class ExamVersionAdmin(admin.ModelAdmin):
    list_display = ("exam", "version_number", "created_at")


@admin.register(Question)
class QuestionAdmin(admin.ModelAdmin):
    list_display = ("exam_version", "order_index", "question_type", "correct_answer")


@admin.register(ExamOption)
class ExamOptionAdmin(admin.ModelAdmin):
    list_display = ("question", "label", "is_correct", "order_index")
