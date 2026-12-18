'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BookOpen, ChevronLeft, ChevronRight, FilePlus2, Loader2 } from 'lucide-react'
import { ExamCard } from '@/components/exams/ExamCard'
import { ExamFilters } from '@/components/exams/ExamFilters'
import { ExamSearchBar } from '@/components/exams/ExamSearchBar'
import { listPublicExams } from '@/lib/exams'
import type { ExamLibraryParams, ExamSortOption, PaginatedResponse, PublishedExam } from '@/types'

interface ExamLibraryClientProps {
  initialData: PaginatedResponse<PublishedExam> | null
  initialParams: ExamLibraryParams
}

function buildUrlQuery(params: ExamLibraryParams): string {
  const sp = new URLSearchParams()
  if (params.q) sp.set('q', params.q)
  if (params.subject) sp.set('subject', params.subject)
  if (params.grade) sp.set('grade', params.grade)
  if (params.difficulty) sp.set('difficulty', params.difficulty)
  if (params.year) sp.set('year', String(params.year))
  if (params.has_explanation) sp.set('has_explanation', 'true')
  if (params.in_questions === false) sp.set('in_questions', 'false')
  if (params.sort && params.sort !== (params.q ? 'relevance' : 'newest')) sp.set('sort', params.sort)
  if (params.page && params.page > 1) sp.set('page', String(params.page))
  const qs = sp.toString()
  return qs ? `/exams?${qs}` : '/exams'
}

export function ExamLibraryClient({ initialData, initialParams }: ExamLibraryClientProps) {
  const router = useRouter()
  const [params, setParams] = useState<ExamLibraryParams>(initialParams)
  const [exams, setExams] = useState<PublishedExam[]>(initialData?.results ?? [])
  const [totalCount, setTotalCount] = useState(initialData?.count ?? 0)
  const [hasNext, setHasNext] = useState(Boolean(initialData?.next))
  const [hasPrev, setHasPrev] = useState(Boolean(initialData?.previous))
  const [loading, setLoading] = useState(!initialData)
  const [error, setError] = useState('')
  const isFirstRender = useRef(true)
  const paramsRef = useRef<ExamLibraryParams>(initialParams)

  useEffect(() => {
    if (isFirstRender.current && initialData) {
      isFirstRender.current = false
      return
    }
    isFirstRender.current = false

    let active = true
    setLoading(true)
    setError('')

    const fetchList = async () => {
      try {
        const data = await listPublicExams(params)
        if (!active) return
        setExams(data.results)
        setTotalCount(data.count)
        setHasNext(Boolean(data.next))
        setHasPrev(Boolean(data.previous))
      } catch {
        if (active) {
          setError('Không thể tải danh sách đề thi. Vui lòng thử lại.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void fetchList()
    return () => {
      active = false
    }
  }, [params, initialData])

  const updateParams = (patch: Partial<ExamLibraryParams>, resetPage = true) => {
    const prev = paramsRef.current
    const next: ExamLibraryParams = {
      ...prev,
      ...patch,
      page: resetPage ? 1 : (patch.page ?? prev.page ?? 1),
    }
    if (!next.q && next.sort === 'relevance') {
      next.sort = 'newest'
    }
    paramsRef.current = next
    setParams(next)
    router.replace(buildUrlQuery(next), { scroll: false })
  }

  const handleResetFilters = () => {
    const prev = paramsRef.current
    const next: ExamLibraryParams = {
      q: prev.q,
      in_questions: prev.in_questions,
      sort: (prev.q ? 'relevance' : 'newest') as ExamSortOption,
      page: 1,
    }
    paramsRef.current = next
    setParams(next)
    router.replace(buildUrlQuery(next), { scroll: false })
  }

  const currentPage = params.page ?? 1

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Thư viện đề thi trắc nghiệm</h1>
          <p className="text-sm text-ink-muted">
            Tìm kiếm thông minh theo tên đề, từ viết tắt hoặc dán trực tiếp nội dung câu hỏi.
          </p>
        </div>

        <Link
          href="/import"
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition hover:bg-accent-hover"
        >
          <FilePlus2 className="h-4 w-4" />
          <span>Nhập đề mới</span>
        </Link>
      </div>

      <div className="space-y-3 rounded-2xl border border-line bg-subtle p-4">
        <ExamSearchBar
          value={params.q || ''}
          inQuestions={params.in_questions !== false}
          onInQuestionsChange={(checked) => updateParams({ in_questions: checked })}
          onSubmit={(q) =>
            updateParams({
              q,
              sort: q ? 'relevance' : params.sort === 'relevance' ? 'newest' : params.sort,
            })
          }
        />

        <ExamFilters
          subject={params.subject || ''}
          grade={params.grade || ''}
          difficulty={params.difficulty || ''}
          year={params.year || ''}
          hasExplanation={Boolean(params.has_explanation)}
          sort={params.sort || (params.q ? 'relevance' : 'newest')}
          hasSearchQuery={Boolean(params.q)}
          onChange={(patch) => updateParams(patch)}
          onReset={handleResetFilters}
        />
      </div>

      <div className="flex items-center justify-between text-sm text-ink-muted">
        <span>
          Tìm thấy <strong className="font-mono text-ink">{totalCount}</strong> đề thi
          {params.q ? ` cho "${params.q}"` : ''}
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-line bg-surface">
          <Loader2 className="h-7 w-7 animate-spin text-ink" />
        </div>
      ) : exams.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-14 text-center">
          <BookOpen className="mx-auto mb-3 h-10 w-10 text-ink-muted" />
          <p className="font-semibold text-ink">Không tìm thấy đề thi phù hợp</p>
          <p className="mt-1 text-sm text-ink-muted">
            Thử đổi từ khóa ngắn hơn, bỏ bớt bộ lọc hoặc nhập đề mới từ PDF/DOCX.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {exams.map((exam) => (
            <ExamCard key={exam.id} exam={exam} />
          ))}
        </div>
      )}

      {(hasPrev || hasNext) && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={!hasPrev || loading}
            onClick={() => updateParams({ page: Math.max(1, currentPage - 1) }, false)}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink hover:bg-subtle disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            Trang trước
          </button>
          <span className="font-mono text-sm font-medium text-ink-muted">Trang {currentPage}</span>
          <button
            type="button"
            disabled={!hasNext || loading}
            onClick={() => updateParams({ page: currentPage + 1 }, false)}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink hover:bg-subtle disabled:opacity-40"
          >
            Trang sau
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  )
}
