'use client'

import { Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useAuth } from '@/components/auth/AuthProvider'
import { OverviewTab } from '@/components/admin/OverviewTab'
import { ExamsTab } from '@/components/admin/ExamsTab'
import { ReportsTab } from '@/components/admin/ReportsTab'
import { UsersTab } from '@/components/admin/UsersTab'
import { LogsTab } from '@/components/admin/LogsTab'

type AdminTab = 'overview' | 'exams' | 'reports' | 'users' | 'logs'

function AdminDashboardContent() {
  const { user } = useAuth()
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

  if (!isStaff || !user) return null
  return (
    <div className="space-y-6" key={user.id}>
      <h1 className="text-xl font-bold text-ink">
        {activeTab === 'overview' && 'Tổng quan hệ thống'}
        {activeTab === 'exams' && 'Duyệt đề thi công khai'}
        {activeTab === 'reports' && 'Hàng đợi báo cáo vi phạm'}
        {activeTab === 'users' && 'Quản lý người dùng & Phân quyền'}
        {activeTab === 'logs' && 'Nhật ký hoạt động quản trị'}
      </h1>
      {activeTab === 'overview' && <OverviewTab />}
      {activeTab === 'exams' && <ExamsTab />}
      {activeTab === 'reports' && <ReportsTab />}
      {activeTab === 'users' && isAdmin && <UsersTab />}
      {activeTab === 'logs' && isAdmin && <LogsTab />}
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
