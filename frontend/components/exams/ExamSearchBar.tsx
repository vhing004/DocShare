'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { History, Search, X } from 'lucide-react'
import { GRADE_LABELS, SUBJECT_LABELS } from '@/lib/documents'
import { getExamSuggestions } from '@/lib/exams'
import type { ExamSuggestion } from '@/types'

const HISTORY_KEY = 'docshare_exam_search_history'
const MAX_HISTORY = 6

interface ExamSearchBarProps {
  value: string
  inQuestions: boolean
  onInQuestionsChange: (checked: boolean) => void
  onSubmit: (query: string) => void
}

function readSearchHistory(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : []
  } catch {
    return []
  }
}

function saveSearchHistory(query: string): string[] {
  if (typeof window === 'undefined') return []
  const trimmed = query.trim()
  if (!trimmed) return readSearchHistory()
  const next = [trimmed, ...readSearchHistory().filter((q) => q !== trimmed)].slice(0, MAX_HISTORY)
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
  } catch {
    // Bỏ qua nếu localStorage bị đầy hoặc chặn
  }
  return next
}

export function ExamSearchBar({
  value,
  inQuestions,
  onInQuestionsChange,
  onSubmit,
}: ExamSearchBarProps) {
  const [input, setInput] = useState(value)
  const [focused, setFocused] = useState(false)
  const [suggestions, setSuggestions] = useState<ExamSuggestion[]>([])
  const [history, setHistory] = useState<string[]>([])
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setInput(value)
  }, [value])

  useEffect(() => {
    setHistory(readSearchHistory())
  }, [])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setFocused(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    const trimmed = input.trim()
    if (trimmed.length < 2) {
      setSuggestions([])
      return
    }
    let active = true
    const timer = window.setTimeout(async () => {
      try {
        const res = await getExamSuggestions(trimmed)
        if (active) setSuggestions(res)
      } catch {
        if (active) setSuggestions([])
      }
    }, 250)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [input])

  const triggerSubmit = (query: string) => {
    const trimmed = query.trim()
    if (trimmed) {
      setHistory(saveSearchHistory(trimmed))
    }
    setFocused(false)
    onSubmit(trimmed)
  }

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    triggerSubmit(input)
  }

  const handleClear = () => {
    setInput('')
    setSuggestions([])
    onSubmit('')
  }

  const showDropdown =
    focused && (suggestions.length > 0 || (input.trim().length < 2 && history.length > 0))

  return (
    <div ref={containerRef} className="space-y-2">
      <form onSubmit={handleFormSubmit} className="relative flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            value={input}
            onFocus={() => setFocused(true)}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tìm đề thi không dấu, viết tắt (thpt qg) hoặc dán một đoạn câu hỏi..."
            aria-label="Tìm kiếm đề thi"
            className="w-full rounded-xl border border-line bg-surface py-2.5 pl-10 pr-9 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-ink/10"
          />
          {input && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Xóa từ khóa"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink-muted hover:bg-subtle hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {showDropdown && (
            <div className="absolute left-0 right-0 top-full z-20 mt-1.5 overflow-hidden rounded-xl border border-line bg-surface shadow-lg">
              {suggestions.length > 0 ? (
                <div className="divide-y divide-line">
                  <div className="bg-subtle px-3 py-1.5 text-[11px] font-semibold text-ink-muted">
                    Đề thi gợi ý
                  </div>
                  {suggestions.map((item) => (
                    <Link
                      key={item.id}
                      href={`/exams/${item.id}`}
                      onClick={() => setFocused(false)}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm hover:bg-subtle"
                    >
                      <span className="truncate font-medium text-ink">{item.title}</span>
                      <span className="shrink-0 text-xs text-ink-muted">
                        {SUBJECT_LABELS[item.subject] || item.subject} ·{' '}
                        {GRADE_LABELS[item.grade] || item.grade} · {item.question_count} câu
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div>
                  <div className="bg-subtle px-3 py-1.5 text-[11px] font-semibold text-ink-muted">
                    Tìm kiếm gần đây
                  </div>
                  {history.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        setInput(term)
                        triggerSubmit(term)
                      }}
                      className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-sm text-ink hover:bg-subtle"
                    >
                      <History className="h-3.5 w-3.5 text-ink-muted" />
                      <span className="truncate">{term}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <button
          type="submit"
          className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition hover:bg-accent-hover"
        >
          Tìm kiếm
        </button>
      </form>

      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink-muted">
        <input
          type="checkbox"
          checked={inQuestions}
          onChange={(e) => onInQuestionsChange(e.target.checked)}
          className="h-3.5 w-3.5 rounded border-line accent-[#010002]"
        />
        <span>Tìm cả trong nội dung câu hỏi (khi từ khóa từ 8 ký tự trở lên)</span>
      </label>
    </div>
  )
}
