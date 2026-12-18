'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Lock,
  Search,
  Unlock,
  XCircle,
} from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import {
  getModerationStats,
  listAdminLogs,
  listAdminUsers,
  listModerationExams,
  listModerationReports,
  processModerationReport,
  REPORT_REASON_OPTIONS,
  REPORT_STATUS_LABELS,
  REPORT_TARGET_LABELS,
  reviewModerationExam,
  updateAdminUserRole,
  updateAdminUserStatus,
  USER_ROLE_OPTIONS,
  WARNING_SEVERITY_OPTIONS,
} from '@/lib/moderation'
import type {
  AdminLogItem,
  AdminUserItem,
  ModerationReport,
  ModerationStats,
  PublishedExam,
  ReportStatus,
  ReportTargetType,
  UserRole,
  WarningSeverity,
} from '@/types'

type AdminTab = 'overview' | 'exams' | 'reports' | 'users' | 'logs'

function AdminDashboardContent() {
  const { user } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()

  const isAdmin = user?.role === 'admin'
  const isStaff = user?.role === 'admin' || user?.role === 'moderator'

  const rawTab = searchParams.get('tab') as AdminTab | null
  const requestedTab: AdminTab =
    rawTab && ['overview', 'exams', 'reports', 'users', 'logs'].includes(rawTab)
      ? rawTab
      : 'overview'
  const activeTab: AdminTab =
    !isAdmin && (requestedTab === 'users' || requestedTab === 'logs') ? 'overview' : requestedTab

  const [stats, setStats] = useState<ModerationStats | null>(null)
  const [pendingExams, setPendingExams] = useState<PublishedExam[]>([])
  const [users, setUsers] = useState<AdminUserItem[]>([])
  const [reports, setReports] = useState<ModerationReport[]>([])
  const [logs, setLogs] = useState<AdminLogItem[]>([])

  const [userSearch, setUserSearch] = useState('')
  const [userRoleFilter, setUserRoleFilter] = useState<UserRole | ''>('')
  const [reportStatusFilter, setReportStatusFilter] = useState<ReportStatus | ''>('pending')
  const [reportTargetFilter, setReportTargetFilter] = useState<ReportTargetType | ''>('')
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  // Modal từ chối đề công khai
  const [rejectingExam, setRejectingExam] = useState<PublishedExam | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [reviewingExamId, setReviewingExamId] = useState<string | null>(null)

  // Modal xử lý báo cáo vi phạm / góp ý đáp án
  const [selectedReport, setSelectedReport] = useState<ModerationReport | null>(null)
  const [decision, setDecision] = useState<'resolve' | 'dismiss' | 'feedback_author'>('resolve')
  const [deleteContent, setDeleteContent] = useState(false)
  const [resolutionNote, setResolutionNote] = useState('')
  const [warningSeverity, setWarningSeverity] = useState<WarningSeverity | ''>('')
  const [warningDays, setWarningDays] = useState<number>(7)
  const [processing, setProcessing] = useState(false)

  const loadData = useCallback(async () => {
    if (!isStaff) return
    setLoading(true)
    setError('')
    try {
      const [statsRes, examsRes, reportsRes, usersRes, logsRes] = await Promise.all([
        getModerationStats(),
        listModerationExams('pending_review'),
        listModerationReports({
          status: reportStatusFilter || undefined,
          target_type: reportTargetFilter || undefined,
        }),
        isAdmin
          ? listAdminUsers({ q: userSearch || undefined, role: userRoleFilter || undefined })
          : Promise.resolve({ count: 0, next: null, previous: null, results: [] }),
        isAdmin
          ? listAdminLogs()
          : Promise.resolve({ count: 0, next: null, previous: null, results: [] }),
      ])
      setStats(statsRes)
      setPendingExams(examsRes.results)
      setReports(reportsRes.results)
      setUsers(usersRes.results)
      setLogs(logsRes.results)
    } catch {
      setError('Không thể tải dữ liệu quản trị.')
    } finally {
      setLoading(false)
    }
  }, [isStaff, isAdmin, userSearch, userRoleFilter, reportStatusFilter, reportTargetFilter])

  useEffect(() => {
    if (!isStaff) return
    void loadData()
    const timer = window.setInterval(() => {
      void loadData()
    }, 15_000)
    return () => window.clearInterval(timer)
  }, [isStaff, loadData])

  const handleRoleChange = async (target: AdminUserItem, newRole: UserRole) => {
    setNotice('')
    setError('')
    try {
      const updated = await updateAdminUserRole(target.id, newRole)
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)))
      setNotice(`Đã cập nhật vai trò của ${updated.email} thành ${newRole}.`)
    } catch {
      setError('Không thể đổi vai trò (lưu ý: không thể tự đổi vai trò chính mình).')
    }
  }

  const handleToggleActive = async (target: AdminUserItem) => {
    setNotice('')
    setError('')
    try {
      const updated = await updateAdminUserStatus(target.id, {
        is_active: !target.is_active,
        reason: target.is_active ? 'Khóa từ Admin Portal' : 'Mở khóa từ Admin Portal',
      })
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)))
      setNotice(
        updated.is_active
          ? `Đã mở khóa tài khoản ${updated.email}.`
          : `Đã khóa tài khoản ${updated.email}.`
      )
    } catch {
      setError('Không thể cập nhật trạng thái tài khoản này.')
    }
  }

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
      await loadData()
    } catch {
      setError('Không thể xử lý báo cáo. Vui lòng thử lại.')
    } finally {
      setProcessing(false)
    }
  }

  const availableTabs: AdminTab[] = isAdmin
    ? ['overview', 'exams', 'reports', 'users', 'logs']
    : ['overview', 'exams', 'reports']

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-ink">
          {activeTab === 'overview' && 'Tổng quan hệ thống'}
          {activeTab === 'exams' && 'Duyệt đề thi công khai'}
          {activeTab === 'reports' && 'Hàng đợi báo cáo vi phạm'}
          {activeTab === 'users' && 'Quản lý người dùng & Phân quyền'}
          {activeTab === 'logs' && 'Nhật ký hoạt động quản trị'}
        </h1>

        <div className="flex flex-wrap gap-2">
          {availableTabs.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => router.push(`/admin?tab=${t}`)}
              className={`hidden rounded-lg px-3 py-1.5 text-xs font-medium transition sm:inline-block ${
                activeTab === t
                  ? 'bg-accent text-accent-ink'
                  : 'border border-line bg-surface text-ink-muted hover:bg-subtle hover:text-ink'
              }`}
            >
              {t === 'overview' && 'Tổng quan'}
              {t === 'exams' && `Duyệt đề (${pendingExams.length})`}
              {t === 'reports' && `Báo cáo (${reports.length})`}
              {t === 'users' && `Người dùng (${users.length})`}
              {t === 'logs' && `Nhật ký (${logs.length})`}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && !stats ? (
        <div className="flex items-center gap-2 py-8 text-sm text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Đang tải dữ liệu...</span>
        </div>
      ) : null}

      {activeTab === 'overview' && stats && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => router.push('/admin?tab=reports')}
            className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-left transition hover:border-amber-300"
          >
            <div className="text-xs font-medium text-amber-700">Báo cáo chờ xử lý</div>
            <div className="mt-1 font-mono text-2xl font-bold text-amber-900">
              {stats.pending_reports}
            </div>
          </button>
          <button
            type="button"
            onClick={() => router.push('/admin?tab=exams')}
            className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-left transition hover:border-blue-300"
          >
            <div className="text-xs font-medium text-blue-700">Đề chờ duyệt công khai</div>
            <div className="mt-1 font-mono text-2xl font-bold text-blue-900">
              {pendingExams.length}
            </div>
          </button>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <div className="text-xs font-medium text-ink-muted">Đề thi công khai</div>
            <div className="mt-1 font-mono text-2xl font-bold text-ink">{stats.public_exams}</div>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <div className="text-xs font-medium text-ink-muted">Người dùng / Lượt thi</div>
            <div className="mt-1 font-mono text-2xl font-bold text-ink">
              {stats.total_users} / {stats.total_attempts}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'exams' && (
        <div className="space-y-3">
          {pendingExams.length === 0 ? (
            <div className="rounded-2xl border border-line bg-surface p-8 text-center text-sm text-ink-muted">
              Không có đề thi nào đang chờ duyệt công khai.
            </div>
          ) : (
            pendingExams.map((exam) => (
              <div
                key={exam.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-4 shadow-sm"
              >
                <div className="min-w-0 flex-1 space-y-1">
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
                        setPendingExams((prev) => prev.filter((item) => item.id !== exam.id))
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
            ))
          )}
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <select
              value={reportStatusFilter}
              onChange={(e) => setReportStatusFilter(e.target.value as ReportStatus | '')}
              className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="pending">Chờ xử lý</option>
              <option value="reviewing">Đang xem xét</option>
              <option value="resolved">Đã xử lý (vi phạm)</option>
              <option value="dismissed">Đã bác bỏ</option>
            </select>

            <select
              value={reportTargetFilter}
              onChange={(e) => setReportTargetFilter(e.target.value as ReportTargetType | '')}
              className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="">Tất cả đối tượng</option>
              <option value="exam">Đề thi</option>
              <option value="question">Câu hỏi</option>
              <option value="document">Tài liệu</option>
              <option value="user">Người dùng</option>
            </select>
          </div>

          {reports.length === 0 ? (
            <div className="rounded-2xl border border-line bg-surface p-8 text-center text-sm text-ink-muted">
              Không có báo cáo nào.
            </div>
          ) : (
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
                    <div className="min-w-0 flex-1 space-y-1.5">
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
        </div>
      )}

      {activeTab === 'users' && isAdmin && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Tìm theo email, username, tên..."
                className="w-full rounded-lg border border-line bg-surface py-2 pl-9 pr-3 text-sm text-ink"
              />
            </div>

            <select
              value={userRoleFilter}
              onChange={(e) => setUserRoleFilter(e.target.value as UserRole | '')}
              className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="">Tất cả vai trò</option>
              {USER_ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-subtle text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Tài khoản</th>
                  <th className="px-4 py-3">Vai trò</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.map((item) => {
                  const isSelf = user?.id === item.id
                  return (
                    <tr key={item.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ink">
                          {item.display_name || item.username}
                        </div>
                        <div className="text-ink-muted">{item.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          disabled={isSelf}
                          value={item.role}
                          onChange={(e) => handleRoleChange(item, e.target.value as UserRole)}
                          className="rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs text-ink disabled:opacity-60"
                        >
                          {USER_ROLE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 font-medium ${
                            item.is_active
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {item.is_active ? 'Hoạt động' : 'Đã khóa'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => handleToggleActive(item)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium disabled:opacity-40 ${
                            item.is_active
                              ? 'border border-red-200 text-red-600 hover:bg-red-50'
                              : 'border border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {item.is_active ? (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              <span>Khóa</span>
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3.5 w-3.5" />
                              <span>Mở khóa</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'logs' && isAdmin && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-subtle text-ink-muted">
              <tr>
                <th className="px-4 py-3">Thời gian</th>
                <th className="px-4 py-3">Người thực hiện</th>
                <th className="px-4 py-3">Hành động</th>
                <th className="px-4 py-3">Đối tượng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-ink-muted">
                    {new Date(log.created_at).toLocaleString('vi-VN')}
                  </td>
                  <td className="px-4 py-3 font-medium text-ink">{log.actor_email}</td>
                  <td className="px-4 py-3 font-mono text-ink">{log.action}</td>
                  <td className="px-4 py-3 text-ink-muted">
                    {log.target_repr || `${log.target_type}:${log.target_id}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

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
                    setPendingExams((prev) =>
                      prev.filter((item) => item.id !== rejectingExam.id)
                    )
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
                      <strong>Xóa nội dung (vi phạm bảo mật / bản quyền):</strong> Xóa mềm ngay lập tức khỏi hệ thống thay vì chỉ ẩn.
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

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 py-8 text-sm text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Đang tải...</span>
        </div>
      }
    >
      <AdminDashboardContent />
    </Suspense>
  )
}
