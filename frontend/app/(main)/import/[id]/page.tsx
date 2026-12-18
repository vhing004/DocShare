'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/components/auth/AuthProvider'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Loader2,
  XCircle,
} from 'lucide-react'
import {
  extractImportError,
  getAnswerSourceLabel,
  getConfidenceBadge,
  getImportErrorHint,
  getImportSession,
  getImportStageLabel,
  getImportStatusLabel,
  listImportQuestions,
} from '@/lib/imports'
import type {
  ImportConfidenceLevel,
  ImportSessionDetail,
  ParsedQuestion,
} from '@/types'

export default function ImportDetailPage() {
  const params = useParams<{ id: string }>()
  const sessionId = params.id
  const { user, isLoading: authLoading } = useAuth()

  const [session, setSession] = useState<ImportSessionDetail | null>(null)
  const [questions, setQuestions] = useState<ParsedQuestion[]>([])
  const [filterLevel, setFilterLevel] = useState<ImportConfidenceLevel | 'all'>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchSession = useCallback(async () => {
    try {
      const detail = await getImportSession(sessionId)
      setSession(detail)
      return detail
    } catch (err) {
      setError(extractImportError(err))
      return null
    } finally {
      setLoading(false)
    }
  }, [sessionId])

  const fetchQuestions = useCallback(
    async (level: ImportConfidenceLevel | 'all') => {
      try {
        const res = await listImportQuestions(sessionId, {
          confidence_level: level === 'all' ? undefined : level,
        })
        setQuestions(res.results)
      } catch {
        // Bỏ qua lỗi tải câu hỏi nếu session chưa hoàn tất
      }
    },
    [sessionId]
  )

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      setLoading(false)
      setError('Vui lòng đăng nhập để xem tiến độ nhập đề.')
      return
    }
    fetchSession()
  }, [authLoading, user, fetchSession])

  // Tự động poll mỗi 2 giây khi pipeline đang chạy
  useEffect(() => {
    if (!session) return
    if (session.status === 'completed') {
      fetchQuestions(filterLevel)
      return
    }
    if (session.status !== 'pending' && session.status !== 'processing') {
      return
    }

    const timer = setInterval(async () => {
      const updated = await fetchSession()
      if (updated && updated.status === 'completed') {
        fetchQuestions(filterLevel)
      }
    }, 2000)

    return () => clearInterval(timer)
  }, [session, filterLevel, fetchSession, fetchQuestions])

  const handleFilterChange = (nextLevel: ImportConfidenceLevel | 'all') => {
    setFilterLevel(nextLevel)
    if (session?.status === 'completed') {
      fetchQuestions(nextLevel)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-center text-gray-500">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-blue-600" />
        <p className="mt-2 text-sm">Đang tải thông tin phiên nhập đề...</p>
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
            Quay lại trang Nhập đề
          </Link>
        </div>
      </div>
    )
  }

  const isRunning = session.status === 'pending' || session.status === 'processing'

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/import"
            className="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-blue-600"
          >
            <ArrowLeft className="h-4 w-4" />
            Danh sách nhập đề
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">{session.title}</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            Tệp gốc: {session.source_filename}
            {session.answer_filename ? ` • Tệp đáp án: ${session.answer_filename}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {session.status === 'completed' && (
            <Link
              href={`/import/${session.id}/review`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              {session.published_exam ? 'Xem lại đề đã xuất bản' : 'Xem lại & Chỉnh sửa đề'}
            </Link>
          )}
          {session.source_file_url && (
            <a
              href={session.source_file_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              <FileText className="h-4 w-4" />
              Xem tệp gốc
            </a>
          )}
        </div>
      </div>

      {/* Khối tiến độ & trạng thái */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-medium text-gray-900">
            {isRunning && <Loader2 className="h-5 w-5 animate-spin text-blue-600" />}
            {session.status === 'completed' && (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            )}
            {session.status === 'failed' && <XCircle className="h-5 w-5 text-red-600" />}
            <span>{getImportStatusLabel(session.status)}</span>
          </div>
          <span className="text-sm font-semibold text-gray-700">{session.progress_percent}%</span>
        </div>

        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
          <div
            className={`h-full transition-all duration-300 ${
              session.status === 'failed'
                ? 'bg-red-500'
                : session.status === 'completed'
                  ? 'bg-emerald-500'
                  : 'bg-blue-600'
            }`}
            style={{ width: `${session.progress_percent}%` }}
          />
        </div>

        {session.status === 'failed' && session.error_message && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                {session.error_stage && (
                  <span className="rounded bg-red-100 px-2 py-0.5">
                    Giai đoạn: {getImportStageLabel(session.error_stage)}
                  </span>
                )}
                {session.error_code && (
                  <span className="rounded bg-red-100 px-2 py-0.5 font-mono">
                    {session.error_code}
                  </span>
                )}
              </div>
              <p>{session.error_message}</p>
              {getImportErrorHint(session.error_code) && (
                <p className="text-xs text-red-600">
                  Gợi ý: {getImportErrorHint(session.error_code)}
                </p>
              )}
            </div>
          </div>
        )}

        {session.logs.length > 0 && (
          <div className="mt-4 max-h-40 space-y-1 overflow-y-auto rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
            {session.logs.map((log) => (
              <div key={log.id} className="flex items-start gap-2">
                <span className="font-mono text-gray-400">[{log.step}]</span>
                <span
                  className={
                    log.level === 'error'
                      ? 'text-red-600'
                      : log.level === 'warning'
                        ? 'text-amber-700'
                        : 'text-gray-700'
                  }
                >
                  {log.message}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Thống kê & danh sách câu hỏi */}
      {session.status === 'completed' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => handleFilterChange('all')}
              className={`rounded-xl border p-4 text-left transition ${
                filterLevel === 'all'
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-200 bg-white hover:bg-gray-50'
              }`}
            >
              <div className="text-xs text-gray-500">Tổng số câu</div>
              <div className="mt-1 text-2xl font-bold text-gray-900">{session.total_questions}</div>
            </button>

            <button
              type="button"
              onClick={() => handleFilterChange('high')}
              className={`rounded-xl border p-4 text-left transition ${
                filterLevel === 'high'
                  ? 'border-emerald-500 bg-emerald-50'
                  : 'border-gray-200 bg-white hover:bg-gray-50'
              }`}
            >
              <div className="text-xs text-emerald-700">Tin cậy cao (Xanh)</div>
              <div className="mt-1 text-2xl font-bold text-emerald-700">{session.green_count}</div>
            </button>

            <button
              type="button"
              onClick={() => handleFilterChange('medium')}
              className={`rounded-xl border p-4 text-left transition ${
                filterLevel === 'medium'
                  ? 'border-amber-500 bg-amber-50'
                  : 'border-gray-200 bg-white hover:bg-gray-50'
              }`}
            >
              <div className="text-xs text-amber-700">Cần kiểm tra (Vàng)</div>
              <div className="mt-1 text-2xl font-bold text-amber-700">{session.yellow_count}</div>
            </button>

            <button
              type="button"
              onClick={() => handleFilterChange('low')}
              className={`rounded-xl border p-4 text-left transition ${
                filterLevel === 'low'
                  ? 'border-red-500 bg-red-50'
                  : 'border-gray-200 bg-white hover:bg-gray-50'
              }`}
            >
              <div className="text-xs text-red-700">Cần sửa (Đỏ)</div>
              <div className="mt-1 text-2xl font-bold text-red-700">{session.red_count}</div>
            </button>
          </div>

          <div className="space-y-3">
            {questions.map((q) => {
              const badge = getConfidenceBadge(q.confidence_level)
              return (
                <div
                  key={q.id}
                  className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-gray-900">
                      Câu {q.question_number ?? q.order_index}
                    </span>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-gray-700">
                        {getAnswerSourceLabel(q.answer_source)}
                      </span>
                      <span className={`rounded-full border px-2.5 py-0.5 font-medium ${badge.className}`}>
                        {badge.label} ({Math.round(q.confidence_score * 100)}%)
                      </span>
                    </div>
                  </div>

                  <p className="mt-2 whitespace-pre-line text-sm text-gray-800">{q.content}</p>

                  {q.options.length > 0 && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {q.options.map((opt) => (
                        <div
                          key={opt.id}
                          className={`rounded-lg border px-3 py-2 text-sm ${
                            opt.is_correct
                              ? 'border-emerald-300 bg-emerald-50 font-medium text-emerald-900'
                              : 'border-gray-200 bg-gray-50 text-gray-700'
                          }`}
                        >
                          <span className="mr-1.5 font-semibold">{opt.label}.</span>
                          <span>{opt.content}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {q.confidence_reasons.length > 0 && (
                    <p className="mt-3 text-xs text-gray-500">
                      Đánh giá: {q.confidence_reasons.join(' • ')}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
