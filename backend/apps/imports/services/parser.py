import re
from collections import Counter
from dataclasses import dataclass, field

from .extractors import ExtractedDocument, ExtractedLine, ExtractedTable

# Regex nhận diện ranh giới câu hỏi
RE_EXPLICIT_QUESTION = re.compile(
    r"^\s*(?:Câu|Question|Bài)\s+(\d{1,3})\s*[.:)\-]\s*(.*)$",
    re.IGNORECASE,
)
RE_NUMERIC_QUESTION = re.compile(r"^\s*(\d{1,3})\s*[.)]\s+(.+)$")

# Regex nhận diện phương án đầu dòng (có thể có dấu * đánh dấu đáp án đúng)
RE_SINGLE_OPTION = re.compile(r"^\s*(\*)?\s*([A-F])\s*[.)]\s*(.*)$")

# Regex nhận diện nhiều phương án nằm ngang trên cùng 1 dòng
RE_INLINE_OPTION_TOKEN = re.compile(r"(?:^|\s)(\*)?([A-F])\s*[.)]\s+")

# Regex nhận diện vùng đáp án cuối đề hoặc lời giải
RE_ANSWER_SECTION = re.compile(
    r"^\s*(?:BẢNG\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN(?:\s+THAM\s+KHẢO|\s+CHI\s+TIẾT|\s+TRẮC\s+NGHIỆM)?)\s*[:.]?\s*$",
    re.IGNORECASE,
)
RE_SOLUTION_LINE = re.compile(
    r"^\s*(?:Lời\s+giải|Hướng\s+dẫn\s+giải|Giải\s+thích)\s*[:.]?\s*(.*)$",
    re.IGNORECASE,
)
RE_SOLUTION_CHOICE = re.compile(
    r"(?:Chọn|Đáp\s+án(?:\s+đúng)?(?:\s+là)?)\s*[:.]?\s*([A-F])\b",
    re.IGNORECASE,
)

# Regex nhận diện cặp số-đáp án trong bảng/danh sách đáp án: "1-A", "1.A", "1: A", "1 A"
RE_ANSWER_PAIR = re.compile(r"(?<!\w)(\d{1,3})\s*[-.: ]\s*([A-F])(?!\w)", re.IGNORECASE)


@dataclass
class ParsedOptionData:
    """Dữ liệu một phương án sau khi tách."""

    label: str
    content: str
    is_marked_correct: bool = False


@dataclass
class ParsedQuestionData:
    """Dữ liệu một câu hỏi sau khi parse và ghép đáp án."""

    order_index: int
    question_number: int | None
    content: str
    options: list[ParsedOptionData] = field(default_factory=list)
    correct_answer: str = ""
    answer_source: str = "none"
    explanation: str = ""
    source_page: int | None = None
    answer_warning: str = ""


@dataclass
class ParseResult:
    """Kết quả parse toàn bộ đề thi."""

    questions: list[ParsedQuestionData] = field(default_factory=list)
    answer_table: dict[int, str] = field(default_factory=dict)
    header_lines: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


def _line_has_distinct_format(line: ExtractedLine) -> bool:
    """Kiểm tra dòng (DOCX) có định dạng nổi bật (highlight, gạch chân, màu khác đen hoặc in đậm toàn phần)."""
    if not line.runs:
        return False
    for run in line.runs:
        if run.is_highlighted or run.is_underline:
            return True
        if run.color_hex and run.color_hex not in {"000000", "AUTO"}:
            return True
    # Chỉ xét in đậm nếu tất cả run có chữ đều in đậm
    non_empty_runs = [r for r in line.runs if r.text.strip()]
    return bool(non_empty_runs) and all(r.is_bold for r in non_empty_runs)


def _split_inline_options(text: str) -> list[tuple[str, str, bool]] | None:
    """
    Tách nhiều phương án xếp ngang trên cùng một dòng (vd: 'A. 1   B. 2   C. 3   D. 4').
    Trả về list (label, content, has_star) nếu hợp lệ, ngược lại trả về None.
    """
    matches = list(RE_INLINE_OPTION_TOKEN.finditer(text))
    if len(matches) < 2:
        return None

    # Kiểm tra các nhãn có tăng dần liên tục không (vd: A, B hoặc A, B, C, D)
    labels = [m.group(2) for m in matches]
    for i in range(1, len(labels)):
        if ord(labels[i]) <= ord(labels[i - 1]):
            return None

    # Đảm bảo token đầu tiên nằm gần đầu dòng (không phải giữa câu văn bình thường)
    prefix = text[: matches[0].start()].strip()
    if prefix:
        return None

    options: list[tuple[str, str, bool]] = []
    for idx, match in enumerate(matches):
        has_star = bool(match.group(1))
        label = match.group(2).upper()
        start = match.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(text)
        content = text[start:end].strip()
        options.append((label, content, has_star))
    return options


def _add_answer(answers: dict[int, str], number: int, label: str) -> None:
    """Giữ khóa rỗng khi các nguồn mâu thuẫn, kể cả khi gặp lại nhãn đầu."""
    if 1 <= number <= 200:
        label = label.upper()
        answers[number] = label if answers.get(number, label) == label else ""


