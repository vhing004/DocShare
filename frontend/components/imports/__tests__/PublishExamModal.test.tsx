import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PublishExamModal } from '@/components/imports/PublishExamModal'
import type { ImportSessionDetail, ParsedQuestion } from '@/types'

const sampleSession: ImportSessionDetail = {
  id: 'session-1',
  title: 'Đề Toán 12',
  subject: 'math',
  grade: 'grade_12',
  year: 2026,
  source_filename: 'toan12.pdf',
  source_file_size: 1024,
  file_classification: 'pdf_text',
  status: 'completed',
  progress_percent: 100,
  total_pages: 3,
  total_questions: 1,
  green_count: 0,
  yellow_count: 0,
  red_count: 1,
  error_message: '',
  published_exam: null,
  created_at: '2026-12-04T00:00:00Z',
  updated_at: '2026-12-04T00:00:00Z',
  answer_filename: '',
  raw_metadata: {},
  logs: [],
  source_file_url: null,
}

const redQuestion: ParsedQuestion = {
  id: 1,
  order_index: 1,
  question_number: 1,
  content: 'Câu hỏi mức đỏ có đủ đáp án',
  question_type: 'single_choice',
  correct_answer: 'A',
  answer_source: 'inline_format',
  explanation: '',
  source_page: 1,
  confidence_score: 0.4,
  confidence_level: 'low',
  confidence_reasons: ['Thiếu hình'],
  is_skipped: false,
  options: [
    { id: 1, label: 'A', content: '1', is_correct: true, order_index: 1 },
    { id: 2, label: 'B', content: '2', is_correct: false, order_index: 2 },
  ],
}

describe('PublishExamModal', () => {
  it('chặn xuất bản công khai khi còn câu mức Đỏ nhưng cho phép lưu riêng tư', () => {
    render(
      <PublishExamModal
        isOpen={true}
        onClose={vi.fn()}
        session={sampleSession}
        questions={[redQuestion]}
        onPublished={vi.fn()}
      />
    )

    const submitBtn = screen.getByRole('button', { name: 'Xuất bản đề thi' }) as HTMLButtonElement
    expect(submitBtn.disabled).toBe(false)

    // Đổi hiển thị sang public -> nút Xuất bản bị disable
    const selects = screen.getAllByRole('combobox')
    const visibilitySelect = selects[selects.length - 1]
    fireEvent.change(visibilitySelect, { target: { value: 'public' } })

    expect(submitBtn.disabled).toBe(true)
    expect(screen.getByText(/Còn 1 câu mức Đỏ — cần sửa hoặc bỏ qua/)).toBeTruthy()
  })
})
