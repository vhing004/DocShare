import axios, { AxiosInstance, AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import type { HealthStatus } from '@/types'

export const SESSION_FLAG_KEY = 'docshare_has_session'

// ==============================================================================
// ACCESS TOKEN (lưu trong memory — không localStorage, chống XSS)
// ==============================================================================
let accessToken: string | null = null

export const setAccessToken = (token: string | null) => {
  accessToken = token
}

export const getAccessToken = () => accessToken

// ==============================================================================
// SESSION EXPIRED EVENT (kênh một chiều từ API client -> AuthProvider)
// ==============================================================================
type SessionExpiredListener = () => void
const sessionExpiredListeners = new Set<SessionExpiredListener>()

export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener)
  return () => {
    sessionExpiredListeners.delete(listener)
  }
}

export function clearSessionStorageFlag(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(SESSION_FLAG_KEY)
  } catch {
    // Bỏ qua khi storage bị chặn
  }
}

function notifySessionExpired(): void {
  clearSessionStorageFlag()
  sessionExpiredListeners.forEach((listener) => {
    try {
      listener()
    } catch {
      // Tránh lỗi một listener làm gián đoạn luồng reject
    }
  })
}

// ==============================================================================
// AXIOS INSTANCE
// ==============================================================================
const apiClient: AxiosInstance = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api',
  timeout: 15_000,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true, // gửi HttpOnly cookie (refresh token)
})

// ==============================================================================
// REQUEST INTERCEPTOR — gắn access token
// ==============================================================================
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// ==============================================================================
// RESPONSE INTERCEPTOR — tự refresh token khi 401 (single-flight lock dùng chung)
// ==============================================================================
let refreshPromise: Promise<string> | null = null

/**
 * Làm mới access token theo cơ chế single-flight:
 * mọi lời gọi đồng thời (AuthProvider.initAuth và interceptor 401) dùng chung 1 request.
 */
export async function executeTokenRefresh(): Promise<string> {
  if (refreshPromise) {
    return refreshPromise
  }

  refreshPromise = apiClient
    .post<{ access: string }>('/auth/token/refresh/')
    .then((response) => {
      const { access } = response.data
      setAccessToken(access)
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(SESSION_FLAG_KEY, '1')
        } catch {
          // Bỏ qua khi storage bị chặn
        }
      }
      return access
    })
    .catch((refreshError) => {
      setAccessToken(null)
      notifySessionExpired()
      throw refreshError
    })
    .finally(() => {
      refreshPromise = null
    })

  return refreshPromise
}

apiClient.interceptors.response.use(
  (response: AxiosResponse) => response,
  async (error) => {
    const originalRequest = error.config
    const requestUrl = originalRequest?.url || ''
    const isAuthEndpoint =
      requestUrl.includes('/auth/token/refresh/') ||
      requestUrl.includes('/auth/login/') ||
      requestUrl.includes('/auth/register/') ||
      requestUrl.includes('/auth/google/')

    // Chỉ xử lý 401 cho các endpoint thông thường và tránh vòng lặp retry
    if (error.response?.status === 401 && !originalRequest?._retry && !isAuthEndpoint) {
      originalRequest._retry = true
      try {
        const access = await executeTokenRefresh()
        originalRequest.headers.Authorization = `Bearer ${access}`
        return apiClient(originalRequest)
      } catch (refreshError) {
        return Promise.reject(refreshError)
      }
    }

    return Promise.reject(error)
  }
)

// ==============================================================================
// SERVER-SIDE HELPER (dùng trong Server Components / Route Handlers)
// ==============================================================================

/**
 * Trả về base URL backend dùng trong Server Components (không có trailing /api).
 * Ưu tiên API_INTERNAL_URL (tên service Docker) trước NEXT_PUBLIC_API_URL.
 */
export function getServerApiBaseUrl(): string {
  const raw =
    process.env.API_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:8000'
  return raw.replace(/\/api\/?$/, '').replace(/\/+$/, '')
}

/**
 * Gọi health check từ server-side.
 * Dùng API_INTERNAL_URL (tên service Docker) thay vì NEXT_PUBLIC_API_URL.
 */
export async function checkApiHealth(): Promise<HealthStatus> {
  const baseUrl = getServerApiBaseUrl()

  const response = await fetch(`${baseUrl}/api/health/`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  })

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }

  return response.json() as Promise<HealthStatus>
}

export default apiClient
