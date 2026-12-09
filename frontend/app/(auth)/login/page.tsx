'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { AxiosError } from 'axios'
import { useAuth } from '@/components/auth/AuthProvider'
import { GoogleLoginButton } from '@/components/auth/GoogleLoginButton'
import type { UserRole } from '@/types'

function getPostLoginRedirectPath(role: UserRole): string {
  if (role === 'admin') return '/admin'
  if (role === 'moderator') return '/moderation'
  return '/profile'
}

export default function LoginPage() {
  const { user, isLoading, login, loginWithGoogle } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!isLoading && user) {
      router.replace(getPostLoginRedirectPath(user.role))
    }
  }, [isLoading, user, router])

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const loggedInUser = await login({ email, password })
      router.push(getPostLoginRedirectPath(loggedInUser.role))
    } catch (err) {
      const axiosErr = err as AxiosError<{ detail?: string; non_field_errors?: string[] }>
      const msg =
        axiosErr.response?.data?.detail ||
        axiosErr.response?.data?.non_field_errors?.[0] ||
        'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.'
      setError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const handleGoogleSuccess = async (credential: string) => {
    setError('')
    try {
      const loggedInUser = await loginWithGoogle(credential)
      router.push(getPostLoginRedirectPath(loggedInUser.role))
    } catch {
      setError('Đăng nhập Google thất bại.')
    }
  }

  return (
    <div>
      <h1 className="mb-2 text-2xl font-bold text-slate-900 dark:text-slate-100">Đăng nhập</h1>
      <p className="mb-6 text-sm text-slate-500 dark:text-slate-400">
        Chào mừng bạn quay lại DocShare.
      </p>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="email"
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label
              htmlFor="password"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Mật khẩu
            </label>
            <Link
              href="/forgot-password"
              className="text-xs text-blue-700 hover:underline dark:text-blue-400"
            >
              Quên mật khẩu?
            </Link>
          </div>
          <input
            id="password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-gray-200" />
        <span className="text-xs text-gray-400">hoặc</span>
        <div className="h-px flex-1 bg-gray-200" />
      </div>

      <GoogleLoginButton onSuccess={handleGoogleSuccess} onError={setError} />

      <p className="mt-6 text-center text-sm text-gray-600">
        Chưa có tài khoản?{' '}
        <Link href="/register" className="font-semibold text-blue-600 hover:underline">
          Đăng ký ngay
        </Link>
      </p>
    </div>
  )
}
