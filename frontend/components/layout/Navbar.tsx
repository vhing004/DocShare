'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  FileText,
  FolderOpen,
  GraduationCap,
  History,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { ThemeToggle } from '@/components/theme/ThemeToggle'
import { resendVerificationEmail } from '@/lib/auth'
import { useEffect, useRef, useState } from 'react'

export function Navbar() {
  const { user, isLoading, logout } = useAuth()
  const router = useRouter()
  const [resending, setResending] = useState(false)
  const [resendMsg, setResendMsg] = useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const accountMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleLogout = async () => {
    setAccountMenuOpen(false)
    setMobileMenuOpen(false)
    await logout()
    router.push('/login')
  }

  const handleResend = async () => {
    setResending(true)
    try {
      const res = await resendVerificationEmail()
      setResendMsg(res.message)
    } catch {
      setResendMsg('Không thể gửi lại email lúc này.')
    } finally {
      setResending(false)
    }
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-center gap-2 text-xl font-bold tracking-tight text-blue-700 dark:text-blue-400"
            >
              <BookOpen className="h-6 w-6" />
              <span>DocShare</span>
            </Link>
            <Link
              href="/exams"
              className="hidden items-center gap-1.5 text-sm font-medium text-slate-700 transition hover:text-blue-700 dark:text-slate-300 dark:hover:text-blue-400 sm:inline-flex"
            >
              <GraduationCap className="h-4 w-4" />
              <span>Thư viện đề</span>
            </Link>
            <Link
              href="/documents"
              className="hidden items-center gap-1.5 text-sm font-medium text-slate-700 transition hover:text-blue-700 dark:text-slate-300 dark:hover:text-blue-400 sm:inline-flex"
            >
              <FolderOpen className="h-4 w-4" />
              <span>Kho tài liệu</span>
            </Link>
          </div>

          <nav className="flex items-center gap-2.5">
            <ThemeToggle />

            {isLoading ? (
              <span className="text-sm text-slate-400">Đang tải...</span>
            ) : user ? (
              <>
                <Link
                  href="/documents/upload"
                  className="hidden items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 sm:inline-flex"
                >
                  <Upload className="h-4 w-4" />
                  <span>Tải lên</span>
                </Link>

                <div ref={accountMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((prev) => !prev)}
                    aria-expanded={accountMenuOpen}
                    aria-haspopup="menu"
                    className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <UserIcon className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                    <span className="max-w-[140px] truncate">
                      {user.display_name || user.username}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  </button>

                  {accountMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full z-30 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900"
                    >
                      <Link
                        href="/exams/mine"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                        <span>Đề thi của tôi</span>
                      </Link>
                      <Link
                        href="/documents/mine"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <FolderOpen className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Tài liệu của tôi</span>
                      </Link>
                      <Link
                        href="/attempts/history"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        <span>Lịch sử làm bài</span>
                      </Link>
                      {user.role === 'admin' && (
                        <Link
                          href="/admin"
                          role="menuitem"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <ShieldCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                          <span>Admin Portal</span>
                        </Link>
                      )}
                      {user.role === 'moderator' && (
                        <Link
                          href="/moderation"
                          role="menuitem"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <ShieldCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                          <span>Kiểm duyệt</span>
                        </Link>
                      )}

                      <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />

                      <Link
                        href="/profile"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <UserIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                        <span>Hồ sơ cá nhân</span>
                      </Link>
                      <Link
                        href="/settings"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Settings className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                        <span>Cài đặt tài khoản</span>
                      </Link>

                      <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        <LogOut className="h-4 w-4" />
                        <span>Đăng xuất</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Đăng nhập
                </Link>
                <Link
                  href="/register"
                  className="rounded-lg bg-blue-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  Đăng ký
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 sm:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </nav>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-slate-100 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950 sm:hidden">
            <div className="flex flex-col gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200">
              <Link
                href="/exams"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <GraduationCap className="h-4 w-4" />
                <span>Thư viện đề</span>
              </Link>
              <Link
                href="/documents"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <FolderOpen className="h-4 w-4" />
                <span>Kho tài liệu</span>
              </Link>
              {user && (
                <>
                  <Link
                    href="/exams/mine"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <FileText className="h-4 w-4" />
                    <span>Đề thi của tôi</span>
                  </Link>
                  <Link
                    href="/documents/mine"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <FolderOpen className="h-4 w-4" />
                    <span>Tài liệu của tôi</span>
                  </Link>
                  <Link
                    href="/attempts/history"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <History className="h-4 w-4" />
                    <span>Lịch sử làm bài</span>
                  </Link>
                  <Link
                    href="/documents/upload"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Tải lên tài liệu</span>
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {user && !user.is_email_verified && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                Email <strong>{user.email}</strong> chưa được xác thực. Bạn chỉ có thể xem và làm bài
                thử, chưa thể đăng nội dung công khai.
              </span>
            </div>
            <div className="flex items-center gap-2">
              {resendMsg && (
                <span className="text-xs text-amber-900 dark:text-amber-200">{resendMsg}</span>
              )}
              <button
                type="button"
                onClick={handleResend}
                disabled={resending}
                className="rounded bg-amber-600 px-3 py-1 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {resending ? 'Đang gửi...' : 'Gửi lại email xác thực'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
