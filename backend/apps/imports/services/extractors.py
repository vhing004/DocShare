import io
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass, field

import docx
import pdfplumber
from django.conf import settings
from docx.document import Document as DocxDocument
from docx.oxml.table import CT_Tbl
from docx.oxml.text.paragraph import CT_P
from docx.table import Table
from docx.text.paragraph import Paragraph


class InvalidFileError(Exception):
    """Lỗi file hỏng, sai định dạng, có mật khẩu hoặc vượt quá giới hạn."""

    error_code: str = "CORRUPT_FILE"


class EmptyFileError(InvalidFileError):
    """File rỗng hoặc không có trang."""

    error_code = "EMPTY_FILE"


class UnsupportedFormatError(InvalidFileError):
    """Định dạng file không được hỗ trợ."""

    error_code = "UNSUPPORTED_FORMAT"


class CorruptFileError(InvalidFileError):
    """File bị hỏng hoặc sai cấu trúc."""

    error_code = "CORRUPT_FILE"


class EncryptedFileError(InvalidFileError):
    """File được bảo vệ bằng mật khẩu."""

    error_code = "ENCRYPTED_FILE"


class FileLimitExceededError(InvalidFileError):
    """File vượt quá giới hạn trang hoặc dung lượng."""

    error_code = "LIMIT_EXCEEDED"


class ScannedPDFError(Exception):
    """Lỗi PDF bản quét (chứa ít hoặc không có văn bản, cần OCR ở GĐ2)."""

    error_code: str = "SCANNED_PDF_UNSUPPORTED"


@dataclass
class ExtractedRun:
    """Một đoạn text nhỏ kèm metadata định dạng (dùng cho DOCX)."""

    text: str
    is_bold: bool = False
    is_underline: bool = False
    color_hex: str | None = None
    is_highlighted: bool = False


@dataclass
class ExtractedLine:
    """Một dòng văn bản đã chuẩn hóa NFC."""

    text: str
    page_number: int = 1
    runs: list[ExtractedRun] = field(default_factory=list)


@dataclass
class ExtractedTable:
    """Bảng trích xuất từ PDF hoặc DOCX."""

    rows: list[list[str]]
    page_number: int = 1


@dataclass
class ExtractedPage:
    """Nội dung trích xuất trên một trang."""

    page_number: int
    lines: list[ExtractedLine] = field(default_factory=list)
    tables: list[ExtractedTable] = field(default_factory=list)
    char_count: int = 0


@dataclass
class ExtractedDocument:
    """Kết quả trích xuất chuẩn hóa từ file PDF hoặc DOCX."""

    file_type: str  # "pdf_text" | "docx"
    total_pages: int
    pages: list[ExtractedPage] = field(default_factory=list)
    tables: list[ExtractedTable] = field(default_factory=list)

    @property
    def all_lines(self) -> list[ExtractedLine]:
        """Trả về toàn bộ dòng theo thứ tự trang."""
        result: list[ExtractedLine] = []
        for page in self.pages:
            result.extend(page.lines)
        return result


def normalize_nfc(text: str) -> str:
    """Chuẩn hóa Unicode tiếng Việt về dạng NFC và dọn ký tự trắng thừa."""
    if not text:
        return ""
    normalized = unicodedata.normalize("NFC", text)
    # Thay non-breaking space bằng space thường
    normalized = normalized.replace("\xa0", " ")
    return normalized


def _group_words_into_lines(
    words: list[dict], page_number: int, y_tolerance: float = 4.0
) -> list[ExtractedLine]:
    """Gom danh sách words của pdfplumber thành các dòng theo tọa độ `top`."""
    if not words:
        return []
    sorted_words = sorted(
        words, key=lambda w: (round(float(w.get("top", 0.0)), 1), float(w.get("x0", 0.0)))
    )
    lines: list[ExtractedLine] = []
    current_words: list[dict] = []
    current_top: float | None = None

    for word in sorted_words:
        top = float(word.get("top", 0.0))
        if current_top is None or abs(top - current_top) <= y_tolerance:
            current_words.append(word)
            if current_top is None:
                current_top = top
        else:
            current_words.sort(key=lambda w: float(w.get("x0", 0.0)))
            line_text = normalize_nfc(" ".join(w.get("text", "") for w in current_words).strip())
            if line_text:
                lines.append(ExtractedLine(text=line_text, page_number=page_number))
            current_words = [word]
            current_top = top

    if current_words:
        current_words.sort(key=lambda w: float(w.get("x0", 0.0)))
        line_text = normalize_nfc(" ".join(w.get("text", "") for w in current_words).strip())
        if line_text:
            lines.append(ExtractedLine(text=line_text, page_number=page_number))

    return lines


