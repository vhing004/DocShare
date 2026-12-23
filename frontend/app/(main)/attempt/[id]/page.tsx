'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  LayoutGrid,
  List,
  Loader2,
  Send,
} from 'lucide-react'
import { AttemptQuestionCard } from '@/components/attempts/AttemptQuestionCard'
import { AttemptTimer } from '@/components/attempts/AttemptTimer'
import { QuestionPalette } from '@/components/attempts/QuestionPalette'
import { useAuth } from '@/components/auth/AuthProvider'
import { ConfirmLeaveModal } from '@/components/common/ConfirmLeaveModal'
import { useLeaveGuard } from '@/hooks/useLeaveGuard'
import {
  clearLocalAttemptDraft,
  loadLocalAttemptDraft,
  markLocalDraftSynced,
  saveLocalAttemptDraft,
} from '@/lib/attempt-storage'
import {
  checkSingleQuestion,
  getAttemptDetail,
  submitAttempt,
  syncAttemptAnswers,
} from '@/lib/attempts'
import type { AttemptAnswerSyncItem, AttemptDetail } from '@/types'

type SyncState = 'saved' | 'saving' | 'offline'

export default function TakeAttemptPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const attemptId = params?.id || ''
  const { user, isLoading: authLoading } = useAuth()

  const [attempt, setAttempt] = useState<AttemptDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single')
  const [syncState, setSyncState] = useState<SyncState>('saved')
  const [checkingQid, setCheckingQid] = useState<number | null>(null)
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const answersMapRef = useRef<Record<number, AttemptAnswerSyncItem>>({})
  const dirtyIdsRef = useRef<Set<number>>(new Set())
  const debounceTimerRef = useRef<number | null>(null)
  const questionRefs = useRef<Record<number, HTMLDivElement | null>>({})

  const flushSync = useCallback(
    async (idsToSync?: number[]) => {
      if (!attemptId) return
      const targetIds = idsToSync ?? Array.from(dirtyIdsRef.current)
      if (targetIds.length === 0) return

      const payload = targetIds
        .map((qid) => answersMapRef.current[qid])
        .filter((item): item is AttemptAnswerSyncItem => Boolean(item))

      if (payload.length === 0) return

      setSyncState('saving')
      try {
        await syncAttemptAnswers(attemptId, payload)
        targetIds.forEach((qid) => dirtyIdsRef.current.delete(qid))
        markLocalDraftSynced(attemptId)
        setSyncState(dirtyIdsRef.current.size === 0 ? 'saved' : 'saving')
      } catch {
        setSyncState('offline')
      }
    },
    [attemptId]
  )

  useEffect(() => {
    if (!attemptId || authLoading) return
    if (!user) {
      setLoading(false)
      setError('Vui lòng đăng nhập để tiếp tục làm bài.')
      return
    }
    let active = true
    setLoading(true)

    getAttemptDetail(attemptId)
      .then((data) => {
        if (!active) return
        if (data.status !== 'in_progress') {
          clearLocalAttemptDraft(attemptId)
          router.replace(`/attempt/${attemptId}/result`)
          return
        }

        const localDraft = loadLocalAttemptDraft(attemptId)
        const initialMap: Record<number, AttemptAnswerSyncItem> = {}
        const mergedQuestions = data.questions.map((q) => {
          const localAns = localDraft?.pendingSync ? localDraft.answers[q.id] : undefined
          const selected_answer = localAns ? localAns.selected_answer : q.selected_answer
          const is_flagged = localAns ? localAns.is_flagged : q.is_flagged
          initialMap[q.id] = {
            question_id: q.id,
            selected_answer,
            is_flagged,
          }
          return {
            ...q,
            selected_answer,
            is_flagged,
          }
        })

        answersMapRef.current = initialMap
        setAttempt({ ...data, questions: mergedQuestions })

        if (localDraft?.pendingSync) {
          const allIds = Object.keys(localDraft.answers).map(Number)
          allIds.forEach((id) => dirtyIdsRef.current.add(id))
          void flushSync(allIds)
        }
      })
      .catch(() => {
        if (active) setError('Không thể tải bài làm. Vui lòng kiểm tra lại.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current)
    }
  }, [attemptId, authLoading, user, router, flushSync])

  const leaveGuard = useLeaveGuard({
    when: Boolean(attempt && attempt.status === 'in_progress' && !submitting),
    onSaveBeforeLeave: () => flushSync(),
  })

  useEffect(() => {
    const handleOnline = () => {
      const localDraft = loadLocalAttemptDraft(attemptId)
      if (localDraft?.pendingSync) {
        const ids = Object.keys(localDraft.answers).map(Number)
        ids.forEach((id) => dirtyIdsRef.current.add(id))
        void flushSync(ids)
      } else if (dirtyIdsRef.current.size > 0) {
        void flushSync()
      }
    }

    window.addEventListener('online', handleOnline)
    return () => window.removeEventListener('online', handleOnline)
  }, [attemptId, flushSync])

  const scheduleSync = (questionId: number) => {
    saveLocalAttemptDraft(attemptId, answersMapRef.current, true)
    dirtyIdsRef.current.add(questionId)
    setSyncState('saving')

    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current)
    }
    debounceTimerRef.current = window.setTimeout(() => {
      void flushSync()
    }, 1200)
  }

  const handleSelectAnswer = (questionId: number, answer: string) => {
    setAttempt((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        questions: prev.questions.map((q) =>
          q.id === questionId
            ? {
                ...q,
                selected_answer: answer,
                is_correct: prev.mode === 'practice' ? null : q.is_correct,
              }
            : q
        ),
      }
    })

    const current = answersMapRef.current[questionId] || {
      question_id: questionId,
      selected_answer: '',
      is_flagged: false,
    }
    answersMapRef.current[questionId] = { ...current, selected_answer: answer }
    scheduleSync(questionId)
  }

  const handleToggleFlag = (questionId: number) => {
    let nextFlag = false
    setAttempt((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        questions: prev.questions.map((q) => {
          if (q.id !== questionId) return q
          nextFlag = !q.is_flagged
          return { ...q, is_flagged: nextFlag }
        }),
      }
    })

    const current = answersMapRef.current[questionId] || {
      question_id: questionId,
      selected_answer: '',
      is_flagged: false,
    }
    answersMapRef.current[questionId] = { ...current, is_flagged: nextFlag }
    scheduleSync(questionId)
  }

  const handleCheckQuestion = async (questionId: number) => {
    const selected = answersMapRef.current[questionId]?.selected_answer || ''
    if (!selected) return
    setCheckingQid(questionId)
    try {
      const res = await checkSingleQuestion(attemptId, {
        question_id: questionId,
        selected_answer: selected,
      })
      setAttempt((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          questions: prev.questions.map((q) =>
            q.id === questionId
              ? {
                  ...q,
                  is_correct: res.is_correct,
                  correct_answer: res.correct_answer,
                  explanation: res.explanation,
                }
              : q
          ),
        }
      })
    } finally {
      setCheckingQid(null)
    }
  }

  const handleFinalSubmit = useCallback(async () => {
    if (submitting) return
    setSubmitting(true)
    try {
      if (dirtyIdsRef.current.size > 0) {
        await flushSync()
      }
      await submitAttempt(attemptId)
      clearLocalAttemptDraft(attemptId)
      router.replace(`/attempt/${attemptId}/result`)
    } catch {
      setError('Nộp bài thất bại. Tiến độ vẫn được lưu cục bộ, vui lòng thử lại.')
      setSubmitting(false)
      setIsSubmitModalOpen(false)
    }
  }, [attemptId, flushSync, router, submitting])

  const handleSelectFromPalette = (index: number) => {
    setActiveIndex(index)
    if (viewMode === 'all') {
      const q = attempt?.questions[index]
      if (q && questionRefs.current[q.id]) {
        questionRefs.current[q.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    )
  }

  if (!attempt) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center text-red-600">
        {error || 'Không tìm thấy lượt làm bài.'}
      </div>
    )
  }

  const totalQuestions = attempt.questions.length
  const answeredCount = attempt.questions.filter((q) => q.selected_answer.trim().length > 0).length
  const flaggedCount = attempt.questions.filter((q) => q.is_flagged).length
  const activeQuestion = attempt.questions[activeIndex]

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {/* Thanh trạng thái trên cùng */}
      <div className="sticky top-2 z-20 mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white/95 p-4 shadow-sm backdrop-blur">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
              {attempt.mode === 'exam' ? 'Thi thử' : 'Luyện tập'}
            </span>
            <span className="text-xs text-gray-500">
              {answeredCount}/{totalQuestions} câu đã làm
            </span>
          </div>
          <h1 className="mt-1 text-base font-bold text-gray-900 sm:text-lg">
            {attempt.exam.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {syncState === 'saved' && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Đã lưu
            </span>
          )}
          {syncState === 'saving' && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-600">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Đang lưu...
            </span>
          )}
          {syncState === 'offline' && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
              <CloudOff className="h-3.5 w-3.5" />
              Ngoại tuyến - Đã lưu cục bộ
            </span>
          )}

          {attempt.mode === 'exam' && attempt.expires_at && (
            <AttemptTimer expiresAt={attempt.expires_at} onExpire={handleFinalSubmit} />
          )}

          <div className="flex rounded-lg border border-gray-200 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('single')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                viewMode === 'single' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Từng câu
            </button>
            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                viewMode === 'all' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Tất cả
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsSubmitModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Send className="h-4 w-4" />
            Nộp bài
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <div className="space-y-4">
          {viewMode === 'single' && activeQuestion ? (
            <>
              <AttemptQuestionCard
                question={activeQuestion}
                attemptId={attempt.id}
                mode={attempt.mode}
                checking={checkingQid === activeQuestion.id}
                onSelectAnswer={handleSelectAnswer}
                onToggleFlag={handleToggleFlag}
                onCheckQuestion={handleCheckQuestion}
              />

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={activeIndex === 0}
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Câu trước
                </button>
                <span className="text-xs font-medium text-gray-500">
                  Câu {activeIndex + 1} / {totalQuestions}
                </span>
                <button
                  type="button"
                  disabled={activeIndex >= totalQuestions - 1}
                  onClick={() => setActiveIndex((i) => Math.min(totalQuestions - 1, i + 1))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                >
                  Câu tiếp
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            attempt.questions.map((q) => (
              <div
                key={q.id}
                ref={(el) => {
                  questionRefs.current[q.id] = el
                }}
              >
                <AttemptQuestionCard
                  question={q}
                  attemptId={attempt.id}
                  mode={attempt.mode}
                  checking={checkingQid === q.id}
                  onSelectAnswer={handleSelectAnswer}
                  onToggleFlag={handleToggleFlag}
                  onCheckQuestion={handleCheckQuestion}
                />
              </div>
            ))
          )}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <QuestionPalette
            questions={attempt.questions}
            activeIndex={activeIndex}
            mode={attempt.mode}
            onSelectQuestion={handleSelectFromPalette}
          />
        </aside>
      </div>

      {/* Modal xác nhận nộp bài */}
      {isSubmitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-3 flex items-center gap-2.5 text-lg font-bold text-gray-900">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              <span>Xác nhận nộp bài?</span>
            </div>

            <div className="space-y-2 rounded-xl bg-gray-50 p-4 text-sm text-gray-700">
              <div className="flex justify-between">
                <span>Tổng số câu:</span>
                <span className="font-semibold">{totalQuestions}</span>
              </div>
              <div className="flex justify-between">
                <span>Đã trả lời:</span>
                <span className="font-semibold text-blue-700">{answeredCount}</span>
              </div>
              <div className="flex justify-between">
                <span>Chưa trả lời:</span>
                <span className="font-semibold text-red-600">{totalQuestions - answeredCount}</span>
              </div>
              {flaggedCount > 0 && (
                <div className="flex justify-between">
                  <span>Đang đánh dấu xem lại:</span>
                  <span className="font-semibold text-amber-600">{flaggedCount}</span>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setIsSubmitModalOpen(false)}
                className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Làm tiếp
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinalSubmit}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Nộp bài ngay
              </button>
            </div>
          </div>
        </div>
      )}
      <ConfirmLeaveModal
        isOpen={leaveGuard.isModalOpen}
        title="Bạn đang trong phiên làm bài"
        description="Nếu rời khỏi trang lúc này, các câu đã chọn sẽ được lưu nháp, nhưng đồng hồ (nếu là chế độ thi thử) vẫn tiếp tục chạy. Bạn có chắc muốn thoát?"
        showSaveAndLeave
        saveAndLeaveLabel="Lưu nháp & Thoát"
        leaveLabel="Vẫn thoát"
        isSaving={leaveGuard.isSaving}
        onStay={leaveGuard.handleStay}
        onLeave={leaveGuard.handleLeave}
        onSaveAndLeave={leaveGuard.handleSaveAndLeave}
      />
    </div>
  )
}
