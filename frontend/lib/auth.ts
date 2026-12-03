import apiClient, { setAccessToken } from '@/lib/api'
import type { LoginHistoryItem, PrivacySettings, PublicUser, User } from '@/types'

const SESSION_FLAG_KEY = 'docshare_has_session'

export function hasSessionFlag(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(SESSION_FLAG_KEY) === '1'
  } catch {
    return false
  }
}

function setSessionFlag(active: boolean): void {
  if (typeof window === 'undefined') return
  try {
    if (active) window.localStorage.setItem(SESSION_FLAG_KEY, '1')
    else window.localStorage.removeItem(SESSION_FLAG_KEY)
  } catch {
    // Bỏ qua khi storage bị chặn
  }
}

export interface AuthResponse {
  access: string
  user: User
  message?: string
}

export interface RegisterPayload {
  email: string
  password: string
  password_confirm: string
  display_name?: string
}

export interface LoginPayload {
  email: string
  password: string
}

export interface UpdateProfilePayload {
  display_name?: string
  avatar_url?: string | null
  bio?: string
  school?: string
  grade?: string
  interested_subjects?: string[]
  privacy_settings?: Partial<PrivacySettings>
}

export async function registerUser(payload: RegisterPayload): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>('/auth/register/', payload)
  setAccessToken(data.access)
  setSessionFlag(true)
  return data
}

export async function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>('/auth/login/', payload)
  setAccessToken(data.access)
  setSessionFlag(true)
  return data
}

export async function loginWithGoogleCredential(credential: string): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>('/auth/google/', { credential })
  setAccessToken(data.access)
  setSessionFlag(true)
  return data
}

export async function refreshAccessToken(): Promise<string | null> {
  try {
    const { data } = await apiClient.post<{ access: string }>('/auth/token/refresh/')
    setAccessToken(data.access)
    setSessionFlag(true)
    return data.access
  } catch {
    setAccessToken(null)
    setSessionFlag(false)
    return null
  }
}

export async function logoutUser(): Promise<void> {
  try {
    await apiClient.post('/auth/logout/')
  } finally {
    setAccessToken(null)
    setSessionFlag(false)
  }
}

export async function logoutAllDevices(): Promise<{ revoked_sessions: number; message: string }> {
  const { data } = await apiClient.post<{ revoked_sessions: number; message: string }>(
    '/auth/logout-all/'
  )
  setAccessToken(null)
  setSessionFlag(false)
  return data
}

export async function verifyEmail(uid: string, token: string): Promise<{ message: string }> {
  const { data } = await apiClient.post<{ message: string }>('/auth/verify-email/', { uid, token })
  return data
}

export async function resendVerificationEmail(): Promise<{ message: string }> {
  const { data } = await apiClient.post<{ message: string }>('/auth/resend-verification/')
  return data
}

export async function forgotPassword(email: string): Promise<{ message: string }> {
  const { data } = await apiClient.post<{ message: string }>('/auth/password/forgot/', { email })
  return data
}

export async function resetPassword(payload: {
  uid: string
  token: string
  new_password: string
  new_password_confirm: string
}): Promise<{ message: string }> {
  const { data } = await apiClient.post<{ message: string }>('/auth/password/reset/', payload)
  return data
}

export async function changePassword(payload: {
  current_password?: string
  new_password: string
  new_password_confirm: string
}): Promise<{ access: string; message: string }> {
  const { data } = await apiClient.post<{ access: string; message: string }>(
    '/auth/password/change/',
    payload
  )
  setAccessToken(data.access)
  return data
}

export async function fetchCurrentUser(): Promise<User> {
  const { data } = await apiClient.get<User>('/users/me/')
  return data
}

export async function updateCurrentUser(payload: UpdateProfilePayload): Promise<User> {
  const { data } = await apiClient.patch<User>('/users/me/', payload)
  return data
}

export async function fetchLoginHistory(): Promise<LoginHistoryItem[]> {
  const { data } = await apiClient.get<LoginHistoryItem[]>('/users/me/login-history/')
  return data
}

export async function deleteAccount(payload: {
  password?: string
  mode: 'anonymize' | 'delete'
}): Promise<{ message: string }> {
  const { data } = await apiClient.delete<{ message: string }>('/users/me/delete-account/', {
    data: payload,
  })
  setAccessToken(null)
  return data
}

export async function fetchPublicUser(userId: number | string): Promise<PublicUser> {
  const { data } = await apiClient.get<PublicUser>(`/users/${userId}/`)
  return data
}
