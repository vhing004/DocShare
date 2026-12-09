'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import {
  getModerationStats,
  listAdminLogs,
  listModerationReports,
  processModerationReport,
  REPORT_REASON_OPTIONS,
  REPORT_STATUS_LABELS,
  REPORT_TARGET_LABELS,
  WARNING_SEVERITY_OPTIONS,
} from '@/lib/moderation'
import type {
  AdminLogItem,
  ModerationReport,
  ModerationStats,
  ReportStatus,
  ReportTargetType,
  WarningSeverity,
} from '@/types'

type ActiveTab = 'queue' | 'logs'

export default function ModerationPage() {
  const { user, isLoading: authLoading } = useAuth()
  const isModerator = user?.role === 'moderator' || user?.role === 'admin'
  const isAdmin = user?.role === 'admin'

  const [tab, setTab] = useState<ActiveTab>('queue')
  const [stats, setStats] = useState<ModerationStats | null>(null)
  const [reports, setReports] = useState<ModerationReport[]>([])
  const [logs, setLogs] = useState<AdminLogItem[]>([])
  const [statusFilter, setStatusFilter] = useState<ReportStatus | ''>('pending')
  const [targetFilter, setTargetFilter] = useState<ReportTargetType | ''>('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Modal xử lý báo cáo
  const [selectedReport, setSelectedReport] = useState<ModerationReport | null>(null)
  const [decision, setDecision] = useState<'resolve' | 'dismiss'>('resolve')
  const [resolutionNote, setResolutionNote] = useState('')
  const [warningSeverity, setWarningSeverity] = useState<WarningSeverity | ''>('')
  const [warningDays, setWarningDays] = useState<number>(7)
  const [processing, setProcessing] = useState(false)
  const [actionMsg, setActionMsg] = useState('')

  const fetchData = useCallback(async () => {
    if (!isModerator) return
    setLoading(true)
    setError('')
    try {
      const [statsData, reportsData, logsData] = await Promise.all([
        getModerationStats(),
        listModerationReports({
          status: statusFilter,
          target_type: targetFilter,
        }),
        isAdmin ? listAdminLogs() : Promise.resolve({ count: 0, next: null, previous: null, results: [] }),
      ])
      setStats(statsData)
      setReports(reportsData.results)
      setLogs(logsData.results)
    } catch {
      setError('Không thể tải dữ liệu kiểm duyệt.')
    } finally {
      setLoading(false)
    }
  }, [isModerator, isAdmin, statusFilter, targetFilter])

  useEffect(() => {
    if (!authLoading && isModerator) {
      void fetchData()
    } else if (!authLoading) {
      setLoading(false)
    }
  }, [authLoading, isModerator, fetchData])

  const openProcessModal = (report: ModerationReport, defaultDecision: 'resolve' | 'dismiss') => {
    setSelectedReport(report)
    setDecision(defaultDecision)
    setResolutionNote('')
    setWarningSeverity('')
    setWarningDays(7)
    setActionMsg('')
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
        warning_severity: decision === 'resolve' && warningSeverity ? warningSeverity : null,
        warning_days:
          decision === 'resolve' &&
          (warningSeverity === 'temp_ban' || warningSeverity === 'restrict_publish')
            ? warningDays
            : null,
      })
      setActionMsg(
        `Đã xử lý ${res.closed_count} báo cáo liên quan.${
          res.restored ? ' Đã khôi phục hiển thị nội dung.' : ''
        }${res.hidden ? ' Đã ẩn nội dung vi phạm.' : ''}`
      )
      setSelectedReport(null)
      await fetchData()
    } catch {
      setError('Không thể xử lý báo cáo lúc này.')
    } finally {
      setProcessing(false)
    }
  }

  const getTargetHref = (report: ModerationReport): string | null => {
    if (report.target_type === 'document') return `/documents/${report.target_id}`
    if (report.target_type === 'exam') return `/exams/${report.target_id}`
    if (report.target_type === 'user') return `/users/${report.target_id}`
    return null
  }

  if (authLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
      </div>
    )
  }

  if (!isModerator) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-red-500" />
        <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          Không có quyền truy cập
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Trang này chỉ dành cho Kiểm duyệt viên hoặc Quản trị viên.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
        >
          Về trang chủ
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <ShieldCheck className="h-6 w-6 text-blue-700 dark:text-blue-400" />
            <span>Kiểm duyệt & Quản trị tối thiểu</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Xử lý hàng đợi báo cáo vi phạm, theo dõi thống kê và nhật ký quản trị.
          </p>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/50 dark:bg-amber-950/30">
            <div className="text-xs font-medium text-amber-700 dark:text-amber-300">
              Báo cáo chờ xử lý
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-amber-900 dark:text-amber-100">
              {stats.pending_reports}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Đề thi công khai
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
              {stats.public_exams}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Tài liệu công khai
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
              {stats.public_documents}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Người dùng / Lượt thi
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
              {stats.total_users} / {stats.total_attempts}
            </div>
          </div>
        </div>
      )}

      {actionMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setTab('queue')}
          className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            tab === 'queue'
              ? 'border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <AlertTriangle className="h-4 w-4" />
          <span>Hàng đợi báo cáo ({reports.length})</span>
        </button>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
              tab === 'logs'
                ? 'border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            <span>Nhật ký quản trị ({logs.length})</span>
          </button>
        )}
      </div>

      {tab === 'queue' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ReportStatus | '')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="pending">Chờ xử lý</option>
              <option value="reviewing">Đang xem xét</option>
              <option value="resolved">Đã xử lý (vi phạm)</option>
              <option value="dismissed">Đã bác bỏ</option>
            </select>

            <select
              value={targetFilter}
              onChange={(e) => setTargetFilter(e.target.value as ReportTargetType | '')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">Tất cả đối tượng</option>
              {Object.entries(REPORT_TARGET_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang tải danh sách báo cáo...</span>
            </div>
          ) : reports.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              Không có báo cáo nào phù hợp bộ lọc.
            </div>
          ) : (
            <div className="space-y-3">
              {reports.map((report) => {
                const href = getTargetHref(report)
                const isActive = report.status === 'pending' || report.status === 'reviewing'
                return (
                  <div
                    key={report.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {REPORT_TARGET_LABELS[report.target_type]}
                          </span>
                          <span className="rounded-md bg-red-50 px-2 py-0.5 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                            {report.reason_display}
                          </span>
                          <span className="rounded-md bg-blue-50 px-2 py-0.5 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                            {REPORT_STATUS_LABELS[report.status]}
                          </span>
                          {report.auto_hidden_triggered && (
                            <span className="rounded-md bg-amber-100 px-2 py-0.5 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              Đã tự ẩn
                            </span>
                          )}
                          <span className="text-slate-400">Ưu tiên: {report.priority}</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {report.target_summary}
                          </h3>
                          {href && (
                            <Link
                              href={href}
                              target="_blank"
                              className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline dark:text-blue-400"
                            >
                              <span>Xem</span>
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          )}
                        </div>

                        {report.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {report.description}
                          </p>
                        )}

                        <p className="text-xs text-slate-400">
                          Người báo cáo: {report.reporter_email} •{' '}
                          {new Date(report.created_at).toLocaleString('vi-VN')}
                        </p>
                      </div>

                      {isActive && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openProcessModal(report, 'dismiss')}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Bác bỏ & Khôi phục</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openProcessModal(report, 'resolve')}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Vi phạm & Ẩn</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3">Thời gian</th>
                <th className="px-4 py-3">Người thực hiện</th>
                <th className="px-4 py-3">Hành động</th>
                <th className="px-4 py-3">Đối tượng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                    {new Date(log.created_at).toLocaleString('vi-VN')}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">
                    {log.actor_email}
                  </td>
                  <td className="px-4 py-3 font-mono text-blue-700 dark:text-blue-400">
                    {log.action}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {log.target_repr || `${log.target_type}:${log.target_id}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal xử lý */}
      {selectedReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {decision === 'resolve'
                ? 'Xác nhận vi phạm & Ẩn nội dung'
                : 'Bác bỏ báo cáo & Khôi phục hiển thị'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Đối tượng: {selectedReport.target_summary} (
              {
                REPORT_REASON_OPTIONS.find((r) => r.value === selectedReport.reason)?.label ||
                selectedReport.reason
              }
              )
            </p>

            <form onSubmit={handleProcessSubmit} className="mt-4 space-y-4">
              {decision === 'resolve' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Cảnh cáo / Xử phạt người đăng (tùy chọn)
                    </label>
                    <select
                      value={warningSeverity}
                      onChange={(e) => setWarningSeverity(e.target.value as WarningSeverity | '')}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value="">Chỉ ẩn nội dung (không cảnh cáo)</option>
                      {WARNING_SEVERITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {(warningSeverity === 'temp_ban' || warningSeverity === 'restrict_publish') && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Số ngày hiệu lực
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={warningDays}
                        onChange={(e) => setWarningDays(Number(e.target.value) || 7)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                  )}
                </>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Ghi chú xử lý
                </label>
                <textarea
                  rows={3}
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="Lý do quyết định..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedReport(null)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={processing}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50 ${
                    decision === 'resolve'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {processing && <Loader2 className="h-4 w-4 animate-spin" />}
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
