import logging
import time
from dataclasses import dataclass
from decimal import Decimal

import litellm
from django.conf import settings

from apps.exams.models import Question

logger = logging.getLogger(__name__)


class AIGatewayError(Exception):
    """Lỗi khi gọi AI provider."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass
class AIResponse:
    text: str
    model: str
    input_tokens: int
    output_tokens: int
    estimated_cost_usd: Decimal
    latency_ms: int


def build_explain_prompt(question: Question) -> list[dict[str, str]]:
    """Tạo prompt tiếng Việt ngắn gọn, rõ ràng để giải thích câu hỏi trắc nghiệm."""
    options = list(question.options.all().order_by("order_index", "label"))
    options_text = "\n".join(f"{opt.label}. {opt.content}" for opt in options)

    system_prompt = (
        "Bạn là giáo viên luyện thi tại Việt Nam. Hãy giải thích câu hỏi trắc nghiệm "
        "bằng tiếng Việt ngắn gọn, dễ hiểu, chính xác. "
        "Cấu trúc: (1) Nêu ngắn gọn đáp án đúng và lý do chính; "
        "(2) Giải thích nhanh vì sao các phương án còn lại chưa đúng (nếu phù hợp). "
        "Không bịa thêm dữ kiện ngoài đề bài."
    )
    user_prompt = (
        f"Loại câu hỏi: {question.get_question_type_display()}\n"
        f"Câu hỏi:\n{question.content}\n\n"
        f"Các phương án:\n{options_text or '(Không có phương án)'}\n\n"
        f"Đáp án đúng: {question.correct_answer}\n\n"
        "Hãy giải thích câu hỏi trên."
    )
    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def _estimate_cost_usd(response, model: str, input_tokens: int, output_tokens: int) -> Decimal:
    """Ước tính chi phí USD từ LiteLLM; fallback mức giá thấp nếu provider không map."""
    try:
        cost = litellm.completion_cost(completion_response=response)
        if cost is not None and cost >= 0:
            return Decimal(str(cost)).quantize(Decimal("0.000001"))
    except Exception:
        pass

    # Mức ước tính an toàn mặc định (~$0.075 / 1M input, $0.30 / 1M output kiểu Gemini Flash)
    input_cost = Decimal(input_tokens) * Decimal("0.000000075")
    output_cost = Decimal(output_tokens) * Decimal("0.00000030")
    return (input_cost + output_cost).quantize(Decimal("0.000001"))


def call_explanation_llm(question: Question) -> AIResponse:
    """Gọi LiteLLM để sinh lời giải cho câu hỏi."""
    api_key = getattr(settings, "AI_API_KEY", "") or ""
    if not api_key.strip():
        raise AIGatewayError(
            code="AI_NOT_CONFIGURED",
            message="Hệ thống AI chưa được cấu hình API key. Vui lòng thử lại sau.",
        )

    model = settings.AI_DEFAULT_MODEL
    messages = build_explain_prompt(question)
    started = time.monotonic()

    try:
        response = litellm.completion(
            model=model,
            messages=messages,
            api_key=api_key,
            max_tokens=settings.AI_MAX_OUTPUT_TOKENS,
            timeout=30,
        )
    except Exception as exc:
        logger.exception("Lỗi gọi LiteLLM cho question_id=%s: %s", question.id, exc)
        raise AIGatewayError(
            code="AI_PROVIDER_ERROR",
            message="Không thể tạo lời giải AI lúc này. Vui lòng thử lại sau.",
        ) from exc

    latency_ms = int((time.monotonic() - started) * 1000)

    try:
        content = response.choices[0].message.content or ""
    except (AttributeError, IndexError, KeyError) as exc:
        raise AIGatewayError(
            code="AI_EMPTY_RESPONSE",
            message="Phản hồi từ AI không hợp lệ. Vui lòng thử lại.",
        ) from exc

    text = str(content).strip()
    if not text:
        raise AIGatewayError(
            code="AI_EMPTY_RESPONSE",
            message="AI không trả về nội dung giải thích. Vui lòng thử lại.",
        )

    usage = getattr(response, "usage", None)
    input_tokens = int(getattr(usage, "prompt_tokens", 0) or 0)
    output_tokens = int(getattr(usage, "completion_tokens", 0) or 0)
    used_model = str(getattr(response, "model", None) or model)
    cost_usd = _estimate_cost_usd(response, used_model, input_tokens, output_tokens)

    return AIResponse(
        text=text,
        model=used_model,
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        estimated_cost_usd=cost_usd,
        latency_ms=latency_ms,
    )
