'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useRef, useState } from 'react'
import { hasSessionFlag, verifyEmail } from '@/lib/auth'
import { useAuth } from '@/components/auth/AuthProvider'

function VerifyEmailContent() {
  const searchParams = useSearchParams()
  const { user, refreshUser } = useAuth()
  const uid = searchParams.get('uid') || ''
  const token = searchParams.get('token') || ''

  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading')
  const [message, setMessage] = useState('Đang xác thực email của bạn...')
  const verifiedKeyRef = useRef<string | null>(null)

  useEffect(() => {
    if (!uid || !token) {
      setStatus('error')
      setMessage('Liên kết xác thực thiếu thông tin.')
      return
    }

    const requestKey = `${uid}:${token}`
    if (verifiedKeyRef.current === requestKey) {
      return
    }
    verifiedKeyRef.current = requestKey

    const run = async () => {
      try {
        const res = await verifyEmail(uid, token)
        setStatus('success')
        setMessage(res.message)
        if (hasSessionFlag()) {
          await refreshUser().catch(() => undefined)
        }
      } catch {
        setStatus('error')
        setMessage('Liên kết xác thực không hợp lệ hoặc đã hết hạn.')
      }
    }
    run()
  }, [uid, token, refreshUser])

  return (
    <div className="text-center">
      <h1 className="mb-3 text-2xl font-bold text-gray-900">Xác thực email</h1>
      <p
        className={`mb-6 rounded-lg px-4 py-3 text-sm ${
          status === 'success'
            ? 'bg-green-50 text-green-700'
            : status === 'error'
              ? 'bg-red-50 text-red-700'
              : 'bg-gray-50 text-gray-600'
        }`}
      >
        {message}
      </p>
      <Link
        href={user ? '/profile' : '/login'}
        className="inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
      >
        {user ? 'Về trang cá nhân' : 'Đi tới đăng nhập'}
      </Link>
    </div>
  )
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<p className="text-center text-sm text-gray-500">Đang tải...</p>}>
      <VerifyEmailContent />
    </Suspense>
  )
}
