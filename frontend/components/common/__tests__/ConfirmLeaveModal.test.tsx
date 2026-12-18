import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, renderHook, act, screen } from '@testing-library/react'
import { ConfirmLeaveModal } from '@/components/common/ConfirmLeaveModal'
import { useLeaveGuard } from '@/hooks/useLeaveGuard'

describe('ConfirmLeaveModal', () => {
  it('không render khi isOpen = false', () => {
    render(
      <ConfirmLeaveModal
        isOpen={false}
        onStay={vi.fn()}
        onLeave={vi.fn()}
      />
    )
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('gọi đúng callback cho các nút Ở lại, Vẫn thoát, Lưu & Thoát', () => {
    const onStay = vi.fn()
    const onLeave = vi.fn()
    const onSaveAndLeave = vi.fn()

    render(
      <ConfirmLeaveModal
        isOpen
        showSaveAndLeave
        onStay={onStay}
        onLeave={onLeave}
        onSaveAndLeave={onSaveAndLeave}
      />
    )

    fireEvent.click(screen.getByText('Ở lại tiếp tục'))
    expect(onStay).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByText('Vẫn thoát'))
    expect(onLeave).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByText('Lưu & Thoát'))
    expect(onSaveAndLeave).toHaveBeenCalledTimes(1)
  })
})

describe('useLeaveGuard', () => {
  it('cho phép điều hướng ngay khi when = false', () => {
    const { result } = renderHook(() => useLeaveGuard({ when: false }))
    const action = vi.fn()

    act(() => {
      result.current.requestLeave(action)
    })

    expect(action).toHaveBeenCalledTimes(1)
    expect(result.current.isModalOpen).toBe(false)
  })

  it('mở modal khi when = true và chỉ chạy action sau khi xác nhận thoát', () => {
    const onSaveBeforeLeave = vi.fn()
    const { result } = renderHook(() =>
      useLeaveGuard({ when: true, onSaveBeforeLeave })
    )
    const action = vi.fn()

    act(() => {
      result.current.requestLeave(action)
    })

    expect(action).not.toHaveBeenCalled()
    expect(result.current.isModalOpen).toBe(true)

    act(() => {
      result.current.handleStay()
    })
    expect(result.current.isModalOpen).toBe(false)
    expect(action).not.toHaveBeenCalled()

    act(() => {
      result.current.requestLeave(action)
    })
    expect(result.current.isModalOpen).toBe(true)

    act(() => {
      result.current.handleLeave()
    })
    expect(result.current.isModalOpen).toBe(false)
    expect(action).toHaveBeenCalledTimes(1)
  })

  it('chặn sự kiện popstate (nút Back trình duyệt) khi when = true', () => {
    const { result } = renderHook(() => useLeaveGuard({ when: true }))
    expect(result.current.isModalOpen).toBe(false)

    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })

    expect(result.current.isModalOpen).toBe(true)
  })
})
