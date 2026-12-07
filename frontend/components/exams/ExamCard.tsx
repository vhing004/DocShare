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
    <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm transition hover:border-blue-400 hover:shadow-md dark:border-slate-800 dark:hover:border-blue-500/60">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
            {SUBJECT_LABELS[exam.subject] || exam.subject}
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {GRADE_LABELS[exam.grade] || exam.grade}
          </span>
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
            {DIFFICULTY_LABELS[exam.difficulty] || exam.difficulty}
          </span>
          {exam.year && (
            <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300">
              {exam.year}
            </span>
          )}
        </div>

        <div>
          <Link
            href={`/exams/${exam.id}`}
            className="line-clamp-2 text-base font-bold text-slate-900 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-400"
          >
            {exam.title}
          </Link>
          {exam.description && (
            <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
              {exam.description}
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
        <div className="grid grid-cols-4 gap-2 text-center text-xs text-slate-600 dark:text-slate-300">
          <div className="flex flex-col items-center rounded-lg bg-slate-50 py-1.5 dark:bg-slate-800/70">
            <FileText className="mb-0.5 h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {exam.question_count}
            </span>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">Câu</span>
          </div>
          <div className="flex flex-col items-center rounded-lg bg-slate-50 py-1.5 dark:bg-slate-800/70">
            <Clock className="mb-0.5 h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {exam.duration_minutes}p
            </span>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">Phút</span>
          </div>
          <div className="flex flex-col items-center rounded-lg bg-slate-50 py-1.5 dark:bg-slate-800/70">
            <Users className="mb-0.5 h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {exam.attempt_count}
            </span>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">Lượt</span>
          </div>
          <div className="flex flex-col items-center rounded-lg bg-slate-50 py-1.5 dark:bg-slate-800/70">
            <Trophy className="mb-0.5 h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {exam.average_score !== null ? exam.average_score.toFixed(1) : '—'}
            </span>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">Điểm TB</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="truncate text-slate-500 dark:text-slate-400">
            Bởi{' '}
            <strong className="font-medium text-slate-700 dark:text-slate-200">
              {exam.owner.display_name}
            </strong>
          </span>
          <Link
            href={`/exams/${exam.id}`}
            className="shrink-0 rounded-lg bg-blue-700 px-3 py-1.5 font-semibold text-white transition hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            Xem &amp; Làm bài
          </Link>
        </div>
      </div>
    </article>
  )
}