def merge_answers(*sources: dict[int, str]) -> dict[int, str]:
    result: dict[int, str] = {}
    for source in sources:
        for number, label in source.items():
            _add_answer(result, number, label)
    return result


def _read_answer_row(text: str, answers: dict[int, str]) -> None:
    # Chỉ đọc dòng có cấu trúc đáp án. Không quét số trong đoạn văn, tiêu đề, căn cứ.
    text = re.sub(r"^đáp án\s*:\s*", "", text.strip(), flags=re.I)
    pairs = list(RE_ANSWER_PAIR.finditer(text))
    if not pairs:
        return
    previous = 0
    for pair in pairs:
        gap = text[previous : pair.start()].strip(" \t,;|.")
        if gap.lower() not in ("", "câu", "question"):
            return
        previous = pair.end()
    if text[previous:].strip(" \t,;|.") and not (
        len(pairs) == 1 and re.match(r"^(câu|question)\s+\d+\s*[:.)-]", text, re.I)
    ):
        return
    for pair in pairs:
        _add_answer(answers, int(pair[1]), pair[2])


def extract_answer_pairs_from_tables(tables: list[ExtractedTable]) -> dict[int, str]:
    answers: dict[int, str] = {}
    for table in tables:
        for row in table.rows:
            for cell in row:
                _read_answer_row(cell, answers)
            for number, label in zip(row, row[1:], strict=False):
                if re.fullmatch(r"[0-9]{1,3}", number.strip()) and re.fullmatch(
                    r"[A-F]", label.strip(), re.I
                ):
                    _add_answer(answers, int(number), label.strip())
        for top, bottom in zip(table.rows, table.rows[1:], strict=False):
            if len(top) != len(bottom):
                continue
            for number, label in zip(top, bottom, strict=True):
                if re.fullmatch(r"[0-9]{1,3}", number.strip()) and re.fullmatch(
                    r"[A-F]", label.strip(), re.I
                ):
                    _add_answer(answers, int(number), label.strip())
    return answers


def extract_answer_pairs_from_lines(lines: list[ExtractedLine]) -> dict[int, str]:
    answers: dict[int, str] = {}
    for line in lines:
        _read_answer_row(line.text, answers)
    return answers


