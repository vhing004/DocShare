import re

from django.conf import settings

from .parser import ParsedQuestionData

RE_ENCODING_GLITCH = re.compile(r"[\ufffd\x00-\x08\x0b\x0c\x0e-\x1f]")
RE_MEDIA_REFERENCE = re.compile(
    r"(?:hình\s+bên|hình\s+vẽ\s+(?:bên|sau|dưới)|bảng\s+số\s+liệu\s+(?:sau|dưới)|đồ\s+thị\s+(?:bên|sau)|biểu\s+đồ\s+(?:bên|sau))",
    re.IGNORECASE,
)


def score_question(question: ParsedQuestionData) -> tuple[float, str, list[str]]:
    """
    Tính điểm tin cậy (0.0 -> 1.0), mức độ (high/medium/low) và danh sách lý do.
    """
    if question.answer_warning:
        return 0.0, "low", [question.answer_warning]
    score = 0.70
    reasons: list[str] = []

    non_empty_options = [opt for opt in question.options if opt.content.strip()]
    option_count = len(question.options)

    if option_count == 4 and len(non_empty_options) == 4:
        score += 0.15
        reasons.append("Có đủ 4 phương án rõ ràng (+0.15)")
    elif option_count < 2 or option_count > 6:
        score -= 0.40
        reasons.append(f"Số lượng phương án bất thường ({option_count}) (-0.40)")
    elif len(non_empty_options) < option_count:
        score -= 0.15
        reasons.append("Có phương án bị rỗng nội dung (-0.15)")

    option_labels = {opt.label.upper() for opt in question.options}
    if question.correct_answer and question.correct_answer.upper() in option_labels:
        score += 0.15
        reasons.append(
            f"Đã xác định đáp án {question.correct_answer} ({question.answer_source}) (+0.15)"
        )
    else:
        score -= 0.35
        reasons.append("Chưa xác định được đáp án đúng hợp lệ (-0.35)")

    content_clean = question.content.strip()
    if len(content_clean) < 10 or RE_ENCODING_GLITCH.search(content_clean):
        score -= 0.25
        reasons.append("Nội dung câu hỏi quá ngắn hoặc có ký tự lỗi encoding (-0.25)")

    if RE_MEDIA_REFERENCE.search(content_clean):
        score -= 0.15
        reasons.append("Phát hiện tham chiếu hình vẽ/bảng có thể bị thiếu (-0.15)")

    score = round(max(0.0, min(1.0, score)), 2)

    limits = getattr(settings, "LIMITS", {})
    green_threshold = float(limits.get("CONFIDENCE_GREEN_THRESHOLD", 0.8))
    yellow_threshold = float(limits.get("CONFIDENCE_YELLOW_THRESHOLD", 0.5))

    if score >= green_threshold:
        level = "high"
    elif score >= yellow_threshold:
        level = "medium"
    else:
        level = "low"

    return score, level, reasons
