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
    <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold text-gray-900">Bảng câu hỏi</h2>
        <span className="text-xs font-medium text-gray-500">
          {answeredCount}/{questions.length} đã làm
        </span>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {questions.map((q, idx) => {
          const isCurrent = idx === activeIndex
          const isAnswered = q.selected_answer.trim().length > 0

          let colorClass = 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
          if (mode === 'practice' && q.is_correct === true) {
            colorClass = 'border-emerald-300 bg-emerald-50 text-emerald-800'
          } else if (mode === 'practice' && q.is_correct === false) {
            colorClass = 'border-red-300 bg-red-50 text-red-800'
          } else if (isAnswered) {
            colorClass = 'border-blue-300 bg-blue-50 text-blue-800'
          }

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onSelectQuestion(idx)}
              className={`relative flex h-9 items-center justify-center rounded-lg border text-xs font-semibold transition ${colorClass} ${
                isCurrent ? 'ring-2 ring-blue-600 ring-offset-1' : ''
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

      <div className="mt-4 space-y-1.5 border-t border-gray-100 pt-3 text-xs text-gray-500">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border border-blue-300 bg-blue-50" />
            Đã trả lời
          </span>
          <span>{answeredCount}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border border-gray-200 bg-white" />
            Chưa làm
          </span>
          <span>{questions.length - answeredCount}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <Flag className="h-3 w-3 text-amber-500" />
            Xem lại sau
          </span>
          <span>{flaggedCount}</span>
        </div>
      </div>
    </div>
  )
}
