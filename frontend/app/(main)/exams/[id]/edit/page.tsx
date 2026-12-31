'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  FileKey2,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { ConfirmLeaveModal } from '@/components/common/ConfirmLeaveModal'
import { QuestionComments } from '@/components/exams/QuestionComments'
import { useLeaveGuard } from '@/hooks/useLeaveGuard'
import { GRADE_OPTIONS, SUBJECT_OPTIONS } from '@/lib/documents'
import {
  getExamEditor,
  parseExamEditorAnswerFile,
  saveExamEditor,
  type ExamEditorAnswerFileResult,
  type ExamEditorQuestion,
} from '@/lib/exams'
import type {
  DocumentGrade,
  DocumentSubject,
  ExamDifficulty,
  PublishedExam,
} from '@/types'

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F']

export default function EditExamPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const examId = params?.id || ''
  const { user, isLoading: authLoading } = useAuth()

  const [exam, setExam] = useState<PublishedExam | null>(null)
  const [version, setVersion] = useState<number>(1)
  const [questions, setQuestions] = useState<ExamEditorQuestion[]>([])

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [subject, setSubject] = useState<DocumentSubject>('other')
  const [grade, setGrade] = useState<DocumentGrade>('other')
  const [year, setYear] = useState('')
  const [difficulty, setDifficulty] = useState<ExamDifficulty>('medium')
  const [durationMinutes, setDurationMinutes] = useState(45)
  const [shuffleQuestions, setShuffleQuestions] = useState(false)
  const [shuffleOptions, setShuffleOptions] = useState(false)
  const [showAnswerImmediately, setShowAnswerImmediately] = useState(false)
  const [changeNote, setChangeNote] = useState('')
  const [regradePreviousAttempts, setRegradePreviousAttempts] = useState(false)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [isDirty, setIsDirty] = useState(false)

  // Modal tải file đáp án / đáp án mới
  const [isAnswerModalOpen, setIsAnswerModalOpen] = useState(false)
  const [answerFile, setAnswerFile] = useState<File | null>(null)
  const [answerPreview, setAnswerPreview] = useState<ExamEditorAnswerFileResult | null>(null)
  const [answerMode, setAnswerMode] = useState<'fill_missing' | 'overwrite'>('overwrite')
  const [answerLoading, setAnswerLoading] = useState(false)
  const [answerError, setAnswerError] = useState('')

  const questionRefs = useRef<Record<number, HTMLDivElement | null>>({})

  useEffect(() => {
    if (!examId || authLoading) return
    if (!user) {
      setLoading(false)
      setError('Vui lòng đăng nhập để chỉnh sửa đề thi.')
      return
    }

    let active = true
    setLoading(true)
    setError('')

    getExamEditor(examId)
      .then((data) => {
        if (!active) return
        setExam(data.exam)
        setVersion(data.version)
        setQuestions(data.questions)
        setTitle(data.exam.title)
        setDescription(data.exam.description || '')
        setSubject(data.exam.subject)
        setGrade(data.exam.grade)
        setYear(data.exam.year ? String(data.exam.year) : '')
        setDifficulty(data.exam.difficulty)
        setDurationMinutes(data.exam.duration_minutes)
        setShuffleQuestions(data.exam.shuffle_questions)
        setShuffleOptions(data.exam.shuffle_options)
        setShowAnswerImmediately(data.exam.show_answer_immediately)
        setIsDirty(false)
      })
      .catch(() => {
        if (active) {
          setError('Không thể tải dữ liệu chỉnh sửa đề thi hoặc bạn không phải tác giả.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [examId, authLoading, user])

  const invalidIndices = useMemo(() => {
    const indices: number[] = []
    questions.forEach((q, idx) => {
      const validOpts = q.options.filter((o) => o.content.trim().length > 0)
      const validLabels = new Set(validOpts.map((o) => o.label.toUpperCase()))
      if (
        !q.content.trim() ||
        validOpts.length < 2 ||
        !q.correct_answer ||
        !validLabels.has(q.correct_answer.toUpperCase())
      ) {
        indices.push(idx)
      }
    })
    return indices
  }, [questions])

  const hasAnyAnswer = useMemo(
    () => questions.some((q) => (q.correct_answer || '').trim().length > 0),
    [questions]
  )

  const openAnswerModal = () => {
    setAnswerFile(null)
    setAnswerPreview(null)
    setAnswerError('')
    setAnswerMode(hasAnyAnswer ? 'overwrite' : 'fill_missing')
    setIsAnswerModalOpen(true)
  }

  const handleAnswerFilePick = async (picked: File | null) => {
    setAnswerFile(picked)
    setAnswerPreview(null)
    setAnswerError('')
    if (!picked || !examId) return

    setAnswerLoading(true)
    try {
      const res = await parseExamEditorAnswerFile(examId, picked)
      setAnswerPreview(res)
    } catch {
      setAnswerError('Không thể đọc tệp đáp án. Vui lòng kiểm tra định dạng PDF hoặc DOCX.')
    } finally {
      setAnswerLoading(false)
    }
  }

  const handleApplyAnswers = () => {
    if (!answerPreview) return
    let updatedCount = 0
    setQuestions((prev) =>
      prev.map((q, idx) => {
        const orderKey = String(idx + 1)
        const nextAns = (answerPreview.answers[orderKey] || '').trim().toUpperCase()
        if (!nextAns) return q
        const currentAns = (q.correct_answer || '').trim().toUpperCase()
        const validLabels = new Set(
          q.options
            .filter((opt) => opt.content.trim().length > 0)
            .map((opt) => opt.label.toUpperCase())
        )
        if (validLabels.size > 0 && !validLabels.has(nextAns)) return q
        if (answerMode === 'fill_missing' && currentAns) return q
        if (currentAns === nextAns) return q
        updatedCount += 1
        return { ...q, correct_answer: nextAns }
      })
    )
    if (updatedCount > 0) {
      setIsDirty(true)
      setNotice(
        `Đã áp dụng đáp án cho ${updatedCount} câu hỏi. Vui lòng kiểm tra lại và bấm "Lưu phiên bản mới".`
      )
    } else {
      setNotice('Không có câu hỏi nào thay đổi đáp án từ tệp đã chọn.')
    }
    setIsAnswerModalOpen(false)
  }

  const jumpToNextInvalid = () => {
    if (invalidIndices.length === 0) return
    const targetIdx = invalidIndices[0]
    questionRefs.current[targetIdx]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const updateQuestion = (index: number, patch: Partial<ExamEditorQuestion>) => {
    setIsDirty(true)
    setNotice('')
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === index ? { ...q, ...patch } : q))
    )
  }

  const updateOption = (qIndex: number, optIndex: number, content: string) => {
    setIsDirty(true)
    setNotice('')
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex) return q
        const nextOpts = q.options.map((opt, oIdx) =>
          oIdx === optIndex ? { ...opt, content } : opt
        )
        return { ...q, options: nextOpts }
      })
    )
  }

  const addQuestion = () => {
    setIsDirty(true)
    setQuestions((prev) => [
      ...prev,
      {
        content: '',
        question_type: 'single_choice',
        correct_answer: 'A',
        explanation: '',
        options: OPTION_LABELS.slice(0, 4).map((label, idx) => ({
          label,
          content: '',
          order_index: idx + 1,
        })),
      },
    ])
  }

  const removeQuestion = (index: number) => {
    if (questions.length <= 1) return
    setIsDirty(true)
    setQuestions((prev) => prev.filter((_, idx) => idx !== index))
  }

  const moveQuestion = (index: number, dir: 'up' | 'down') => {
    const swapIdx = dir === 'up' ? index - 1 : index + 1
    if (swapIdx < 0 || swapIdx >= questions.length) return
    setIsDirty(true)
    setQuestions((prev) => {
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      next.splice(swapIdx, 0, moved)
      return next
    })
  }

  const handleSave = useCallback(async () => {
    if (!examId || invalidIndices.length > 0 || !title.trim()) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const updated = await saveExamEditor(examId, {
        title: title.trim(),
        description: description.trim(),
        subject,
        grade,
        year: year ? Number(year) : null,
        difficulty,
        duration_minutes: Number(durationMinutes) || 45,
        shuffle_questions: shuffleQuestions,
        shuffle_options: shuffleOptions,
        show_answer_immediately: showAnswerImmediately,
        change_note: changeNote.trim() || undefined,
        regrade_previous_attempts: regradePreviousAttempts,
        questions,
      })
      setExam(updated.exam)
      setVersion(updated.version)
      setQuestions(updated.questions)
      setChangeNote('')
      setIsDirty(false)
      if (updated.regrade_blocked) {
        setNotice('Đã lưu phiên bản mới. Câu hỏi, thứ tự hoặc phương án đã thay đổi nên điểm cũ được giữ nguyên.')
      } else if (updated.regrade_queued) {
        setNotice(
          `Đã lưu phiên bản mới v${updated.version} và đưa ${updated.answer_changes_count ?? 0} câu thay đổi đáp án vào hàng đợi chấm lại. Thí sinh có điểm thay đổi sẽ nhận thông báo.`
        )
      } else {
        setNotice(
          `Đã lưu thành phiên bản mới v${updated.version}. Lịch sử bài làm cũ vẫn được bảo toàn.`
        )
      }
      setRegradePreviousAttempts(false)
    } catch {
      setError('Không thể lưu chỉnh sửa đề thi. Vui lòng kiểm tra lại các câu hỏi.')
    } finally {
      setSaving(false)
    }
  }, [
    examId,
    invalidIndices.length,
    title,
    description,
    subject,
    grade,
    year,
    difficulty,
    durationMinutes,
    shuffleQuestions,
    shuffleOptions,
    showAnswerImmediately,
    changeNote,
    regradePreviousAttempts,
    questions,
  ])

  const leaveGuard = useLeaveGuard({
    when: isDirty && !saving,
    onSaveBeforeLeave: handleSave,
  })

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
      </div>
    )
  }

  if (!exam || (error && questions.length === 0)) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-red-700">
        <p className="font-medium">{error || 'Không tìm thấy đề thi.'}</p>
        <Link href="/exams/mine" className="mt-3 inline-flex items-center gap-1 text-sm underline">
          <ArrowLeft className="h-4 w-4" />
          Về Đề thi của tôi
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      {/* Thanh tóm tắt cố định trên đầu */}
      <div className="sticky top-16 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface/95 p-4 shadow-sm backdrop-blur-sm">
        <div>
          <button
            type="button"
            onClick={() => leaveGuard.requestLeave(() => router.push('/exams/mine'))}
            className="mb-1 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Về Đề thi của tôi
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold text-ink">Chỉnh sửa đề thi (v{version})</h1>
            <span className="rounded-full bg-subtle px-2.5 py-0.5 text-xs font-medium text-ink">
              Tổng: {questions.length} câu
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
              Hợp lệ: {questions.length - invalidIndices.length}
            </span>
            {invalidIndices.length > 0 && (
              <button
                type="button"
                onClick={jumpToNextInvalid}
                className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Thiếu/lỗi: {invalidIndices.length} (Nhảy tới)
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAnswerModal}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            <FileKey2 className="h-4 w-4" />
            {hasAnyAnswer ? 'Tải đáp án mới' : 'Tải đáp án'}
          </button>
          <button
            type="button"
            onClick={addQuestion}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-3.5 py-2 text-xs font-semibold text-ink hover:bg-subtle"
          >
            <Plus className="h-4 w-4" />
            Thêm câu hỏi
          </button>
          <button
            type="button"
            disabled={saving || !isDirty || invalidIndices.length > 0 || !title.trim()}
            title={!isDirty ? 'Chưa có thay đổi nào để lưu' : undefined}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Lưu phiên bản mới (v{version + 1})
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs text-ink-muted hover:bg-subtle/60">
        <input
          type="checkbox"
          checked={regradePreviousAttempts}
          onChange={(e) => setRegradePreviousAttempts(e.target.checked)}
          className="h-4 w-4 rounded border-line text-blue-600 focus:ring-blue-500"
        />
        <span>
          Chấm lại phiên bản liền trước khi chỉ sửa đáp án. Giữ nguyên nội dung, thứ tự và phương án.
          Người học được thông báo nếu điểm thay đổi.
        </span>
      </label>
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Thông tin chung đề thi */}
      <div className="space-y-4 rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-sm font-bold text-ink">Thông tin đề thi</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-ink-muted">Tên đề thi</label>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                setIsDirty(true)
              }}
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-ink-muted">Mô tả</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value)
                setIsDirty(true)
              }}
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">Môn học</label>
            <select
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value as DocumentSubject)
                setIsDirty(true)
              }}
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink"
            >
              {SUBJECT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">Khối lớp</label>
            <select
              value={grade}
              onChange={(e) => {
                setGrade(e.target.value as DocumentGrade)
                setIsDirty(true)
              }}
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink"
            >
              {GRADE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">Thời gian (phút)</label>
            <input
              type="number"
              min={1}
              max={300}
              value={durationMinutes}
              onChange={(e) => {
                setDurationMinutes(Number(e.target.value))
                setIsDirty(true)
              }}
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">
              Ghi chú thay đổi phiên bản (tùy chọn)
            </label>
            <input
              type="text"
              value={changeNote}
              onChange={(e) => {
                setChangeNote(e.target.value)
                setIsDirty(true)
              }}
              placeholder="Ví dụ: Sửa đáp án câu 5, bổ sung giải thích..."
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink"
            />
          </div>
        </div>
      </div>

      {/* Danh sách câu hỏi */}
      <div className="space-y-4">
        {questions.map((q, qIdx) => {
          const isInvalid = invalidIndices.includes(qIdx)
          return (
            <div
              key={q.id ?? `new-${qIdx}`}
              ref={(el) => {
                questionRefs.current[qIdx] = el
              }}
              className={`rounded-2xl border bg-surface p-5 ${
                isInvalid ? 'border-red-300 ring-1 ring-red-200' : 'border-line'
              }`}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-ink">Câu {qIdx + 1}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={qIdx === 0}
                    onClick={() => moveQuestion(qIdx, 'up')}
                    className="rounded-lg border border-line p-1.5 text-ink-muted hover:bg-subtle disabled:opacity-40"
                    title="Di chuyển lên"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={qIdx === questions.length - 1}
                    onClick={() => moveQuestion(qIdx, 'down')}
                    className="rounded-lg border border-line p-1.5 text-ink-muted hover:bg-subtle disabled:opacity-40"
                    title="Di chuyển xuống"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={questions.length <= 1}
                    onClick={() => removeQuestion(qIdx)}
                    className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-40"
                    title="Xóa câu hỏi"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <textarea
                rows={3}
                value={q.content}
                onChange={(e) => updateQuestion(qIdx, { content: e.target.value })}
                placeholder="Nhập nội dung câu hỏi..."
                className="w-full rounded-lg border border-line bg-canvas p-3 text-sm text-ink focus:border-accent focus:outline-none"
              />

              <div className="mt-3 space-y-2">
                {q.options.map((opt, optIdx) => {
                  const isCorrect = q.correct_answer.toUpperCase() === opt.label.toUpperCase()
                  return (
                    <div key={opt.label} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateQuestion(qIdx, { correct_answer: opt.label })}
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs font-bold transition ${
                          isCorrect
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-line bg-canvas text-ink hover:bg-subtle'
                        }`}
                        title="Chọn làm đáp án đúng"
                      >
                        {opt.label}
                      </button>
                      <input
                        type="text"
                        value={opt.content}
                        onChange={(e) => updateOption(qIdx, optIdx, e.target.value)}
                        placeholder={`Nội dung phương án ${opt.label}...`}
                        className="flex-1 rounded-lg border border-line bg-canvas px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
                      />
                    </div>
                  )
                })}
              </div>

              <div className="mt-3">
                <label className="mb-1 block text-xs font-medium text-ink-muted">
                  Giải thích đáp án (hiện cho học sinh sau khi làm bài)
                </label>
                <textarea
                  rows={2}
                  value={q.explanation}
                  onChange={(e) => updateQuestion(qIdx, { explanation: e.target.value })}
                  placeholder="Nhập lời giải chi tiết hoặc hướng dẫn..."
                  className="w-full rounded-lg border border-line bg-canvas p-2.5 text-xs text-ink focus:border-accent focus:outline-none"
                />
              </div>

              <QuestionComments
                examId={examId}
                questionOrder={qIdx + 1}
                questionId={q.id ?? null}
                isExamOwner
              />
            </div>
          )
        })}
      </div>

      {isAnswerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-line bg-surface p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <FileKey2 className="h-5 w-5 text-blue-600" />
                <div>
                  <h2 className="text-base font-bold text-ink">
                    {hasAnyAnswer ? 'Tải đáp án mới cho đề' : 'Tải file đáp án cho đề'}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Chọn file đáp án (PDF/DOCX) để ghép vào câu hỏi hiện tại trước khi lưu phiên bản mới.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAnswerModalOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-line bg-canvas px-4 py-6 text-center hover:border-blue-400">
                <Upload className="mb-2 h-6 w-6 text-blue-600" />
                <span className="text-sm font-medium text-ink">
                  {answerFile ? answerFile.name : 'Nhấn để chọn file đáp án (.pdf, .docx)'}
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="hidden"
                  onChange={(e) => void handleAnswerFilePick(e.target.files?.[0] ?? null)}
                />
              </label>

              {answerLoading && (
                <div className="flex items-center gap-2 text-xs text-blue-600">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang đọc và đối chiếu đáp án...</span>
                </div>
              )}

              {answerError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {answerError}
                </div>
              )}

              {answerPreview && (
                <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      Tìm thấy {answerPreview.extracted_total} đáp án · Khớp {answerPreview.matched_count} câu hỏi
                    </span>
                  </div>
                  <div className="text-emerald-700">
                    • Câu chưa có đáp án: <strong>{answerPreview.fill_missing_count}</strong> câu
                    <br />• Câu khác với đáp án hiện tại: <strong>{answerPreview.overwrite_count}</strong> câu
                  </div>

                  {hasAnyAnswer && (
                    <div className="space-y-1.5 pt-1 text-gray-800">
                      <label className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="exam-answer-mode"
                          checked={answerMode === 'overwrite'}
                          onChange={() => setAnswerMode('overwrite')}
                        />
                        <span>Ghi đè bằng đáp án mới</span>
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="exam-answer-mode"
                          checked={answerMode === 'fill_missing'}
                          onChange={() => setAnswerMode('fill_missing')}
                        />
                        <span>Chỉ điền vào câu chưa có đáp án</span>
                      </label>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAnswerModalOpen(false)}
                className="rounded-lg border border-line px-4 py-2 text-xs font-medium text-ink hover:bg-subtle"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={!answerPreview || answerPreview.extracted_total === 0}
                onClick={handleApplyAnswers}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Áp dụng vào đề
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmLeaveModal
        isOpen={leaveGuard.isModalOpen}
        title="Rời khỏi trang sửa đề?"
        description="Bạn có thay đổi chưa được lưu thành phiên bản mới. Chọn 'Lưu & Thoát' để lưu trước khi rời đi."
        showSaveAndLeave={invalidIndices.length === 0 && Boolean(title.trim())}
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
