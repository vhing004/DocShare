'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, CheckCheck, Loader2 } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
} from '@/lib/notifications'

const POLL_INTERVAL_MS = 12_000

export function NotificationBell() {
  const { user, isAuthenticated } = useAuth()
  const router = useRouter()

  const [open, setOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [items, setItems] = useState<NotificationItem[]>([])
  const [loading, setLoading] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  const fetchUnreadCount = useCallback(async () => {
    if (!isAuthenticated) return
    try {
      const count = await getUnreadNotificationCount()
      setUnreadCount(count)
    } catch {
      // Bỏ qua lỗi mạng tạm thời khi polling
    }
  }, [isAuthenticated])

  const fetchList = useCallback(async () => {
    if (!isAuthenticated) return
    setLoading(true)
    try {
      const data = await listNotifications(1)
      setItems(data.results)
      setUnreadCount(data.results.filter((n) => !n.is_read).length)
    } catch {
      // Bỏ qua lỗi tải danh sách
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadCount(0)
      setItems([])
      return
    }
    void fetchUnreadCount()
    const timer = window.setInterval(() => {
      void fetchUnreadCount()
    }, POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [isAuthenticated, fetchUnreadCount])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  if (!user) return null

  const handleToggle = () => {
    const nextOpen = !open
    setOpen(nextOpen)
    if (nextOpen) {
      void fetchList()
    }
  }

  const handleItemClick = async (item: NotificationItem) => {
    if (!item.is_read) {
      try {
        await markNotificationRead(item.id)
        setItems((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
        )
        setUnreadCount((c) => Math.max(0, c - 1))
      } catch {
        // Bỏ qua
      }
    }
    setOpen(false)
    if (item.target_url) {
      router.push(item.target_url)
    }
  }

  const handleMarkAll = async () => {
    try {
      await markAllNotificationsRead()
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })))
      setUnreadCount(0)
    } catch {
      // Bỏ qua
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Thông báo"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle hover:text-ink"
      >
        <Bell className="h-4.5 w-4.5" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-line bg-surface shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-sm font-bold text-ink">Thông báo</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Đọc tất cả
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-line">
            {loading ? (
              <div className="flex items-center justify-center py-8 text-ink-muted">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-ink-muted">
                Chưa có thông báo nào.
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleItemClick(item)}
                  className={`block w-full px-4 py-3 text-left transition hover:bg-subtle ${
                    item.is_read ? 'opacity-75' : 'bg-blue-50/40 dark:bg-blue-950/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">{item.title}</span>
                    {!item.is_read && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-ink-muted">{item.message}</p>
                  <span className="mt-1 block text-[10px] text-ink-muted">
                    {new Date(item.created_at).toLocaleString('vi-VN')}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
