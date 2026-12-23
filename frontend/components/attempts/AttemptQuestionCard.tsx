'use client'

import { CheckCircle2, Flag, Loader2, RotateCcw, Sparkles, XCircle } from 'lucide-react'
import { ExplainWithAIButton } from '@/components/ai/ExplainWithAIButton'
import type { AttemptMode, AttemptQuestion } from '@/types'

interface AttemptQuestionCardProps {
  question: AttemptQuestion
  attemptId?: string
  mode: AttemptMode
  checking: boolean
  onSelectAnswer: (questionId: number, answer: string) => void
  onToggleFlag: (questionId: number) => void
  onCheckQuestion: (questionId: number) => void
}

export function AttemptQuestionCard({
  question,
  attemptId,
  mode,
  checking,
  onSelectAnswer,
  onToggleFlag,
  onCheckQuestion,
}: AttemptQuestionCardProps) {
  const isCheckedPractice = mode === 'practice' && question.is_correct !== null

  return (
    <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-lg bg-accent px-3 py-1 font-mono text-sm font-bold text-accent-ink">
          Câu {question.display_index}
        </span>

        <div className="flex items-center gap-2">
          {question.selected_answer && (
            <button
              type="button"
              onClick={() => onSelectAnswer(question.id, '')}
              className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:bg-subtle hover:text-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Bỏ chọn
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleFlag(question.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              question.is_flagged
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : 'border-line bg-surface text-ink-muted hover:bg-subtle hover:text-ink'
            }`}
          >
            <Flag className="h-3.5 w-3.5" />
            {question.is_flagged ? 'Đã đánh dấu xem lại' : 'Xem lại sau'}
          </button>
        </div>
      </div>

      <div className="mb-5 max-w-[72ch] whitespace-pre-wrap text-base leading-relaxed text-ink">
        {question.content}
      </div>

      <div className="space-y-2.5">
        {question.options.map((opt) => {
          const isSelected =
            question.selected_answer.toUpperCase() === opt.label.toUpperCase()
          const isCorrectOption =
            isCheckedPractice &&
            question.correct_answer?.toUpperCase() === opt.label.toUpperCase()

          let optionStyle = 'border-line bg-surface hover:border-accent hover:bg-subtle/60'
          if (isCheckedPractice) {
            if (isCorrectOption) {
              optionStyle = 'border-emerald-400 bg-emerald-50 text-emerald-950'
            } else if (isSelected && !question.is_correct) {
              optionStyle = 'border-red-300 bg-red-50 text-red-950'
            }
          } else if (isSelected) {
            optionStyle = 'border-accent bg-subtle text-ink ring-1 ring-accent'
          }

          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectAnswer(question.id, opt.label)}
              className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition ${optionStyle}`}
            >
              <span
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                  isSelected
                    ? 'bg-accent text-accent-ink'
                    : 'border border-line bg-canvas text-ink'
                }`}
              >
                {opt.label}
              </span>
              <span className="flex-1 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                {opt.content}
              </span>
            </button>
          )
        })}
      </div>

      {mode === 'practice' && (
        <div className="mt-5 border-t border-line pt-4">
          <button
            type="button"
            disabled={!question.selected_answer || checking}
            onClick={() => onCheckQuestion(question.id)}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {checking ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Kiểm tra đáp án
          </button>

          {isCheckedPractice && (
            <div
              className={`mt-4 rounded-xl border p-4 text-sm ${
                question.is_correct
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {question.is_correct ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>Chính xác!</span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-4 w-4 text-red-600" />
                    <span>Chưa đúng. Đáp án đúng là: {question.correct_answer}</span>
                  </>
                )}
              </div>
              {question.explanation && (
                <div className="mt-2 whitespace-pre-wrap text-ink">
                  <span className="font-semibold">Lời giải: </span>
                  {question.explanation}
                </div>
              )}
              <div className="mt-3">
                <ExplainWithAIButton questionId={question.id} attemptId={attemptId} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
