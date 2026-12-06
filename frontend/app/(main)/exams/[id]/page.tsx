import type { Metadata } from 'next'
import { ExamInteractivePanel } from '@/components/exams/ExamInteractivePanel'
import { RelatedExams } from '@/components/exams/RelatedExams'
import { GRADE_LABELS, SUBJECT_LABELS } from '@/lib/documents'
import { fetchExamDetailServer, fetchRelatedExamsServer } from '@/lib/exams'

interface ExamDetailPageProps {
  params: { id: string }
}

export async function generateMetadata({ params }: ExamDetailPageProps): Promise<Metadata> {
  const exam = await fetchExamDetailServer(params.id)
  if (!exam) {
    return {
      title: 'Chi tiết đề thi | DocShare',
      description: 'Làm bài trắc nghiệm trực tuyến và xem lời giải chi tiết trên DocShare.',
    }
  }

  const subjectLabel = SUBJECT_LABELS[exam.subject] || exam.subject
  const gradeLabel = GRADE_LABELS[exam.grade] || exam.grade
  const description =
    exam.description?.trim() ||
    `Đề thi ${subjectLabel} (${gradeLabel}) gồm ${exam.question_count} câu hỏi, thời gian ${exam.duration_minutes} phút.`

  return {
    title: `${exam.title} | DocShare`,
    description,
    openGraph: {
      title: exam.title,
      description,
      type: 'article',
    },
  }
}

export default async function ExamDetailPage({ params }: ExamDetailPageProps) {
  const [initialExam, relatedExams] = await Promise.all([
    fetchExamDetailServer(params.id),
    fetchRelatedExamsServer(params.id),
  ])

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <ExamInteractivePanel examId={params.id} initialExam={initialExam} />
      <RelatedExams exams={relatedExams} />
    </div>
  )
}
