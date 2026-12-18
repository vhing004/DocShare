import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import apiClient, {
  getAccessToken,
  onSessionExpired,
  SESSION_FLAG_KEY,
  setAccessToken,
} from '@/lib/api'
import { refreshAccessToken } from '@/lib/auth'
import { AuthProvider, useAuth } from '@/components/auth/AuthProvider'

const replaceMock = vi.fn()
let currentPathname = '/import'

vi.mock('next/navigation', () => ({
  usePathname: () => currentPathname,
  useRouter: () => ({
    replace: replaceMock,
    push: vi.fn(),
  }),
}))

function AuthStatusProbe() {
  const { user, isAuthenticated, isLoading } = useAuth()
  return (
    <div>
      <span data-testid="loading">{String(isLoading)}</span>
      <span data-testid="auth">{String(isAuthenticated)}</span>
      <span data-testid="email">{user?.email ?? 'none'}</span>
    </div>
  )
}

describe('auth token memory store & refresh sync', () => {
  const originalAdapter = apiClient.defaults.adapter

  beforeEach(() => {
    setAccessToken(null)
    window.localStorage.clear()
    replaceMock.mockReset()
    currentPathname = '/import'
  })

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter
    vi.restoreAllMocks()
  })

  it('stores and clears access token in memory', () => {
    expect(getAccessToken()).toBeNull()
    setAccessToken('jwt-access-token')
    expect(getAccessToken()).toBe('jwt-access-token')
    setAccessToken(null)
    expect(getAccessToken()).toBeNull()
  })

  it('gọi API bình thường khi access token còn hạn, không gọi refresh', async () => {
    setAccessToken('valid-token')
    const adapter = vi.fn(async (config) => {
      return {
        data: { ok: true },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      }
    })
    apiClient.defaults.adapter = adapter

    const res = await apiClient.get('/users/me/')
    expect(res.data).toEqual({ ok: true })
    expect(adapter).toHaveBeenCalledTimes(1)
    expect(adapter.mock.calls[0][0].headers?.Authorization).toBe('Bearer valid-token')
  })

  it('tự refresh 1 lần khi nhiều request 401 đồng thời và retry thành công', async () => {
    setAccessToken('expired-token')
    let refreshCalls = 0
    let meCalls = 0

    apiClient.defaults.adapter = vi.fn(async (config) => {
      if (config.url?.includes('/auth/token/refresh/')) {
        refreshCalls += 1
        await new Promise((r) => setTimeout(r, 10))
        return {
          data: { access: 'new-access-token' },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        }
      }
      if (config.headers?.Authorization === 'Bearer new-access-token') {
        meCalls += 1
        return {
          data: { ok: true, count: meCalls },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        }
      }
      const err = Object.assign(new Error('Unauthorized'), {
        config,
        response: { status: 401, data: { detail: 'Token expired' } },
      })
      throw err
    })

    const [r1, r2] = await Promise.all([apiClient.get('/imports/'), apiClient.get('/documents/')])
    expect(r1.status).toBe(200)
    expect(r2.status).toBe(200)
    expect(refreshCalls).toBe(1)
    expect(getAccessToken()).toBe('new-access-token')
  })

  it('không refresh lặp cho login/register/refresh endpoint', async () => {
    let calls = 0
    apiClient.defaults.adapter = vi.fn(async (config) => {
      calls += 1
      throw Object.assign(new Error('Unauthorized'), {
        config,
        response: { status: 401, data: { detail: 'Invalid credentials' } },
      })
    })

    await expect(apiClient.post('/auth/login/', { email: 'a@b.c', password: '123' })).rejects.toThrow()
    await expect(apiClient.post('/auth/register/', {})).rejects.toThrow()
    await expect(apiClient.post('/auth/token/refresh/')).rejects.toThrow()
    expect(calls).toBe(3)
  })

  it('xóa token, session flag và đồng bộ AuthProvider về logged-out khi refresh thất bại', async () => {
    window.localStorage.setItem(SESSION_FLAG_KEY, '1')
    let failRefresh = false

    apiClient.defaults.adapter = vi.fn(async (config) => {
      if (config.url?.includes('/auth/token/refresh/')) {
        if (failRefresh) {
          throw Object.assign(new Error('Refresh expired'), {
            config,
            response: { status: 401, data: { detail: 'Invalid refresh' } },
          })
        }
        return {
          data: { access: 'initial-access' },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        }
      }
      if (config.url?.includes('/users/me/')) {
        return {
          data: {
            id: 1,
            email: 'student@example.com',
            display_name: 'Student',
            avatar_url: null,
            bio: '',
            school: '',
            grade: '',
            interested_subjects: [],
            role: 'student',
            is_verified: true,
            privacy_settings: {
              show_profile: true,
              show_stats: true,
              allow_email_notifications: true,
            },
            created_at: '2026-01-01T00:00:00Z',
          },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        }
      }
      throw Object.assign(new Error('Unauthorized'), {
        config,
        response: { status: 401, data: { detail: 'Expired' } },
      })
    })

    const expiredListener = vi.fn()
    const unsubscribe = onSessionExpired(expiredListener)

    render(
      <AuthProvider>
        <AuthStatusProbe />
      </AuthProvider>
    )

    await waitFor(() => {
      expect(screen.getByTestId('auth').textContent).toBe('true')
    })
    expect(screen.getByTestId('email').textContent).toBe('student@example.com')

    // Giả lập access token và refresh token đều hết hạn khi gọi API riêng tư
    failRefresh = true
    await act(async () => {
      await expect(apiClient.get('/imports/sessions/1/')).rejects.toThrow()
    })

    expect(expiredListener).toHaveBeenCalledTimes(1)
    expect(getAccessToken()).toBeNull()
    expect(window.localStorage.getItem(SESSION_FLAG_KEY)).toBeNull()
    expect(screen.getByTestId('auth').textContent).toBe('false')
    expect(screen.getByTestId('email').textContent).toBe('none')
    expect(screen.getByRole('alert').textContent).toContain('Phiên đăng nhập đã hết hạn')
    expect(replaceMock).toHaveBeenCalledWith('/login?next=%2Fimport')

    unsubscribe()
  })

  it('dùng chung 1 request refresh khi refreshAccessToken và API 401 chạy song song', async () => {
    let refreshCalls = 0
    const expiredListener = vi.fn()
    const unsubscribe = onSessionExpired(expiredListener)

    apiClient.defaults.adapter = vi.fn(async (config) => {
      if (config.url?.includes('/auth/token/refresh/')) {
        refreshCalls += 1
        await new Promise((r) => setTimeout(r, 15))
        return {
          data: { access: 'single-flight-token' },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        }
      }
      if (config.headers?.Authorization === 'Bearer single-flight-token') {
        return {
          data: { ok: true },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        }
      }
      throw Object.assign(new Error('Unauthorized'), {
        config,
        response: { status: 401, data: { detail: 'Unauthorized' } },
      })
    })

    const [token, res1, res2] = await Promise.all([
      refreshAccessToken(),
      apiClient.get('/imports/1/'),
      apiClient.get('/imports/1/questions/'),
    ])

    expect(token).toBe('single-flight-token')
    expect(res1.status).toBe(200)
    expect(res2.status).toBe(200)
    expect(refreshCalls).toBe(1)
    expect(expiredListener).not.toHaveBeenCalled()

    unsubscribe()
  })
})
