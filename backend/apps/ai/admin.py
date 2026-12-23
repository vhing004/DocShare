from django.contrib import admin

from apps.ai.models import AIExplanationCache, AIUsageLog


@admin.register(AIExplanationCache)
class AIExplanationCacheAdmin(admin.ModelAdmin):
    list_display = (
        "short_hash",
        "model_used",
        "input_tokens",
        "output_tokens",
        "hit_count",
        "tokens_saved",
        "updated_at",
    )
    search_fields = ("content_hash", "model_used", "explanation")
    readonly_fields = ("created_at", "updated_at")

    @admin.display(description="Content Hash")
    def short_hash(self, obj: AIExplanationCache) -> str:
        return obj.content_hash[:16]


@admin.register(AIUsageLog)
class AIUsageLogAdmin(admin.ModelAdmin):
    list_display = (
        "created_at",
        "user",
        "feature",
        "status",
        "cache_hit",
        "model",
        "input_tokens",
        "output_tokens",
        "estimated_cost_usd",
        "latency_ms",
    )
    list_filter = ("feature", "status", "cache_hit", "model")
    search_fields = ("user__email", "content_hash", "error_code")
    readonly_fields = [f.name for f in AIUsageLog._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