def parse_extracted_document(doc: ExtractedDocument) -> ParseResult:
    """
    Phân tích ExtractedDocument thành danh sách câu hỏi, phương án và bảng đáp án cuối đề.
    """
    all_lines = doc.all_lines
    questions: list[ParsedQuestionData] = []
    header_lines: list[str] = []
    answer_section_lines: list[ExtractedLine] = []

    current_q: ParsedQuestionData | None = None
    current_opt: ParsedOptionData | None = None
    option_format_flags: list[bool] = []
    in_answer_section = False
    in_solution = False
    last_q_num = 0
    ended = False

    def _finalize_current_question() -> None:
        nonlocal current_q, current_opt, option_format_flags, in_solution
        if current_q is None:
            return
        # Nếu chỉ có đúng 1 phương án nổi bật định dạng khác biệt phần còn lại → đánh dấu là đáp án inline
        if (
            len(option_format_flags) == len(current_q.options)
            and sum(1 for flag in option_format_flags if flag) == 1
        ):
            for opt, flag in zip(current_q.options, option_format_flags):
                if flag:
                    opt.is_marked_correct = True
        current_q.content = current_q.content.strip()
        current_q.explanation = current_q.explanation.strip()
        for opt in current_q.options:
            opt.content = opt.content.strip()
        questions.append(current_q)
        current_q = None
        current_opt = None
        option_format_flags = []
        in_solution = False

    for line in all_lines:
        text = line.text.strip()
        if not text:
            continue

        if re.fullmatch(r"(?:(?:.*[•|–—-])\s*)?Trang\s+\d+(?:\s*/\s*\d+)?", text, re.I):
            continue
        if re.fullmatch(r"[-–—= ]*HẾT[-–—=. ]*", text, re.I):
            _finalize_current_question()
            ended = True
            continue
        # 1. Kiểm tra đã vào vùng BẢNG ĐÁP ÁN cuối đề chưa
        if RE_ANSWER_SECTION.match(text):
            _finalize_current_question()
            in_answer_section = True
            continue

        if in_answer_section:
            answer_section_lines.append(line)
            continue

        if ended:
            continue

        # 2. Kiểm tra ranh giới câu hỏi mới
        m_explicit = RE_EXPLICIT_QUESTION.match(text)
        m_numeric = None if m_explicit else RE_NUMERIC_QUESTION.match(text)

        is_new_question = False
        q_num: int | None = None
        q_body = ""

        if m_explicit:
            q_num = int(m_explicit.group(1))
            q_body = m_explicit.group(2).strip()
            is_new_question = True
        elif m_numeric:
            candidate_num = int(m_numeric.group(1))
            # Kiểm tra tính liên tục để tránh tách nhầm số thứ tự trong đề bài
            if (last_q_num == 0 and candidate_num == 1) or (
                last_q_num > 0 and last_q_num < candidate_num <= last_q_num + 5
            ):
                if current_q is None or len(current_q.options) >= 2 or in_solution:
                    q_num = candidate_num
                    q_body = m_numeric.group(2).strip()
                    is_new_question = True

        if is_new_question and q_num is not None:
            _finalize_current_question()
            last_q_num = q_num
            current_q = ParsedQuestionData(
                order_index=len(questions) + 1,
                question_number=q_num,
                content=q_body,
                source_page=line.page_number,
            )
            continue

        # Chưa gặp câu hỏi nào → lưu vào header_lines
        if current_q is None:
            header_lines.append(text)
            continue

        # 3. Kiểm tra dòng lời giải trong câu
        m_sol = RE_SOLUTION_LINE.match(text)
        if m_sol:
            in_solution = True
            current_opt = None
            sol_rest = m_sol.group(1).strip()
            if sol_rest:
                current_q.explanation = f"{current_q.explanation}\n{sol_rest}".strip()
            continue

        if in_solution:
            current_q.explanation = f"{current_q.explanation}\n{text}".strip()
            continue

        # 4. Kiểm tra nhiều phương án trên cùng 1 dòng (dạng ngang)
        inline_opts = _split_inline_options(text)
        if inline_opts:
            for label, opt_content, has_star in inline_opts:
                opt = ParsedOptionData(
                    label=label,
                    content=opt_content,
                    is_marked_correct=has_star,
                )
                current_q.options.append(opt)
                option_format_flags.append(False)
                current_opt = opt
            continue

        # 5. Kiểm tra 1 phương án ở đầu dòng (dạng dọc)
        m_opt = RE_SINGLE_OPTION.match(text)
        if m_opt:
            has_star = bool(m_opt.group(1))
            label = m_opt.group(2).upper()
            opt_content = m_opt.group(3).strip()
            opt = ParsedOptionData(
                label=label,
                content=opt_content,
                is_marked_correct=has_star,
            )
            current_q.options.append(opt)
            option_format_flags.append(_line_has_distinct_format(line))
            current_opt = opt
            continue

        # 6. Dòng tiếp nối nội dung phương án hoặc nội dung câu hỏi
        if current_opt is not None:
            current_opt.content = f"{current_opt.content} {text}".strip()
        else:
            current_q.content = f"{current_q.content}\n{text}".strip()

    _finalize_current_question()

    # Trích xuất bảng đáp án cuối đề (từ section đáp án và từ các tables)
    answer_table = merge_answers(
        extract_answer_pairs_from_tables(doc.tables),
        extract_answer_pairs_from_lines(answer_section_lines),
    )

    return ParseResult(
        questions=questions,
        answer_table=answer_table,
        header_lines=header_lines,
    )


class AnswerMatcher:
    """Đối chiếu các nguồn trước khi gán đáp án."""

    @staticmethod
    def match(
        parse_result: ParseResult,
        external_answers: dict[int, str] | None = None,
    ) -> list[str]:
        """Chỉ gán đáp án khi các nguồn có cùng kết luận."""
        warnings = list(parse_result.warnings)
        ext = external_answers or {}
        table = parse_result.answer_table
        questions = parse_result.questions
        numbers = Counter(q.question_number or idx for idx, q in enumerate(questions, 1))
        for source, title in ((ext, "tệp đáp án riêng"), (table, "bảng đáp án cuối đề")):
            if not source:
                continue
            for keys, issue in (
                (numbers.keys() - source.keys(), "thiếu"),
                (source.keys() - numbers.keys(), "thừa"),
            ):
                if keys:
                    labels = ", ".join(map(str, sorted(keys)))
                    warnings.append(f"Trong {title} có khóa {issue} ở câu {labels}.")

        for idx, q in enumerate(questions, start=1):
            key = q.question_number or idx
            q.correct_answer, q.answer_source, q.answer_warning = "", "none", ""
            candidates = []
            for source, mapping in (("answer_file", ext), ("answer_table", table)):
                if key in mapping:
                    candidates.append((source, mapping[key]))
            for opt in q.options:
                if opt.is_marked_correct:
                    candidates.append(("inline_format", opt.label))
            for match in RE_SOLUTION_CHOICE.finditer(q.explanation):
                candidates.append(("solution", match[1].upper()))
            labels = {value for _, value in candidates}
            if numbers[key] > 1:
                q.answer_warning = f"Câu {key} trùng số câu, cần chọn lại đáp án."
            elif len(labels) > 1 or "" in labels:
                q.answer_warning = f"Câu {key} có đáp án mâu thuẫn, cần chọn lại."
            elif (
                candidates
                and sum(
                    1 for opt in q.options if opt.label == candidates[0][1] and opt.content.strip()
                )
                != 1
            ):
                q.answer_warning = f"Câu {key} có đáp án không khớp duy nhất một phương án."
            elif candidates:
                q.answer_source, q.correct_answer = candidates[0]
            if q.answer_warning:
                warnings.append(q.answer_warning)
        return warnings
