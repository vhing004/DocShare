'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  ExternalLink,
  FilePlus2,
  FileText,
  Globe,
  Link2,
  Loader2,
  Lock,
  Send,
  Trash2,
} from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { GRADE_LABELS, SUBJECT_LABELS, VISIBILITY_OPTIONS } from '@/lib/documents'
import { DIFFICULTY_LABELS, deleteExam, listMyExams, submitExamReview, updateExam } from '@/lib/exams'
import type { DocumentVisibility, ExamReviewStatus, PublishedExam } from '@/types'

const VISIBILITY_BADGE: Record<
  DocumentVisibility,
  { label: string; className: string; icon: typeof Globe }
> = {
  public: {
    label: 'Công khai',
    className: 'bg-emerald-50 text-emerald-700',
    icon: Globe,
  },
  link_only: {
    label: 'Qua liên kết',
    className: 'bg-subtle text-ink',
    icon: Link2,
  },
  private: {
    label: 'Riêng tư',
    className: 'bg-subtle text-ink-muted',
    icon: Lock,
  },
}

type MyExamTab = 'all' | 'private' | 'pending_review' | 'public' | 'rejected'

const MY_EXAM_TABS: Array<{ key: MyExamTab; label: string }> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'private', label: 'Riêng tư (lưu trữ)' },
  { key: 'pending_review', label: 'Chờ duyệt' },
  { key: 'public', label: 'Đã công khai' },
  { key: 'rejected', label: 'Bị từ chối' },
]

const REVIEW_BADGE: Partial<Record<ExamReviewStatus, { label: string; className: string }>> = {
  pending_review: {
    label: 'Chờ duyệt công khai',
    className: 'bg-blue-50 text-blue-700',
  },
  rejected: {
    label: 'Bị từ chối công khai',
    className: 'bg-red-50 text-red-700',
  },
}

