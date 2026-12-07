'use client'

import { Flag } from 'lucide-react'
import type { AttemptMode, AttemptQuestion } from '@/types'

interface QuestionPaletteProps {
  questions: AttemptQuestion[]
  activeIndex: number
  mode: AttemptMode
  onSelectQuestion: (index: number) => void
}

export function QuestionPalette({
  questions,
  activeIndex,
  mode,
  onSelectQuestion,
}: QuestionPaletteProps) {
  const answeredCount = questions.filter((q) => q.selected_answer.trim().length > 0).length
  const flaggedCount = questions.filter((q) => q.is_flagged).length

  return (
    <div className="rounded-2xl border border-slate-200 bg-surface p-4 shadow-sm dark:border-slate-800">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Bảng câu hỏi</h2>
        <span className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
          {answeredCount}/{questions.length} đã làm
        </span>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {questions.map((q, idx) => {
          const isCurrent = idx === activeIndex
          const isAnswered = q.selected_answer.trim().length > 0

          let colorClass =
            'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
          if (mode === 'practice' && q.is_correct === true) {
            colorClass =
              'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
          } else if (mode === 'practice' && q.is_correct === false) {
            colorClass =
              'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
          } else if (isAnswered) {
            colorClass =
              'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
          }

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onSelectQuestion(idx)}
              className={`relative flex h-9 items-center justify-center rounded-lg border font-mono text-xs font-semibold transition ${colorClass} ${
                isCurrent
                  ? 'ring-2 ring-blue-600 ring-offset-1 dark:ring-blue-400 dark:ring-offset-slate-900'
                  : ''
              }`}
            >
              {q.display_index}
              {q.is_flagged && (
                <span
                  className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900"
                  title="Đánh dấu xem lại"
                />
              )}
            </button>
          )
        })}
      </div>

      <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border border-blue-300 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/60" />
            Đã trả lời
          </span>
          <span className="font-mono">{answeredCount}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900" />
            Chưa làm
          </span>
          <span className="font-mono">{questions.length - answeredCount}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <Flag className="h-3 w-3 text-amber-500" />
            Xem lại sau
          </span>
          <span className="font-mono">{flaggedCount}</span>
        </div>
      </div>
    </div>
  )
}
