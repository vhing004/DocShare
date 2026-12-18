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
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold text-ink">Bảng câu hỏi</h2>
        <span className="font-mono text-xs font-medium text-ink-muted">
          {answeredCount}/{questions.length} đã làm
        </span>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {questions.map((q, idx) => {
          const isCurrent = idx === activeIndex
          const isAnswered = q.selected_answer.trim().length > 0

          let colorClass = 'border-line bg-surface text-ink hover:bg-subtle'
          if (mode === 'practice' && q.is_correct === true) {
            colorClass = 'border-emerald-300 bg-emerald-50 text-emerald-800'
          } else if (mode === 'practice' && q.is_correct === false) {
            colorClass = 'border-red-300 bg-red-50 text-red-800'
          } else if (isAnswered) {
            colorClass = 'border-accent bg-accent text-accent-ink'
          }

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onSelectQuestion(idx)}
              className={`relative flex h-9 items-center justify-center rounded-lg border font-mono text-xs font-semibold transition ${colorClass} ${
                isCurrent ? 'ring-2 ring-accent ring-offset-1 ring-offset-canvas' : ''
              }`}
            >
              {q.display_index}
              {q.is_flagged && (
                <span
                  className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white"
                  title="Đánh dấu xem lại"
                />
              )}
            </button>
          )
        })}
      </div>

      <div className="mt-4 space-y-1.5 border-t border-line pt-3 text-xs text-ink-muted">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border border-accent bg-accent" />
            Đã trả lời
          </span>
          <span className="font-mono">{answeredCount}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border border-line bg-surface" />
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
