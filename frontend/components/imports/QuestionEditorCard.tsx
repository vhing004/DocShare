'use client'

import {
  ArrowDown,
  ArrowUp,
  Check,
  EyeOff,
  Loader2,
  Merge,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { getConfidenceBadge, type ParsedQuestionWritePayload } from '@/lib/imports'
import type { ParsedQuestion, ParsedQuestionOption } from '@/types'

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F']

export type QuestionSaveState = 'idle' | 'saving' | 'saved' | 'error'

interface QuestionEditorCardProps {
  question: ParsedQuestion
  displayIndex: number
  isSelected: boolean
  canMoveUp: boolean
  canMoveDown: boolean
  canMergeNext: boolean
  saveState?: QuestionSaveState
  onSelect: () => void
  onChange: (questionId: number, patch: ParsedQuestionWritePayload) => void
  onToggleSkip: (questionId: number, nextSkipped: boolean) => void
  onMergeNext: (questionId: number) => void
  onMove: (questionId: number, direction: 'up' | 'down') => void
  onAddAfter: (questionId: number) => void
  onDelete: (questionId: number) => void
}

export function QuestionEditorCard({
  question,
  displayIndex,
  isSelected,
  canMoveUp,
  canMoveDown,
  canMergeNext,
  saveState = 'idle',
  onSelect,
  onChange,
  onToggleSkip,
  onMergeNext,
  onMove,
  onAddAfter,
  onDelete,
}: QuestionEditorCardProps) {
  const badge = getConfidenceBadge(question.confidence_level)

  const handleOptionContentChange = (optIndex: number, nextContent: string) => {
    const nextOptions = question.options.map((opt, idx) =>
      idx === optIndex ? { label: opt.label, content: nextContent } : { label: opt.label, content: opt.content }
    )
    onChange(question.id, { options: nextOptions })
  }

  const handleAddOption = () => {
    if (question.options.length >= OPTION_LABELS.length) return
    const nextLabel = OPTION_LABELS[question.options.length]
    const nextOptions = [
      ...question.options.map((opt) => ({ label: opt.label, content: opt.content })),
      { label: nextLabel, content: '' },
    ]
    onChange(question.id, { options: nextOptions })
  }

  const handleRemoveOption = (optIndex: number) => {
    if (question.options.length <= 2) return
    const filtered: ParsedQuestionOption[] = question.options.filter((_, idx) => idx !== optIndex)
    const relabeled = filtered.map((opt, idx) => ({
      label: OPTION_LABELS[idx] ?? opt.label,
      content: opt.content,
    }))
    // Follow the selected option when labels shift after a deletion.
    const selectedIndex = filtered.findIndex((opt) => opt.label === question.correct_answer)
    const nextCorrect = relabeled[selectedIndex]?.label ?? ''
    onChange(question.id, { options: relabeled, correct_answer: nextCorrect })
  }

  return (
    <div
      onClick={onSelect}
      className={`rounded-xl border bg-white p-4 shadow-sm transition ${
        question.is_skipped
          ? 'border-gray-200 bg-gray-50/70 opacity-70'
          : isSelected
            ? 'border-blue-500 ring-2 ring-blue-100'
            : 'border-gray-200 hover:border-gray-300'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-gray-900">Câu {displayIndex}</span>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.className}`}>
            {badge.label} ({Math.round(question.confidence_score * 100)}%)
          </span>
          {question.source_page && (
            <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
              Trang {question.source_page}
            </span>
          )}
          {question.is_skipped && (
            <span className="rounded bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-700">
              Đã bỏ qua
            </span>
          )}
          {saveState === 'saving' && (
            <span className="inline-flex items-center gap-1 text-xs text-blue-600">
              <Loader2 className="h-3 w-3 animate-spin" />
              Đang lưu...
            </span>
          )}
          {saveState === 'saved' && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
              <Check className="h-3 w-3" />
              Đã lưu
            </span>
          )}
          {saveState === 'error' && (
            <span className="text-xs font-medium text-red-600">Lỗi lưu tự động</span>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            disabled={!canMoveUp}
            onClick={() => onMove(question.id, 'up')}
            title="Di chuyển lên"
            className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800 disabled:opacity-30"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!canMoveDown}
            onClick={() => onMove(question.id, 'down')}
            title="Di chuyển xuống"
            className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800 disabled:opacity-30"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onAddAfter(question.id)}
            title="Thêm câu mới ngay sau câu này"
            className="rounded p-1.5 text-gray-500 hover:bg-blue-50 hover:text-blue-600"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!canMergeNext}
            onClick={() => onMergeNext(question.id)}
            title="Gộp với câu kế tiếp"
            className="rounded p-1.5 text-gray-500 hover:bg-amber-50 hover:text-amber-700 disabled:opacity-30"
          >
            <Merge className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onToggleSkip(question.id, !question.is_skipped)}
            title={question.is_skipped ? 'Khôi phục câu này' : 'Bỏ qua câu này'}
            className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
          >
            {question.is_skipped ? <RotateCcw className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => onDelete(question.id)}
            title="Xóa câu hỏi"
            className="rounded p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Lý do tin cậy */}
      {!question.is_skipped &&
        question.confidence_level !== 'high' &&
        question.confidence_reasons.length > 0 && (
          <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {question.confidence_reasons.join(' • ')}
          </div>
        )}

      {/* Nội dung câu hỏi */}
      <div className="mt-3">
        <label className="mb-1 block text-xs font-medium text-gray-600">Nội dung câu hỏi</label>
        <textarea
          rows={3}
          value={question.content}
          onChange={(e) => onChange(question.id, { content: e.target.value })}
          placeholder="Nhập nội dung câu hỏi..."
          className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
        />
      </div>

      {/* Danh sách phương án */}
      <div className="mt-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-gray-600">
            Phương án & đáp án đúng (chọn nút tròn)
          </span>
          {question.options.length < OPTION_LABELS.length && (
            <button
              type="button"
              onClick={handleAddOption}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm phương án
            </button>
          )}
        </div>

        {question.options.map((opt, idx) => {
          const isCorrect =
            question.correct_answer.toUpperCase() === opt.label.toUpperCase()
          return (
            <div key={`${question.id}-${opt.label}-${idx}`} className="flex items-center gap-2">
              <input
                type="radio"
                name={`correct-${question.id}`}
                checked={isCorrect}
                onChange={() => onChange(question.id, { correct_answer: opt.label })}
                aria-label={`Chọn đáp án ${opt.label} cho câu ${displayIndex}`}
                className="h-4 w-4 cursor-pointer text-emerald-600 focus:ring-emerald-500"
              />
              <span
                className={`w-6 text-center text-xs font-bold ${
                  isCorrect ? 'text-emerald-700' : 'text-gray-600'
                }`}
              >
                {opt.label}.
              </span>
              <input
                type="text"
                value={opt.content}
                onChange={(e) => handleOptionContentChange(idx, e.target.value)}
                placeholder={`Nội dung phương án ${opt.label}`}
                className={`flex-1 rounded-lg border px-2.5 py-1.5 text-sm focus:outline-none ${
                  isCorrect
                    ? 'border-emerald-400 bg-emerald-50/40 text-gray-900 focus:border-emerald-500'
                    : 'border-gray-200 text-gray-900 focus:border-blue-500'
                }`}
              />
              {question.options.length > 2 && (
                <button
                  type="button"
                  onClick={() => handleRemoveOption(idx)}
                  title={`Xóa phương án ${opt.label}`}
                  className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )
        })}
      </div>

      {/* Lời giải */}
      <div className="mt-3">
        <label className="mb-1 block text-xs font-medium text-gray-600">
          Lời giải thích (tùy chọn)
        </label>
        <textarea
          rows={2}
          value={question.explanation}
          onChange={(e) => onChange(question.id, { explanation: e.target.value })}
          placeholder="Nhập lời giải hoặc gợi ý cho học sinh..."
          className="w-full rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-800 focus:border-blue-500 focus:outline-none"
        />
      </div>
    </div>
  )
}
