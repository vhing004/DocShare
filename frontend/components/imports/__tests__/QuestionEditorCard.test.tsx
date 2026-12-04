import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { QuestionEditorCard } from '@/components/imports/QuestionEditorCard'
import type { ParsedQuestion } from '@/types'

const sampleQuestion: ParsedQuestion = {
  id: 1,
  order_index: 1,
  question_number: 1,
  content: 'Thủ đô của Việt Nam là gì?',
  question_type: 'single_choice',
  correct_answer: 'A',
  answer_source: 'answer_table',
  explanation: '',
  source_page: 2,
  confidence_score: 0.75,
  confidence_level: 'medium',
  confidence_reasons: ['Cần kiểm tra lại đáp án'],
  is_skipped: false,
  options: [
    { id: 1, label: 'A', content: 'Hà Nội', is_correct: true, order_index: 1 },
    { id: 2, label: 'B', content: 'Huế', is_correct: false, order_index: 2 },
  ],
}

describe('QuestionEditorCard', () => {
  it('hiển thị nội dung, trang gốc và gọi onChange khi đổi đáp án đúng', () => {
    const onChange = vi.fn()
    const onToggleSkip = vi.fn()

    render(
      <QuestionEditorCard
        question={sampleQuestion}
        displayIndex={1}
        isSelected={true}
        canMoveUp={false}
        canMoveDown={true}
        canMergeNext={true}
        onSelect={vi.fn()}
        onChange={onChange}
        onToggleSkip={onToggleSkip}
        onMergeNext={vi.fn()}
        onMove={vi.fn()}
        onAddAfter={vi.fn()}
        onDelete={vi.fn()}
      />
    )

    expect(screen.getByText('Câu 1')).toBeTruthy()
    expect(screen.getByText('Trang 2')).toBeTruthy()
    expect(screen.getByText('Cần kiểm tra lại đáp án')).toBeTruthy()

    const radioB = screen.getByLabelText('Chọn đáp án B cho câu 1')
    fireEvent.click(radioB)
    expect(onChange).toHaveBeenCalledWith(1, { correct_answer: 'B' })
  })
})
