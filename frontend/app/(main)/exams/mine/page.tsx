'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FilePlus2,
  FileText,
  Globe,
  Link2,
  Loader2,
  Lock,
  Trash2,
} from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { GRADE_LABELS, SUBJECT_LABELS, VISIBILITY_OPTIONS } from '@/lib/documents'
import { DIFFICULTY_LABELS, deleteExam, listMyExams, updateExam } from '@/lib/exams'
import type { DocumentVisibility, PublishedExam } from '@/types'

const VISIBILITY_BADGE: Record<
  DocumentVisibility,
  { label: string; className: string; icon: typeof Globe }
> = {
  public: {
    label: 'Công khai',
    className: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    icon: Globe,
  },
  link_only: {
    label: 'Qua liên kết',
    className: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
    icon: Link2,
  },
  private: {
    label: 'Riêng tư',
    className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    icon: Lock,
  },
}

export default function MyExamsPage() {
  const { user, isLoading: authLoading } = useAuth()
  const [exams, setExams] = useState<PublishedExam[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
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
      const data = await listMyExams(page)
      setExams(data.results)
      setTotalCount(data.count)
      setHasNext(Boolean(data.next))
      setHasPrev(Boolean(data.previous))
    } catch {
      setError('Không thể tải danh sách đề thi của bạn.')
    } finally {
      setLoading(false)
    }
  }, [user, page])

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
        <Loader2 className="h-8 w-8 animate-spin text-blue-600 dark:text-blue-400" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-surface p-8 text-center dark:border-slate-800">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Vui lòng đăng nhập để quản lý đề thi của bạn.
        </p>
        <Link
          href="/login?next=/exams/mine"
          className="mt-4 inline-block rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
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
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Đề thi của tôi (<span className="font-mono">{totalCount}</span>)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Quản lý tất cả đề bạn đã xuất bản (Công khai, Qua liên kết hoặc Riêng tư).
          </p>
        </div>

        <Link
          href="/import"
          className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <FilePlus2 className="h-4 w-4" />
          <span>Nhập đề mới</span>
        </Link>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {exams.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-surface px-6 py-14 text-center dark:border-slate-700">
          <FileText className="mx-auto mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" />
          <p className="font-semibold text-slate-700 dark:text-slate-200">
            Bạn chưa xuất bản đề thi nào
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Tải lên file PDF hoặc DOCX để hệ thống tách câu hỏi và tạo đề thi nhanh chóng.
          </p>
          <Link
            href="/import"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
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
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm dark:border-slate-800"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${badge.className}`}
                    >
                      <BadgeIcon className="h-3 w-3" />
                      {badge.label}
                    </span>
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
                      {SUBJECT_LABELS[exam.subject] || exam.subject}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {GRADE_LABELS[exam.grade] || exam.grade}
                    </span>
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                      {DIFFICULTY_LABELS[exam.difficulty] || exam.difficulty}
                    </span>
                  </div>

                  <Link
                    href={`/exams/${exam.id}`}
                    className="block truncate text-base font-bold text-slate-900 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-400"
                  >
                    {exam.title}
                  </Link>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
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
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {VISIBILITY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <Link
                    href={`/exams/${exam.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Xem &amp; Làm bài</span>
                  </Link>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDelete(exam)}
                    aria-label={`Xóa ${exam.title}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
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
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-surface px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="h-4 w-4" />
            Trang trước
          </button>
          <span className="font-mono text-sm font-medium text-slate-600 dark:text-slate-300">
            Trang {page}
          </span>
          <button
            type="button"
            disabled={!hasNext}
            onClick={() => setPage((p) => p + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-surface px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Trang sau
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  )
}
