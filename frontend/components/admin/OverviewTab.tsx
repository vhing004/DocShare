'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { getModerationStats } from '@/lib/moderation'
import type { ModerationStats } from '@/types'

export function OverviewTab() {
  const [stats, setStats] = useState<ModerationStats | null>(null)
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let current = true
    let pending = false
    const refresh = async () => {
      if (document.hidden || pending) return
      pending = true
      try {
        const result = await getModerationStats()
        if (current) {
          setStats(result)
          setFailed(false)
        }
      } catch {
        if (current) setFailed(true)
      } finally {
        pending = false
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 30000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      current = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [revision])

  return (
    <div className="space-y-5">
      {failed && (
        <p role="alert" className="text-sm text-red-700">
          Không cập nhật được số liệu. {stats && 'Đang hiển thị dữ liệu cũ.'}{' '}
          <button onClick={() => setRevision((v) => v + 1)} className="underline">
            Thử lại
          </button>
        </p>
      )}
      {!stats && !failed && <p role="status">Đang tải tổng quan…</p>}
      {stats && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Link
              href="/admin?tab=exams"
              className="rounded-2xl border border-blue-200 bg-blue-50 p-5 text-blue-950 hover:bg-blue-100"
            >
              <span className="text-sm">Đề chờ duyệt công khai</span>
              <strong className="mt-2 block text-3xl tabular-nums">{stats.pending_exams}</strong>
              <span className="mt-3 block text-xs">Mở hàng đợi →</span>
            </Link>
            <Link
              href="/admin?tab=reports&status=active"
              className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950 hover:bg-amber-100"
            >
              <span className="text-sm">Báo cáo chờ hoặc đang xử lý</span>
              <strong className="mt-2 block text-3xl tabular-nums">{stats.pending_reports}</strong>
              <span className="mt-3 block text-xs">
                {stats.oldest_report_at
                  ? 'Cũ nhất từ ' + new Date(stats.oldest_report_at).toLocaleString('vi-VN')
                  : 'Xem báo cáo →'}
              </span>
            </Link>
          </div>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ['Tài khoản còn hiệu lực', stats.total_users],
              ['Đề công khai', stats.public_exams],
              ['Tài liệu công khai', stats.public_documents],
              ['Lượt đang làm', stats.in_progress_attempts],
              ['Lượt đã nộp hoặc hết giờ', stats.finished_attempts],
              ['Báo cáo đã đóng trong 7 ngày', stats.resolved_reports_7d],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-line bg-surface p-4">
                <dt className="text-sm text-ink-muted">{label}</dt>
                <dd className="mt-2 text-2xl font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-ink-muted">
            Cập nhật lúc {new Date(stats.as_of).toLocaleString('vi-VN')}
          </p>
        </>
      )}
    </div>
  )
}
