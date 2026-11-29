'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useAuth } from '@/components/auth/AuthProvider'
import {
  changePassword,
  deleteAccount,
  fetchLoginHistory,
  logoutAllDevices,
  updateCurrentUser,
} from '@/lib/auth'
import type { LoginHistoryItem } from '@/types'

export default function SettingsPage() {
  const { user, isLoading, setUser } = useAuth()
  const router = useRouter()

  const [visibility, setVisibility] = useState<'public' | 'private'>('public')
  const [emailNotifications, setEmailNotifications] = useState(true)
  const [privacyMsg, setPrivacyMsg] = useState('')

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwMsg, setPwMsg] = useState('')
  const [pwError, setPwError] = useState('')

  const [history, setHistory] = useState<LoginHistoryItem[]>([])
  const [sessionMsg, setSessionMsg] = useState('')

  const [deletePassword, setDeletePassword] = useState('')
  const [deleteMode, setDeleteMode] = useState<'anonymize' | 'delete'>('anonymize')
  const [deleteError, setDeleteError] = useState('')

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login')
    }
  }, [isLoading, user, router])

  useEffect(() => {
    if (!user) return
    setVisibility(user.profile?.privacy_settings?.profile_visibility || 'public')
    setEmailNotifications(user.profile?.privacy_settings?.email_notifications ?? true)
    fetchLoginHistory()
      .then(setHistory)
      .catch(() => setHistory([]))
  }, [user])

  if (isLoading || !user) {
    return <p className="text-sm text-gray-500">Đang tải cài đặt...</p>
  }

  const handleSavePrivacy = async (e: React.FormEvent) => {
    e.preventDefault()
    setPrivacyMsg('')
    const updated = await updateCurrentUser({
      privacy_settings: {
        profile_visibility: visibility,
        email_notifications: emailNotifications,
      },
    })
    setUser(updated)
    setPrivacyMsg('Đã cập nhật cài đặt riêng tư.')
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPwMsg('')
    setPwError('')
    try {
      const res = await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        new_password_confirm: confirmPassword,
      })
      setPwMsg(res.message)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch {
      setPwError('Đổi mật khẩu thất bại. Kiểm tra lại mật khẩu hiện tại và độ mạnh mật khẩu mới.')
    }
  }

  const handleLogoutAll = async () => {
    const res = await logoutAllDevices()
    setSessionMsg(res.message)
    setUser(null)
    router.push('/login')
  }

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault()
    setDeleteError('')
    try {
      await deleteAccount({ password: deletePassword, mode: deleteMode })
      setUser(null)
      router.push('/login')
    } catch {
      setDeleteError('Mật khẩu xác nhận không đúng.')
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Cài đặt tài khoản</h1>

      {/* Cài đặt riêng tư */}
      <form
        onSubmit={handleSavePrivacy}
        className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6"
      >
        <h2 className="text-lg font-semibold text-gray-900">Quyền riêng tư</h2>
        {privacyMsg && (
          <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{privacyMsg}</p>
        )}

        <div>
          <label htmlFor="visibility" className="mb-1 block text-sm font-medium text-gray-700">
            Hiển thị trang cá nhân
          </label>
          <select
            id="visibility"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          >
            <option value="public">Công khai</option>
            <option value="private">Chỉ mình tôi (ẩn chi tiết hồ sơ)</option>
          </select>
        </div>

        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={emailNotifications}
            onChange={(e) => setEmailNotifications(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300"
          />
          <span>Nhận thông báo qua email</span>
        </label>

        <button
          type="submit"
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Lưu cài đặt riêng tư
        </button>
      </form>

      {/* Đổi mật khẩu */}
      <form
        onSubmit={handleChangePassword}
        className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6"
      >
        <h2 className="text-lg font-semibold text-gray-900">Đổi mật khẩu</h2>
        {pwMsg && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{pwMsg}</p>}
        {pwError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{pwError}</p>}

        <input
          type="password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          placeholder="Mật khẩu hiện tại (bỏ trống nếu đăng nhập Google)"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
        <input
          type="password"
          required
          minLength={8}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="Mật khẩu mới (tối thiểu 8 ký tự)"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
        <input
          type="password"
          required
          minLength={8}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Xác nhận mật khẩu mới"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />

        <button
          type="submit"
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Đổi mật khẩu
        </button>
      </form>

      {/* Phiên đăng nhập */}
      <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-gray-900">Phiên & Lịch sử đăng nhập</h2>
          <button
            type="button"
            onClick={handleLogoutAll}
            className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
          >
            Đăng xuất khỏi tất cả thiết bị
          </button>
        </div>
        {sessionMsg && <p className="text-sm text-green-700">{sessionMsg}</p>}

        {history.length === 0 ? (
          <p className="text-sm text-gray-500">Chưa có lịch sử đăng nhập.</p>
        ) : (
          <ul className="divide-y divide-gray-100 text-sm">
            {history.slice(0, 8).map((item) => (
              <li key={item.id} className="flex items-center justify-between py-2">
                <div>
                  <span className="font-medium text-gray-800">
                    {item.login_method === 'google' ? 'Google' : 'Email'} · {item.ip_address || 'N/A'}
                  </span>
                  {item.is_suspicious && (
                    <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">
                      IP lạ
                    </span>
                  )}
                </div>
                <span className="text-xs text-gray-400">
                  {new Date(item.created_at).toLocaleString('vi-VN')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Xóa tài khoản */}
      <form
        onSubmit={handleDeleteAccount}
        className="space-y-4 rounded-2xl border border-red-200 bg-white p-6"
      >
        <h2 className="text-lg font-semibold text-red-700">Xóa tài khoản</h2>
        {deleteError && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{deleteError}</p>
        )}

        <select
          value={deleteMode}
          onChange={(e) => setDeleteMode(e.target.value as 'anonymize' | 'delete')}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="anonymize">Ẩn danh tài khoản (giữ đóng góp công khai)</option>
          <option value="delete">Vô hiệu hóa và xóa thông tin cá nhân</option>
        </select>

        <input
          type="password"
          value={deletePassword}
          onChange={(e) => setDeletePassword(e.target.value)}
          placeholder="Nhập mật khẩu để xác nhận"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />

        <button
          type="submit"
          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
        >
          Xác nhận xóa tài khoản
        </button>
      </form>
    </div>
  )
}
