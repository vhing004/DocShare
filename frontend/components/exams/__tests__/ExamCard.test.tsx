import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ExamCard } from '@/components/exams/ExamCard'
import type { PublishedExam } from '@/types'

const mockExam: PublishedExam = {
  id: 'exam-uuid-1',
  title: 'Đề thi thử Toán 12 - Chuyên đề Đạo hàm',
  description: 'Đề luyện tập tổng hợp',
  subject: 'math',
  grade: 'grade_12',
  year: 2025,
  difficulty: 'hard',
  duration_minutes: 60,
  visibility: 'public',
  status: 'published',
  shuffle_questions: false,
  shuffle_options: false,
  show_answer_immediately: false,
  question_count: 40,
  attempt_count: 15,
  average_score: 8.25,
  current_version: 1,
  owner: { id: 1, display_name: 'Thầy Nam', avatar_url: '' },
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
}

describe('ExamCard', () => {
  it('hiển thị đầy đủ thông tin đề thi và liên kết chi tiết', () => {
    render(<ExamCard exam={mockExam} />)

    expect(screen.getByText('Đề thi thử Toán 12 - Chuyên đề Đạo hàm')).toBeInTheDocument()
    expect(screen.getByText('Toán')).toBeInTheDocument()
    expect(screen.getByText('Lớp 12')).toBeInTheDocument()
    expect(screen.getByText('Nâng cao')).toBeInTheDocument()
    expect(screen.getByText('40')).toBeInTheDocument()
    expect(screen.getByText('60p')).toBeInTheDocument()
    expect(screen.getByText('8.3')).toBeInTheDocument()
    const authorLink = screen.getByRole('link', { name: 'Thầy Nam' })
    expect(authorLink).toHaveAttribute('href', '/users/1')

    const link = screen.getByRole('link', { name: /Xem & Làm bài/i })
    expect(link).toHaveAttribute('href', '/exams/exam-uuid-1')
  })
})
