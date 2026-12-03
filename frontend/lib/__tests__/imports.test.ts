import { describe, expect, it, vi } from 'vitest'
import apiClient from '@/lib/api'
import {
  createImportSession,
  deleteImportSession,
  getAnswerSourceLabel,
  getConfidenceBadge,
  getImportSession,
  getImportStatusLabel,
  listImportQuestions,
  listImportSessions,
} from '@/lib/imports'

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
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
})
