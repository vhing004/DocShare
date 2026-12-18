'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react'
import { formatDurationSeconds, getAttemptResult } from '@/lib/attempts'
import { useAuth } from '@/components/auth/AuthProvider'
import { QuestionComments } from '@/components/exams/QuestionComments'
import { ReportButton } from '@/components/moderation/ReportModal'
import type { AttemptResult } from '@/types'

type ResultFilter = 'all' | 'wrong' | 'correct' | 'unanswered'

export default function AttemptResultPage() {
  const params = useParams<{ id: string }>()
  const attemptId = params?.id || ''
  const { user, isLoading: authLoading } = useAuth()

  const [result, setResult] = useState<AttemptResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<ResultFilter>('all')

  useEffect(() => {
    if (!attemptId || authLoading) return
    if (!user) {
      setLoading(false)
      setError('Vui lòng đăng nhập để xem kết quả bài làm.')
      return
    }
    let active = true
    setLoading(true)

    getAttemptResult(attemptId)
      .then((data) => {
        if (active) setResult(data)
      })
      .catch(() => {
        if (active) setError('Không thể tải kết quả bài làm.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [attemptId, authLoading, user])

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    )
  }

  if (!result) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center text-red-600">
        {error || 'Không tìm thấy kết quả bài làm.'}
      </div>
    )
  }

  const filteredQuestions = result.questions.filter((q) => {
    if (filter === 'correct') return q.is_correct
    if (filter === 'wrong') return !q.is_correct && q.selected_answer.trim().length > 0
    if (filter === 'unanswered') return q.selected_answer.trim().length === 0
    return true
  })

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/exams/${result.exam.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Về trang đề thi
        </Link>

        <Link
          href={`/exams/${result.exam.id}`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <RotateCcw className="h-4 w-4" />
          Làm lại đề này
        </Link>
      </div>

      {/* Thẻ tổng quan điểm số */}
      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div>
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-blue-600">
              <span>{result.mode === 'exam' ? 'Kết quả Thi thử' : 'Kết quả Luyện tập'}</span>
              {result.status === 'expired' && (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-red-700">Hết giờ</span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-gray-900">{result.exam.title}</h1>
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-gray-500">
              <Clock className="h-4 w-4" />
              Thời gian làm: {formatDurationSeconds(result.time_spent_seconds)}
            </p>
          </div>

          <div className="flex items-center gap-4 rounded-2xl bg-blue-50 px-6 py-4">
            <Trophy className="h-9 w-9 text-amber-500" />
            <div>
              <div className="text-3xl font-extrabold text-blue-700">
                {result.score.toFixed(2)}
                <span className="text-base font-medium text-blue-500"> / 10</span>
              </div>
              {result.exam.average_score !== null && result.exam.average_score !== undefined && (
                <div className="text-xs text-blue-700">
                  Điểm trung bình đề: {result.exam.average_score.toFixed(2)} (
                  {result.exam.attempt_count} lượt)
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3 border-t border-gray-100 pt-5 text-center">
          <div className="rounded-xl bg-emerald-50 p-3">
            <div className="text-xl font-bold text-emerald-700">{result.correct_count}</div>
            <div className="text-xs font-medium text-emerald-800">Câu đúng</div>
          </div>
          <div className="rounded-xl bg-red-50 p-3">
            <div className="text-xl font-bold text-red-700">{result.wrong_count}</div>
            <div className="text-xs font-medium text-red-800">Câu sai</div>
          </div>
          <div className="rounded-xl bg-gray-100 p-3">
            <div className="text-xl font-bold text-gray-700">{result.unanswered_count}</div>
            <div className="text-xs font-medium text-gray-600">Bỏ trống</div>
          </div>
        </div>
      </div>

      {/* Bộ lọc xem lại câu hỏi */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-gray-900">Chi tiết từng câu</h2>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['all', `Tất cả (${result.questions.length})`],
              ['wrong', `Câu sai (${result.wrong_count})`],
              ['correct', `Câu đúng (${result.correct_count})`],
              ['unanswered', `Bỏ trống (${result.unanswered_count})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filter === key
                  ? 'bg-blue-600 text-white'
                  : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Danh sách câu hỏi kết quả */}
      <div className="space-y-4">
        {filteredQuestions.map((q) => {
          const isUnanswered = q.selected_answer.trim().length === 0
          return (
            <div
              key={q.id}
              className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-gray-100 px-3 py-1 text-sm font-bold text-gray-800">
                    Câu {q.display_index}
                  </span>
                  {q.is_correct ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Đúng
                    </span>
                  ) : isUnanswered ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-600">
                      <HelpCircle className="h-3.5 w-3.5" />
                      Bỏ trống
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                      <XCircle className="h-3.5 w-3.5" />
                      Sai
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <ReportButton
                    targetType="question"
                    targetId={String(q.id)}
                    targetLabel={`Câu ${q.display_index}`}
                    compact
                  />
                  <button
                    type="button"
                    disabled
                    title="Tính năng AI giải thích sẽ ra mắt ở Giai đoạn 2"
                    className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-medium text-purple-700 opacity-70"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Hỏi AI giải thích (GĐ2)
                  </button>
                </div>
              </div>

              <div className="mb-4 whitespace-pre-wrap text-sm leading-relaxed text-gray-900">
                {q.content}
              </div>

              <div className="space-y-2">
                {q.options.map((opt) => {
                  const isCorrectOpt =
                    opt.label.toUpperCase() === q.correct_answer.toUpperCase()
                  const isUserSelected =
                    opt.label.toUpperCase() === q.selected_answer.toUpperCase()

                  let style = 'border-gray-200 bg-white text-gray-700'
                  if (isCorrectOpt) {
                    style = 'border-emerald-400 bg-emerald-50 font-medium text-emerald-950'
                  } else if (isUserSelected && !q.is_correct) {
                    style = 'border-red-300 bg-red-50 text-red-950'
                  }

                  return (
                    <div
                      key={opt.id}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-sm ${style}`}
                    >
                      <span className="font-bold">{opt.label}.</span>
                      <span className="flex-1 whitespace-pre-wrap">{opt.content}</span>
                      {isCorrectOpt && (
                        <span className="text-xs font-semibold text-emerald-700">Đáp án đúng</span>
                      )}
                      {isUserSelected && !isCorrectOpt && (
                        <span className="text-xs font-semibold text-red-600">Bạn chọn</span>
                      )}
                    </div>
                  )
                })}
              </div>

              {q.explanation && (
                <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 text-sm text-gray-800">
                  <span className="font-semibold text-blue-900">Lời giải: </span>
                  <span className="whitespace-pre-wrap">{q.explanation}</span>
                </div>
              )}

              <QuestionComments
                examId={result.exam.id}
                questionOrder={q.display_index}
                questionId={q.id}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
