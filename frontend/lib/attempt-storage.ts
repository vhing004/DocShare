import type { AttemptAnswerSyncItem } from '@/types'

const STORAGE_PREFIX = 'docshare_attempt_'

export interface LocalAttemptDraft {
  attemptId: string
  answers: Record<number, AttemptAnswerSyncItem>
  pendingSync: boolean
  updatedAt: number
}

function getStorageKey(attemptId: string): string {
  return `${STORAGE_PREFIX}${attemptId}`
}

export function loadLocalAttemptDraft(attemptId: string): LocalAttemptDraft | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(getStorageKey(attemptId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as LocalAttemptDraft
    if (!parsed || typeof parsed !== 'object' || !parsed.answers) return null
    return parsed
  } catch {
    return null
  }
}

export function saveLocalAttemptDraft(
  attemptId: string,
  answers: Record<number, AttemptAnswerSyncItem>,
  pendingSync: boolean
): void {
  if (typeof window === 'undefined') return
  try {
    const payload: LocalAttemptDraft = {
      attemptId,
      answers,
      pendingSync,
      updatedAt: Date.now(),
    }
    window.localStorage.setItem(getStorageKey(attemptId), JSON.stringify(payload))
  } catch {
    // Bỏ qua khi quota localStorage đầy hoặc bị chặn ở chế độ ẩn danh
  }
}

export function markLocalDraftSynced(attemptId: string): void {
  const existing = loadLocalAttemptDraft(attemptId)
  if (!existing) return
  saveLocalAttemptDraft(attemptId, existing.answers, false)
}

export function clearLocalAttemptDraft(attemptId: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(getStorageKey(attemptId))
  } catch {
    // Bỏ qua lỗi storage
  }
}
