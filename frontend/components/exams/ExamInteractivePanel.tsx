'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  History,
  Loader2,
  Play,
  Shuffle,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { GRADE_LABELS, SUBJECT_LABELS } from '@/lib/documents'
import { DIFFICULTY_LABELS, getExamDetail } from '@/lib/exams'
import { formatDurationSeconds, listMyAttempts, startAttempt } from '@/lib/attempts'
import type { AttemptMode, AttemptSummary, PublishedExam } from '@/types'

interface ExamInteractivePanelProps {
  examId: string
  initialExam: PublishedExam | null
}

export function ExamInteractivePanel({ examId, initialExam }: ExamInteractivePanelProps) {
  const router = useRouter()
  const { user, isLoading: authLoading } = useAuth()

  const [exam, setExam] = useState<PublishedExam | null>(initialExam)
  const [myAttempts, setMyAttempts] = useState<AttemptSummary[]>([])
  const [loading, setLoading] = useState(!initialExam)
  const [error, setError] = useState('')
  const [startingMode, setStartingMode] = useState<AttemptMode | null>(null)

  useEffect(() => {
    if (authLoading) return
    let active = true

    const fetchClientData = async () => {
      try {
        if (!exam) {
          setLoading(true)
          const examData = await getExamDetail(examId)
          if (!active) return
          setExam(examData)
        }

        if (user) {
          const attemptsRes = await listMyAttempts({ exam: examId })
          if (active) {
            setMyAttempts(attemptsRes.results)
          }
        }
      } catch {
        if (active && !exam) {
          setError('Không thể tải thông tin đề thi hoặc bạn không có quyền truy cập.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void fetchClientData()
    return () => {
      active = false
    }
  }, [examId, user, authLoading, exam])

  const handleStart = async (mode: AttemptMode, resume = true) => {
    if (!exam) return
    setStartingMode(mode)
    setError('')
    try {
      const attempt = await startAttempt({ exam_id: exam.id, mode, resume })
      router.push(`/attempt/${attempt.id}`)
    } catch {
      setError('Không thể khởi tạo lượt làm bài. Vui lòng thử lại.')
      setStartingMode(null)
    }
  }

  if (loading && !exam) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    )
  }

  if (!exam) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-center">
        <p className="text-red-600">{error || 'Không tìm thấy đề thi.'}</p>
        <Link
          href="/exams"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại thư viện đề
        </Link>
      </div>
    )
  }

  const activePractice = myAttempts.find(
    (a) => a.mode === 'practice' && a.status === 'in_progress'
  )
  const activeExam = myAttempts.find((a) => a.mode === 'exam' && a.status === 'in_progress')

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/exams"
            className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-blue-600"
          >
            <ArrowLeft className="h-4 w-4" />
            Thư viện đề
          </Link>
          {user && (
            <Link
              href="/attempts/history"
              className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-blue-600"
            >
              <History className="h-4 w-4" />
              Lịch sử làm bài của tôi
            </Link>
          )}
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-blue-700">
                  {SUBJECT_LABELS[exam.subject] || exam.subject}
                </span>
                <span className="rounded-full bg-gray-100 px-2.5 py-1 text-gray-700">
                  {GRADE_LABELS[exam.grade] || exam.grade}
                </span>
                <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">
                  {DIFFICULTY_LABELS[exam.difficulty] || exam.difficulty}
                </span>
                {exam.year && (
                  <span className="rounded-full bg-purple-50 px-2.5 py-1 text-purple-700">
                    Năm {exam.year}
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-bold text-gray-900">{exam.title}</h1>
              {exam.description && <p className="text-sm text-gray-600">{exam.description}</p>}
              <p className="text-xs text-gray-500">
                Người tạo: <span className="font-medium text-gray-700">{exam.owner.display_name}</span>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-gray-50 px-4 py-3 text-center">
                <FileText className="mx-auto mb-1 h-4 w-4 text-blue-600" />
                <div className="text-lg font-bold text-gray-900">{exam.question_count}</div>
                <div className="text-xs text-gray-500">Câu hỏi</div>
              </div>
              <div className="rounded-xl bg-gray-50 px-4 py-3 text-center">
                <Clock className="mx-auto mb-1 h-4 w-4 text-emerald-600" />
                <div className="text-lg font-bold text-gray-900">{exam.duration_minutes}p</div>
                <div className="text-xs text-gray-500">Thời gian</div>
              </div>
              <div className="rounded-xl bg-gray-50 px-4 py-3 text-center">
                <Users className="mx-auto mb-1 h-4 w-4 text-indigo-600" />
                <div className="text-lg font-bold text-gray-900">{exam.attempt_count}</div>
                <div className="text-xs text-gray-500">Lượt làm</div>
              </div>
              <div className="rounded-xl bg-gray-50 px-4 py-3 text-center">
                <Trophy className="mx-auto mb-1 h-4 w-4 text-amber-500" />
                <div className="text-lg font-bold text-gray-900">
                  {exam.average_score !== null ? exam.average_score.toFixed(1) : '—'}
                </div>
                <div className="text-xs text-gray-500">Điểm TB</div>
              </div>
            </div>
          </div>

          {(exam.shuffle_questions || exam.shuffle_options) && (
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-gray-100 pt-3 text-xs text-gray-500">
              <Shuffle className="h-3.5 w-3.5" />
              {exam.shuffle_questions && <span>Có xáo trộn thứ tự câu hỏi</span>}
              {exam.shuffle_options && <span>Có xáo trộn phương án</span>}
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {authLoading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : !user ? (
        <div className="rounded-2xl border border-blue-200 bg-blue-50 p-6 text-center">
          <p className="text-sm font-medium text-blue-900">
            Vui lòng đăng nhập để làm bài, tự động lưu tiến độ và xem kết quả chi tiết.
          </p>
          <Link
            href={`/login?next=/exams/${exam.id}`}
            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Đăng nhập để làm bài
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-700">
                <BookOpen className="h-4 w-4" />
                Chế độ Luyện tập
              </div>
              <p className="text-sm text-gray-600">
                Không giới hạn thời gian. Có thể kiểm tra đáp án và xem lời giải ngay từng câu để
                hiểu bài sâu hơn.
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {activePractice ? (
                <>
                  <Link
                    href={`/attempt/${activePractice.id}`}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <Play className="h-4 w-4" />
                    Tiếp tục bài đang làm
                  </Link>
                  <button
                    type="button"
                    disabled={startingMode !== null}
                    onClick={() => handleStart('practice', false)}
                    className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    Làm lại mới
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={startingMode !== null}
                  onClick={() => handleStart('practice', true)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {startingMode === 'practice' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Bắt đầu luyện tập
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-blue-200 bg-white p-6 shadow-sm">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-700">
                <Clock className="h-4 w-4" />
                Chế độ Thi thử ({exam.duration_minutes} phút)
              </div>
              <p className="text-sm text-gray-600">
                Mô phỏng thi thật với đồng hồ đếm ngược, tự động nộp bài khi hết giờ và chấm điểm
                toàn bài sau khi nộp.
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {activeExam ? (
                <>
                  <Link
                    href={`/attempt/${activeExam.id}`}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    <Play className="h-4 w-4" />
                    Tiếp tục thi thử
                  </Link>
                  <button
                    type="button"
                    disabled={startingMode !== null}
                    onClick={() => handleStart('exam', false)}
                    className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    Làm lại mới
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={startingMode !== null}
                  onClick={() => handleStart('exam', true)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {startingMode === 'exam' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  Bắt đầu thi thử
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {myAttempts.length > 0 && (
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-gray-900">Lịch sử làm bài của bạn</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-2 pr-4">Chế độ</th>
                  <th className="py-2 pr-4">Trạng thái</th>
                  <th className="py-2 pr-4">Điểm</th>
                  <th className="py-2 pr-4">Đúng / Tổng</th>
                  <th className="py-2 pr-4">Thời gian</th>
                  <th className="py-2 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {myAttempts.map((att) => (
                  <tr key={att.id}>
                    <td className="py-3 pr-4 font-medium">
                      {att.mode === 'exam' ? 'Thi thử' : 'Luyện tập'}
                    </td>
                    <td className="py-3 pr-4">
                      {att.status === 'in_progress' ? (
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
                          Đang làm
                        </span>
                      ) : att.status === 'expired' ? (
                        <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
                          Hết giờ
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          Đã nộp
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4 font-bold text-gray-900">
                      {att.score !== null ? att.score.toFixed(2) : '—'}
                    </td>
                    <td className="py-3 pr-4 text-gray-600">
                      {att.correct_count} / {att.total_questions}
                    </td>
                    <td className="py-3 pr-4 text-gray-600">
                      {att.status === 'in_progress'
                        ? '—'
                        : formatDurationSeconds(att.time_spent_seconds)}
                    </td>
                    <td className="py-3 text-right">
                      {att.status === 'in_progress' ? (
                        <Link
                          href={`/attempt/${att.id}`}
                          className="font-medium text-blue-600 hover:underline"
                        >
                          Làm tiếp
                        </Link>
                      ) : (
                        <Link
                          href={`/attempt/${att.id}/result`}
                          className="font-medium text-emerald-600 hover:underline"
                        >
                          Xem kết quả
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
