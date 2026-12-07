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
  const [visibility, setVisibility] = useState<DocumentVisibility>(
    redCount === 0 ? 'public' : 'private'
  )
  const [shuffleQuestions, setShuffleQuestions] = useState(false)
  const [shuffleOptions, setShuffleOptions] = useState(false)
  const [showAnswerImmediately, setShowAnswerImmediately] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (isOpen) {
      setVisibility(redCount === 0 ? 'public' : 'private')
    }
  }, [isOpen, redCount])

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

  const blockedPublicByRed = visibility === 'public' && redCount > 0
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
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-surface p-6 shadow-xl dark:border-slate-800">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Cấu hình &amp; Xuất bản đề thi
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Kiểm tra điều kiện chất lượng và chọn chế độ hiển thị trước khi xuất bản.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Checklist điều kiện */}
        <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-subtle p-4 text-xs dark:border-slate-800 dark:text-slate-200">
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
              Chế độ hiển thị đề thi
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[
                {
                  value: 'public' as DocumentVisibility,
                  label: 'Công khai',
                  desc: 'Hiện trong Thư viện đề',
                  icon: Globe,
                },
                {
                  value: 'link_only' as DocumentVisibility,
                  label: 'Qua liên kết',
                  desc: 'Ai có link mới làm được',
                  icon: Link2,
                },
                {
                  value: 'private' as DocumentVisibility,
                  label: 'Riêng tư',
                  desc: 'Chỉ mình bạn xem & làm',
                  icon: Lock,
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
                        ? 'border-blue-600 bg-blue-50 text-blue-900 ring-1 ring-blue-600 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-100 dark:ring-blue-500'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon
                      className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'}`}
                    />
                    <div>
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{opt.desc}</div>
                    </div>
                  </button>
                )
              })}
            </div>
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
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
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
