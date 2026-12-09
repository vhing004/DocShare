import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ExamLibraryClient } from '@/components/exams/ExamLibraryClient'
import type { PaginatedResponse, PublishedExam } from '@/types'

const replaceMock = vi.fn()
const listPublicExamsMock = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: replaceMock,
  }),
}))

vi.mock('@/lib/exams', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/exams')>()
  return {
    ...actual,
    listPublicExams: (...args: unknown[]) => listPublicExamsMock(...args),
    getExamSuggestions: vi.fn(async () => []),
  }
})

const sampleResponse: PaginatedResponse<PublishedExam> = {
  count: 25,
  next: 'http://localhost:8000/api/exams/?page=2',
  previous: null,
  results: [
    {
      id: 'exam-1',
      title: 'Đề thi thử Triết học',
      description: '',
      subject: 'other',
      grade: 'university',
      year: 2025,
      difficulty: 'medium',
      duration_minutes: 45,
      visibility: 'public',
      status: 'published',
      shuffle_questions: false,
      shuffle_options: false,
      show_answer_immediately: false,
      question_count: 20,
      attempt_count: 10,
      average_score: 7.5,
      current_version: 1,
      owner: {
        id: 1,
        display_name: 'GV A',
        avatar_url: null,
      },
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    },
  ],
}

describe('ExamLibraryClient', () => {
  beforeEach(() => {
    replaceMock.mockReset()
    listPublicExamsMock.mockReset()
    listPublicExamsMock.mockResolvedValue(sampleResponse)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('không gọi router.replace trong render/state updater và giữ đủ bộ lọc khi thao tác liên tiếp', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(<ExamLibraryClient initialData={sampleResponse} initialParams={{ sort: 'newest', page: 1 }} />)

    // Thao tác liên tiếp: đổi môn học rồi đổi độ khó ngay
    const selects = screen.getAllByRole('combobox')
    const subjectSelect = selects[0]
    const difficultySelect = selects[2]

    fireEvent.change(subjectSelect, { target: { value: 'math' } })
    fireEvent.change(difficultySelect, { target: { value: 'hard' } })

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledTimes(2)
    })

    // Lần gọi thứ 2 phải giữ cả subject=math và difficulty=hard
    expect(replaceMock).toHaveBeenLastCalledWith('/exams?subject=math&difficulty=hard', {
      scroll: false,
    })

    // Tìm kiếm từ khóa
    const searchInput = screen.getByLabelText('Tìm kiếm đề thi')
    fireEvent.change(searchInput, { target: { value: 'triet hoc' } })
    fireEvent.submit(searchInput.closest('form')!)

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith(
        '/exams?q=triet+hoc&subject=math&difficulty=hard',
        { scroll: false }
      )
    })

    // Phân trang
    fireEvent.click(screen.getByRole('button', { name: /Trang sau/i }))
    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith(
        '/exams?q=triet+hoc&subject=math&difficulty=hard&page=2',
        { scroll: false }
      )
    })

    // Xóa bộ lọc (giữ q, reset subject/difficulty/page)
    fireEvent.click(screen.getByRole('button', { name: /Xóa lọc/i }))
    await waitFor(() => {
      expect(replaceMock).toHaveBeenLastCalledWith('/exams?q=triet+hoc', { scroll: false })
    })

    // Không có cảnh báo React "Cannot update a component..."
    const reactRouterWarnings = errorSpy.mock.calls.filter((call) =>
      String(call[0]).includes('Cannot update a component')
    )
    expect(reactRouterWarnings).toHaveLength(0)
  })
})
