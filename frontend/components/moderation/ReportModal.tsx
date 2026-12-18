'use client'

import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Flag, Loader2, X } from 'lucide-react'
import { isAxiosError } from 'axios'
import { useAuth } from '@/components/auth/AuthProvider'
import { createReport, REPORT_REASON_OPTIONS } from '@/lib/moderation'
import type { ReportReason, ReportTargetType } from '@/types'

interface ReportButtonProps {
  targetType: ReportTargetType
  targetId: string
  targetLabel?: string
  className?: string
  compact?: boolean
}

export function ReportButton({
  targetType,
  targetId,
  targetLabel,
  className = '',
  compact = false,
}: ReportButtonProps) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<ReportReason>('misleading')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const handleOpen = () => {
    setError('')
    setSuccessMsg('')
    setOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      const res = await createReport({
        target_type: targetType,
        target_id: targetId,
        reason,
        description,
      })
      setSuccessMsg(
        res.auto_hidden
          ? 'Đã ghi nhận báo cáo. Nội dung đã được tạm ẩn để chờ kiểm duyệt.'
          : 'Đã gửi báo cáo thành công. Cảm ơn bạn đã đóng góp!'
      )
      setDescription('')
    } catch (err) {
      if (isAxiosError(err)) {
        const data = err.response?.data
        const detail =
          (typeof data?.detail === 'string' && data.detail) ||
          (Array.isArray(data?.non_field_errors) && data.non_field_errors[0]) ||
          (Array.isArray(data) && data[0])
        setError(detail || 'Không thể gửi báo cáo lúc này.')
      } else {
        setError('Không thể gửi báo cáo lúc này.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className={
          className ||
          'inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-muted transition hover:border-red-300 hover:text-red-600'
        }
        title="Báo cáo vi phạm"
      >
        <Flag className="h-3.5 w-3.5" />
        {!compact && <span>Báo cáo</span>}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-500" />
                <h3 id="report-modal-title" className="text-base font-semibold text-ink">
                  Báo cáo vi phạm
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-subtle hover:text-ink"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {targetLabel && (
              <p className="mb-3 truncate rounded-lg bg-subtle px-3 py-2 text-xs text-ink-muted">
                Đối tượng: <span className="font-medium text-ink">{targetLabel}</span>
              </p>
            )}

            {!user ? (
              <p className="text-sm text-ink-muted">
                Vui lòng đăng nhập và xác thực email để gửi báo cáo vi phạm.
              </p>
            ) : successMsg ? (
              <div className="space-y-4">
                <div className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-full rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-ink hover:bg-accent-hover"
                >
                  Đóng
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ink">
                    Lý do báo cáo
                  </label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value as ReportReason)}
                    className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                  >
                    {REPORT_REASON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ink">
                    Mô tả chi tiết (không bắt buộc)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Nêu rõ vấn đề gặp phải (ví dụ: câu bị sai đáp án, vi phạm bản quyền...)"
                    className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                  />
                </div>

                {error && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-lg border border-line px-3.5 py-2 text-sm font-medium text-ink hover:bg-subtle"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Gửi báo cáo</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  )
}
