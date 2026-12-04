import html
import io

from docx import Document as DocxDocument
from docx.oxml.table import CT_Tbl
from docx.oxml.text.paragraph import CT_P
from docx.table import Table
from docx.text.paragraph import Paragraph

from apps.imports.models import ConfidenceLevel, ImportSession, ParsedQuestion
from apps.imports.services.parser import ParsedOptionData, ParsedQuestionData
from apps.imports.services.scorer import score_question


def recalculate_question_confidence(question: ParsedQuestion) -> ParsedQuestion:
    """Chấm lại điểm tin cậy cho một ParsedQuestion dựa trên nội dung và phương án hiện tại."""
    options_qs = question.options.order_by("order_index")
    option_data = [
        ParsedOptionData(
            label=opt.label,
            content=opt.content,
            is_marked_correct=opt.is_correct,
        )
        for opt in options_qs
    ]
    dto = ParsedQuestionData(
        order_index=question.order_index,
        question_number=question.question_number,
        content=question.content,
        options=option_data,
        correct_answer=question.correct_answer,
        answer_source=question.answer_source,
        explanation=question.explanation,
        source_page=question.source_page,
    )
    score, level, reasons = score_question(dto)
    question.confidence_score = score
    question.confidence_level = level
    question.confidence_reasons = reasons
    question.save(
        update_fields=["confidence_score", "confidence_level", "confidence_reasons", "updated_at"]
    )
    return question


def sync_session_counts(session: ImportSession) -> ImportSession:
    """Đồng bộ tổng số câu và số câu Xanh/Vàng/Đỏ (tính trên các câu chưa bị bỏ qua)."""
    all_qs = session.questions.all()
    active_qs = all_qs.filter(is_skipped=False)
    session.total_questions = all_qs.count()
    session.green_count = active_qs.filter(confidence_level=ConfidenceLevel.HIGH).count()
    session.yellow_count = active_qs.filter(confidence_level=ConfidenceLevel.MEDIUM).count()
    session.red_count = active_qs.filter(confidence_level=ConfidenceLevel.LOW).count()
    session.save(
        update_fields=["total_questions", "green_count", "yellow_count", "red_count", "updated_at"]
    )
    return session


def resequence_session_questions(session: ImportSession) -> None:
    """Đánh lại order_index liên tục 1..N cho các câu hỏi của session."""
    questions = list(session.questions.order_by("order_index", "id"))
    to_update: list[ParsedQuestion] = []
    for idx, q in enumerate(questions, start=1):
        if q.order_index != idx:
            q.order_index = idx
            to_update.append(q)
    if to_update:
        ParsedQuestion.objects.bulk_update(to_update, ["order_index"])


def _render_paragraph_html(paragraph: Paragraph) -> str:
    """Render một paragraph DOCX thành HTML an toàn, giữ định dạng đậm/gạch chân."""
    parts: list[str] = []
    for run in paragraph.runs:
        text = html.escape(run.text or "")
        if not text:
            continue
        if run.bold:
            text = f"<strong>{text}</strong>"
        if run.underline:
            text = f"<u>{text}</u>"
        parts.append(text)

    body = "".join(parts)
    if not body.strip():
        return ""

    style_name = (paragraph.style.name or "").lower() if paragraph.style else ""
    if "heading 1" in style_name:
        return f'<h2 class="text-base font-bold text-gray-900 mt-3 mb-1">{body}</h2>'
    if "heading" in style_name:
        return f'<h3 class="text-sm font-semibold text-gray-900 mt-2 mb-1">{body}</h3>'
    return f'<p class="mb-2 leading-relaxed text-gray-800">{body}</p>'


def _render_table_html(table: Table) -> str:
    """Render một bảng DOCX thành HTML table an toàn."""
    rows_html: list[str] = []
    for row in table.rows:
        cells_html = []
        for cell in row.cells:
            cell_text = html.escape(cell.text.strip()).replace("\n", "<br />")
            cells_html.append(
                f'<td class="border border-gray-300 px-2.5 py-1.5 text-xs text-gray-800">{cell_text}</td>'
            )
        rows_html.append(f"<tr>{''.join(cells_html)}</tr>")
    return (
        '<div class="my-3 overflow-x-auto">'
        '<table class="w-full border-collapse border border-gray-300">'
        f"<tbody>{''.join(rows_html)}</tbody>"
        "</table></div>"
    )


def render_docx_preview_html(file_bytes: bytes) -> str:
    """Chuyển nội dung file DOCX sang HTML an toàn để hiển thị ở cột đối chiếu."""
    doc = DocxDocument(io.BytesIO(file_bytes))
    blocks: list[str] = []
    for child in doc.element.body.iterchildren():
        if isinstance(child, CT_P):
            rendered = _render_paragraph_html(Paragraph(child, doc))
            if rendered:
                blocks.append(rendered)
        elif isinstance(child, CT_Tbl):
            blocks.append(_render_table_html(Table(child, doc)))
    if not blocks:
        return '<p class="text-sm text-gray-500">Tài liệu DOCX không có nội dung văn bản.</p>'
    return "\n".join(blocks)
