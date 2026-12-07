'use client'

import { CheckCircle2, Flag, Loader2, RotateCcw, Sparkles, XCircle } from 'lucide-react'
import type { AttemptMode, AttemptQuestion } from '@/types'

interface AttemptQuestionCardProps {
  question: AttemptQuestion
  mode: AttemptMode
  checking: boolean
  onSelectAnswer: (questionId: number, answer: string) => void
  onToggleFlag: (questionId: number) => void
  onCheckQuestion: (questionId: number) => void
}

export function AttemptQuestionCard({
  question,
  mode,
  checking,
  onSelectAnswer,
  onToggleFlag,
  onCheckQuestion,
}: AttemptQuestionCardProps) {
  const isCheckedPractice = mode === 'practice' && question.is_correct !== null

  return (
    <div className="rounded-2xl border border-slate-200 bg-surface p-6 shadow-sm dark:border-slate-800">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-lg bg-blue-50 px-3 py-1 font-mono text-sm font-bold text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
          Câu {question.display_index}
        </span>

        <div className="flex items-center gap-2">
          {question.selected_answer && (
            <button
              type="button"
              onClick={() => onSelectAnswer(question.id, '')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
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
                ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Flag className="h-3.5 w-3.5" />
            {question.is_flagged ? 'Đã đánh dấu xem lại' : 'Xem lại sau'}
          </button>
        </div>
      </div>

      <div className="mb-5 max-w-[72ch] whitespace-pre-wrap text-base leading-relaxed text-slate-900 dark:text-slate-100">
        {question.content}
      </div>

      <div className="space-y-2.5">
        {question.options.map((opt) => {
          const isSelected =
            question.selected_answer.toUpperCase() === opt.label.toUpperCase()
          const isCorrectOption =
            isCheckedPractice &&
            question.correct_answer?.toUpperCase() === opt.label.toUpperCase()

          let optionStyle =
            'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-900/70 dark:hover:border-blue-500/60 dark:hover:bg-slate-800'
          if (isCheckedPractice) {
            if (isCorrectOption) {
              optionStyle =
                'border-emerald-400 bg-emerald-50 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-100'
            } else if (isSelected && !question.is_correct) {
              optionStyle =
                'border-red-300 bg-red-50 text-red-950 dark:border-red-800 dark:bg-red-950/50 dark:text-red-100'
            }
          } else if (isSelected) {
            optionStyle =
              'border-blue-600 bg-blue-50 text-blue-950 ring-1 ring-blue-600 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-100 dark:ring-blue-500'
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
                    ? 'bg-blue-700 text-white dark:bg-blue-600'
                    : 'border border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {opt.label}
              </span>
              <span className="flex-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                {opt.content}
              </span>
            </button>
          )
        })}
      </div>

      {mode === 'practice' && (
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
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
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                  : 'border-red-200 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {question.is_correct ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Chính xác!</span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                    <span>Chưa đúng. Đáp án đúng là: {question.correct_answer}</span>
                  </>
                )}
              </div>
              {question.explanation && (
                <div className="mt-2 whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                  <span className="font-semibold">Lời giải: </span>
                  {question.explanation}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
