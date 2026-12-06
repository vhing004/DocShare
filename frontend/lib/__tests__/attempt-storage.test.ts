import { describe, expect, it, beforeEach } from 'vitest'
import {
  clearLocalAttemptDraft,
  loadLocalAttemptDraft,
  markLocalDraftSynced,
  saveLocalAttemptDraft,
} from '@/lib/attempt-storage'

describe('attempt-storage', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('lưu, đọc và đánh dấu đã đồng bộ tiến độ làm bài', () => {
    const attemptId = 'att-123'
    saveLocalAttemptDraft(
      attemptId,
      {
        1: { question_id: 1, selected_answer: 'A', is_flagged: false },
        2: { question_id: 2, selected_answer: '', is_flagged: true },
      },
      true
    )

    const loaded = loadLocalAttemptDraft(attemptId)
    expect(loaded).not.toBeNull()
    expect(loaded?.pendingSync).toBe(true)
    expect(loaded?.answers[1]?.selected_answer).toBe('A')
    expect(loaded?.answers[2]?.is_flagged).toBe(true)

    markLocalDraftSynced(attemptId)
    const afterSync = loadLocalAttemptDraft(attemptId)
    expect(afterSync?.pendingSync).toBe(false)

    clearLocalAttemptDraft(attemptId)
    expect(loadLocalAttemptDraft(attemptId)).toBeNull()
  })
})
