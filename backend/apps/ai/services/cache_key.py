import hashlib
import json
import unicodedata

from apps.exams.models import Question


def normalize_text(value: str) -> str:
    """Chuẩn hóa Unicode NFC và thu gọn khoảng trắng thừa."""
    normalized = unicodedata.normalize("NFC", value or "").replace("\xa0", " ")
    return " ".join(normalized.split())


def build_question_content_hash(question: Question) -> str:
    """Tạo khóa SHA-256 duy nhất từ loại câu, nội dung, phương án và đáp án đúng."""
    options = list(question.options.all().order_by("label"))
    payload = {
        "question_type": question.question_type,
        "content": normalize_text(question.content),
        "options": [
            {
                "label": normalize_text(opt.label).upper(),
                "content": normalize_text(opt.content),
            }
            for opt in options
        ],
        "correct_answer": normalize_text(question.correct_answer).upper(),
    }
    raw = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()
