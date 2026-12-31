'use client'

import { AdminList, useAdminList } from './AdminList'
import { useState, useCallback } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { CheckCircle2, ExternalLink, Loader2, XCircle } from 'lucide-react'
import {
  listModerationReports,
  processModerationReport,
  REPORT_REASON_OPTIONS,
  REPORT_STATUS_LABELS,
  REPORT_TARGET_LABELS,
  WARNING_SEVERITY_OPTIONS,
} from '@/lib/moderation'
import type { ReportStatus, ReportTargetType, ModerationReport, WarningSeverity } from '@/types'

export function ReportsTab() {
  const params = useSearchParams()
  const reportStatusFilter = (params.get('status') ?? 'active') as ReportStatus | 'active' | 'all'
  const reportTargetFilter = params.get('target_type') as ReportTargetType | null
  const load = useCallback(
    (page: number) =>
      listModerationReports({
        status: reportStatusFilter === 'all' ? undefined : reportStatusFilter,
        target_type: reportTargetFilter || undefined,
        page,
      }),
    [reportStatusFilter, reportTargetFilter]
  )
  const list = useAdminList(load)
  const { navigate, setNotice, setError, reload } = list
  const [selectedReport, setSelectedReport] = useState<ModerationReport | null>(null)
  const [decision, setDecision] = useState<'resolve' | 'dismiss' | 'feedback_author'>('resolve')
  const [deleteContent, setDeleteContent] = useState(false)
  const [resolutionNote, setResolutionNote] = useState('')
  const [warningSeverity, setWarningSeverity] = useState<WarningSeverity | ''>('')
  const [warningDays, setWarningDays] = useState<number>(7)
  const [processing, setProcessing] = useState(false)

  const openProcessModal = (
    report: ModerationReport,
    defaultDecision: 'resolve' | 'dismiss' | 'feedback_author'
  ) => {
    setSelectedReport(report)
    setDecision(defaultDecision)
    setDeleteContent(false)
    setResolutionNote('')
    setWarningSeverity('')
    setWarningDays(7)
    setNotice('')
  }

  const handleProcessSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedReport) return
    setProcessing(true)
    setError('')
    try {
      const res = await processModerationReport(selectedReport.id, {
        decision,
        resolution_note: resolutionNote,
        delete_content: decision === 'resolve' ? deleteContent : false,
        warning_severity: decision === 'resolve' && warningSeverity ? warningSeverity : null,
        warning_days:
          decision === 'resolve' &&
          (warningSeverity === 'temp_ban' || warningSeverity === 'restrict_publish')
            ? warningDays
            : null,
      })
      setNotice(
        `Đã xử lý ${res.closed_count} báo cáo liên quan.${
          res.restored ? ' Đã khôi phục hiển thị.' : ''
        }${res.hidden ? ' Đã ẩn/xóa nội dung vi phạm.' : ''}`
      )
      setSelectedReport(null)
      reload()
    } catch {
      setError('Không thể xử lý báo cáo. Vui lòng thử lại.')
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <select
          aria-label="Trạng thái báo cáo"
          value={reportStatusFilter}
          onChange={(e) => navigate({ status: e.target.value })}
          className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
        >
          <option value="active">Chờ hoặc đang xử lý</option>
          <option value="all">Tất cả trạng thái</option>
          <option value="pending">Chờ xử lý</option>
          <option value="reviewing">Đang xem xét</option>
          <option value="resolved">Đã xử lý (vi phạm)</option>
          <option value="dismissed">Đã bác bỏ</option>
        </select>

        <select
          aria-label="Đối tượng báo cáo"
          value={reportTargetFilter ?? ''}
          onChange={(e) => navigate({ target_type: e.target.value })}
          className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
        >
          <option value="">Tất cả đối tượng</option>
          <option value="exam">Đề thi</option>
          <option value="question">Câu hỏi</option>
          <option value="document">Tài liệu</option>
          <option value="user">Người dùng</option>
        </select>
      </div>
      <AdminList list={list}>
        {(reports) => (
          <div className="space-y-3">
            {reports.map((report) => {
              const isActive = report.status === 'pending' || report.status === 'reviewing'
              const href =
                report.target_type === 'exam'
                  ? `/exams/${report.target_id}`
                  : report.target_type === 'document'
                    ? `/documents/${report.target_id}`
                    : null
              return (
                <div
                  key={report.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm"
                >
                  <div className="min-w-0 basis-full space-y-1.5 break-words sm:flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                      <span className="rounded bg-subtle px-2 py-0.5 text-ink">
                        {REPORT_TARGET_LABELS[report.target_type]}
                      </span>
                      <span className="rounded bg-red-50 px-2 py-0.5 text-red-700">
                        {report.reason_display}
                      </span>
                      <span className="rounded bg-accent px-2 py-0.5 text-accent-ink">
                        {REPORT_STATUS_LABELS[report.status]}
                      </span>
                      {report.auto_hidden_triggered && (
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-800">
                          Đã tự ẩn
                        </span>
                      )}
                      <span className="text-ink-muted">Ưu tiên: {report.priority}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <span>{report.target_summary}</span>
                      {href && (
                        <Link
                          href={href}
                          target="_blank"
                          className="inline-flex items-center gap-1 text-xs font-normal text-ink underline-offset-4 hover:underline"
                        >
                          <span>Xem</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                    {report.description && (
                      <p className="text-xs text-ink-muted">{report.description}</p>
                    )}
                    <p className="text-xs text-ink-muted">
                      Báo cáo bởi {report.reporter_email} •{' '}
                      {new Date(report.created_at).toLocaleString('vi-VN')}
                    </p>
                  </div>

                  {isActive && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openProcessModal(report, 'dismiss')}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Bác bỏ &amp; Khôi phục</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openProcessModal(report, 'feedback_author')}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                      >
                        <span>Gửi góp ý đáp án</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openProcessModal(report, 'resolve')}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Vi phạm &amp; Ẩn/Xóa</span>
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </AdminList>

      {/* Modal xử lý báo cáo */}
      {selectedReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-xl">
            <h3 className="text-base font-semibold text-ink">
              {decision === 'resolve'
                ? 'Xác nhận vi phạm & Ẩn/Xóa nội dung'
                : decision === 'feedback_author'
                  ? 'Gửi góp ý đáp án riêng cho tác giả'
                  : 'Bác bỏ báo cáo & Khôi phục hiển thị'}
            </h3>
            <p className="mt-1 text-xs text-ink-muted">
              Đối tượng: {selectedReport.target_summary} (
              {REPORT_REASON_OPTIONS.find((r) => r.value === selectedReport.reason)?.label ||
                selectedReport.reason}
              )
            </p>

            <form onSubmit={handleProcessSubmit} className="mt-4 space-y-4">
              {decision === 'resolve' && (
                <>
                  <label className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/70 p-2.5 text-xs text-red-800">
                    <input
                      type="checkbox"
                      checked={deleteContent}
                      onChange={(e) => setDeleteContent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded text-red-600"
                    />
                    <span>
                      <strong>Xóa nội dung (vi phạm bảo mật / bản quyền):</strong> Xóa mềm ngay lập
                      tức khỏi hệ thống thay vì chỉ ẩn.
                    </span>
                  </label>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink">
                      Cảnh cáo / Xử phạt người đăng (tùy chọn)
                    </label>
                    <select
                      value={warningSeverity}
                      onChange={(e) => setWarningSeverity(e.target.value as WarningSeverity | '')}
                      className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink"
                    >
                      <option value="">Chỉ ẩn/xóa nội dung (không cảnh cáo)</option>
                      {WARNING_SEVERITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {(warningSeverity === 'temp_ban' || warningSeverity === 'restrict_publish') && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-ink">
                        Số ngày hiệu lực
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={warningDays}
                        onChange={(e) => setWarningDays(Number(e.target.value) || 7)}
                        className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink"
                      />
                    </div>
                  )}
                </>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Ghi chú xử lý</label>
                <textarea
                  rows={3}
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="Nhập lý do hoặc góp ý gửi tới tác giả..."
                  className="w-full rounded-lg border border-line bg-canvas p-2.5 text-sm text-ink"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedReport(null)}
                  className="rounded-lg border border-line px-4 py-2 text-xs font-medium text-ink hover:bg-subtle"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={processing}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {processing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Xác nhận</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
