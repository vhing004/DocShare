import { describe, expect, it, vi } from 'vitest'
import apiClient from '@/lib/api'
import {
  createReport,
  getModerationStats,
  listAdminUsers,
  listModerationReports,
  processModerationReport,
  updateAdminUserRole,
  updateAdminUserStatus,
} from '@/lib/moderation'

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}))

describe('lib/moderation', () => {
  it('createReport gửi đúng payload tới /reports/', async () => {
    const mockedPost = vi.mocked(apiClient.post)
    mockedPost.mockResolvedValueOnce({
      data: { report: { id: 1 }, auto_hidden: false },
    })

    const res = await createReport({
      target_type: 'exam',
      target_id: 'uuid-123',
      reason: 'misleading',
      description: 'Sai đáp án câu 3',
    })

    expect(mockedPost).toHaveBeenCalledWith('/reports/', {
      target_type: 'exam',
      target_id: 'uuid-123',
      reason: 'misleading',
      description: 'Sai đáp án câu 3',
    })
    expect(res.auto_hidden).toBe(false)
  })

  it('listModerationReports và processModerationReport gọi đúng endpoint', async () => {
    const mockedGet = vi.mocked(apiClient.get)
    const mockedPost = vi.mocked(apiClient.post)

    mockedGet.mockResolvedValueOnce({
      data: { count: 0, next: null, previous: null, results: [] },
    })
    mockedPost.mockResolvedValueOnce({
      data: { report: { id: 10 }, closed_count: 1, hidden: true, restored: false, warning_issued: false },
    })

    await listModerationReports({ status: 'pending', target_type: 'document' })
    expect(mockedGet).toHaveBeenCalledWith('/moderation/reports/', {
      params: { status: 'pending', target_type: 'document' },
    })

    await processModerationReport(10, {
      decision: 'resolve',
      resolution_note: 'Vi phạm bản quyền',
    })
    expect(mockedPost).toHaveBeenCalledWith('/moderation/reports/10/process/', {
      decision: 'resolve',
      resolution_note: 'Vi phạm bản quyền',
    })
  })

  it('getModerationStats gọi /moderation/stats/', async () => {
    const mockedGet = vi.mocked(apiClient.get)
    mockedGet.mockResolvedValueOnce({
      data: {
        pending_reports: 2,
        resolved_reports_7d: 5,
        auto_hidden_reports: 1,
        active_warnings: 0,
        total_users: 10,
        public_documents: 4,
        public_exams: 6,
        total_attempts: 20,
      },
    })

    const stats = await getModerationStats()
    expect(mockedGet).toHaveBeenCalledWith('/moderation/stats/')
    expect(stats.pending_reports).toBe(2)
  })

  it('listAdminUsers, updateAdminUserRole, updateAdminUserStatus gọi đúng endpoint', async () => {
    const mockedGet = vi.mocked(apiClient.get)
    const mockedPatch = vi.mocked(apiClient.patch)
    mockedGet.mockResolvedValueOnce({ data: { count: 0, next: null, previous: null, results: [] } })
    mockedPatch.mockResolvedValue({ data: { id: 5, role: 'moderator', is_active: false } })

    await listAdminUsers({ q: 'vinh', role: 'member' })
    expect(mockedGet).toHaveBeenCalledWith('/moderation/users/', {
      params: { q: 'vinh', role: 'member' },
    })

    await updateAdminUserRole(5, 'moderator')
    expect(mockedPatch).toHaveBeenCalledWith('/moderation/users/5/role/', { role: 'moderator' })

    await updateAdminUserStatus(5, { is_active: false, reason: 'Vi phạm' })
    expect(mockedPatch).toHaveBeenCalledWith('/moderation/users/5/status/', {
      is_active: false,
      reason: 'Vi phạm',
    })
  })
})