export default function MyExamsPage() {
  const { user, isLoading: authLoading } = useAuth()
  const [exams, setExams] = useState<PublishedExam[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [activeTab, setActiveTab] = useState<MyExamTab>('all')
  const [hasNext, setHasNext] = useState(false)
  const [hasPrev, setHasPrev] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  const fetchMine = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError('')
    try {
      const filters =
        activeTab === 'private' || activeTab === 'public'
          ? { visibility: activeTab as DocumentVisibility }
          : activeTab === 'pending_review' || activeTab === 'rejected'
            ? { review_status: activeTab }
            : undefined
      const data = await listMyExams(page, filters)
      setExams(data.results)
      setTotalCount(data.count)
      setHasNext(Boolean(data.next))
      setHasPrev(Boolean(data.previous))
    } catch {
      setError('Không thể tải danh sách đề thi của bạn.')
    } finally {
      setLoading(false)
    }
  }, [user, page, activeTab])

  useEffect(() => {
    if (!authLoading && user) {
      void fetchMine()
    } else if (!authLoading && !user) {
      setLoading(false)
    }
  }, [authLoading, user, fetchMine])

  const handleVisibilityChange = async (exam: PublishedExam, nextVis: DocumentVisibility) => {
    if (exam.visibility === nextVis) return
    setBusyId(exam.id)
    setError('')
    setNotice('')
    try {
      const updated = await updateExam(exam.id, { visibility: nextVis })
      setExams((prev) =>
        prev.map((item) => (item.id === exam.id ? { ...item, visibility: updated.visibility } : item))
      )
      setNotice(`Đã đổi "${exam.title}" sang chế độ ${VISIBILITY_BADGE[nextVis].label}.`)
    } catch {
      setError('Không thể cập nhật chế độ hiển thị cho đề thi này.')
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (exam: PublishedExam) => {
    if (!window.confirm(`Bạn có chắc muốn xóa đề "${exam.title}"?`)) return
    setBusyId(exam.id)
    setError('')
    setNotice('')
    try {
      await deleteExam(exam.id)
      setExams((prev) => prev.filter((item) => item.id !== exam.id))
      setTotalCount((c) => Math.max(0, c - 1))
      setNotice(`Đã xóa đề "${exam.title}".`)
    } catch {
      setError('Không thể xóa đề thi. Vui lòng thử lại.')
    } finally {
      setBusyId(null)
    }
  }

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-ink" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-line bg-surface p-8 text-center">
        <p className="text-sm text-ink-muted">Vui lòng đăng nhập để quản lý đề thi của bạn.</p>
        <Link
          href="/login?next=/exams/mine"
          className="mt-4 inline-block rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
        >
          Đăng nhập
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">
            Đề thi của tôi (<span className="font-mono">{totalCount}</span>)
          </h1>
          <p className="text-sm text-ink-muted">
            Quản lý tất cả đề bạn đã xuất bản (Công khai, Qua liên kết hoặc Riêng tư).
          </p>
        </div>

        <Link
          href="/import"
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
        >
          <FilePlus2 className="h-4 w-4" />
          <span>Nhập đề mới</span>
        </Link>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Tabs lọc trạng thái đề thi */}
      <div className="flex flex-wrap gap-2 border-b border-line pb-3">
        {MY_EXAM_TABS.map((tab) => {
          const active = activeTab === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setActiveTab(tab.key)
                setPage(1)
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'bg-accent text-accent-ink'
                  : 'bg-surface text-ink-muted hover:bg-subtle hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      {exams.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-14 text-center">
          <FileText className="mx-auto mb-3 h-10 w-10 text-ink-muted" />
          <p className="font-semibold text-ink">Bạn chưa xuất bản đề thi nào</p>
          <p className="mt-1 text-sm text-ink-muted">
            Tải lên file PDF hoặc DOCX để hệ thống tách câu hỏi và tạo đề thi nhanh chóng.
          </p>
          <Link
            href="/import"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>Nhập đề ngay</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {exams.map((exam) => {
            const badge = VISIBILITY_BADGE[exam.visibility] || VISIBILITY_BADGE.private
            const BadgeIcon = badge.icon
            const isBusy = busyId === exam.id

            return (
              <div
                key={exam.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-5 shadow-sm"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${badge.className}`}
                    >
                      <BadgeIcon className="h-3 w-3" />
                      {badge.label}
                    </span>
                    <span className="rounded-full bg-accent px-2.5 py-0.5 text-accent-ink">
                      {SUBJECT_LABELS[exam.subject] || exam.subject}
                    </span>
                    <span className="rounded-full bg-subtle px-2.5 py-0.5 text-ink">
                      {GRADE_LABELS[exam.grade] || exam.grade}
                    </span>
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700">
                      {DIFFICULTY_LABELS[exam.difficulty] || exam.difficulty}
                    </span>
                    {exam.review_status && REVIEW_BADGE[exam.review_status] && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${REVIEW_BADGE[exam.review_status]?.className}`}
                      >
                        <Clock className="h-3 w-3" />
                        {REVIEW_BADGE[exam.review_status]?.label}
                      </span>
                    )}
                  </div>

                  {exam.review_status === 'rejected' && exam.review_note && (
                    <div className="flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        <strong>Lý do từ chối:</strong> {exam.review_note}
                      </span>
                    </div>
                  )}

                  <Link
                    href={`/exams/${exam.id}`}
                    className="block truncate text-base font-bold text-ink underline-offset-4 hover:underline"
                  >
                    {exam.title}
                  </Link>

                  <p className="text-xs text-ink-muted">
                    <span className="font-mono">{exam.question_count}</span> câu hỏi ·{' '}
                    <span className="font-mono">{exam.duration_minutes}</span> phút ·{' '}
                    <span className="font-mono">{exam.attempt_count}</span> lượt làm
                    {exam.average_score !== null
                      ? ` · Điểm TB ${exam.average_score.toFixed(1)}`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Đổi hiển thị cho ${exam.title}`}
                    disabled={isBusy}
                    value={exam.visibility}
                    onChange={(e) =>
                      handleVisibilityChange(exam, e.target.value as DocumentVisibility)
                    }
                    className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink focus:border-accent focus:outline-none disabled:opacity-50"
                  >
                    {VISIBILITY_OPTIONS.filter(
                      (opt) => opt.value !== 'public' || exam.review_status === 'approved'
                    ).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  {exam.visibility !== 'public' && exam.review_status !== 'pending_review' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setBusyId(exam.id)
                        setError('')
                        setNotice('')
                        try {
                          const updated = await submitExamReview(exam.id, 'submit')
                          setExams((prev) =>
                            prev.map((item) => (item.id === exam.id ? updated : item))
                          )
                          setNotice(`Đã gửi "${exam.title}" vào hàng đợi Admin duyệt công khai.`)
                        } catch {
                          setError('Không thể gửi yêu cầu duyệt công khai.')
                        } finally {
                          setBusyId(null)
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Gửi duyệt công khai</span>
                    </button>
                  )}

                  {exam.review_status === 'pending_review' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setBusyId(exam.id)
                        try {
                          const updated = await submitExamReview(exam.id, 'cancel')
                          setExams((prev) =>
                            prev.map((item) => (item.id === exam.id ? updated : item))
                          )
                          setNotice(`Đã hủy yêu cầu duyệt công khai cho "${exam.title}".`)
                        } catch {
                          setError('Không thể hủy yêu cầu duyệt.')
                        } finally {
                          setBusyId(null)
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                    >
                      <span>Hủy chờ duyệt</span>
                    </button>
                  )}

                  <Link
                    href={`/exams/${exam.id}/edit`}
                    className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Sửa đề</span>
                  </Link>

                  <Link
                    href={`/exams/${exam.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Xem &amp; Làm bài</span>
                  </Link>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDelete(exam)}
                    aria-label={`Xóa ${exam.title}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Xóa</span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {(hasPrev || hasNext) && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink hover:bg-subtle disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            Trang trước
          </button>
          <span className="font-mono text-sm font-medium text-ink-muted">Trang {page}</span>
          <button
            type="button"
            disabled={!hasNext}
            onClick={() => setPage((p) => p + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink hover:bg-subtle disabled:opacity-40"
          >
            Trang sau
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  )
}
