import re
from dataclasses import dataclass

# Bảng quy đổi điểm bậc thang cho câu Đúng/Sai 4 ý (chuẩn THPT)
TRUE_FALSE_SCALE: dict[int, float] = {
    0: 0.0,
    1: 0.1,
    2: 0.25,
    3: 0.5,
    4: 1.0,
}


@dataclass(frozen=True)
class QuestionGradeResult:
    """Kết quả chấm điểm cho một câu hỏi trên thang điểm 1.0."""

    is_correct: bool
    earned_points: float


def _parse_choice_set(raw: str) -> set[str]:
    """Tách chuỗi các nhãn đáp án (vd: 'A, C' hoặc 'AC') thành tập hợp chữ hoa."""
    cleaned = raw.strip().upper()
    if not cleaned:
        return set()
    if "," in cleaned or " " in cleaned:
        tokens = [t.strip() for t in re.split(r"[,\s]+", cleaned) if t.strip()]
        return set(tokens)
    return set(cleaned)


def _normalize_tf_token(token: str) -> str:
    """Chuẩn hóa ký hiệu Đúng/Sai về 'T' hoặc 'F'."""
    val = str(token).strip().upper()
    if val in {"T", "TRUE", "Đ", "D", "1", "YES"}:
        return "T"
    if val in {"F", "FALSE", "S", "0", "NO"}:
        return "F"
    return val


def _parse_tf_sequence(raw: str, payload: dict | None = None) -> list[str]:
    """Chuyển chuỗi hoặc payload Đúng/Sai nhiều ý thành danh sách chuẩn hóa."""
    if payload and isinstance(payload.get("items"), list):
        return [_normalize_tf_token(item) for item in payload["items"]]
    cleaned = raw.strip()
    if not cleaned:
        return []
    tokens = [t for t in re.split(r"[,\s;|]+", cleaned) if t]
    return [_normalize_tf_token(t) for t in tokens]


def _normalize_fill_blank(text: str) -> str:
    """Chuẩn hóa đáp án điền khuyết: bỏ thừa khoảng trắng, lowercase, chuẩn hóa dấu thập phân."""
    normalized = " ".join(text.strip().lower().split())
    # Quy đổi dấu phẩy thập phân (vd: 3,14 -> 3.14) khi nằm giữa các chữ số
    normalized = re.sub(r"(?<=\d),(?=\d)", ".", normalized)
    return normalized


def _grade_single_choice(correct_answer: str, selected_answer: str) -> QuestionGradeResult:
    expected = correct_answer.strip().upper()
    actual = selected_answer.strip().upper()
    if not expected or not actual:
        return QuestionGradeResult(is_correct=False, earned_points=0.0)
    is_correct = actual == expected
    return QuestionGradeResult(is_correct=is_correct, earned_points=1.0 if is_correct else 0.0)


def _grade_multiple_choice(
    correct_answer: str,
    selected_answer: str,
    selected_payload: dict | None = None,
    mode: str = "all_or_nothing",
) -> QuestionGradeResult:
    expected = _parse_choice_set(correct_answer)
    if selected_payload and isinstance(selected_payload.get("choices"), list):
        actual = {str(c).strip().upper() for c in selected_payload["choices"] if str(c).strip()}
    else:
        actual = _parse_choice_set(selected_answer)

    if not expected or not actual:
        return QuestionGradeResult(is_correct=False, earned_points=0.0)

    is_exact = actual == expected
    if mode == "partial":
        correct_picked = len(actual & expected)
        wrong_picked = len(actual - expected)
        points = max(0.0, round((correct_picked - wrong_picked) / len(expected), 4))
        return QuestionGradeResult(is_correct=is_exact, earned_points=points)

    return QuestionGradeResult(is_correct=is_exact, earned_points=1.0 if is_exact else 0.0)


def _grade_true_false_group(
    correct_answer: str,
    selected_answer: str,
    selected_payload: dict | None = None,
) -> QuestionGradeResult:
    expected = _parse_tf_sequence(correct_answer)
    actual = _parse_tf_sequence(selected_answer, selected_payload)

    if not expected or not actual:
        return QuestionGradeResult(is_correct=False, earned_points=0.0)

    matched = sum(1 for exp, act in zip(expected, actual) if exp == act)
    total = len(expected)
    is_exact = matched == total and len(actual) == total

    if total == 4:
        points = TRUE_FALSE_SCALE.get(matched, 0.0)
    else:
        points = round(matched / total, 4)

    return QuestionGradeResult(is_correct=is_exact, earned_points=points)


def _grade_fill_blank(correct_answer: str, selected_answer: str) -> QuestionGradeResult:
    actual = _normalize_fill_blank(selected_answer)
    if not actual or not correct_answer.strip():
        return QuestionGradeResult(is_correct=False, earned_points=0.0)

    accepted = [_normalize_fill_blank(ans) for ans in correct_answer.split("|") if ans.strip()]
    is_correct = actual in accepted
    return QuestionGradeResult(is_correct=is_correct, earned_points=1.0 if is_correct else 0.0)


def grade_question(
    *,
    question_type: str,
    correct_answer: str,
    selected_answer: str,
    selected_payload: dict | None = None,
    multiple_choice_mode: str = "all_or_nothing",
) -> QuestionGradeResult:
    """Chấm điểm một câu hỏi theo loại câu hỏi và đáp án chuẩn."""
    qtype = (question_type or "single_choice").strip().lower()

    if qtype == "single_choice":
        return _grade_single_choice(correct_answer, selected_answer)
    if qtype == "multiple_choice":
        return _grade_multiple_choice(
            correct_answer,
            selected_answer,
            selected_payload=selected_payload,
            mode=multiple_choice_mode,
        )
    if qtype == "true_false_group":
        return _grade_true_false_group(
            correct_answer,
            selected_answer,
            selected_payload=selected_payload,
        )
    if qtype == "fill_blank":
        return _grade_fill_blank(correct_answer, selected_answer)

    # Mặc định fallback về single_choice cho các loại chưa mở rộng
    return _grade_single_choice(correct_answer, selected_answer)
