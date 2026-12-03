import re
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
RE_ANSWER_PAIR = re.compile(r"(?<!\d)(\d{1,3})\s*[-.: ]\s*([A-F])(?![A-Za-z0-9])", re.IGNORECASE)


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


def extract_answer_pairs_from_tables(tables: list[ExtractedTable]) -> dict[int, str]:
    """Trích xuất bảng đáp án dạng table (vd: cột câu | đáp án hoặc các ô '1-A')."""
    answers: dict[int, str] = {}
    for table in tables:
        for row in table.rows:
            # Trường hợp ô dạng "1-A" / "1.A"
            for cell in row:
                for m in RE_ANSWER_PAIR.finditer(cell):
                    q_num = int(m.group(1))
                    if 1 <= q_num <= 200:
                        answers[q_num] = m.group(2).upper()

            # Trường hợp từng cặp ô cạnh nhau: ["1", "A", "2", "B"]
            for idx in range(len(row) - 1):
                c1 = row[idx].strip()
                c2 = row[idx + 1].strip().upper()
                if c1.isdigit() and re.fullmatch(r"[A-F]", c2):
                    q_num = int(c1)
                    if 1 <= q_num <= 200:
                        answers[q_num] = c2

        # Trường hợp hàng trên là số câu, hàng dưới là đáp án (2 hàng)
        for r_idx in range(len(table.rows) - 1):
            top_row = table.rows[r_idx]
            bot_row = table.rows[r_idx + 1]
            if len(top_row) == len(bot_row):
                for c_top, c_bot in zip(top_row, bot_row):
                    if c_top.strip().isdigit() and re.fullmatch(r"[A-F]", c_bot.strip().upper()):
                        q_num = int(c_top.strip())
                        if 1 <= q_num <= 200:
                            answers[q_num] = c_bot.strip().upper()
    return answers


def extract_answer_pairs_from_lines(lines: list[ExtractedLine]) -> dict[int, str]:
    """Trích xuất cặp số câu - đáp án từ danh sách dòng text."""
    answers: dict[int, str] = {}
    for line in lines:
        for m in RE_ANSWER_PAIR.finditer(line.text):
            q_num = int(m.group(1))
            if 1 <= q_num <= 200:
                answers[q_num] = m.group(2).upper()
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

        # 1. Kiểm tra đã vào vùng BẢNG ĐÁP ÁN cuối đề chưa
        if RE_ANSWER_SECTION.match(text):
            _finalize_current_question()
            in_answer_section = True
            continue

        if in_answer_section:
            answer_section_lines.append(line)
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
    answer_table = extract_answer_pairs_from_tables(doc.tables)
    answer_table.update(extract_answer_pairs_from_lines(answer_section_lines))

    return ParseResult(
        questions=questions,
        answer_table=answer_table,
        header_lines=header_lines,
    )


class AnswerMatcher:
    """Ghép đáp án đúng cho danh sách câu hỏi theo thứ tự ưu tiên."""

    @staticmethod
    def match(
        parse_result: ParseResult,
        external_answers: dict[int, str] | None = None,
    ) -> list[str]:
        """
        Ghép đáp án theo thứ tự ưu tiên:
        1. Tệp đáp án riêng (external_answers)
        2. Bảng đáp án cuối đề (parse_result.answer_table)
        3. Đánh dấu trực tiếp trên phương án (* hoặc định dạng nổi bật)
        4. Từ khóa trong lời giải
        Trả về danh sách cảnh báo (nếu số đáp án lệch số câu hỏi).
        """
        warnings = list(parse_result.warnings)
        ext = external_answers or {}
        table = parse_result.answer_table
        questions = parse_result.questions

        if ext and len(ext) != len(questions):
            warnings.append(
                f"Số đáp án trong tệp đáp án riêng ({len(ext)}) khác với số câu hỏi tách được ({len(questions)})."
            )
        elif table and len(table) != len(questions):
            warnings.append(
                f"Số đáp án trong bảng đáp án cuối đề ({len(table)}) khác với số câu hỏi tách được ({len(questions)})."
            )

        for idx, q in enumerate(questions, start=1):
            key = q.question_number or idx

            # 1. Tệp đáp án riêng
            if key in ext:
                q.correct_answer = ext[key]
                q.answer_source = "answer_file"
                continue

            # 2. Bảng đáp án cuối đề
            if key in table:
                q.correct_answer = table[key]
                q.answer_source = "answer_table"
                continue

            # 3. Đánh dấu trực tiếp trong phương án
            marked = [opt.label for opt in q.options if opt.is_marked_correct]
            if len(marked) == 1:
                q.correct_answer = marked[0]
                q.answer_source = "inline_format"
                continue

            # 4. Từ khóa trong lời giải
            if q.explanation:
                m_sol = RE_SOLUTION_CHOICE.search(q.explanation)
                if m_sol:
                    q.correct_answer = m_sol.group(1).upper()
                    q.answer_source = "solution"
                    continue

            q.correct_answer = ""
            q.answer_source = "none"

        return warnings
