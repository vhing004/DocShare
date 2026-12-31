import apiClient from './api'
import type {
  AdminLogItem,
  AdminUserItem,
  ModerationReport,
  ModerationStats,
  PaginatedResponse,
  PublishedExam,
  ReportReason,
  ReportStatus,
  ReportTargetType,
  UserRole,
  WarningSeverity,
} from '@/types'

export const REPORT_REASON_OPTIONS: Array<{ value: ReportReason; label: string }> = [
  { value: 'misleading', label: 'Thông tin / Đáp án sai lệch' },
  { value: 'copyright', label: 'Vi phạm bản quyền' },
  { value: 'spam', label: 'Spam / Quảng cáo' },
  { value: 'inappropriate', label: 'Nội dung không phù hợp' },
  { value: 'harassment', label: 'Quấy rối / Công kích' },
  { value: 'other', label: 'Lý do khác' },
]

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  pending: 'Chờ xử lý',
  reviewing: 'Đang xem xét',
  resolved: 'Vi phạm (đã ẩn)',
  dismissed: 'Đã bác bỏ',
}

export const REPORT_TARGET_LABELS: Record<ReportTargetType, string> = {
  document: 'Tài liệu',
  exam: 'Đề thi',
  question: 'Câu hỏi',
  user: 'Người dùng',
}

export const WARNING_SEVERITY_OPTIONS: Array<{ value: WarningSeverity; label: string }> = [
  { value: 'warning', label: 'Cảnh cáo nhắc nhở' },
  { value: 'restrict_publish', label: 'Hạn chế đăng công khai' },
  { value: 'temp_ban', label: 'Khóa tạm thời' },
  { value: 'permanent_ban', label: 'Khóa vĩnh viễn' },
]

export async function createReport(payload: {
  target_type: ReportTargetType
  target_id: string
  reason: ReportReason
  description?: string
}): Promise<{ report: ModerationReport; auto_hidden: boolean }> {
  const res = await apiClient.post<{ report: ModerationReport; auto_hidden: boolean }>(
    '/reports/',
    payload
  )
  return res.data
}

export async function listMyReports(page = 1): Promise<PaginatedResponse<ModerationReport>> {
  const res = await apiClient.get<PaginatedResponse<ModerationReport>>('/reports/mine/', {
    params: { page },
  })
  return res.data
}

export async function listModerationExams(
  reviewStatus: 'pending_review' | 'approved' | 'rejected' | 'all' = 'pending_review',
  page = 1
): Promise<PaginatedResponse<PublishedExam>> {
  const res = await apiClient.get<PaginatedResponse<PublishedExam>>('/moderation/exams/', {
    params: { review_status: reviewStatus, page },
  })
  return res.data
}

export async function reviewModerationExam(
  examId: string,
  decision: 'approve' | 'reject',
  reviewNote = ''
): Promise<PublishedExam> {
  const res = await apiClient.post<PublishedExam>(`/moderation/exams/${examId}/review/`, {
    decision,
    review_note: reviewNote,
  })
  return res.data
}

export async function listModerationReports(params?: {
  status?: ReportStatus | 'active' | ''
  target_type?: ReportTargetType | ''
  reason?: ReportReason | ''
  page?: number
}): Promise<PaginatedResponse<ModerationReport>> {
  const res = await apiClient.get<PaginatedResponse<ModerationReport>>('/moderation/reports/', {
    params,
  })
  return res.data
}

export async function processModerationReport(
  reportId: number,
  payload: {
    decision: 'resolve' | 'dismiss' | 'feedback_author'
    resolution_note?: string
    delete_content?: boolean
    warning_severity?: WarningSeverity | null
    warning_days?: number | null
  }
): Promise<{
  report: ModerationReport
  closed_count: number
  hidden: boolean
  restored: boolean
  warning_issued: boolean
}> {
  const res = await apiClient.post(`/moderation/reports/${reportId}/process/`, payload)
  return res.data
}

export async function getModerationStats(): Promise<ModerationStats> {
  const res = await apiClient.get<ModerationStats>('/moderation/stats/')
  return res.data
}

export async function listAdminLogs(params?: {
  action?: string
  page?: number
}): Promise<PaginatedResponse<AdminLogItem>> {
  const res = await apiClient.get<PaginatedResponse<AdminLogItem>>('/moderation/logs/', {
    params,
  })
  return res.data
}

export const USER_ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: 'guest', label: 'Khách' },
  { value: 'member', label: 'Thành viên' },
  { value: 'contributor', label: 'Người đóng góp' },
  { value: 'moderator', label: 'Kiểm duyệt viên' },
  { value: 'admin', label: 'Quản trị viên (Admin)' },
]

export async function listAdminUsers(params?: {
  q?: string
  role?: UserRole | ''
  is_active?: 'true' | 'false' | ''
  page?: number
}): Promise<PaginatedResponse<AdminUserItem>> {
  const res = await apiClient.get<PaginatedResponse<AdminUserItem>>('/moderation/users/', {
    params,
  })
  return res.data
}

export async function updateAdminUserRole(
  userId: number,
  role: UserRole
): Promise<AdminUserItem> {
  const res = await apiClient.patch<AdminUserItem>(`/moderation/users/${userId}/role/`, { role })
  return res.data
}

export async function updateAdminUserStatus(
  userId: number,
  payload: { is_active: boolean; reason?: string }
): Promise<AdminUserItem> {
  const res = await apiClient.patch<AdminUserItem>(`/moderation/users/${userId}/status/`, payload)
  return res.data
}
