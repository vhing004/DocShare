import apiClient from '@/lib/api'
import type { PaginatedResponse } from '@/types'

export type NotificationType =
  | 'report_new'
  | 'exam_review_pending'
  | 'exam_review_result'
  | 'answer_feedback'
  | 'regrade_result'
  | 'question_comment'
  | 'comment_reply'
  | 'comment_like'
  | 'moderation_action'

export interface NotificationItem {
  id: number
  notification_type: NotificationType
  title: string
  message: string
  target_url: string
  is_read: boolean
  metadata: Record<string, unknown>
  created_at: string
}

export async function listNotifications(
  page = 1,
  unreadOnly = false
): Promise<PaginatedResponse<NotificationItem>> {
  const res = await apiClient.get<PaginatedResponse<NotificationItem>>('/notifications/', {
    params: { page, ...(unreadOnly ? { unread_only: 'true' } : {}) },
  })
  return res.data
}

export async function getUnreadNotificationCount(): Promise<number> {
  const res = await apiClient.get<{ unread_count: number }>('/notifications/unread-count/')
  return res.data.unread_count
}

export async function markNotificationRead(id: number): Promise<NotificationItem> {
  const res = await apiClient.post<NotificationItem>(`/notifications/${id}/read/`)
  return res.data
}

export async function markAllNotificationsRead(): Promise<number> {
  const res = await apiClient.post<{ marked_count: number }>('/notifications/read-all/')
  return res.data.marked_count
}
