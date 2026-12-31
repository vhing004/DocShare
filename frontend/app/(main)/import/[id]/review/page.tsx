'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  FileKey2,
  Loader2,
  Plus,
  Rocket,
  Sparkles,
} from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { ConfirmLeaveModal } from '@/components/common/ConfirmLeaveModal'
import { PDFViewer } from '@/components/documents/PDFViewer'
import { AnswerFileUploadModal } from '@/components/imports/AnswerFileUploadModal'
import { DocxPreview } from '@/components/imports/DocxPreview'
import { PublishExamModal } from '@/components/imports/PublishExamModal'
import {
  QuestionEditorCard,
  type QuestionSaveState,
} from '@/components/imports/QuestionEditorCard'
import { createQuestionSaveQueue } from '@/lib/question-save-queue'
import { useLeaveGuard } from '@/hooks/useLeaveGuard'
import {
  createImportQuestion,
  deleteImportQuestion,
  extractImportError,
  getImportPreviewHtml,
  getImportSession,
  listImportQuestions,
  mergeNextImportQuestion,
  reorderImportQuestions,
  updateImportQuestion,
  type ParsedQuestionWritePayload,
} from '@/lib/imports'
import type {
  ImportSessionDetail,
  ParsedQuestion,
  PublishedExam,
} from '@/types'

type ReviewFilter = 'all' | 'needs_fix' | 'low' | 'medium' | 'high' | 'skipped'

