'use client'

import { useState } from 'react'
import { AlertCircle, ChevronDown, ChevronUp, Loader2, Sparkles } from 'lucide-react'
import { isAxiosError } from 'axios'
import { explainQuestion } from '@/lib/ai'
import type { AIExplainResponse, AIExplanationSource } from '@/types'

interface ExplainWithAIButtonProps {
  questionId: number
  attemptId?: string
  compact?: boolean
}

const SOURCE_LABELS: Record<AIExplanationSource, { text: string; className: string }> = {
  question_db: {
    text: 'Lời giải sẵn có',
    className: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  cache: {
    text: 'Từ bộ nhớ đệm',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  ai: {
    text: 'AI vừa tạo',
    className: 'bg-purple-50 text-purple-700 border-purple-200',
  },
}

export function ExplainWithAIButton({
  questionId,
  attemptId,
  compact = false,
}: ExplainWithAIButtonProps) {
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [result, setResult] = useState<AIExplainResponse | null>(null)
  const [error, setError] = useState('')

  const handleClick = async () => {
    if (result) {
      setOpen((prev) => !prev)
      return
    }
    setLoading(true)
    setError('')
    try {
      const data = await explainQuestion({
        question_id: questionId,
        ...(attemptId ? { attempt_id: attemptId } : {}),
      })
      setResult(data)
      setOpen(true)
    } catch (err) {
      if (isAxiosError(err)) {
        const detail = err.response?.data?.detail
        if (typeof detail === 'string' && detail.trim()) {
          setError(detail)
        } else if (err.response?.status === 429) {
          setError('Bạn thao tác quá nhanh hoặc đã hết hạn mức AI hôm nay. Vui lòng thử lại sau.')
        } else if (err.response?.status === 503) {
          setError('Tính năng AI hiện chưa được cấu hình. Vui lòng thử lại sau.')
        } else {
          setError('Không thể tạo lời giải AI lúc này. Vui lòng thử lại.')
        }
      } else {
        setError('Không thể kết nối tới dịch vụ AI. Vui lòng thử lại.')
      }
      setOpen(true)
    } finally {
      setLoading(false)
    }
  }

  const badge = result ? SOURCE_LABELS[result.source] : null

  return (
    <div className={compact ? 'inline-block w-full' : 'w-full'}>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={handleClick}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-medium text-purple-700 transition hover:bg-purple-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          <span>
            {loading
              ? 'Đang giải thích...'
              : result
                ? open
                  ? 'Ẩn giải thích AI'
                  : 'Xem giải thích AI'
                : 'Giải thích bằng AI'}
          </span>
          {result &&
            (open ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            ))}
        </button>
      </div>

      {open && error && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-xs text-amber-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{error}</span>
        </div>
      )}

      {open && result && (
        <div className="mt-3 rounded-xl border border-purple-200 bg-purple-50/50 p-4 text-left text-sm text-ink">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-purple-900">
              <Sparkles className="h-4 w-4 text-purple-600" />
              Giải thích AI
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {badge && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                >
                  {badge.text}
                </span>
              )}
              {result.quota.daily_limit > 0 && (
                <span className="text-[11px] text-ink-muted">
                  Còn {result.quota.remaining.toLocaleString('vi-VN')} token hôm nay
                </span>
              )}
            </div>
          </div>
          <div className="whitespace-pre-wrap leading-relaxed text-ink">{result.explanation}</div>
        </div>
      )}
    </div>
  )
}