def _detect_two_column_split(words: list[dict], page_width: float) -> float | None:
    """
    Phát hiện bố cục 2 cột dựa trên khoảng trống dọc ổn định ở vùng giữa trang (38% - 62% chiều rộng).
    Trả về tọa độ x chia cột nếu là 2 cột, ngược lại trả về None.
    """
    if len(words) < 12 or page_width <= 0:
        return None

    mid_start = page_width * 0.38
    mid_end = page_width * 0.62
    step = max(2.0, page_width * 0.01)

    best_gap_start = None
    best_gap_width = 0.0
    x = mid_start
    gap_start = None

    while x <= mid_end:
        # Kiểm tra có word nào cắt ngang qua tọa độ x không
        has_word = any(float(w.get("x0", 0.0)) <= x <= float(w.get("x1", 0.0)) for w in words)
        if not has_word:
            if gap_start is None:
                gap_start = x
        else:
            if gap_start is not None:
                width = x - gap_start
                if width > best_gap_width:
                    best_gap_width = width
                    best_gap_start = gap_start
                gap_start = None
        x += step

    if gap_start is not None:
        width = x - gap_start
        if width > best_gap_width:
            best_gap_width = width
            best_gap_start = gap_start

    if best_gap_start is None or best_gap_width < page_width * 0.02:
        return None

    split_x = best_gap_start + best_gap_width / 2.0
    left_count = sum(1 for w in words if float(w.get("x1", 0.0)) <= split_x)
    right_count = sum(1 for w in words if float(w.get("x0", 0.0)) >= split_x)

    if left_count >= 5 and right_count >= 5:
        return split_x
    return None


def _strip_repeated_headers_footers(pages: list[ExtractedPage]) -> None:
    """Loại bỏ dòng header/footer lặp lại ở >= 50% số trang (khi có từ 3 trang trở lên)."""
    if len(pages) < 3:
        return

    def _canonical(text: str) -> str:
        # Thay số trang bằng '#' để nhận diện các dòng như "Trang 1", "Trang 2"
        return re.sub(r"\d+", "#", text.strip().lower())

    first_lines = Counter(_canonical(p.lines[0].text) for p in pages if p.lines)
    last_lines = Counter(_canonical(p.lines[-1].text) for p in pages if len(p.lines) > 1)

    threshold = max(2, int(len(pages) * 0.5))
    repeated_headers = {k for k, v in first_lines.items() if v >= threshold and len(k) <= 120}
    repeated_footers = {k for k, v in last_lines.items() if v >= threshold and len(k) <= 120}

    for page in pages:
        if page.lines and _canonical(page.lines[0].text) in repeated_headers:
            page.lines.pop(0)
        if page.lines and _canonical(page.lines[-1].text) in repeated_footers:
            page.lines.pop()


