'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Globe, Link2, Loader2, Lock, X } from 'lucide-react'
import { GRADE_OPTIONS, SUBJECT_OPTIONS } from '@/lib/documents'
import { extractImportError, publishImportSession } from '@/lib/imports'
import type {
  DocumentGrade,
  DocumentSubject,
  DocumentVisibility,
  ExamDifficulty,
  ImportSessionDetail,
  ParsedQuestion,
  PublishedExam,
} from '@/types'

interface PublishExamModalProps {
  isOpen: boolean
  onClose: () => void
  session: ImportSessionDetail
  questions: ParsedQuestion[]
  onPublished: (exam: PublishedExam) => void
}

export function PublishExamModal({
  isOpen,
  onClose,
  session,
  questions,
  onPublished,
}: PublishExamModalProps) {
  const activeQuestions = questions.filter((q) => !q.is_skipped)
  const redCount = activeQuestions.filter((q) => q.confidence_level === 'low').length

  const [title, setTitle] = useState(session.title)
  const [description, setDescription] = useState('')
  const [subject, setSubject] = useState<DocumentSubject>(session.subject || 'other')
  const [grade, setGrade] = useState<DocumentGrade>(session.grade || 'other')
  const [year, setYear] = useState<string>(session.year ? String(session.year) : '')
  const [difficulty, setDifficulty] = useState<ExamDifficulty>('medium')
  const [durationMinutes, setDurationMinutes] = useState<number>(45)
  const [visibility, setVisibility] = useState<DocumentVisibility>('private')
  const [requestPublicReview, setRequestPublicReview] = useState(false)
  const [shuffleQuestions, setShuffleQuestions] = useState(false)
  const [shuffleOptions, setShuffleOptions] = useState(false)
  const [showAnswerImmediately, setShowAnswerImmediately] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (isOpen) {
      setVisibility('private')
      setRequestPublicReview(false)
    }
  }, [isOpen])

  if (!isOpen) return null
  const missingAnswerCount = activeQuestions.filter((q) => {
    const validLabels = new Set(
      q.options.filter((o) => o.content.trim().length > 0).map((o) => o.label.toUpperCase())
    )
    return !q.correct_answer || !validLabels.has(q.correct_answer.toUpperCase())
  }).length
  const invalidContentCount = activeQuestions.filter(
    (q) => !q.content.trim() || q.options.filter((o) => o.content.trim()).length < 2
  ).length

  const blockedPublicByRed = requestPublicReview && redCount > 0
  const canSubmit =
    title.trim().length > 0 &&
    activeQuestions.length > 0 &&
    missingAnswerCount === 0 &&
    invalidContentCount === 0 &&
    !blockedPublicByRed &&
    !submitting

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    setSubmitting(true)
    setError('')

    try {
      const exam = await publishImportSession(session.id, {
        title: title.trim(),
        description: description.trim(),
        subject,
        grade,
        year: year ? Number(year) : null,
        difficulty,
        duration_minutes: Number(durationMinutes) || 45,
        visibility,
        shuffle_questions: shuffleQuestions,
        shuffle_options: shuffleOptions,
        show_answer_immediately: showAnswerImmediately,
        request_public_review: requestPublicReview,
      })
      onPublished(exam)
    } catch (err) {
      setError(extractImportError(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-line pb-4">
          <div>
            <h2 className="text-lg font-bold text-ink">Cấu hình &amp; Xuất bản đề thi</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Kiểm tra điều kiện chất lượng và chọn chế độ hiển thị trước khi xuất bản.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Checklist điều kiện */}
        <div className="mt-4 space-y-2 rounded-xl border border-line bg-subtle p-4 text-xs text-ink">
          <div className="flex items-center gap-2">
            {activeQuestions.length > 0 ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-red-600" />
            )}
            <span>Số câu hỏi hợp lệ đưa vào đề: {activeQuestions.length} câu</span>
          </div>

          <div className="flex items-center gap-2">
            {missingAnswerCount === 0 && invalidContentCount === 0 ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-red-600" />
            )}
            <span>
              {missingAnswerCount === 0 && invalidContentCount === 0
                ? 'Tất cả câu hỏi đều có nội dung, ≥ 2 phương án và đáp án đúng.'
                : `Còn ${missingAnswerCount} câu thiếu đáp án đúng, ${invalidContentCount} câu thiếu nội dung/phương án.`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {redCount === 0 ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            ) : (
              <AlertTriangle
                className={`h-4 w-4 ${visibility === 'public' ? 'text-red-600' : 'text-amber-600'}`}
              />
            )}
            <span>
              {redCount === 0
                ? 'Không còn câu mức Đỏ.'
                : visibility === 'public'
                  ? `Còn ${redCount} câu mức Đỏ — cần sửa hoặc bỏ qua để xuất bản Công khai.`
                  : `Còn ${redCount} câu mức Đỏ (vẫn có thể lưu Riêng tư / Liên kết nếu đã có đáp án).`}
            </span>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">Tên đề thi *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">Mô tả</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ghi chú thêm về nguồn đề, cấu trúc..."
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Môn học</label>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value as DocumentSubject)}
                className="w-full rounded-lg border border-gray-200 px-2.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {SUBJECT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Khối lớp</label>
              <select
                value={grade}
                onChange={(e) => setGrade(e.target.value as DocumentGrade)}
                className="w-full rounded-lg border border-gray-200 px-2.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {GRADE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Năm thi</label>
              <input
                type="number"
                min={1990}
                max={2100}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="2026"
                className="w-full rounded-lg border border-gray-200 px-2.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Độ khó</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as ExamDifficulty)}
                className="w-full rounded-lg border border-gray-200 px-2.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="easy">Cơ bản</option>
                <option value="medium">Trung bình</option>
                <option value="hard">Nâng cao</option>
                <option value="mixed">Tổng hợp</option>
              </select>
            </div>

            <div className="col-span-2">
              <label className="mb-1 block text-xs font-medium text-gray-700">
                Thời gian làm bài (phút)
              </label>
              <input
                type="number"
                min={1}
                max={300}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-gray-200 px-2.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Chế độ hiển thị trực quan */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-gray-700">
              Chế độ lưu trữ ban đầu
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {[
                {
                  value: 'private' as DocumentVisibility,
                  label: 'Riêng tư (Mặc định)',
                  desc: 'Lưu trữ cá nhân, chỉ mình bạn xem & làm',
                  icon: Lock,
                },
                {
                  value: 'link_only' as DocumentVisibility,
                  label: 'Qua liên kết',
                  desc: 'Ai có link mới làm được',
                  icon: Link2,
                },
              ].map((opt) => {
                const Icon = opt.icon
                const active = visibility === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setVisibility(opt.value)}
                    aria-pressed={active}
                    className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-accent bg-accent text-accent-ink ring-1 ring-accent'
                        : 'border-line bg-surface text-ink hover:bg-subtle'
                    }`}
                  >
                    <Icon
                      className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'text-accent-ink' : 'text-ink-muted'}`}
                    />
                    <div>
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className={`text-[11px] ${active ? 'text-accent-ink/75' : 'text-ink-muted'}`}>
                        {opt.desc}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>

            <label className="mt-3 flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs text-blue-950">
              <input
                type="checkbox"
                checked={requestPublicReview}
                onChange={(e) => setRequestPublicReview(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded text-blue-600"
              />
              <div>
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Globe className="h-3.5 w-3.5 text-blue-600" />
                  Gửi Admin duyệt để đăng công khai
                </span>
                <p className="mt-0.5 text-[11px] text-blue-800">
                  Đề vẫn ở trạng thái riêng tư cho tới khi quản trị viên kiểm duyệt và công khai lên thư viện.
                </p>
                {redCount > 0 && requestPublicReview && (
                  <p className="mt-1 font-medium text-red-600">
                    Còn {redCount} câu mức Đỏ — cần sửa hoặc bỏ qua trước khi gửi duyệt công khai.
                  </p>
                )}
              </div>
            </label>
          </div>

          <div className="space-y-2 rounded-xl border border-gray-200 p-3.5 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="h-4 w-4 rounded text-blue-600"
              />
              <span>Xáo trộn thứ tự câu hỏi khi làm bài</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={shuffleOptions}
                onChange={(e) => setShuffleOptions(e.target.checked)}
                className="h-4 w-4 rounded text-blue-600"
              />
              <span>Xáo trộn thứ tự phương án A/B/C/D</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={showAnswerImmediately}
                onChange={(e) => setShowAnswerImmediately(e.target.checked)}
                className="h-4 w-4 rounded text-blue-600"
              />
              <span>Cho xem đáp án và lời giải ngay sau khi chọn từng câu</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-accent-ink hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Xuất bản đề thi</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
