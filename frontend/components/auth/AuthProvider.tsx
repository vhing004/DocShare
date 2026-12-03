'use client'

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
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

interface AuthContextValue {
  user: User | null
  isLoading: boolean
  isAuthenticated: boolean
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

  const refreshUser = useCallback(async () => {
    const me = await fetchCurrentUser()
    setUser(me)
  }, [])

  // Silent refresh khi tải trang chỉ chạy nếu có dấu hiệu phiên trước đó (tránh lỗi Console 401 cho khách)
  useEffect(() => {
    let isMounted = true
    const initAuth = async () => {
      try {
        if (!hasSessionFlag()) return
        const token = await refreshAccessToken()
        if (token && isMounted) {
          const me = await fetchCurrentUser()
          if (isMounted) setUser(me)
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
    return res.user
  }, [])

  const register = useCallback(async (payload: RegisterPayload) => {
    const res = await registerUser(payload)
    setUser(res.user)
    return res.user
  }, [])

  const loginWithGoogle = useCallback(async (credential: string) => {
    const res = await loginWithGoogleCredential(credential)
    setUser(res.user)
    return res.user
  }, [])

  const logout = useCallback(async () => {
    await logoutUser()
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: Boolean(user),
        login,
        register,
        loginWithGoogle,
        logout,
        refreshUser,
        setUser,
      }}
    >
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
