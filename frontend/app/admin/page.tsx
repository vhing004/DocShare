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
  listModerationReports,
  processModerationReport,
  REPORT_STATUS_LABELS,
  REPORT_TARGET_LABELS,
  updateAdminUserRole,
  updateAdminUserStatus,
  USER_ROLE_OPTIONS,
} from '@/lib/moderation'
import type {
  AdminLogItem,
  AdminUserItem,
  ModerationReport,
  ModerationStats,
  ReportStatus,
  UserRole,
} from '@/types'

type AdminTab = 'overview' | 'users' | 'reports' | 'logs'

function AdminDashboardContent() {
  const { user } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const rawTab = searchParams.get('tab') as AdminTab | null
  const activeTab: AdminTab =
    rawTab && ['overview', 'users', 'reports', 'logs'].includes(rawTab) ? rawTab : 'overview'

  const [stats, setStats] = useState<ModerationStats | null>(null)
  const [users, setUsers] = useState<AdminUserItem[]>([])
  const [reports, setReports] = useState<ModerationReport[]>([])
  const [logs, setLogs] = useState<AdminLogItem[]>([])

  const [userSearch, setUserSearch] = useState('')
  const [userRoleFilter, setUserRoleFilter] = useState<UserRole | ''>('')
  const [reportStatusFilter, setReportStatusFilter] = useState<ReportStatus | ''>('pending')
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const loadData = useCallback(async () => {
    if (!user || user.role !== 'admin') return
    setLoading(true)
    setError('')
    try {
      const [statsRes, usersRes, reportsRes, logsRes] = await Promise.all([
        getModerationStats(),
        listAdminUsers({ q: userSearch || undefined, role: userRoleFilter || undefined }),
        listModerationReports({ status: reportStatusFilter || undefined }),
        listAdminLogs(),
      ])
      setStats(statsRes)
      setUsers(usersRes.results)
      setReports(reportsRes.results)
      setLogs(logsRes.results)
    } catch {
      setError('Không thể tải dữ liệu quản trị.')
    } finally {
      setLoading(false)
    }
  }, [user, userSearch, userRoleFilter, reportStatusFilter])

  useEffect(() => {
    void loadData()
  }, [loadData])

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

  const handleQuickProcessReport = async (
    reportId: number,
    decision: 'resolve' | 'dismiss'
  ) => {
    setNotice('')
    setError('')
    try {
      const res = await processModerationReport(reportId, {
        decision,
        resolution_note:
          decision === 'resolve' ? 'Xác nhận vi phạm từ Admin Portal' : 'Bác bỏ từ Admin Portal',
      })
      setNotice(
        `Đã xử lý ${res.closed_count} báo cáo.${
          res.restored ? ' Đã khôi phục hiển thị.' : ''
        }${res.hidden ? ' Đã ẩn nội dung.' : ''}`
      )
      await loadData()
    } catch {
      setError('Không thể xử lý báo cáo.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-ink">
          {activeTab === 'overview' && 'Tổng quan hệ thống'}
          {activeTab === 'users' && 'Quản lý người dùng & Phân quyền'}
          {activeTab === 'reports' && 'Hàng đợi báo cáo vi phạm'}
          {activeTab === 'logs' && 'Nhật ký hoạt động quản trị'}
        </h1>

        <div className="flex gap-2">
          {(['overview', 'users', 'reports', 'logs'] as AdminTab[]).map((t) => (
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
              {t === 'overview'
                ? 'Tổng quan'
                : t === 'users'
                  ? `Người dùng (${users.length})`
                  : t === 'reports'
                    ? `Báo cáo (${reports.length})`
                    : `Nhật ký (${logs.length})`}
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
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
            <div className="text-xs font-medium text-amber-700">Báo cáo chờ xử lý</div>
            <div className="mt-1 font-mono text-2xl font-bold text-amber-900">
              {stats.pending_reports}
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <div className="text-xs font-medium text-ink-muted">Người dùng hoạt động</div>
            <div className="mt-1 font-mono text-2xl font-bold text-ink">{stats.total_users}</div>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <div className="text-xs font-medium text-ink-muted">Đề thi công khai</div>
            <div className="mt-1 font-mono text-2xl font-bold text-ink">{stats.public_exams}</div>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <div className="text-xs font-medium text-ink-muted">Tài liệu / Lượt thi</div>
            <div className="mt-1 font-mono text-2xl font-bold text-ink">
              {stats.public_documents} / {stats.total_attempts}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[220px]">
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

      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="flex gap-3">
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
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded bg-subtle px-2 py-0.5 font-medium text-ink">
                          {REPORT_TARGET_LABELS[report.target_type]}
                        </span>
                        <span className="rounded bg-red-50 px-2 py-0.5 text-red-700">
                          {report.reason_display}
                        </span>
                        <span className="rounded bg-accent px-2 py-0.5 text-accent-ink">
                          {REPORT_STATUS_LABELS[report.status]}
                        </span>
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
                      <p className="text-xs text-ink-muted">
                        Báo cáo bởi {report.reporter_email} •{' '}
                        {new Date(report.created_at).toLocaleString('vi-VN')}
                      </p>
                    </div>

                    {isActive && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuickProcessReport(report.id, 'dismiss')}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Bác bỏ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickProcessReport(report.id, 'resolve')}
                          className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Vi phạm & Ẩn</span>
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

      {activeTab === 'logs' && (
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
