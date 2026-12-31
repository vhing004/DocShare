'use client'

import { AdminList, useAdminList } from './AdminList'
import { useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, ExternalLink, XCircle } from 'lucide-react'
import { listModerationExams, reviewModerationExam } from '@/lib/moderation'
import type { PublishedExam } from '@/types'

const load = (page: number) => listModerationExams('pending_review', page)

export function ExamsTab() {
  const list = useAdminList(load)
  const { setError, setNotice, reload } = list
  const [rejectingExam, setRejectingExam] = useState<PublishedExam | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [reviewingExamId, setReviewingExamId] = useState<string | null>(null)

  return (
    <>
      <AdminList list={list}>
        {(pendingExams) => (
          <div className="space-y-3">
            {pendingExams.map((exam) => (
              <div
                key={exam.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-4 shadow-sm"
              >
                <div className="min-w-0 basis-full space-y-1 break-words sm:flex-1">
                  <Link
                    href={`/exams/${exam.id}`}
                    className="block truncate text-base font-semibold text-ink hover:underline"
                  >
                    {exam.title}
                  </Link>
                  <p className="text-xs text-ink-muted">
                    Tác giả: {exam.owner.display_name || 'Ẩn danh'} · {exam.question_count} câu ·{' '}
                    {exam.duration_minutes} phút
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/exams/${exam.id}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Xem đề</span>
                  </Link>
                  <button
                    type="button"
                    disabled={reviewingExamId === exam.id}
                    onClick={async () => {
                      setReviewingExamId(exam.id)
                      setNotice('')
                      setError('')
                      try {
                        await reviewModerationExam(exam.id, 'approve')
                        reload(1)
                        setNotice(`Đã duyệt công khai đề "${exam.title}".`)
                      } catch {
                        setError('Không thể duyệt đề thi.')
                      } finally {
                        setReviewingExamId(null)
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Duyệt công khai</span>
                  </button>
                  <button
                    type="button"
                    disabled={reviewingExamId === exam.id}
                    onClick={() => {
                      setRejectingExam(exam)
                      setRejectReason('')
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Từ chối</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </AdminList>

      {/* Modal từ chối duyệt công khai đề thi */}
      {rejectingExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-xl">
            <h3 className="text-base font-semibold text-ink">
              Từ chối công khai: {rejectingExam.title}
            </h3>
            <p className="mt-1 text-xs text-ink-muted">
              Nhập lý do để tác giả biết cần chỉnh sửa nội dung hoặc đáp án trước khi gửi duyệt lại.
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ví dụ: Còn câu 5 thiếu đáp án hoặc nội dung chưa rõ ràng..."
              className="mt-3 w-full rounded-lg border border-line bg-canvas p-2.5 text-sm text-ink focus:border-accent focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectingExam(null)}
                className="rounded-lg border border-line px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={!rejectReason.trim() || reviewingExamId === rejectingExam.id}
                onClick={async () => {
                  setReviewingExamId(rejectingExam.id)
                  try {
                    await reviewModerationExam(rejectingExam.id, 'reject', rejectReason.trim())
                    reload(1)
                    setNotice(`Đã từ chối đề "${rejectingExam.title}" và trả về riêng tư.`)
                    setRejectingExam(null)
                  } catch {
                    setError('Không thể từ chối đề thi.')
                  } finally {
                    setReviewingExamId(null)
                  }
                }}
                className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                Xác nhận từ chối
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
