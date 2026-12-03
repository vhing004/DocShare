'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  BookOpen,
  FilePlus2,
  FolderOpen,
  LogOut,
  Menu,
  Settings,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { resendVerificationEmail } from '@/lib/auth'
import { useState } from 'react'

export function Navbar() {
  const { user, isLoading, logout } = useAuth()
  const router = useRouter()
  const [resending, setResending] = useState(false)
  const [resendMsg, setResendMsg] = useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const handleLogout = async () => {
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
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2 text-xl font-bold text-blue-700">
              <BookOpen className="h-6 w-6" />
              <span>DocShare</span>
            </Link>
            <Link
              href="/documents"
              className="hidden items-center gap-1.5 text-sm font-medium text-gray-700 hover:text-blue-600 sm:inline-flex"
            >
              <FolderOpen className="h-4 w-4" />
              <span>Kho tài liệu</span>
            </Link>
            <Link
              href="/import"
              className="hidden items-center gap-1.5 text-sm font-medium text-gray-700 hover:text-blue-600 sm:inline-flex"
            >
              <FilePlus2 className="h-4 w-4" />
              <span>Nhập đề</span>
            </Link>
          </div>

          <nav className="flex items-center gap-3">
            {isLoading ? (
              <span className="text-sm text-gray-400">Đang tải...</span>
            ) : user ? (
              <>
                <Link
                  href="/documents/upload"
                  className="hidden items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 sm:inline-flex"
                >
                  <Upload className="h-4 w-4" />
                  <span>Tải lên</span>
                </Link>
                <Link
                  href="/documents/mine"
                  className="hidden rounded-lg px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 md:inline-block"
                >
                  Tài liệu của tôi
                </Link>
                <Link
                  href="/profile"
                  className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100"
                >
                  <UserIcon className="h-4 w-4" />
                  <span>{user.display_name || user.username}</span>
                </Link>
                <Link
                  href="/settings"
                  aria-label="Cài đặt tài khoản"
                  className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"
                  title="Cài đặt tài khoản"
                >
                  <Settings className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Đăng xuất"
                  className="flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Đăng xuất</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100"
                >
                  Đăng nhập
                </Link>
                <Link
                  href="/register"
                  className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
                >
                  Đăng ký
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
              className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </nav>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-gray-100 bg-white px-4 py-3 md:hidden">
            <div className="flex flex-col gap-1.5 text-sm font-medium text-gray-700">
              <Link
                href="/documents"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-gray-50"
              >
                <FolderOpen className="h-4 w-4" />
                <span>Kho tài liệu</span>
              </Link>
              <Link
                href="/import"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-gray-50"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>Nhập đề</span>
              </Link>
              {user && (
                <>
                  <Link
                    href="/documents/mine"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-lg px-3 py-2 hover:bg-gray-50"
                  >
                    Tài liệu của tôi
                  </Link>
                  <Link
                    href="/documents/upload"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-blue-700"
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
