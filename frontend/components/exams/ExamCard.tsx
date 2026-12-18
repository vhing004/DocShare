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
    <article className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 shadow-sm transition hover:border-accent hover:shadow-md">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-accent-ink">
            {SUBJECT_LABELS[exam.subject] || exam.subject}
          </span>
          <span className="rounded-full bg-subtle px-2.5 py-0.5 text-ink">
            {GRADE_LABELS[exam.grade] || exam.grade}
          </span>
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700">
            {DIFFICULTY_LABELS[exam.difficulty] || exam.difficulty}
          </span>
          {exam.year && (
            <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-ink-muted">
              {exam.year}
            </span>
          )}
        </div>

        <div>
          <Link
            href={`/exams/${exam.id}`}
            className="line-clamp-2 text-base font-bold text-ink underline-offset-4 hover:underline"
          >
            {exam.title}
          </Link>
          {exam.description && (
            <p className="mt-1 line-clamp-2 text-xs text-ink-muted">{exam.description}</p>
          )}
        </div>
      </div>

      <div className="mt-4 space-y-3 border-t border-line pt-3">
        <div className="grid grid-cols-4 gap-2 text-center text-xs text-ink-muted">
          <div className="flex flex-col items-center rounded-lg bg-subtle py-1.5">
            <FileText className="mb-0.5 h-3.5 w-3.5 text-ink" />
            <span className="font-mono font-semibold text-ink">{exam.question_count}</span>
            <span className="text-[11px] text-ink-muted">Câu</span>
          </div>
          <div className="flex flex-col items-center rounded-lg bg-subtle py-1.5">
            <Clock className="mb-0.5 h-3.5 w-3.5 text-emerald-600" />
            <span className="font-mono font-semibold text-ink">{exam.duration_minutes}p</span>
            <span className="text-[11px] text-ink-muted">Phút</span>
          </div>
          <div className="flex flex-col items-center rounded-lg bg-subtle py-1.5">
            <Users className="mb-0.5 h-3.5 w-3.5 text-ink" />
            <span className="font-mono font-semibold text-ink">{exam.attempt_count}</span>
            <span className="text-[11px] text-ink-muted">Lượt</span>
          </div>
          <div className="flex flex-col items-center rounded-lg bg-subtle py-1.5">
            <Trophy className="mb-0.5 h-3.5 w-3.5 text-amber-500" />
            <span className="font-mono font-semibold text-ink">
              {exam.average_score !== null ? exam.average_score.toFixed(1) : '—'}
            </span>
            <span className="text-[11px] text-ink-muted">Điểm TB</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="truncate text-ink-muted">
            Bởi{' '}
            <Link
              href={`/users/${exam.owner.id}`}
              className="font-medium text-ink underline-offset-4 hover:underline"
            >
              {exam.owner.display_name || 'Thành viên'}
            </Link>
          </span>
          <Link
            href={`/exams/${exam.id}`}
            className="shrink-0 rounded-lg bg-accent px-3 py-1.5 font-semibold text-accent-ink transition hover:bg-accent-hover"
          >
            Xem &amp; Làm bài
          </Link>
        </div>
      </div>
    </article>
  )
}
