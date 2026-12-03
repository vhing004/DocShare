import io
import unicodedata
from unittest.mock import MagicMock, patch

import docx
import pytest
from docx.enum.text import WD_COLOR_INDEX
from docx.shared import RGBColor

from apps.imports.services.extractors import (
    InvalidFileError,
    ScannedPDFError,
    extract_docx,
    extract_pdf,
)


def _build_sample_docx_bytes() -> bytes:
    """Tạo file DOCX trong memory có đoạn văn, định dạng bold/underline/màu/highlight và bảng."""
    doc = docx.Document()
    # Chuỗi NFD để kiểm tra chuẩn hóa NFC
    nfd_title = unicodedata.normalize("NFD", "ĐỀ THI THỬ MÔN TOÁN")
    doc.add_paragraph(nfd_title)

    p = doc.add_paragraph()
    run_a = p.add_run("A. Đáp án đúng")
    run_a.bold = True
    run_a.underline = True
    run_a.font.color.rgb = RGBColor(0xFF, 0x00, 0x00)
    run_a.font.highlight_color = WD_COLOR_INDEX.YELLOW

    table = doc.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "1"
    table.cell(0, 1).text = "A"
    table.cell(1, 0).text = "2"
    table.cell(1, 1).text = "C"

    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def test_extract_docx_paragraphs_formatting_and_tables():
    """extract_docx đọc đúng text NFC, metadata run và bảng."""
    data = _build_sample_docx_bytes()
    result = extract_docx(data)

    assert result.file_type == "docx"
    assert result.total_pages == 1
    assert len(result.all_lines) == 2
    assert result.all_lines[0].text == unicodedata.normalize("NFC", "ĐỀ THI THỬ MÔN TOÁN")

    opt_line = result.all_lines[1]
    assert opt_line.text == "A. Đáp án đúng"
    assert len(opt_line.runs) == 1
    run = opt_line.runs[0]
    assert run.is_bold is True
    assert run.is_underline is True
    assert run.color_hex == "FF0000"
    assert run.is_highlighted is True

    assert len(result.tables) == 1
    assert result.tables[0].rows == [["1", "A"], ["2", "C"]]


def test_extract_docx_invalid_raises():
    """File DOCX rỗng hoặc hỏng phải raise InvalidFileError."""
    with pytest.raises(InvalidFileError):
        extract_docx(b"")
    with pytest.raises(InvalidFileError):
        extract_docx(b"not a valid docx")


def _make_mock_pdf(pages_spec):
    """Tạo mock object tương thích `with pdfplumber.open(...) as pdf:`."""
    pdf_mock = MagicMock()
    pdf_mock.__enter__.return_value = pdf_mock
    pdf_mock.__exit__.return_value = False
    pages = []
    for spec in pages_spec:
        p = MagicMock()
        p.width = spec.get("width", 600.0)
        p.extract_text.return_value = spec.get("text", "")
        p.extract_words.return_value = spec.get("words", [])
        p.extract_tables.return_value = spec.get("tables", [])
        pages.append(p)
    pdf_mock.pages = pages
    return pdf_mock


def test_extract_pdf_one_column_and_strip_repeated_headers():
    """extract_pdf đọc 1 cột và loại bỏ header/footer lặp lại >= 50% số trang."""
    pages_spec = [
        {
            "text": "TRƯỜNG THPT ABC\nCâu 1. Nội dung câu một đủ dài để không bị coi là bản quét?\nTrang 1",
        },
        {
            "text": "TRƯỜNG THPT ABC\nCâu 2. Nội dung câu hai đủ dài để không bị coi là bản quét?\nTrang 2",
        },
        {
            "text": "TRƯỜNG THPT ABC\nCâu 3. Nội dung câu ba đủ dài để không bị coi là bản quét?\nTrang 3",
        },
    ]
    mock_pdf = _make_mock_pdf(pages_spec)

    with patch("apps.imports.services.extractors.pdfplumber.open", return_value=mock_pdf):
        doc = extract_pdf(b"%PDF-1.4 fake")

    assert doc.file_type == "pdf_text"
    assert doc.total_pages == 3
    texts = [line.text for line in doc.all_lines]
    assert all("TRƯỜNG THPT ABC" not in t for t in texts)
    assert all(not t.startswith("Trang ") for t in texts)
    assert len(texts) == 3


def test_extract_pdf_two_columns():
    """extract_pdf đọc hết cột trái rồi mới sang cột phải khi phát hiện khoảng trống giữa trang."""
    # width=600, vùng giữa 228..372 không có word nào
    left_words = [
        {"text": "Câu", "x0": 40, "x1": 65, "top": 50},
        {"text": "1.", "x0": 70, "x1": 85, "top": 50},
        {"text": "Nội", "x0": 90, "x1": 115, "top": 50},
        {"text": "dung", "x0": 120, "x1": 150, "top": 50},
        {"text": "cột", "x0": 155, "x1": 175, "top": 50},
        {"text": "trái", "x0": 180, "x1": 205, "top": 50},
    ]
    right_words = [
        {"text": "Câu", "x0": 390, "x1": 415, "top": 50},
        {"text": "2.", "x0": 420, "x1": 435, "top": 50},
        {"text": "Nội", "x0": 440, "x1": 465, "top": 50},
        {"text": "dung", "x0": 470, "x1": 500, "top": 50},
        {"text": "cột", "x0": 505, "x1": 525, "top": 50},
        {"text": "phải", "x0": 530, "x1": 560, "top": 50},
    ]
    mock_pdf = _make_mock_pdf(
        [
            {
                "width": 600.0,
                "text": "Câu 1. Nội dung cột trái Câu 2. Nội dung cột phải dài hơn 30 ký tự",
                "words": left_words + right_words,
            }
        ]
    )

    with patch("apps.imports.services.extractors.pdfplumber.open", return_value=mock_pdf):
        doc = extract_pdf(b"%PDF-1.4 fake")

    texts = [line.text for line in doc.all_lines]
    assert texts == ["Câu 1. Nội dung cột trái", "Câu 2. Nội dung cột phải"]


def test_extract_pdf_scanned_raises():
    """PDF có >= 70% trang ít ký tự (<30) phải raise ScannedPDFError."""
    mock_pdf = _make_mock_pdf([{"text": ""}, {"text": "123"}, {"text": "abc"}])
    with patch("apps.imports.services.extractors.pdfplumber.open", return_value=mock_pdf):
        with pytest.raises(ScannedPDFError):
            extract_pdf(b"%PDF-1.4 fake")


def test_extract_pdf_exceeds_max_pages_and_encrypted():
    """PDF vượt quá max_pages hoặc có mật khẩu phải raise InvalidFileError."""
    mock_pdf = _make_mock_pdf(
        [{"text": "Nội dung đủ dài để qua scan check " * 2} for _ in range(5)]
    )
    with patch("apps.imports.services.extractors.pdfplumber.open", return_value=mock_pdf):
        with pytest.raises(InvalidFileError, match="vượt quá giới hạn"):
            extract_pdf(b"%PDF-1.4 fake", max_pages=3)

    with patch(
        "apps.imports.services.extractors.pdfplumber.open",
        side_effect=Exception("PDFPasswordIncorrect: encrypted"),
    ):
        with pytest.raises(InvalidFileError, match="mật khẩu"):
            extract_pdf(b"%PDF-1.4 fake")
