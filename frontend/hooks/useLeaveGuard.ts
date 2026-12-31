'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

interface UseLeaveGuardOptions {
  /** Bật/tắt cơ chế chặn rời trang. */
  when: boolean
  /** Callback tùy chọn chạy khi người dùng chọn "Lưu & Thoát". */
  onSaveBeforeLeave?: () => Promise<void | boolean> | void
}

interface UseLeaveGuardReturn {
  isModalOpen: boolean
  isSaving: boolean
  requestLeave: (action: () => void) => void
  handleStay: () => void
  handleLeave: () => void
  handleSaveAndLeave: () => Promise<void>
}

const GUARD_STATE_KEY = '__docshareLeaveGuard'

/**
 * Hook bảo vệ người dùng khỏi thoát nhầm (đóng tab, F5, nút Back trình duyệt,
 * hoặc bấm liên kết quay lại) khi đang thực hiện chức năng quan trọng.
 */
export function useLeaveGuard({
  when,
  onSaveBeforeLeave,
}: UseLeaveGuardOptions): UseLeaveGuardReturn {
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  const whenRef = useRef(when)
  const hasSentinelRef = useRef(false)
  const allowExitRef = useRef(false)
  const pendingActionRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    whenRef.current = when
  }, [when])

  const pushSentinel = useCallback(() => {
    if (typeof window === 'undefined' || hasSentinelRef.current) return
    try {
      window.history.pushState({ [GUARD_STATE_KEY]: true }, '', window.location.href)
      hasSentinelRef.current = true
    } catch {
      // Bỏ qua nếu trình duyệt hạn chế pushState
    }
  }, [])

  // Chặn đóng tab / reload khi đang bật guard
  useEffect(() => {
    if (!when) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (allowExitRef.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [when])

  // Chặn nút Back / Forward của trình duyệt bằng sentinel state
  useEffect(() => {
    if (!when) {
      hasSentinelRef.current = false
      return
    }

    pushSentinel()

    const handlePopState = () => {
      hasSentinelRef.current = false
      if (allowExitRef.current || !whenRef.current) {
        return
      }
      // Giữ người dùng ở trang hiện tại và mở modal xác nhận
      pendingActionRef.current = () => {
        window.history.back()
      }
      setIsModalOpen(true)
    }

    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [when, pushSentinel])

  const requestLeave = useCallback(
    (action: () => void) => {
      if (!whenRef.current) {
        action()
        return
      }
      pendingActionRef.current = action
      setIsModalOpen(true)
    },
    []
  )

  const handleStay = useCallback(() => {
    setIsModalOpen(false)
    pendingActionRef.current = null
    if (whenRef.current) {
      pushSentinel()
    }
  }, [pushSentinel])

  const executeLeave = useCallback(() => {
    const action = pendingActionRef.current
    pendingActionRef.current = null
    allowExitRef.current = true
    setIsModalOpen(false)

    if (action) {
      action()
    } else {
      window.history.back()
    }
  }, [])

  const handleLeave = useCallback(() => {
    executeLeave()
  }, [executeLeave])

  const handleSaveAndLeave = useCallback(async () => {
    if (!onSaveBeforeLeave) {
      executeLeave()
      return
    }
    setIsSaving(true)
    try {
      if ((await onSaveBeforeLeave()) === false) {
        handleStay()
        return
      }
      executeLeave()
    } finally {
      setIsSaving(false)
    }
  }, [onSaveBeforeLeave, executeLeave, handleStay])

  return {
    isModalOpen,
    isSaving,
    requestLeave,
    handleStay,
    handleLeave,
    handleSaveAndLeave,
  }
}
