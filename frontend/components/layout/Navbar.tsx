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
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-center gap-2 text-xl font-bold tracking-tight text-ink"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-ink">
                <BookOpen className="h-4 w-4" />
              </span>
              <span>DocShare</span>
            </Link>
            <Link
              href="/exams"
              className="hidden items-center gap-1.5 text-sm font-medium text-ink-muted transition hover:text-ink sm:inline-flex"
            >
              <GraduationCap className="h-4 w-4" />
              <span>Thư viện đề</span>
            </Link>
            <Link
              href="/documents"
              className="hidden items-center gap-1.5 text-sm font-medium text-ink-muted transition hover:text-ink sm:inline-flex"
            >
              <FolderOpen className="h-4 w-4" />
              <span>Kho tài liệu</span>
            </Link>
          </div>

          <nav className="flex items-center gap-2.5">
            {isLoading ? (
              <span className="text-sm text-ink-muted">Đang tải...</span>
            ) : user ? (
              <>
                <Link
                  href="/documents/upload"
                  className="hidden items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-accent-ink transition hover:bg-accent-hover sm:inline-flex"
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
                    className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink transition hover:bg-subtle"
                  >
                    <UserIcon className="h-4 w-4 text-ink" />
                    <span className="max-w-[140px] truncate">
                      {user.display_name || user.username}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
                  </button>

                  {accountMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full z-30 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-surface py-1.5 shadow-lg"
                    >
                      <Link
                        href="/exams/mine"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-ink hover:bg-subtle"
                      >
                        <FileText className="h-4 w-4 text-ink-muted" />
                        <span>Đề thi của tôi</span>
                      </Link>
                      <Link
                        href="/documents/mine"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-ink hover:bg-subtle"
                      >
                        <FolderOpen className="h-4 w-4 text-ink-muted" />
                        <span>Tài liệu của tôi</span>
                      </Link>
                      <Link
                        href="/attempts/history"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-ink hover:bg-subtle"
                      >
                        <History className="h-4 w-4 text-ink-muted" />
                        <span>Lịch sử làm bài</span>
                      </Link>
                      {user.role === 'admin' && (
                        <Link
                          href="/admin"
                          role="menuitem"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-sm text-ink hover:bg-subtle"
                        >
                          <ShieldCheck className="h-4 w-4 text-amber-600" />
                          <span>Admin Portal</span>
                        </Link>
                      )}
                      {user.role === 'moderator' && (
                        <Link
                          href="/moderation"
                          role="menuitem"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-sm text-ink hover:bg-subtle"
                        >
                          <ShieldCheck className="h-4 w-4 text-amber-600" />
                          <span>Kiểm duyệt</span>
                        </Link>
                      )}

                      <div className="my-1.5 border-t border-line" />

                      <Link
                        href="/profile"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-ink hover:bg-subtle"
                      >
                        <UserIcon className="h-4 w-4 text-ink-muted" />
                        <span>Hồ sơ cá nhân</span>
                      </Link>
                      <Link
                        href="/settings"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-ink hover:bg-subtle"
                      >
                        <Settings className="h-4 w-4 text-ink-muted" />
                        <span>Cài đặt tài khoản</span>
                      </Link>

                      <div className="my-1.5 border-t border-line" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50"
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
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-ink transition hover:bg-subtle"
                >
                  Đăng nhập
                </Link>
                <Link
                  href="/register"
                  className="rounded-lg bg-accent px-4 py-1.5 text-sm font-medium text-accent-ink transition hover:bg-accent-hover"
                >
                  Đăng ký
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
              className="rounded-lg p-2 text-ink-muted hover:bg-subtle hover:text-ink sm:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </nav>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-line bg-surface px-4 py-3 sm:hidden">
            <div className="flex flex-col gap-1.5 text-sm font-medium text-ink">
              <Link
                href="/exams"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-subtle"
              >
                <GraduationCap className="h-4 w-4" />
                <span>Thư viện đề</span>
              </Link>
              <Link
                href="/documents"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-subtle"
              >
                <FolderOpen className="h-4 w-4" />
                <span>Kho tài liệu</span>
              </Link>
              {user && (
                <>
                  <Link
                    href="/exams/mine"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-subtle"
                  >
                    <FileText className="h-4 w-4" />
                    <span>Đề thi của tôi</span>
                  </Link>
                  <Link
                    href="/documents/mine"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-subtle"
                  >
                    <FolderOpen className="h-4 w-4" />
                    <span>Tài liệu của tôi</span>
                  </Link>
                  <Link
                    href="/attempts/history"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-subtle"
                  >
                    <History className="h-4 w-4" />
                    <span>Lịch sử làm bài</span>
                  </Link>
                  <Link
                    href="/documents/upload"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-accent-ink"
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
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                Email <strong>{user.email}</strong> chưa được xác thực. Bạn chỉ có thể xem và làm bài
                thử, chưa thể đăng nội dung công khai.
              </span>
            </div>
            <div className="flex items-center gap-2">
              {resendMsg && <span className="text-xs text-amber-900">{resendMsg}</span>}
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
