'use client'

import { AdminList, useAdminList } from './AdminList'
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Lock, Search, Unlock } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import {
  listAdminUsers,
  updateAdminUserRole,
  updateAdminUserStatus,
  USER_ROLE_OPTIONS,
} from '@/lib/moderation'
import type { AdminUserItem, UserRole } from '@/types'

export function UsersTab() {
  const { user } = useAuth()
  const params = useSearchParams()
  const query = params.get('q') ?? ''
  const [userSearch, setUserSearch] = useState(query)
  const userRoleFilter = (params.get('role') || '') as UserRole | ''
  const load = useCallback(
    (page: number) =>
      listAdminUsers({
        q: query || undefined,
        role: userRoleFilter || undefined,
        page,
      }),
    [query, userRoleFilter]
  )
  const list = useAdminList(load)
  const { navigate, reload, setError, setNotice } = list

  useEffect(() => setUserSearch(query), [query])
  useEffect(() => {
    if (userSearch.trim() === query) return
    const timer = setTimeout(() => navigate({ q: userSearch.trim() }, true), 300)
    return () => clearTimeout(timer)
  }, [userSearch, query, navigate])

  const handleRoleChange = async (target: AdminUserItem, newRole: UserRole) => {
    setNotice('')
    setError('')
    try {
      const updated = await updateAdminUserRole(target.id, newRole)
      reload()
      setNotice(`Đã cập nhật vai trò của ${updated.email} thành ${newRole}.`)
    } catch {
      setError('Không thể đổi vai trò (lưu ý: không thể tự đổi vai trò chính mình).')
    }
  }

  const handleToggleActive = async (target: AdminUserItem) => {
    setNotice('')
    setError('')
    try {
      const updated = await updateAdminUserStatus(target.id, {
        is_active: !target.is_active,
        reason: target.is_active ? 'Khóa từ Admin Portal' : 'Mở khóa từ Admin Portal',
      })
      reload()
      setNotice(
        updated.is_active
          ? `Đã mở khóa tài khoản ${updated.email}.`
          : `Đã khóa tài khoản ${updated.email}.`
      )
    } catch {
      setError('Không thể cập nhật trạng thái tài khoản này.')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
          <input
            type="text"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            placeholder="Tìm theo email, username, tên..."
            className="w-full rounded-lg border border-line bg-surface py-2 pl-9 pr-3 text-sm text-ink"
          />
        </div>

        <select
          aria-label="Lọc vai trò"
          value={userRoleFilter}
          onChange={(e) => navigate({ role: e.target.value })}
          className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
        >
          <option value="">Tất cả vai trò</option>
          {USER_ROLE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      <AdminList list={list}>
        {(users) => (
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-subtle text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Tài khoản</th>
                  <th className="px-4 py-3">Vai trò</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.map((item) => {
                  const isSelf = user?.id === item.id
                  return (
                    <tr key={item.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ink">
                          {item.display_name || item.username}
                        </div>
                        <div className="text-ink-muted">{item.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          disabled={isSelf}
                          value={item.role}
                          onChange={(e) => handleRoleChange(item, e.target.value as UserRole)}
                          className="rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs text-ink disabled:opacity-60"
                        >
                          {USER_ROLE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 font-medium ${
                            item.is_active
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {item.is_active ? 'Hoạt động' : 'Đã khóa'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => handleToggleActive(item)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium disabled:opacity-40 ${
                            item.is_active
                              ? 'border border-red-200 text-red-600 hover:bg-red-50'
                              : 'border border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {item.is_active ? (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              <span>Khóa</span>
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3.5 w-3.5" />
                              <span>Mở khóa</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </AdminList>
    </div>
  )
}
