import type { Metadata } from 'next'
import { ExamLibraryClient } from '@/components/exams/ExamLibraryClient'
import { fetchPublicExamsServer } from '@/lib/exams'
import type {
  DocumentGrade,
  DocumentSubject,
  ExamDifficulty,
  ExamLibraryParams,
  ExamSortOption,
} from '@/types'

export const metadata: Metadata = {
  title: 'Thư viện đề thi trắc nghiệm | DocShare',
  description:
    'Tìm kiếm và luyện tập hàng ngàn đề thi trắc nghiệm THPT, THCS theo môn học, khối lớp và độ khó.',
}

interface ExamsPageProps {
  searchParams: Record<string, string | string[] | undefined>
}

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] || ''
  return value || ''
}

export default async function ExamsLibraryPage({ searchParams }: ExamsPageProps) {
  const q = firstParam(searchParams.q).trim()
  const subject = firstParam(searchParams.subject) as DocumentSubject | ''
  const grade = firstParam(searchParams.grade) as DocumentGrade | ''
  const difficulty = firstParam(searchParams.difficulty) as ExamDifficulty | ''
  const yearStr = firstParam(searchParams.year)
  const year = yearStr && /^\d+$/.test(yearStr) ? Number(yearStr) : ''
  const hasExplanation = firstParam(searchParams.has_explanation) === 'true'
  const inQuestions = firstParam(searchParams.in_questions) !== 'false'
  const sort = (firstParam(searchParams.sort) ||
    (q ? 'relevance' : 'newest')) as ExamSortOption
  const pageStr = firstParam(searchParams.page)
  const page = pageStr && /^\d+$/.test(pageStr) ? Math.max(1, Number(pageStr)) : 1

  const initialParams: ExamLibraryParams = {
    q: q || undefined,
    subject,
    grade,
    difficulty,
    year,
    has_explanation: hasExplanation,
    in_questions: inQuestions,
    sort,
    page,
  }

  const initialData = await fetchPublicExamsServer(initialParams)

  return <ExamLibraryClient initialData={initialData} initialParams={initialParams} />
}
