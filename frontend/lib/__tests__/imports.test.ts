import { describe, expect, it, vi } from 'vitest'
import apiClient from '@/lib/api'
import {
  createImportQuestion,
  createImportSession,
  deleteImportQuestion,
  deleteImportSession,
  getAnswerSourceLabel,
  getConfidenceBadge,
  getImportPreviewHtml,
  getImportSession,
  getImportStatusLabel,
  listImportQuestions,
  listImportSessions,
  mergeNextImportQuestion,
  publishImportSession,
  reorderImportQuestions,
  updateImportQuestion,
} from '@/lib/imports'

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}))

describe('imports API client & helpers', () => {
  it('gọi listImportSessions và getImportSession đúng endpoint', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: { count: 1, next: null, previous: null, results: [] },
    })
    await listImportSessions(2)
    expect(apiClient.get).toHaveBeenCalledWith('/imports/', { params: { page: 2 } })

    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { id: 'uuid-1' } })
    await getImportSession('uuid-1')
    expect(apiClient.get).toHaveBeenCalledWith('/imports/uuid-1/')
  })

  it('gửi FormData khi gọi createImportSession và hỗ trợ lọc câu hỏi', async () => {
    const file = new File(['abc'], 'de-toan.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    })
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { id: 'uuid-2' } })
    const res = await createImportSession({ file, title: 'Đề Toán', subject: 'math' })
    expect(res.id).toBe('uuid-2')
    expect(apiClient.post).toHaveBeenCalledWith(
      '/imports/',
      expect.any(FormData),
      expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } })
    )

    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: { count: 0, next: null, previous: null, results: [] },
    })
    await listImportQuestions('uuid-2', { confidence_level: 'low' })
    expect(apiClient.get).toHaveBeenCalledWith('/imports/uuid-2/questions/', {
      params: { confidence_level: 'low' },
    })

    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: null })
    await deleteImportSession('uuid-2')
    expect(apiClient.delete).toHaveBeenCalledWith('/imports/uuid-2/')
  })

  it('trả về nhãn tiếng Việt cho status, confidence và answer source', () => {
    expect(getImportStatusLabel('completed')).toBe('Hoàn thành')
    expect(getConfidenceBadge('high').label).toContain('Xanh')
    expect(getAnswerSourceLabel('answer_table')).toBe('Bảng đáp án cuối đề')
  })

  it('gọi đầy đủ các API chỉnh sửa câu hỏi, preview DOCX và xuất bản', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { html: '<p>Test</p>' } })
    const html = await getImportPreviewHtml('uuid-1')
    expect(html).toBe('<p>Test</p>')
    expect(apiClient.get).toHaveBeenCalledWith('/imports/uuid-1/preview-html/')

    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { id: 10 } })
    await createImportQuestion('uuid-1', { content: 'Câu mới' })
    expect(apiClient.post).toHaveBeenCalledWith('/imports/uuid-1/questions/', {
      content: 'Câu mới',
    })

    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: { id: 10, content: 'Đã sửa' } })
    await updateImportQuestion('uuid-1', 10, { content: 'Đã sửa', correct_answer: 'A' })
    expect(apiClient.patch).toHaveBeenCalledWith('/imports/uuid-1/questions/10/', {
      content: 'Đã sửa',
      correct_answer: 'A',
    })

    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { id: 10 } })
    await mergeNextImportQuestion('uuid-1', 10)
    expect(apiClient.post).toHaveBeenCalledWith('/imports/uuid-1/questions/10/merge-next/')

    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: [] })
    await reorderImportQuestions('uuid-1', [11, 10])
    expect(apiClient.post).toHaveBeenCalledWith('/imports/uuid-1/questions/reorder/', {
      question_ids: [11, 10],
    })

    vi.mocked(apiClient.delete).mockResolvedValueOnce({ data: null })
    await deleteImportQuestion('uuid-1', 10)
    expect(apiClient.delete).toHaveBeenCalledWith('/imports/uuid-1/questions/10/')

    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { id: 'exam-1' } })
    const exam = await publishImportSession('uuid-1', {
      title: 'Đề chính thức',
      subject: 'math',
      grade: 'grade_12',
      difficulty: 'medium',
      duration_minutes: 45,
      visibility: 'private',
      shuffle_questions: false,
      shuffle_options: false,
      show_answer_immediately: false,
    })
    expect(exam.id).toBe('exam-1')
    expect(apiClient.post).toHaveBeenCalledWith(
      '/imports/uuid-1/publish/',
      expect.objectContaining({ title: 'Đề chính thức' })
    )
  })
})