def extract_pdf(file_bytes: bytes, max_pages: int | None = None) -> ExtractedDocument:
    """
    Trích xuất văn bản và bảng từ file PDF chuẩn bằng pdfplumber.
    Hỗ trợ bố cục 1–2 cột, loại header/footer lặp, phát hiện bản quét và kiểm tra giới hạn trang.
    """
    if not file_bytes:
        raise EmptyFileError("File PDF đang rỗng.")

    if max_pages is None:
        max_pages = int(getattr(settings, "LIMITS", {}).get("MAX_PDF_PAGES", 50))

    try:
        pdf = pdfplumber.open(io.BytesIO(file_bytes))
    except Exception as exc:
        msg = str(exc).lower()
        if "password" in msg or "encrypted" in msg:
            raise EncryptedFileError(
                "File PDF đang được bảo vệ bằng mật khẩu. Vui lòng gỡ mật khẩu trước khi tải lên."
            ) from exc
        raise CorruptFileError(
            "Không thể đọc file PDF. File có thể bị hỏng hoặc không đúng định dạng."
        ) from exc

    with pdf:
        total_pages = len(pdf.pages)
        if total_pages == 0:
            raise EmptyFileError("File PDF không có trang nào.")
        if total_pages > max_pages:
            raise FileLimitExceededError(
                f"File PDF có {total_pages} trang, vượt quá giới hạn {max_pages} trang."
            )

        pages: list[ExtractedPage] = []
        all_tables: list[ExtractedTable] = []
        low_text_pages = 0

        for idx, page in enumerate(pdf.pages, start=1):
            raw_text = normalize_nfc(page.extract_text() or "").strip()
            char_count = len(raw_text)
            if char_count < 30:
                low_text_pages += 1

            words = page.extract_words() or []
            page_width = float(getattr(page, "width", 0.0) or 0.0)
            split_x = _detect_two_column_split(words, page_width)

            if split_x is not None:
                left_words = [w for w in words if float(w.get("x1", 0.0)) <= split_x]
                right_words = [w for w in words if float(w.get("x0", 0.0)) >= split_x]
                page_lines = _group_words_into_lines(left_words, idx) + _group_words_into_lines(
                    right_words, idx
                )
            elif raw_text:
                page_lines = [
                    ExtractedLine(text=line.strip(), page_number=idx)
                    for line in raw_text.splitlines()
                    if line.strip()
                ]
            else:
                page_lines = []

            page_tables: list[ExtractedTable] = []
            for raw_table in page.extract_tables() or []:
                cleaned_rows = [
                    [normalize_nfc(cell or "").strip() for cell in row]
                    for row in raw_table
                    if row and any((cell or "").strip() for cell in row)
                ]
                if cleaned_rows:
                    tbl = ExtractedTable(rows=cleaned_rows, page_number=idx)
                    page_tables.append(tbl)
                    all_tables.append(tbl)

            pages.append(
                ExtractedPage(
                    page_number=idx,
                    lines=page_lines,
                    tables=page_tables,
                    char_count=char_count,
                )
            )

        # Phát hiện PDF bản quét: >= 70% số trang có dưới 30 ký tự text
        if total_pages > 0 and (low_text_pages / total_pages) >= 0.7:
            raise ScannedPDFError(
                "File PDF có vẻ là bản quét/ảnh (rất ít văn bản trích xuất được). "
                "Hệ thống Giai đoạn 1 chưa hỗ trợ OCR — vui lòng dùng PDF văn bản chuẩn hoặc file DOCX."
            )

        _strip_repeated_headers_footers(pages)

        return ExtractedDocument(
            file_type="pdf_text",
            total_pages=total_pages,
            pages=pages,
            tables=all_tables,
        )


def _extract_paragraph_line(paragraph: Paragraph, page_number: int = 1) -> ExtractedLine | None:
    """Chuyển đổi một Paragraph của python-docx thành ExtractedLine kèm thông tin định dạng."""
    runs: list[ExtractedRun] = []
    parts: list[str] = []

    for run in paragraph.runs:
        text = normalize_nfc(run.text or "")
        if not text:
            continue
        color_hex: str | None = None
        if run.font and run.font.color and run.font.color.rgb:
            color_hex = str(run.font.color.rgb).upper()
        is_highlighted = bool(run.font and run.font.highlight_color is not None)
        runs.append(
            ExtractedRun(
                text=text,
                is_bold=bool(run.bold),
                is_underline=bool(run.underline),
                color_hex=color_hex,
                is_highlighted=is_highlighted,
            )
        )
        parts.append(text)

    full_text = normalize_nfc("".join(parts) if parts else (paragraph.text or "")).strip()
    if not full_text:
        return None
    return ExtractedLine(text=full_text, page_number=page_number, runs=runs)


def extract_docx(file_bytes: bytes) -> ExtractedDocument:
    """
    Trích xuất văn bản, định dạng run (bold/underline/color/highlight) và bảng từ file DOCX.
    """
    if not file_bytes:
        raise EmptyFileError("File DOCX đang rỗng.")

    try:
        doc: DocxDocument = docx.Document(io.BytesIO(file_bytes))
    except Exception as exc:
        raise CorruptFileError(
            "Không thể đọc file DOCX. File có thể bị hỏng hoặc không đúng định dạng."
        ) from exc

    lines: list[ExtractedLine] = []
    tables: list[ExtractedTable] = []

    # Duyệt theo thứ tự xuất hiện trong body XML (paragraph + table)
    for child in doc.element.body.iterchildren():
        if isinstance(child, CT_P):
            para = Paragraph(child, doc)
            extracted = _extract_paragraph_line(para, page_number=1)
            if extracted is not None:
                lines.append(extracted)
        elif isinstance(child, CT_Tbl):
            table = Table(child, doc)
            cleaned_rows: list[list[str]] = []
            for row in table.rows:
                row_vals = [normalize_nfc(cell.text or "").strip() for cell in row.cells]
                if any(row_vals):
                    cleaned_rows.append(row_vals)
            if cleaned_rows:
                tables.append(ExtractedTable(rows=cleaned_rows, page_number=1))

    page = ExtractedPage(
        page_number=1,
        lines=lines,
        tables=tables,
        char_count=sum(len(line.text) for line in lines),
    )

    return ExtractedDocument(
        file_type="docx",
        total_pages=1,
        pages=[page],
        tables=tables,
    )
