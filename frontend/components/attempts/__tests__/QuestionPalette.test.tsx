import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QuestionPalette } from '@/components/attempts/QuestionPalette'
import type { AttemptQuestion } from '@/types'

const mockQuestions: AttemptQuestion[] = [
  {
    id: 1,
    display_index: 1,
    order_index: 1,
    content: 'Câu 1',
    question_type: 'single_choice',
    options: [],
    selected_answer: 'A',
    is_flagged: false,
    is_correct: null,
    correct_answer: null,
    explanation: null,
  },
  {
    id: 2,
    display_index: 2,
    order_index: 2,
    content: 'Câu 2',
    question_type: 'single_choice',
    options: [],
    selected_answer: '',
    is_flagged: true,
    is_correct: null,
    correct_answer: null,
    explanation: null,
  },
]

describe('QuestionPalette', () => {
  it('hiển thị đúng số câu đã làm và gọi onSelectQuestion khi click', () => {
    const onSelect = vi.fn()
    render(
      <QuestionPalette
        questions={mockQuestions}
        activeIndex={0}
        mode="exam"
        onSelectQuestion={onSelect}
      />
    )
    expect(screen.getByText('1/2 đã làm')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '2' }))
    expect(onSelect).toHaveBeenCalledWith(1)
  })
})
