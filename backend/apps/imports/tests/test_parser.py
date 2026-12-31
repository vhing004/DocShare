from apps.imports.services.extractors import (
    ExtractedDocument,
    ExtractedLine,
    ExtractedPage,
    ExtractedRun,
    ExtractedTable,
)
from apps.imports.services.parser import AnswerMatcher, parse_extracted_document


def _doc_from_lines(
    lines: list[str], tables: list[ExtractedTable] | None = None
) -> ExtractedDocument:
    ext_lines = [ExtractedLine(text=line, page_number=1) for line in lines]
    tbls = tables or []
    return ExtractedDocument(
        file_type="pdf_text",
        total_pages=1,
        pages=[ExtractedPage(page_number=1, lines=ext_lines, tables=tbls, char_count=200)],
        tables=tbls,
    )


def test_parse_vertical_and_horizontal_options_with_answer_table():
    """Tách được câu hỏi dạng phương án dọc, ngang và ghép đáp án từ bảng cuối đề."""
    lines = [
        "ĐỀ KIỂM TRA HỌC KỲ I",
        "Câu 1. Thủ đô của Việt Nam là thành phố nào?",
        "A. TP. Hồ Chí Minh",
        "B. Hà Nội",
        "C. Đà Nẵng",
        "D. Huế",
        "Câu 2: Kết quả của phép tính 2 + 3 bằng bao nhiêu?",
        "A. 4   B. 5   C. 6   D. 7",
        "BẢNG ĐÁP ÁN",
        "1-B   2-B",
    ]
    doc = _doc_from_lines(lines)
    result = parse_extracted_document(doc)
    warnings = AnswerMatcher.match(result)

    assert warnings == []
    assert len(result.questions) == 2
    assert result.header_lines == ["ĐỀ KIỂM TRA HỌC KỲ I"]

    q1, q2 = result.questions
    assert q1.question_number == 1
    assert len(q1.options) == 4
    assert q1.correct_answer == "B"
    assert q1.answer_source == "answer_table"

    assert q2.question_number == 2
    assert [opt.content for opt in q2.options] == ["4", "5", "6", "7"]
    assert q2.correct_answer == "B"
    assert q2.answer_source == "answer_table"


def test_parse_inline_docx_formatting_and_star_and_solution():
    """Nhận diện đáp án từ dấu *, định dạng nổi bật DOCX và lời giải."""
    q1_lines = [
        ExtractedLine(text="1. Số nguyên tố nhỏ nhất là số nào?"),
        ExtractedLine(text="A. 1", runs=[ExtractedRun(text="A. 1", is_bold=False)]),
        ExtractedLine(
            text="B. 2", runs=[ExtractedRun(text="B. 2", is_bold=True, is_underline=True)]
        ),
        ExtractedLine(text="C. 3", runs=[ExtractedRun(text="C. 3", is_bold=False)]),
        ExtractedLine(text="D. 5", runs=[ExtractedRun(text="D. 5", is_bold=False)]),
        ExtractedLine(text="2. Trong đề có mốc năm 2026."),
        ExtractedLine(text="2026 là năm nhuận hay không?"),
        ExtractedLine(text="A. Có"),
        ExtractedLine(text="*B. Không"),
        ExtractedLine(text="C. Tùy năm"),
        ExtractedLine(text="D. Không xác định"),
        ExtractedLine(text="3. Giá trị của sin(0) là:"),
        ExtractedLine(text="A. 0"),
        ExtractedLine(text="B. 1"),
        ExtractedLine(text="C. -1"),
        ExtractedLine(text="D. 0.5"),
        ExtractedLine(text="Lời giải: Theo bảng lượng giác cơ bản, chọn A."),
    ]
    doc = ExtractedDocument(
        file_type="docx",
        total_pages=1,
        pages=[ExtractedPage(page_number=1, lines=q1_lines, char_count=300)],
    )
    result = parse_extracted_document(doc)
    AnswerMatcher.match(result)

    assert len(result.questions) == 3
    assert result.questions[0].correct_answer == "B"
    assert result.questions[0].answer_source == "inline_format"

    assert result.questions[1].correct_answer == "B"
    assert result.questions[1].answer_source == "inline_format"

    assert result.questions[2].correct_answer == "A"
    assert result.questions[2].answer_source == "solution"