export default function ImportReviewPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const sessionId = params.id
  const { user, isLoading: authLoading } = useAuth()

  const [session, setSession] = useState<ImportSessionDetail | null>(null)
  const [questions, setQuestions] = useState<ParsedQuestion[]>([])
  const [filter, setFilter] = useState<ReviewFilter>('all')
  const [selectedQuestionId, setSelectedQuestionId] = useState<number | null>(null)
  const [saveStates, setSaveStates] = useState<Record<number, QuestionSaveState>>({})

  const [docxHtml, setDocxHtml] = useState('')
  const [docxLoading, setDocxLoading] = useState(false)
  const [docxError, setDocxError] = useState('')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [isPublishOpen, setIsPublishOpen] = useState(false)
  const [isAnswerModalOpen, setIsAnswerModalOpen] = useState(false)
  const [publishedExam, setPublishedExam] = useState<PublishedExam | null>(null)

  const busy = useRef(false)
  const [blocking, setBlocking] = useState(false)
  const saves = useMemo(() => createQuestionSaveQueue(
    (id, patch) => updateImportQuestion(sessionId, id, patch),
    (updated) => {
      setQuestions((prev) => prev.map((q) => q.id === updated.id ? updated : q))
      setSaveStates((prev) => ({ ...prev, [updated.id]: 'saved' }))
    },
    (id, err) => {
      setSaveStates((prev) => ({ ...prev, [id]: 'error' }))
      setActionError(extractImportError(err))
    }
  ), [sessionId])

  useEffect(() => () => saves.cancel(), [saves])

  const afterSaving = async (action: () => void | Promise<void>) => {
    if (busy.current) return
    busy.current = true
    setBlocking(true)
    setActionError('')
    try {
      if (await saves.flushAll()) await action()
    } finally {
      busy.current = false
      setBlocking(false)
    }
  }

  const loadAllQuestions = useCallback(async () => {
    const collected: ParsedQuestion[] = []
    let page = 1
    while (true) {
      const res = await listImportQuestions(sessionId, { page })
      collected.push(...res.results)
      if (!res.next) break
      page += 1
    }
    return collected
  }, [sessionId])

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      setLoading(false)
      setError('Vui lòng đăng nhập để xem lại và chỉnh sửa đề.')
      return
    }

    let active = true
    async function init() {
      try {
        const [detail, allQuestions] = await Promise.all([
          getImportSession(sessionId),
          loadAllQuestions(),
        ])
        if (!active) return
        setSession(detail)
        setQuestions(allQuestions)
        if (allQuestions.length > 0) {
          setSelectedQuestionId(allQuestions[0].id)
        }
        if (detail.file_classification === 'docx') {
          setDocxLoading(true)
          try {
            const html = await getImportPreviewHtml(sessionId)
            if (active) setDocxHtml(html)
          } catch (err) {
            if (active) setDocxError(extractImportError(err))
          } finally {
            if (active) setDocxLoading(false)
          }
        }
      } catch (err) {
        if (active) setError(extractImportError(err))
      } finally {
        if (active) setLoading(false)
      }
    }
    init()

    return () => {
      active = false
    }
  }, [authLoading, user, sessionId, loadAllQuestions])

  const handleQuestionChange = useCallback(
    (questionId: number, patch: ParsedQuestionWritePayload) => {
      setActionError('')
      // Cập nhật UI ngay lập tức (optimistic)
      setQuestions((prev) =>
        prev.map((q) => {
          if (q.id !== questionId) return q
          const nextOptions = patch.options
            ? patch.options.map((opt, idx) => ({
                id: q.options[idx]?.id ?? -(idx + 1),
                label: opt.label,
                content: opt.content,
                is_correct:
                  opt.label.toUpperCase() ===
                  (patch.correct_answer ?? q.correct_answer).toUpperCase(),
                order_index: idx + 1,
              }))
            : patch.correct_answer !== undefined
              ? q.options.map((opt) => ({
                  ...opt,
                  is_correct: opt.label.toUpperCase() === patch.correct_answer?.toUpperCase(),
                }))
              : q.options

          return {
            ...q,
            content: patch.content ?? q.content,
            explanation: patch.explanation ?? q.explanation,
            correct_answer: patch.correct_answer ?? q.correct_answer,
            is_skipped: patch.is_skipped ?? q.is_skipped,
            options: nextOptions,
          }
        })
      )

      setSaveStates((prev) => ({ ...prev, [questionId]: 'saving' }))
      saves.schedule(questionId, patch)
    },
    [saves]
  )

  const handleAddQuestion = async (afterQuestionId?: number) => {
    setActionError('')
    try {
      const created = await createImportQuestion(sessionId, {
        content: '',
        after_question_id: afterQuestionId ?? null,
      })
      const refreshed = await loadAllQuestions()
      setQuestions(refreshed)
      setSelectedQuestionId(created.id)
    } catch (err) {
      setActionError(extractImportError(err))
    }
  }

  const handleDeleteQuestion = async (questionId: number) => {
    setActionError('')
    try {
      await deleteImportQuestion(sessionId, questionId)
      const refreshed = await loadAllQuestions()
      setQuestions(refreshed)
      if (selectedQuestionId === questionId) {
        setSelectedQuestionId(refreshed[0]?.id ?? null)
      }
    } catch (err) {
      setActionError(extractImportError(err))
    }
  }

  const handleMergeNext = async (questionId: number) => {
    setActionError('')
    try {
      await mergeNextImportQuestion(sessionId, questionId)
      const refreshed = await loadAllQuestions()
      setQuestions(refreshed)
      setSelectedQuestionId(questionId)
    } catch (err) {
      setActionError(extractImportError(err))
    }
  }

  const handleMoveQuestion = async (questionId: number, direction: 'up' | 'down') => {
    const idx = questions.findIndex((q) => q.id === questionId)
    if (idx < 0) return
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1
    if (swapIdx < 0 || swapIdx >= questions.length) return

    const reordered = [...questions]
    const [moved] = reordered.splice(idx, 1)
    reordered.splice(swapIdx, 0, moved)

    try {
      const updated = await reorderImportQuestions(
        sessionId,
        reordered.map((q) => q.id)
      )
      setQuestions(updated)
    } catch (err) {
      setActionError(extractImportError(err))
    }
  }

  const counts = useMemo(() => {
    const active = questions.filter((q) => !q.is_skipped)
    return {
      total: questions.length,
      active: active.length,
      green: active.filter((q) => q.confidence_level === 'high').length,
      yellow: active.filter((q) => q.confidence_level === 'medium').length,
      red: active.filter((q) => q.confidence_level === 'low').length,
      skipped: questions.length - active.length,
    }
  }, [questions])

  const filteredQuestions = useMemo(() => {
    switch (filter) {
      case 'needs_fix':
        return questions.filter(
          (q) => !q.is_skipped && (q.confidence_level === 'low' || q.confidence_level === 'medium')
        )
      case 'low':
        return questions.filter((q) => !q.is_skipped && q.confidence_level === 'low')
      case 'medium':
        return questions.filter((q) => !q.is_skipped && q.confidence_level === 'medium')
      case 'high':
        return questions.filter((q) => !q.is_skipped && q.confidence_level === 'high')
      case 'skipped':
        return questions.filter((q) => q.is_skipped)
      default:
        return questions
    }
  }, [questions, filter])

  const selectedQuestion = useMemo(
    () => questions.find((q) => q.id === selectedQuestionId) ?? null,
    [questions, selectedQuestionId]
  )

  const isReviewActive = Boolean(
    session && !publishedExam && !session.published_exam && !loading && !error
  )
  const saveFailed = Object.values(saveStates).includes('error')
  const isAnySaving = Object.values(saveStates).some((state) => state === 'saving')

  const leaveGuard = useLeaveGuard({
    when: isReviewActive,
    onSaveBeforeLeave: () => busy.current ? Promise.resolve(false) : saves.flushAll(),
  })

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 text-center text-gray-500">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-blue-600" />
        <p className="mt-2 text-sm">Đang tải màn hình xem lại và chỉnh sửa đề...</p>
      </div>
    )
  }

  if (error || !session) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">
          <p className="font-medium">{error || 'Không tìm thấy phiên nhập đề.'}</p>
          <Link href="/import" className="mt-3 inline-flex items-center gap-1 text-sm underline">
            <ArrowLeft className="h-4 w-4" />
            Quay lại Nhập đề
          </Link>
        </div>
      </div>
    )
  }

  const alreadyPublishedId = publishedExam?.id || session.published_exam

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6">
      {/* Thanh công cụ trên cùng */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div>
          <button
            type="button"
            onClick={() => leaveGuard.requestLeave(() => router.push(`/import/${session.id}`))}
            className="mb-1 inline-flex items-center gap-1 text-xs text-gray-500 hover:text-blue-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại tiến độ phân tích
          </button>
          <h1 className="text-xl font-bold text-gray-900">{session.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-gray-100 px-2.5 py-0.5 font-medium text-gray-700">
              Tổng: {counts.total} câu ({counts.active} đưa vào đề)
            </span>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-medium text-emerald-800">
              Xanh: {counts.green}
            </span>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-medium text-amber-800">
              Vàng: {counts.yellow}
            </span>
            <span className="rounded-full bg-red-100 px-2.5 py-0.5 font-medium text-red-800">
              Đỏ: {counts.red}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-medium ${
                saveFailed ? 'bg-red-50 text-red-700' : isAnySaving
                  ? 'bg-blue-50 text-blue-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {saveFailed ? 'Chưa lưu được' : isAnySaving ? 'Đang lưu tự động...' : 'Đã lưu tự động'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={blocking}
            onClick={() => afterSaving(() => setIsAnswerModalOpen(true))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100"
          >
            <FileKey2 className="h-4 w-4" />
            <span>Tải file đáp án</span>
          </button>

          <button
            type="button"
            disabled={blocking}
            onClick={() => afterSaving(() => handleAddQuestion())}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <Plus className="h-4 w-4" />
            Thêm câu hỏi
          </button>

          {alreadyPublishedId ? (
            <Link
              href={`/exams/${alreadyPublishedId}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              Mở trang đề thi &amp; Làm bài
            </Link>
          ) : (
            <button
              type="button"
              disabled={blocking || saveFailed}
              onClick={() => afterSaving(() => setIsPublishOpen(true))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Rocket className="h-4 w-4" />
              Xuất bản đề
            </button>
          )}
        </div>
      </div>

      {publishedExam && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 shrink-0" />
            <span>
              Đã xuất bản thành công đề thi <strong>{publishedExam.title}</strong> (
              {publishedExam.question_count} câu hỏi).
            </span>
          </div>
          <Link
            href="/import"
            className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Về danh sách nhập đề
          </Link>
        </div>
      )}

      {saveFailed && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Còn thay đổi chưa lưu. Hãy thử lại trước khi xuất bản.
          <button type="button" disabled={blocking} className="ml-3 underline"
            onClick={() => afterSaving(() => undefined)}>Thử lưu lại</button>
        </div>
      )}
      {actionError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {actionError}
        </div>
      )}

      {/* Layout 2 cột đối chiếu */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Cột trái: File gốc */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-4">
            {session.file_classification === 'docx' ? (
              <DocxPreview
                html={docxHtml}
                loading={docxLoading}
                error={docxError}
                filename={session.source_filename}
                sourceUrl={session.source_file_url}
              />
            ) : session.source_file_url ? (
              <PDFViewer
                url={session.source_file_url}
                title={session.source_filename}
                targetPage={selectedQuestion?.source_page}
              />
            ) : (
              <div className="rounded-2xl border border-gray-200 bg-white p-6 text-sm text-gray-500">
                Không có liên kết xem trước cho tệp gốc.
              </div>
            )}
          </div>
        </div>

        {/* Cột phải: Bộ lọc + Editor câu hỏi */}
        <div className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: 'all', label: `Tất cả (${counts.total})` },
                { key: 'needs_fix', label: `Cần sửa (${counts.red + counts.yellow})` },
                { key: 'low', label: `Đỏ (${counts.red})` },
                { key: 'medium', label: `Vàng (${counts.yellow})` },
                { key: 'high', label: `Xanh (${counts.green})` },
                { key: 'skipped', label: `Đã bỏ qua (${counts.skipped})` },
              ] as { key: ReviewFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  filter === tab.key
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredQuestions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
              Không có câu hỏi nào thuộc bộ lọc này.
            </div>
          ) : (
            <fieldset disabled={blocking || isPublishOpen || isAnswerModalOpen} className="min-w-0 space-y-4">
              {filteredQuestions.map((q) => {
                const realIdx = questions.findIndex((item) => item.id === q.id)
                return (
                  <QuestionEditorCard
                    key={q.id}
                    question={q}
                    displayIndex={realIdx + 1}
                    isSelected={selectedQuestionId === q.id}
                    canMoveUp={realIdx > 0}
                    canMoveDown={realIdx < questions.length - 1}
                    canMergeNext={realIdx < questions.length - 1}
                    saveState={saveStates[q.id]}
                    onSelect={() => setSelectedQuestionId(q.id)}
                    onChange={handleQuestionChange}
                    onToggleSkip={(id, skipped) => handleQuestionChange(id, { is_skipped: skipped })}
                    onMergeNext={(id) => afterSaving(() => handleMergeNext(id))}
                    onMove={(id, dir) => afterSaving(() => handleMoveQuestion(id, dir))}
                    onAddAfter={(id) => afterSaving(() => handleAddQuestion(id))}
                    onDelete={(id) => afterSaving(() => handleDeleteQuestion(id))}
                  />
                )
              })}
            </fieldset>
          )}
        </div>
      </div>

      <PublishExamModal
        isOpen={isPublishOpen}
        onClose={() => setIsPublishOpen(false)}
        session={session}
        questions={questions}
        onPublished={(exam) => {
          setPublishedExam(exam)
          setIsPublishOpen(false)
          setSession((prev) => (prev ? { ...prev, published_exam: exam.id } : prev))
        }}
      />

      <AnswerFileUploadModal
        isOpen={isAnswerModalOpen}
        sessionId={sessionId}
        onClose={() => setIsAnswerModalOpen(false)}
        onApplied={async () => {
          const [detail, allQuestions] = await Promise.all([
            getImportSession(sessionId),
            loadAllQuestions(),
          ])
          setSession(detail)
          setQuestions(allQuestions)
        }}
      />

      <ConfirmLeaveModal
        isOpen={leaveGuard.isModalOpen}
        title="Rời khỏi màn hình xem lại đề?"
        description="Bạn đang xem lại và chỉnh sửa đề thi chưa xuất bản. Chọn 'Lưu & Thoát' để đồng bộ mọi thay đổi mới nhất trước khi rời đi."
        showSaveAndLeave
        saveAndLeaveLabel="Lưu & Thoát"
        leaveLabel="Thoát không lưu"
        isSaving={leaveGuard.isSaving}
        onStay={leaveGuard.handleStay}
        onLeave={leaveGuard.handleLeave}
        onSaveAndLeave={leaveGuard.handleSaveAndLeave}
      />
    </div>
  )
}
