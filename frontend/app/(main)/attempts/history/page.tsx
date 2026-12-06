'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, Clock, History, Loader2, Play } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { SUBJECT_LABELS } from '@/lib/documents'
import { formatDurationSeconds, listMyAttempts } from '@/lib/attempts'
import type { AttemptMode, AttemptSummary } from '@/types'

export default function MyAttemptsHistoryPage() {
  const { user, isLoading: authLoading } = useAuth()
  const [attempts, setAttempts] = useState<AttemptSummary[]>([])
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(1)
  const [modeFilter, setModeFilter] = useState<AttemptMode | ''>('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)

    listMyAttempts({
      page,
      mode: modeFilter || undefined,
    })
      .then((res) => {
        if (!active) return
        setAttempts(res.results)
        setCount(res.count)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [user, authLoading, page, modeFilter])

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <p className="text-gray-600">Bạn cần đăng nhập để xem lịch sử làm bài.</p>
        <Link
          href="/login?next=/attempts/history"
          className="mt-4 inline-block rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white"
        >
          Đăng nhập
        </Link>
      </div>
    )
  }

  const totalPages = Math.max(1, Math.ceil(count / 20))

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <History className="h-6 w-6 text-blue-600" />
          <h1 className="text-2xl font-bold text-gray-900">Lịch sử làm bài</h1>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={modeFilter}
            onChange={(e) => {
              setModeFilter(e.target.value as AttemptMode | '')
              setPage(1)
            }}
            className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700"
          >
            <option value="">Tất cả chế độ</option>
            <option value="practice">Luyện tập</option>
            <option value="exam">Thi thử</option>
          </select>
        </div>
      </div>

      {attempts.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
          Bạn chưa có lượt làm bài nào. Hãy chọn một đề thi để bắt đầu luyện tập!
        </div>
      ) : (
        <div className="space-y-3">
          {attempts.map((att) => (
            <div
              key={att.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-medium text-blue-700">
                    {SUBJECT_LABELS[att.exam_subject] || att.exam_subject}
                  </span>
                  <span className="rounded-full bg-gray-100 px-2.5 py-0.5 font-medium text-gray-700">
                    {att.mode === 'exam' ? 'Thi thử' : 'Luyện tập'}
                  </span>
                  {att.status === 'in_progress' ? (
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-medium text-amber-700">
                      Đang làm dở
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" />
                      {att.status === 'expired' ? 'Hết giờ' : 'Đã nộp'}
                    </span>
                  )}
                </div>
                <Link
                  href={`/exams/${att.exam_id}`}
                  className="block text-base font-bold text-gray-900 hover:text-blue-600"
                >
                  {att.exam_title}
                </Link>
                <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
                  <span>
                    Đúng {att.correct_count}/{att.total_questions} câu
                  </span>
                  {att.status !== 'in_progress' && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {formatDurationSeconds(att.time_spent_seconds)}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-4">
                {att.score !== null && (
                  <div className="text-right">
                    <div className="text-xl font-extrabold text-blue-700">
                      {att.score.toFixed(2)}
                    </div>
                    <div className="text-[11px] text-gray-400">thang 10</div>
                  </div>
                )}

                {att.status === 'in_progress' ? (
                  <Link
                    href={`/attempt/${att.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    <Play className="h-4 w-4" />
                    Làm tiếp
                  </Link>
                ) : (
                  <Link
                    href={`/attempt/${att.id}/result`}
                    className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    Xem kết quả
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm disabled:opacity-40"
          >
            Trước
          </button>
          <span className="text-sm text-gray-600">
            Trang {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm disabled:opacity-40"
          >
            Sau
          </button>
        </div>
      )}
    </div>
  )
}
