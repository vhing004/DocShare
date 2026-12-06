import { describe, expect, it, vi } from 'vitest'
import apiClient from '@/lib/api'
import { getExamSuggestions, getRelatedExams, listPublicExams } from '@/lib/exams'

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn(),
  },
  getServerApiBaseUrl: () => 'http://localhost:8000',
}))

describe('lib/exams', () => {
  it('listPublicExams gửi đúng query params lọc và tìm kiếm', async () => {
    const mockedGet = vi.mocked(apiClient.get)
    mockedGet.mockResolvedValueOnce({
      data: { count: 0, next: null, previous: null, results: [] },
    })

    await listPublicExams({
      q: 'toan 12',
      subject: 'math',
      grade: 'grade_12',
      difficulty: 'hard',
      year: 2025,
      has_explanation: true,
      sort: 'popular',
      page: 2,
    })

    expect(mockedGet).toHaveBeenCalledWith('/exams/', {
      params: {
        q: 'toan 12',
        subject: 'math',
        grade: 'grade_12',
        difficulty: 'hard',
        year: 2025,
        has_explanation: 'true',
        sort: 'popular',
        page: 2,
      },
    })
  })

  it('getExamSuggestions bỏ qua chuỗi dưới 2 ký tự', async () => {
    const mockedGet = vi.mocked(apiClient.get)
    mockedGet.mockClear()

    const result = await getExamSuggestions('a')
    expect(result).toEqual([])
    expect(mockedGet).not.toHaveBeenCalled()

    mockedGet.mockResolvedValueOnce({ data: [{ id: '1', title: 'Đề Toán' }] })
    const res2 = await getExamSuggestions('toan')
    expect(mockedGet).toHaveBeenCalledWith('/exams/suggestions/', { params: { q: 'toan' } })
    expect(res2).toHaveLength(1)
  })

  it('getRelatedExams gọi đúng endpoint related', async () => {
    const mockedGet = vi.mocked(apiClient.get)
    mockedGet.mockResolvedValueOnce({ data: [] })

    await getRelatedExams('exam-123')
    expect(mockedGet).toHaveBeenCalledWith('/exams/exam-123/related/')
  })
})
