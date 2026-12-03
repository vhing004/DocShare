from apps.imports.services.parser import ParsedOptionData, ParsedQuestionData
from apps.imports.services.scorer import score_question


def test_score_question_high_confidence():
    """Câu hỏi đủ 4 phương án sạch và có đáp án đúng đạt mức high (>= 0.8)."""
    q = ParsedQuestionData(
        order_index=1,
        question_number=1,
        content="Chất nào sau đây làm quỳ tím hóa xanh?",
        options=[
            ParsedOptionData(label="A", content="HCl"),
            ParsedOptionData(label="B", content="NaOH"),
            ParsedOptionData(label="C", content="NaCl"),
            ParsedOptionData(label="D", content="H2SO4"),
        ],
        correct_answer="B",
        answer_source="answer_table",
    )
    score, level, reasons = score_question(q)
    assert score == 1.0
    assert level == "high"
    assert len(reasons) >= 2


def test_score_question_medium_confidence_missing_answer():
    """Câu hỏi đủ 4 phương án nhưng thiếu đáp án đúng rơi vào mức medium (0.50)."""
    q = ParsedQuestionData(
        order_index=1,
        question_number=1,
        content="Tìm nghiệm của phương trình x^2 - 4 = 0?",
        options=[
            ParsedOptionData(label="A", content="x = 2"),
            ParsedOptionData(label="B", content="x = -2"),
            ParsedOptionData(label="C", content="x = ±2"),
            ParsedOptionData(label="D", content="Vô nghiệm"),
        ],
    )
    score, level, _ = score_question(q)
    assert score == 0.5
    assert level == "medium"


def test_score_question_low_confidence_with_glitches_and_media_ref():
    """Câu hỏi thiếu phương án, thiếu đáp án, có lỗi encoding hoặc tham chiếu hình rơi vào low."""
    q = ParsedQuestionData(
        order_index=1,
        question_number=1,
        content="Quan sát hình bên \ufffd",
        options=[ParsedOptionData(label="A", content="Chỉ có 1 phương án")],
    )
    score, level, reasons = score_question(q)
    assert score < 0.5
    assert level == "low"
    assert any("hình vẽ" in r for r in reasons)
