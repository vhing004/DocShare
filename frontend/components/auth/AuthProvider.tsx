'use client'

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { onSessionExpired } from '@/lib/api'
import {
  fetchCurrentUser,
  hasSessionFlag,
  loginUser,
  loginWithGoogleCredential,
  logoutUser,
  refreshAccessToken,
  registerUser,
  type LoginPayload,
  type RegisterPayload,
} from '@/lib/auth'
import type { User } from '@/types'

const PRIVATE_ROUTE_PREFIXES = ['/profile', '/import', '/documents/mine', '/documents/upload', '/moderation', '/admin']

function isPrivatePath(pathname: string | null): boolean {
  if (!pathname) return false
  return PRIVATE_ROUTE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

interface AuthContextValue {
  user: User | null
  isLoading: boolean
  isAuthenticated: boolean
  sessionExpired: boolean
  dismissSessionExpired: () => void
  login: (payload: LoginPayload) => Promise<User>
  register: (payload: RegisterPayload) => Promise<User>
  loginWithGoogle: (credential: string) => Promise<User>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  setUser: React.Dispatch<React.SetStateAction<User | null>>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [sessionExpired, setSessionExpired] = useState(false)
  const pathname = usePathname()
  const router = useRouter()

  const dismissSessionExpired = useCallback(() => {
    setSessionExpired(false)
  }, [])

  const refreshUser = useCallback(async () => {
    const me = await fetchCurrentUser()
    setUser(me)
  }, [])

  // Lắng nghe sự kiện hết phiên từ API interceptor để đồng bộ trạng thái toàn app
  useEffect(() => {
    return onSessionExpired(() => {
      setUser(null)
      setSessionExpired(true)
      if (isPrivatePath(pathname)) {
        const nextQuery = pathname ? `?next=${encodeURIComponent(pathname)}` : ''
        router.replace(`/login${nextQuery}`)
      }
    })
  }, [pathname, router])

  // Silent refresh khi tải trang chỉ chạy nếu có dấu hiệu phiên trước đó (tránh lỗi Console 401 cho khách)
  useEffect(() => {
    let isMounted = true
    const initAuth = async () => {
      try {
        if (!hasSessionFlag()) return
        const token = await refreshAccessToken()
        if (token && isMounted) {
          const me = await fetchCurrentUser()
          if (isMounted) {
            setUser(me)
            setSessionExpired(false)
          }
        } else if (isMounted) {
          setUser(null)
        }
      } catch {
        if (isMounted) setUser(null)
      } finally {
        if (isMounted) setIsLoading(false)
      }
    }
    initAuth()
    return () => {
      isMounted = false
    }
  }, [])

  const login = useCallback(async (payload: LoginPayload) => {
    const res = await loginUser(payload)
    setUser(res.user)
    setSessionExpired(false)
    return res.user
  }, [])

  const register = useCallback(async (payload: RegisterPayload) => {
    const res = await registerUser(payload)
    setUser(res.user)
    setSessionExpired(false)
    return res.user
  }, [])

  const loginWithGoogle = useCallback(async (credential: string) => {
    const res = await loginWithGoogleCredential(credential)
    setUser(res.user)
    setSessionExpired(false)
    return res.user
  }, [])

  const logout = useCallback(async () => {
    await logoutUser()
    setUser(null)
    setSessionExpired(false)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: Boolean(user),
        sessionExpired,
        dismissSessionExpired,
        login,
        register,
        loginWithGoogle,
        logout,
        refreshUser,
        setUser,
      }}
    >
      {sessionExpired && (
        <div
          role="alert"
          className="border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-200"
        >
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <span>
              Phiên đăng nhập đã hết hạn hoặc không còn hợp lệ. Vui lòng đăng nhập lại để tiếp tục.
            </span>
            <div className="flex items-center gap-3">
              <Link
                href="/login"
                onClick={dismissSessionExpired}
                className="font-semibold text-amber-950 underline hover:no-underline dark:text-amber-100"
              >
                Đăng nhập lại
              </Link>
              <button
                type="button"
                onClick={dismissSessionExpired}
                className="text-xs opacity-75 hover:opacity-100"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth phải được sử dụng bên trong AuthProvider.')
  }
  return ctx
}
