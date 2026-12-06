import apiClient from '@/lib/api'
import type {
  AttemptAnswerSyncItem,
  AttemptDetail,
  AttemptMode,
  AttemptResult,
  AttemptStatus,
  AttemptSummary,
  CheckQuestionResult,
  PaginatedResponse,
} from '@/types'

export interface StartAttemptPayload {
  exam_id: string
  mode: AttemptMode
  resume?: boolean
}

export async function startAttempt(payload: StartAttemptPayload): Promise<AttemptDetail> {
  const res = await apiClient.post<AttemptDetail>('/attempts/', payload)
  return res.data
}

export async function listMyAttempts(params?: {
  page?: number
  exam?: string
  mode?: AttemptMode
  status?: AttemptStatus
}): Promise<PaginatedResponse<AttemptSummary>> {
  const res = await apiClient.get<PaginatedResponse<AttemptSummary>>('/attempts/mine/', {
    params,
  })
  return res.data
}

export async function getAttemptDetail(attemptId: string): Promise<AttemptDetail> {
  const res = await apiClient.get<AttemptDetail>(`/attempts/${attemptId}/`)
  return res.data
}

export async function syncAttemptAnswers(
  attemptId: string,
  answers: AttemptAnswerSyncItem[]
): Promise<{ id: string; status: AttemptStatus; last_synced_at: string; synced_count: number }> {
  const res = await apiClient.patch<{
    id: string
    status: AttemptStatus
    last_synced_at: string
    synced_count: number
  }>(`/attempts/${attemptId}/answers/`, { answers })
  return res.data
}

export async function checkSingleQuestion(
  attemptId: string,
  payload: { question_id: number; selected_answer: string }
): Promise<CheckQuestionResult> {
  const res = await apiClient.post<CheckQuestionResult>(
    `/attempts/${attemptId}/check-question/`,
    payload
  )
  return res.data
}

export async function submitAttempt(attemptId: string): Promise<AttemptSummary> {
  const res = await apiClient.post<AttemptSummary>(`/attempts/${attemptId}/submit/`)
  return res.data
}

export async function getAttemptResult(attemptId: string): Promise<AttemptResult> {
  const res = await apiClient.get<AttemptResult>(`/attempts/${attemptId}/result/`)
  return res.data
}

export function formatDurationSeconds(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const hrs = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}