def test_answer_matcher_conflict_and_mismatch_warning():
    """Không tự xác nhận khi tệp riêng và bảng cuối đề bất đồng."""
    lines = [
        "Câu 1. Một cộng một bằng mấy?",
        "A. 1",
        "B. 2",
        "C. 3",
        "D. 4",
        "BẢNG ĐÁP ÁN",
        "1-A",
    ]
    doc = _doc_from_lines(lines)
    result = parse_extracted_document(doc)
    warnings = AnswerMatcher.match(result, external_answers={1: "B", 2: "C"})

    assert not result.questions[0].correct_answer
    assert any("tệp đáp án riêng" in w for w in warnings)
    assert any("Câu 1" in w and "mâu thuẫn" in w for w in warnings)


def test_vietnamese_prose_and_footer_are_not_answers():
    from apps.imports.services.parser import extract_answer_pairs_from_lines

    doc = _doc_from_lines(
        [
            "Đề ôn tập gồm 20 câu",
            "Điều 12 Bộ luật Hình sự 2015.",
            "Điều 105 Bộ luật Lao động",
            "Trích dẫn 2 B và 3 C",
            "Câu 12: C. Có từ khi sinh ra",
            "Câu 20: B",
            "Đề thi – 20 câu Trang 1",
        ]
    )
    assert extract_answer_pairs_from_lines(doc.all_lines) == {12: "C", 20: "B"}
    result = parse_extracted_document(
        _doc_from_lines(
            [
                "Câu 20. Nội dung của câu hỏi?",
                "A. một B. hai C. ba D. bốn",
                "Toán lớp 6 • Trang 2",
                "— HẾT —",
                "Căn cứ: Điều 12 Bộ luật",
            ],
            [ExtractedTable(rows=[["Họ tên", "Số câu: 20 câu"]], page_number=1)],
        )
    )
    AnswerMatcher.match(result)
    assert result.questions[0].correct_answer == ""
    assert result.questions[0].options[-1].content == "bốn"


def test_conflicting_duplicate_and_missing_numbers_are_flagged():
    from apps.imports.services.parser import extract_answer_pairs_from_lines

    keys = extract_answer_pairs_from_lines(_doc_from_lines(["1-A 2-B 4-C", "1-D", "1-A"]).all_lines)
    result = parse_extracted_document(
        _doc_from_lines(
            [
                "Câu 1. Một câu hỏi?",
                "A. một B. hai C. ba D. bốn",
                "Câu 2. Một câu khác?",
                "A. một B. hai C. ba D. bốn",
                "Câu 3. Một câu nữa?",
                "A. một B. hai C. ba D. bốn",
            ]
        )
    )
    warnings = AnswerMatcher.match(result, keys)
    assert [q.correct_answer for q in result.questions] == ["", "B", ""]
    assert any("mâu thuẫn" in w for w in warnings)
    assert any("thiếu" in w and "3" in w for w in warnings)
    assert any("thừa" in w and "4" in w for w in warnings)


def test_structured_table_does_not_pair_across_unrelated_rows():
    from apps.imports.services.parser import extract_answer_pairs_from_tables

    table = ExtractedTable(rows=[["Câu", "1", "2"], ["Đáp án", "A", "B"]], page_number=1)
    assert extract_answer_pairs_from_tables([table]) == {1: "A", 2: "B"}


def test_duplicate_numbers_invalid_labels_and_inconsistent_solution_need_review():
    from apps.imports.services.scorer import score_question

    result = parse_extracted_document(
        _doc_from_lines(
            [
                "Câu 1. Nội dung phần thứ nhất?",
                "A. một B. hai",
                "Câu 1. Số câu trùng ở phần tiếp theo?",
                "A. một B. hai",
                "Câu 2. Khóa không khớp phương án?",
                "A. một B. hai",
                "Câu 3. Lời giải không nhất quán?",
                "A. một B. hai",
                "Lời giải: Chọn A. Đáp án đúng là B.",
            ]
        )
    )
    AnswerMatcher.match(result, {1: "A", 2: "D"})
    for question in result.questions:
        assert not question.correct_answer
        assert question.answer_warning
        assert score_question(question)[1] == "low"
