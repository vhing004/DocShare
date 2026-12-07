import { ExamCard } from '@/components/exams/ExamCard'
import type { PublishedExam } from '@/types'

interface RelatedExamsProps {
  exams: PublishedExam[]
}

export function RelatedExams({ exams }: RelatedExamsProps) {
  if (!exams.length) return null

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Đề thi liên quan</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {exams.map((exam) => (
          <ExamCard key={exam.id} exam={exam} />
        ))}
      </div>
    </section>
  )
}
