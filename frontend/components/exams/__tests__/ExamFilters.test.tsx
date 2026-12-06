import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ExamFilters } from '@/components/exams/ExamFilters'

describe('ExamFilters', () => {
  it('gọi onChange khi đổi môn học và hiện nút Xóa lọc khi đang lọc', () => {
    const onChange = vi.fn()
    const onReset = vi.fn()

    render(
      <ExamFilters
        subject="math"
        grade=""
        difficulty=""
        year=""
        hasExplanation={false}
        sort="newest"
        hasSearchQuery={false}
        onChange={onChange}
        onReset={onReset}
      />
    )

    fireEvent.change(screen.getByLabelText('Lọc theo khối lớp'), {
      target: { value: 'grade_12' },
    })
    expect(onChange).toHaveBeenCalledWith({ grade: 'grade_12' })

    const resetBtn = screen.getByRole('button', { name: /Xóa lọc/i })
    fireEvent.click(resetBtn)
    expect(onReset).toHaveBeenCalledTimes(1)
  })
})
