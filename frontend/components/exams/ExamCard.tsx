import Link from 'next/link'
import { Clock, FileText, Trophy, Users } from 'lucide-react'
import { GRADE_LABELS, SUBJECT_LABELS } from '@/lib/documents'
import { DIFFICULTY_LABELS } from '@/lib/exams'
import type { PublishedExam } from '@/types'

interface ExamCardProps {
  exam: PublishedExam
}

export function ExamCard({ exam }: ExamCardProps) {
  return (
    <article className="flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-blue-300 hover:shadow-md">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-700">
            {SUBJECT_LABELS[exam.subject] || exam.subject}
          </span>
          <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-gray-700">
            {GRADE_LABELS[exam.grade] || exam.grade}
          </span>
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700">
            {DIFFICULTY_LABELS[exam.difficulty] || exam.difficulty}
          </span>
          {exam.year && (
            <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-purple-700">
              {exam.year}
            </span>
          )}
        </div>

        <div>
          <Link
            href={`/exams/${exam.id}`}
            className="line-clamp-2 text-base font-bold text-gray-900 hover:text-blue-600"
          >
            {exam.title}
          </Link>
          {exam.description && (
            <p className="mt-1 line-clamp-2 text-xs text-gray-500">{exam.description}</p>
          )}
        </div>
      </div>

      <div className="mt-4 space-y-3 border-t border-gray-100 pt-3">
        <div className="grid grid-cols-4 gap-2 text-center text-xs text-gray-600">
          <div className="flex flex-col items-center rounded-lg bg-gray-50 py-1.5">
            <FileText className="mb-0.5 h-3.5 w-3.5 text-blue-600" />
            <span className="font-semibold text-gray-900">{exam.question_count}</span>
            <span className="text-[11px] text-gray-400">Câu</span>
          </div>
          <div className="flex flex-col items-center rounded-lg bg-gray-50 py-1.5">
            <Clock className="mb-0.5 h-3.5 w-3.5 text-emerald-600" />
            <span className="font-semibold text-gray-900">{exam.duration_minutes}p</span>
            <span className="text-[11px] text-gray-400">Phút</span>
          </div>
          <div className="flex flex-col items-center rounded-lg bg-gray-50 py-1.5">
            <Users className="mb-0.5 h-3.5 w-3.5 text-indigo-600" />
            <span className="font-semibold text-gray-900">{exam.attempt_count}</span>
            <span className="text-[11px] text-gray-400">Lượt</span>
          </div>
          <div className="flex flex-col items-center rounded-lg bg-gray-50 py-1.5">
            <Trophy className="mb-0.5 h-3.5 w-3.5 text-amber-500" />
            <span className="font-semibold text-gray-900">
              {exam.average_score !== null ? exam.average_score.toFixed(1) : '—'}
            </span>
            <span className="text-[11px] text-gray-400">Điểm TB</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="truncate text-gray-500">
            Bởi <strong className="font-medium text-gray-700">{exam.owner.display_name}</strong>
          </span>
          <Link
            href={`/exams/${exam.id}`}
            className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-700"
          >
            Xem &amp; Làm bài
          </Link>
        </div>
      </div>
    </article>
  )
}
