'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ClipboardList,
  FileCheck2,
  LayoutDashboard,
  Loader2,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'

const ADMIN_NAV_ITEMS = [
  { key: 'overview', label: 'Tổng quan', href: '/admin?tab=overview', icon: LayoutDashboard, adminOnly: false },
  { key: 'exams', label: 'Duyệt đề công khai', href: '/admin?tab=exams', icon: FileCheck2, adminOnly: false },
  { key: 'reports', label: 'Báo cáo vi phạm', href: '/admin?tab=reports', icon: AlertTriangle, adminOnly: false },
  { key: 'users', label: 'Người dùng', href: '/admin?tab=users', icon: Users, adminOnly: true },
  { key: 'logs', label: 'Nhật ký quản trị', href: '/admin?tab=logs', icon: ClipboardList, adminOnly: true },
] as const

function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, isLoading, logout } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const currentTab = searchParams.get('tab') || 'overview'

  const handleLogout = async () => {
    await logout()
    router.push('/login')
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <Loader2 className="h-8 w-8 animate-spin text-ink" />
      </div>
    )
  }

  const isStaff = Boolean(user && (user.role === 'admin' || user.role === 'moderator'))
  const isAdmin = user?.role === 'admin'
  const visibleNavItems = ADMIN_NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin)

  if (!isStaff || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-4">
        <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 text-center shadow-sm">
          <ShieldAlert className="mx-auto mb-3 h-11 w-11 text-red-500" />
          <h1 className="text-lg font-bold text-ink">Khu vực dành riêng cho Quản trị &amp; Kiểm duyệt</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Tài khoản hiện tại không có quyền Quản trị viên hoặc Kiểm duyệt viên để truy cập cổng này.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href={user ? '/' : '/login'}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-ink hover:bg-accent-hover"
            >
              {user ? 'Về trang chủ' : 'Đăng nhập'}
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Sidebar chuyên biệt cho Admin */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-surface md:flex">
        <div className="flex h-16 items-center gap-2 border-b border-line px-5">
          <ShieldCheck className="h-6 w-6 text-ink" />
          <div>
            <div className="text-sm font-bold tracking-tight text-ink">DocShare Admin</div>
            <div className="text-[11px] text-ink-muted">Cổng quản trị hệ thống</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {visibleNavItems.map((item) => {
            const Icon = item.icon
            const active = pathname === '/admin' && currentTab === item.key
            return (
              <Link
                key={item.key}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-accent text-accent-ink'
                    : 'text-ink-muted hover:bg-subtle hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="space-y-2 border-t border-line p-3">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink-muted hover:bg-subtle hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Chuyển sang giao diện học tập</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-ink">
              {isAdmin ? 'ADMIN' : 'MODERATOR'}
            </span>
            <span className="truncate text-sm font-medium text-ink" title={user.display_name || user.email}>
              {user.display_name || user.email}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle md:hidden"
            >
              Trang chủ
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 md:hidden"
            >
              Đăng xuất
            </button>
          </div>
        </header>

        {/* Mobile nav */}
        <div className="flex gap-1 overflow-x-auto border-b border-line bg-surface px-4 py-2 md:hidden">
          {visibleNavItems.map((item) => {
            const active = currentTab === item.key
            return (
              <Link
                key={item.key}
                href={item.href}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium ${
                  active ? 'bg-accent text-accent-ink' : 'bg-subtle text-ink-muted'
                }`}
              >
                {item.label}
              </Link>
            )
          })}
        </div>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  )
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas">
          <Loader2 className="h-8 w-8 animate-spin text-ink" />
        </div>
      }
    >
      <AdminShell>{children}</AdminShell>
    </Suspense>
  )
}
