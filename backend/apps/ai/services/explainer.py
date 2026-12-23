from dataclasses import dataclass

from django.conf import settings
from django.core.cache import cache
from django.db.models import F

from apps.ai.models import AIExplanationCache, AIFeature, AIUsageLog, AIUsageStatus
from apps.ai.services.cache_key import build_question_content_hash
from apps.ai.services.gateway import AIGatewayError, call_explanation_llm
from apps.ai.services.quota import (
    check_global_budget,
    check_user_quota,
    get_quota_status,
    record_global_budget_usage,
    record_user_token_usage,
)
from apps.exams.models import Question

REDIS_EXPLAIN_PREFIX = "ai:explain:"


class AIExplainError(Exception):
    """Lỗi nghiệp vụ khi yêu cầu giải thích câu hỏi bằng AI."""

    def __init__(self, code: str, message: str, http_status: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.http_status = http_status


@dataclass
class ExplainResult:
    question_id: int
    explanation: str
    source: str  # "question_db" | "cache" | "ai"
    model: str
    cache_hit: bool
    quota: dict


def _redis_key(content_hash: str) -> str:
    return f"{REDIS_EXPLAIN_PREFIX}{content_hash}"


def explain_question_for_user(user, question: Question) -> ExplainResult:
    """
    Điều phối cache 3 tầng cho lời giải câu hỏi:
    1. Question.explanation trong DB (0 token, không trừ quota)
    2. Redis -> AIExplanationCache trong PostgreSQL (không trừ quota)
    3. Gọi LiteLLM sau khi kiểm tra quota user và hard limit ngân sách ngày
    """
    # Tầng 1: lời giải sẵn có của đề thi
    existing_explanation = (question.explanation or "").strip()
    if existing_explanation:
        return ExplainResult(
            question_id=question.id,
            explanation=existing_explanation,
            source="question_db",
            model="",
            cache_hit=True,
            quota=get_quota_status(user),
        )

    content_hash = build_question_content_hash(question)
    redis_key = _redis_key(content_hash)

    # Tầng 2a: Redis cache
    cached_payload = cache.get(redis_key)
    if isinstance(cached_payload, dict) and cached_payload.get("explanation"):
        AIExplanationCache.objects.filter(content_hash=content_hash).update(
            hit_count=F("hit_count") + 1,
            tokens_saved=F("tokens_saved") + int(cached_payload.get("total_tokens", 0) or 0),
        )
        AIUsageLog.objects.create(
            user=user,
            feature=AIFeature.EXPLAIN_QUESTION,
            question_id=question.id,
            content_hash=content_hash,
            model=str(cached_payload.get("model", "")),
            cache_hit=True,
            status=AIUsageStatus.SUCCESS,
        )
        return ExplainResult(
            question_id=question.id,
            explanation=str(cached_payload["explanation"]),
            source="cache",
            model=str(cached_payload.get("model", "")),
            cache_hit=True,
            quota=get_quota_status(user),
        )

    # Tầng 2b: PostgreSQL cache
    db_cache = AIExplanationCache.objects.filter(content_hash=content_hash).first()
    if db_cache is not None:
        total_tokens = int(db_cache.input_tokens) + int(db_cache.output_tokens)
        AIExplanationCache.objects.filter(pk=db_cache.pk).update(
            hit_count=F("hit_count") + 1,
            tokens_saved=F("tokens_saved") + total_tokens,
        )
        cache.set(
            redis_key,
            {
                "explanation": db_cache.explanation,
                "model": db_cache.model_used,
                "total_tokens": total_tokens,
            },
            timeout=settings.AI_EXPLANATION_CACHE_TTL,
        )
        AIUsageLog.objects.create(
            user=user,
            feature=AIFeature.EXPLAIN_QUESTION,
            question_id=question.id,
            content_hash=content_hash,
            model=db_cache.model_used,
            cache_hit=True,
            status=AIUsageStatus.SUCCESS,
        )
        return ExplainResult(
            question_id=question.id,
            explanation=db_cache.explanation,
            source="cache",
            model=db_cache.model_used,
            cache_hit=True,
            quota=get_quota_status(user),
        )

    # Tầng 3: kiểm tra quota người dùng & ngân sách ngày trước khi gọi LLM
    allowed_user, used_today, daily_limit = check_user_quota(user)
    if not allowed_user:
        AIUsageLog.objects.create(
            user=user,
            feature=AIFeature.EXPLAIN_QUESTION,
            question_id=question.id,
            content_hash=content_hash,
            status=AIUsageStatus.QUOTA_EXCEEDED,
            error_code="AI_QUOTA_EXCEEDED",
        )
        if not user.is_email_verified:
            msg = "Vui lòng xác thực email để sử dụng tính năng giải thích bằng AI."
        else:
            msg = (
                f"Bạn đã sử dụng hết hạn mức AI hôm nay ({used_today:,}/{daily_limit:,} token). "
                "Vui lòng thử lại vào ngày mai."
            )
        raise AIExplainError(code="AI_QUOTA_EXCEEDED", message=msg, http_status=429)

    allowed_budget, _used_usd, _limit_usd = check_global_budget()
    if not allowed_budget:
        AIUsageLog.objects.create(
            user=user,
            feature=AIFeature.EXPLAIN_QUESTION,
            question_id=question.id,
            content_hash=content_hash,
            status=AIUsageStatus.BUDGET_EXCEEDED,
            error_code="AI_BUDGET_EXCEEDED",
        )
        raise AIExplainError(
            code="AI_BUDGET_EXCEEDED",
            message="Hệ thống AI đang tạm dừng do đạt giới hạn ngân sách ngày. Vui lòng thử lại sau.",
            http_status=429,
        )

    # Gọi LiteLLM
    try:
        ai_resp = call_explanation_llm(question)
    except AIGatewayError as exc:
        AIUsageLog.objects.create(
            user=user,
            feature=AIFeature.EXPLAIN_QUESTION,
            question_id=question.id,
            content_hash=content_hash,
            model=settings.AI_DEFAULT_MODEL,
            status=AIUsageStatus.ERROR,
            error_code=exc.code,
        )
        http_status = 503 if exc.code == "AI_NOT_CONFIGURED" else 502
        raise AIExplainError(code=exc.code, message=exc.message, http_status=http_status) from exc

    total_tokens = ai_resp.input_tokens + ai_resp.output_tokens

    # Lưu cache chung (DB + Redis)
    AIExplanationCache.objects.update_or_create(
        content_hash=content_hash,
        defaults={
            "explanation": ai_resp.text,
            "model_used": ai_resp.model,
            "input_tokens": ai_resp.input_tokens,
            "output_tokens": ai_resp.output_tokens,
        },
    )
    cache.set(
        redis_key,
        {
            "explanation": ai_resp.text,
            "model": ai_resp.model,
            "total_tokens": total_tokens,
        },
        timeout=settings.AI_EXPLANATION_CACHE_TTL,
    )

    # Ghi nhận quota & chi phí
    record_user_token_usage(user.id, total_tokens)
    record_global_budget_usage(ai_resp.estimated_cost_usd)

    AIUsageLog.objects.create(
        user=user,
        feature=AIFeature.EXPLAIN_QUESTION,
        question_id=question.id,
        content_hash=content_hash,
        model=ai_resp.model,
        input_tokens=ai_resp.input_tokens,
        output_tokens=ai_resp.output_tokens,
        estimated_cost_usd=ai_resp.estimated_cost_usd,
        cache_hit=False,
        status=AIUsageStatus.SUCCESS,
        latency_ms=ai_resp.latency_ms,
    )

    return ExplainResult(
        question_id=question.id,
        explanation=ai_resp.text,
        source="ai",
        model=ai_resp.model,
        cache_hit=False,
        quota=get_quota_status(user),
    )
