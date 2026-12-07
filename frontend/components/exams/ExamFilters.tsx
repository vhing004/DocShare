'use client'

import { RotateCcw } from 'lucide-react'
import { GRADE_OPTIONS, SUBJECT_OPTIONS } from '@/lib/documents'
import { DIFFICULTY_OPTIONS, EXAM_SORT_OPTIONS } from '@/lib/exams'
import type { DocumentGrade, DocumentSubject, ExamDifficulty, ExamSortOption } from '@/types'

interface ExamFiltersProps {
  subject: DocumentSubject | ''
  grade: DocumentGrade | ''
  difficulty: ExamDifficulty | ''
  year: number | ''
  hasExplanation: boolean
  sort: ExamSortOption
  hasSearchQuery: boolean
  onChange: (patch: {
    subject?: DocumentSubject | ''
    grade?: DocumentGrade | ''
    difficulty?: ExamDifficulty | ''
    year?: number | ''
    has_explanation?: boolean
    sort?: ExamSortOption
  }) => void
  onReset: () => void
}

const CURRENT_YEAR = new Date().getFullYear()
const YEAR_OPTIONS = Array.from({ length: 8 }, (_, idx) => CURRENT_YEAR - idx)

export function ExamFilters({
  subject,
  grade,
  difficulty,
  year,
  hasExplanation,
  sort,
  hasSearchQuery,
  onChange,
  onReset,
}: ExamFiltersProps) {
  const hasActiveFilter = Boolean(subject || grade || difficulty || year || hasExplanation)

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-surface p-4 dark:border-slate-800">
      <select
        aria-label="Lọc theo môn học"
        value={subject}
        onChange={(e) => onChange({ subject: e.target.value as DocumentSubject | '' })}
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <option value="">Tất cả môn học</option>
        {SUBJECT_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      <select
        aria-label="Lọc theo khối lớp"
        value={grade}
        onChange={(e) => onChange({ grade: e.target.value as DocumentGrade | '' })}
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <option value="">Tất cả khối lớp</option>
        {GRADE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      <select
        aria-label="Lọc theo độ khó"
        value={difficulty}
        onChange={(e) => onChange({ difficulty: e.target.value as ExamDifficulty | '' })}
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <option value="">Mọi độ khó</option>
        {DIFFICULTY_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      <select
        aria-label="Lọc theo năm"
        value={year}
        onChange={(e) => onChange({ year: e.target.value ? Number(e.target.value) : '' })}
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <option value="">Mọi năm</option>
        {YEAR_OPTIONS.map((y) => (
          <option key={y} value={y}>
            Năm {y}
          </option>
        ))}
      </select>

      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
        <input
          type="checkbox"
          checked={hasExplanation}
          onChange={(e) => onChange({ has_explanation: e.target.checked })}
          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-800"
        />
        <span>Có lời giải</span>
      </label>

      <div className="ml-auto flex items-center gap-2">
        <select
          aria-label="Sắp xếp kết quả"
          value={sort}
          onChange={(e) => onChange({ sort: e.target.value as ExamSortOption })}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          {EXAM_SORT_OPTIONS.filter((opt) => hasSearchQuery || opt.value !== 'relevance').map(
            (opt) => (
              <option key={opt.value} value={opt.value}>
                Sắp xếp: {opt.label}
              </option>
            )
          )}
        </select>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Xóa lọc</span>
          </button>
        )}
      </div>
    </div>
  )
}
